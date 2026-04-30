const BloodReport = require('../models/BloodReport');
const { analyzeBloodValuesViaMl } = require('../services/mlService');
const { createAlertIfNotExists } = require('../services/alertService');
const { buildBloodTrust } = require('../utils/trustLayer');
const { parseLabReportContent } = require('../services/bloodReportIngestionService');

const computeTrend = (analysis, previousReport) => {
  if (!previousReport) {
    return {
      direction: 'first_report',
      summary: 'This is the first stored blood report for this patient.',
      changedParameters: []
    };
  }

  const previousAbnormalMap = new Map(
    (previousReport.analysis?.abnormalities || []).map((item) => [item.parameter, item])
  );

  const changedParameters = [];
  let improvedCount = 0;
  let worsenedCount = 0;

  for (const item of analysis.abnormalities || []) {
    const previous = previousAbnormalMap.get(item.parameter);
    if (!previous) {
      continue;
    }

    if (previous.status !== item.status || previous.severity !== item.severity) {
      changedParameters.push(item.parameter);
      const previousWeight = previous.severity === 'severe' ? 2 : previous.severity === 'mild' ? 1 : 0;
      const currentWeight = item.severity === 'severe' ? 2 : item.severity === 'mild' ? 1 : 0;

      if (currentWeight < previousWeight) improvedCount += 1;
      if (currentWeight > previousWeight) worsenedCount += 1;
      if (previous.status !== 'normal' && item.status === 'normal') improvedCount += 1;
      if (previous.status === 'normal' && item.status !== 'normal') worsenedCount += 1;
    }
  }

  const previousRiskWeight = previousReport.analysis?.overallRisk === 'High'
    ? 3
    : previousReport.analysis?.overallRisk === 'Medium'
      ? 2
      : 1;
  const currentRiskWeight = analysis.overallRisk === 'High'
    ? 3
    : analysis.overallRisk === 'Medium'
      ? 2
      : 1;

  let direction = 'stable';
  if (currentRiskWeight < previousRiskWeight || improvedCount > worsenedCount) {
    direction = 'improved';
  } else if (currentRiskWeight > previousRiskWeight || worsenedCount > improvedCount) {
    direction = 'worsened';
  }

  const summary = direction === 'first_report'
    ? 'This is the first stored blood report for this patient.'
    : direction === 'improved'
      ? 'Compared with the previous report, the blood panel trend looks improved overall.'
      : direction === 'worsened'
        ? 'Compared with the previous report, the blood panel trend looks worse overall.'
        : 'Compared with the previous report, the blood panel is broadly stable.';

  return { direction, summary, changedParameters };
};

// @desc    Analyze blood report values
// @route   POST /api/blood-reports/analyze
// @access  Private (Patient)
const analyzeBloodReport = async (req, res) => {
  try {
    const {
      values,
      referenceSource,
      reportLabel,
      labName,
      reportDate,
      sourceType,
      fastingStatus,
      notes,
      ingestion
    } = req.body;

    if (!values || Object.keys(values).length === 0) {
      return res.status(400).json({ message: 'Please provide blood report values' });
    }

    const previousReport = await BloodReport.findOne({ user: req.user.id })
      .sort({ reportDate: -1, createdAt: -1 });

    // Call ML service for analysis
    let analysis = await analyzeBloodValuesViaMl({
      values,
      referenceSource: referenceSource || 'WHO',
      requestId: req.requestId,
      logPrediction: req.logPrediction
    });

    // Fallback analysis if ML is down
    let modelSource = 'ml';
    if (!analysis) {
      analysis = fallbackAnalysis(values);
      modelSource = 'fallback';
      if (req.logPrediction) {
        req.logPrediction({
          type: 'blood_analysis',
          provider: 'fallback',
          input: { values, referenceSource: referenceSource || 'WHO' },
          output: analysis
        });
      }
    }

    analysis.trust = buildBloodTrust({
      modelSource,
      confidence: analysis.confidence ?? null,
      abnormalities: analysis.abnormalities || [],
      multiFactorRisks: analysis.multiFactorRisks || [],
      summary: analysis.summary || '',
      inputQuality: analysis.inputQuality || {
        status: modelSource === 'fallback' ? 'fallback' : 'unknown',
        notes: modelSource === 'fallback'
          ? ['ML service unavailable, fallback blood analysis applied.']
          : []
      }
    });

    analysis.trend = computeTrend(analysis, previousReport);

    const bloodReport = await BloodReport.create({
      user: req.user.id,
      sourceType: sourceType || 'manual',
      reportLabel: reportLabel || '',
      labName: labName || '',
      reportDate: reportDate || new Date(),
      fastingStatus: fastingStatus || 'unknown',
      notes: notes || '',
      ingestion: {
        fileName: ingestion?.fileName || '',
        extractionConfidence: Number.isFinite(Number(ingestion?.extractionConfidence))
          ? Number(ingestion.extractionConfidence)
          : null,
        fieldConfidence: ingestion?.fieldConfidence || {},
        correctedFields: Array.isArray(ingestion?.correctedFields) ? ingestion.correctedFields : [],
        parserWarnings: Array.isArray(ingestion?.parserWarnings) ? ingestion.parserWarnings : []
      },
      values,
      referenceSource: referenceSource || 'WHO',
      analysis
    });

    // Create alert if high risk
    if (analysis.overallRisk === 'High') {
      await createAlertIfNotExists({
        user: req.user.id,
        type: 'Blood Report',
        priority: 'HIGH',
        category: 'blood_report',
        dedupeKey: `blood-risk:${req.user.id}:${bloodReport._id}`,
        message: `Blood report shows high risk: ${analysis.multiFactorRisks.join(', ') || analysis.summary || 'Severe abnormalities detected'}`
      });
    }

    res.status(201).json(bloodReport);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Parse lab report text/file payload
// @route   POST /api/blood-reports/parse-upload
// @access  Private (Patient)
const parseBloodReportUpload = async (req, res) => {
  try {
    if (req.user.role !== 'patient') {
      return res.status(403).json({ message: 'Only patients can parse blood reports' });
    }

    const { fileName, fileContentBase64, rawText } = req.body || {};
    const parsed = parseLabReportContent({ fileName, fileContentBase64, rawText });

    if (!Object.keys(parsed.values).length) {
      return res.status(422).json({
        message: 'No recognizable blood values found. Please review and enter manually.',
        parsed
      });
    }

    return res.status(200).json(parsed);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// Fallback analysis engine (matches ML service logic)
const fallbackAnalysis = (values) => {
  const WHO_RANGES = {
    hemoglobin: { min: 12, max: 16, unit: 'g/dL', severeOffset: 3 },
    wbc: { min: 4000, max: 11000, unit: '/mcL', severeOffset: 3000 },
    rbc: { min: 4.5, max: 5.5, unit: 'M/mcL', severeOffset: 1 },
    platelets: { min: 150000, max: 400000, unit: '/mcL', severeOffset: 50000 },
    bloodSugar: { min: 70, max: 100, unit: 'mg/dL', severeOffset: 40 },
    cholesterol: { min: 0, max: 200, unit: 'mg/dL', severeOffset: 60 },
    creatinine: { min: 0.6, max: 1.2, unit: 'mg/dL', severeOffset: 0.5 }
  };

  const abnormalities = [];
  const insights = [];

  for (const [param, value] of Object.entries(values)) {
    if (value === null || value === undefined) continue;
    const range = WHO_RANGES[param];
    if (!range) continue;

    let status = 'normal';
    let severity = 'normal';

    if (value < range.min - range.severeOffset) {
      status = 'low'; severity = 'severe';
    } else if (value < range.min) {
      status = 'low'; severity = 'mild';
    } else if (value > range.max + range.severeOffset) {
      status = 'high'; severity = 'severe';
    } else if (value > range.max) {
      status = 'high'; severity = 'mild';
    }

    abnormalities.push({
      parameter: param,
      value,
      normalRange: `${range.min}-${range.max} ${range.unit}`,
      status,
      severity,
      deviationPercent: value < range.min
        ? Math.round(((range.min - value) / range.min) * 1000) / 10
        : value > range.max && range.max > 0
          ? Math.round(((value - range.max) / range.max) * 1000) / 10
          : 0
    });

    if (status !== 'normal') {
      const label = param.replace(/([A-Z])/g, ' $1').trim();
      insights.push(
        `${label}: ${value} ${range.unit} is ${severity} ${status} (normal: ${range.min}-${range.max})`
      );
    }
  }

  // Multi-factor risk detection
  const multiFactorRisks = [];
  const v = values;
  if (v.bloodSugar > 140 && v.cholesterol > 240) {
    multiFactorRisks.push('Cardiac risk: elevated blood sugar + cholesterol');
  }
  if (v.hemoglobin && v.hemoglobin < 10 && v.rbc && v.rbc < 4.0) {
    multiFactorRisks.push('Possible anemia: low hemoglobin + low RBC');
  }
  if (v.wbc && v.wbc > 14000) {
    multiFactorRisks.push('Possible infection: elevated WBC count');
  }
  if (v.creatinine && v.creatinine > 1.7) {
    multiFactorRisks.push('Kidney function concern: elevated creatinine');
  }

  const severeCount = abnormalities.filter((a) => a.severity === 'severe').length;
  const mildCount = abnormalities.filter((a) => a.severity === 'mild').length;
  let overallRisk = 'Low';
  let severityLabel = 'Normal';
  if (severeCount >= 2 || multiFactorRisks.length >= 2) {
    overallRisk = 'High';
    severityLabel = 'Critical';
  } else if (severeCount >= 1 || multiFactorRisks.length >= 1 || mildCount >= 3) {
    overallRisk = 'Medium';
    severityLabel = severeCount >= 1 || multiFactorRisks.length >= 1 ? 'Critical' : 'Mild';
  }

  const abnormalFindings = abnormalities.filter((item) => item.status !== 'normal');
  const summary = abnormalFindings.length === 0
    ? 'All submitted blood parameters are within the configured reference ranges.'
    : `The report shows attention points in ${abnormalFindings.slice(0, 3).map((item) => item.parameter.replace(/([A-Z])/g, ' $1').trim()).join(', ')}.`;
  const doctorSummary = abnormalFindings.length === 0
    ? 'No major hematology or chemistry abnormality detected in the submitted panel.'
    : `${abnormalFindings.length} parameter(s) are outside range. Overall risk is ${overallRisk.toLowerCase()} with severity labeled ${severityLabel.toLowerCase()}.`;
  const keyFindings = abnormalFindings.slice(0, 4).map((item) => `${item.parameter.replace(/([A-Z])/g, ' $1').trim()}: ${item.status} with ${item.severity} deviation.`);
  const recommendations = [];
  if (values.bloodSugar > 100) recommendations.push('Confirm fasting status and correlate the glucose value with diabetes history or symptoms.');
  if (values.cholesterol > 200) recommendations.push('Review lipid management, diet, and cardiovascular risk profile.');
  if (values.hemoglobin && values.hemoglobin < 12) recommendations.push('Assess for anemia symptoms and consider iron or further hematology evaluation if clinically indicated.');
  if (values.creatinine && values.creatinine > 1.2) recommendations.push('Review kidney function context, hydration, and medication history.');
  if (values.wbc && values.wbc > 11000) recommendations.push('Correlate elevated WBC count with infection or inflammation symptoms.');
  if (recommendations.length === 0) recommendations.push('Continue routine monitoring and repeat labs as advised by a clinician.');

  const urgentActions = [];
  if (overallRisk === 'High') urgentActions.push('Arrange prompt clinician review of this blood panel.');
  if (values.bloodSugar > 140) urgentActions.push('Confirm the elevated blood sugar result and assess for hyperglycemia symptoms.');
  if (values.creatinine && values.creatinine > 1.7) urgentActions.push('Escalate possible renal dysfunction if symptoms or kidney disease history are present.');

  return {
    abnormalities,
    multiFactorRisks,
    overallRisk,
    severityLabel,
    summary,
    doctorSummary,
    keyFindings,
    recommendations,
    urgentActions,
    insights,
    confidence: null,
    inputQuality: {
      status: 'fallback',
      notes: ['ML service unavailable, fallback blood analysis applied.']
    }
  };
};

// @desc    Get all blood reports for user
// @route   GET /api/blood-reports
// @access  Private
const getBloodReports = async (req, res) => {
  try {
    const reports = await BloodReport.find({ user: req.user.id })
      .sort({ createdAt: -1 });
    res.status(200).json(reports);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single blood report
// @route   GET /api/blood-reports/:id
// @access  Private
const getBloodReport = async (req, res) => {
  try {
    const report = await BloodReport.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ message: 'Report not found' });
    }
    if (report.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    res.status(200).json(report);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { analyzeBloodReport, parseBloodReportUpload, getBloodReports, getBloodReport };
