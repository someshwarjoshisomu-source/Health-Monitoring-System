const User = require('../models/User');
const HealthRecord = require('../models/HealthRecord');
const Alert = require('../models/Alert');
const DoctorReport = require('../models/DoctorReport');
const MedicationLog = require('../models/MedicationLog');
const BloodReport = require('../models/BloodReport');
const { getHealthAdherence } = require('../utils/healthSchedule');
const { parsePagination, getTimelineForUser } = require('../services/timelineService');

const mapByUserId = (documents, mapFn) => {
  const result = new Map();
  documents.forEach((document) => {
    result.set(document._id.toString(), mapFn(document));
  });
  return result;
};

const ensureLinkedPatient = async (doctorId, patientId) => {
  const doctor = await User.findById(doctorId);
  if (!doctor.patients.some((p) => p.toString() === patientId)) {
    return null;
  }
  return doctor;
};

const riskWeight = (riskLevel) => {
  if (riskLevel === 'High') return 3;
  if (riskLevel === 'Medium') return 2;
  if (riskLevel === 'Low') return 1;
  return 0;
};

const triageBand = ({ criticalAlerts, worseningTrend, poorAdherence, missedCheckins }) => {
  if (criticalAlerts > 0) return 'critical';
  if (worseningTrend || (poorAdherence && missedCheckins > 0)) return 'needs_review';
  return 'stable';
};

const toReasonCodes = ({ criticalAlerts, worseningTrend, missedCheckins, poorAdherence, latestRisk }) => {
  const codes = [];
  if (criticalAlerts > 0) codes.push('critical_alert_unresolved');
  if (worseningTrend) codes.push('risk_trend_worsening');
  if (missedCheckins > 0) codes.push('missed_checkins');
  if (poorAdherence) codes.push('poor_medication_adherence');
  if (!codes.length && latestRisk === 'Low') codes.push('stable_low_risk');
  if (!codes.length) codes.push('stable_monitoring');
  return codes;
};

// @desc    Get linked patients list with latest risk
// @route   GET /api/doctor/patients
const getPatients = async (req, res) => {
  try {
    const doctor = await User.findById(req.user.id).select('patients');
    const patientIds = doctor?.patients || [];

    if (patientIds.length === 0) {
      return res.status(200).json([]);
    }

    const [patients, latestHealthRows, activeAlertRows, latestBloodRows] = await Promise.all([
      User.find({ _id: { $in: patientIds } })
        .select('name email timezone healthLogSchedule')
        .lean(),
      HealthRecord.aggregate([
        { $match: { user: { $in: patientIds } } },
        { $sort: { user: 1, createdAt: -1 } },
        {
          $group: {
            _id: '$user',
            riskLevel: { $first: '$riskLevel' },
            createdAt: { $first: '$createdAt' }
          }
        }
      ]),
      Alert.aggregate([
        { $match: { user: { $in: patientIds }, status: 'Active' } },
        {
          $group: {
            _id: '$user',
            activeAlerts: { $sum: 1 }
          }
        }
      ]),
      BloodReport.aggregate([
        { $match: { user: { $in: patientIds } } },
        { $sort: { user: 1, reportDate: -1, createdAt: -1 } },
        {
          $group: {
            _id: '$user',
            latestBloodRisk: { $first: '$analysis.overallRisk' }
          }
        }
      ])
    ]);

    const latestHealthMap = mapByUserId(latestHealthRows, (row) => ({
      riskLevel: row.riskLevel || 'Unknown',
      lastActivity: row.createdAt || null
    }));
    const activeAlertMap = mapByUserId(activeAlertRows, (row) => row.activeAlerts || 0);
    const latestBloodMap = mapByUserId(latestBloodRows, (row) => row.latestBloodRisk || 'Unknown');

    const patientOrder = new Map(patientIds.map((id, index) => [id.toString(), index]));

    const response = patients
      .sort((left, right) => patientOrder.get(left._id.toString()) - patientOrder.get(right._id.toString()))
      .map((patient) => {
        const latestHealth = latestHealthMap.get(patient._id.toString());

        return {
          _id: patient._id,
          name: patient.name,
          email: patient.email,
          timezone: patient.timezone || 'UTC',
          healthLogSchedule: patient.healthLogSchedule || null,
          riskLevel: latestHealth?.riskLevel || 'Unknown',
          activeAlerts: activeAlertMap.get(patient._id.toString()) || 0,
          lastActivity: latestHealth?.lastActivity || null,
          latestBloodRisk: latestBloodMap.get(patient._id.toString()) || 'Unknown'
        };
      });

    res.status(200).json(response);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get patient health data (doctor viewing linked patient)
const getPatientHealth = async (req, res) => {
  try {
    const doctor = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!doctor)
      return res.status(403).json({ message: 'Patient not linked to you' });
    const data = await HealthRecord.find({ user: req.params.id }).sort({ createdAt: -1 });
    res.status(200).json(data);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get patient alerts
const getPatientAlerts = async (req, res) => {
  try {
    const doctor = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!doctor)
      return res.status(403).json({ message: 'Patient not linked to you' });
    const alerts = await Alert.find({ user: req.params.id }).sort({ createdAt: -1 });
    res.status(200).json(alerts);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get patient reports
const getPatientReports = async (req, res) => {
  try {
    const doctor = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!doctor)
      return res.status(403).json({ message: 'Patient not linked to you' });
    const reports = await DoctorReport.find({ user: req.params.id }).sort({ createdAt: -1 });
    res.status(200).json(reports);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get patient blood reports
const getPatientBloodReports = async (req, res) => {
  try {
    const doctor = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!doctor) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const reports = await BloodReport.find({ user: req.params.id })
      .sort({ reportDate: -1, createdAt: -1 });
    res.status(200).json(reports);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get patient adherence
const getPatientAdherence = async (req, res) => {
  try {
    const doctor = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!doctor)
      return res.status(403).json({ message: 'Patient not linked to you' });

    const patient = await User.findById(req.params.id).select('timezone healthLogSchedule');
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const [logs, healthRecords] = await Promise.all([
      MedicationLog.find({ user: req.params.id, scheduledTime: { $gte: thirtyDaysAgo } }),
      HealthRecord.find({ user: req.params.id, createdAt: { $gte: thirtyDaysAgo } }).sort({ createdAt: -1 })
    ]);
    const taken = logs.filter(l => l.status === 'taken').length;
    const missed = logs.filter(l => l.status === 'missed').length;
    const total = taken + missed;
    const healthAdherence = getHealthAdherence(patient, healthRecords);
    res.status(200).json({
      taken,
      missed,
      adherenceScore: total > 0 ? Math.round((taken / total) * 100 * 10) / 10 : 100,
      healthLogging: healthAdherence
    });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get patient overview for doctor dashboard
const getPatientOverview = async (req, res) => {
  try {
    const doctor = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!doctor) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const patient = await User.findById(req.params.id).select('name email timezone healthLogSchedule');
    const [latestHealth, latestBloodReport, activeAlerts] = await Promise.all([
      HealthRecord.findOne({ user: req.params.id }).sort({ createdAt: -1 }),
      BloodReport.findOne({ user: req.params.id }).sort({ reportDate: -1, createdAt: -1 }),
      Alert.countDocuments({ user: req.params.id, status: 'Active' })
    ]);

    res.status(200).json({
      patient,
      latestHealth: latestHealth ? {
        riskLevel: latestHealth.riskLevel,
        predictionSummary: latestHealth.predictionSummary,
        recordedAt: latestHealth.createdAt,
        logSlot: latestHealth.logSlot
      } : null,
      latestBloodReport: latestBloodReport ? {
        reportDate: latestBloodReport.reportDate,
        reportLabel: latestBloodReport.reportLabel,
        labName: latestBloodReport.labName,
        overallRisk: latestBloodReport.analysis?.overallRisk,
        severityLabel: latestBloodReport.analysis?.severityLabel,
        summary: latestBloodReport.analysis?.summary,
        doctorSummary: latestBloodReport.analysis?.doctorSummary,
        urgentActions: latestBloodReport.analysis?.urgentActions || [],
        trend: latestBloodReport.analysis?.trend || null
      } : null,
      activeAlerts
    });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get ranked triage inbox for doctor
// @route   GET /api/doctor/triage
const getTriageInbox = async (req, res) => {
  try {
    const doctor = await User.findById(req.user.id).select('patients');
    const patientIds = doctor?.patients || [];

    if (!patientIds.length) {
      return res.status(200).json([]);
    }

    const [patients, alertRows, latestHealthRows, medicationRows] = await Promise.all([
      User.find({ _id: { $in: patientIds } })
        .select('name email timezone healthLogSchedule')
        .lean(),
      Alert.aggregate([
        { $match: { user: { $in: patientIds }, status: 'Active' } },
        {
          $group: {
            _id: '$user',
            criticalAlerts: {
              $sum: {
                $cond: [{ $eq: ['$priority', 'HIGH'] }, 1, 0]
              }
            },
            missedCheckins: {
              $sum: {
                $cond: [{ $eq: ['$type', 'Missed Health Check'] }, 1, 0]
              }
            }
          }
        }
      ]),
      HealthRecord.aggregate([
        { $match: { user: { $in: patientIds } } },
        { $sort: { user: 1, createdAt: -1 } },
        {
          $group: {
            _id: '$user',
            riskHistory: { $push: '$riskLevel' },
            lastActivity: { $first: '$createdAt' }
          }
        },
        {
          $project: {
            _id: 1,
            riskHistory: { $slice: ['$riskHistory', 2] },
            lastActivity: 1
          }
        }
      ]),
      MedicationLog.aggregate([
        {
          $match: {
            user: { $in: patientIds },
            scheduledTime: {
              $gte: new Date(Date.now() - (30 * 24 * 60 * 60 * 1000))
            }
          }
        },
        {
          $group: {
            _id: '$user',
            taken: { $sum: { $cond: [{ $eq: ['$status', 'taken'] }, 1, 0] } },
            nonTaken: {
              $sum: {
                $cond: [
                  { $in: ['$status', ['missed', 'skipped']] },
                  1,
                  0
                ]
              }
            }
          }
        }
      ])
    ]);

    const alertMap = mapByUserId(alertRows, (row) => ({
      criticalAlerts: row.criticalAlerts || 0,
      missedCheckins: row.missedCheckins || 0
    }));

    const healthMap = mapByUserId(latestHealthRows, (row) => {
      const latestRisk = row.riskHistory?.[0] || 'Unknown';
      const previousRisk = row.riskHistory?.[1] || 'Unknown';
      const worseningTrend = riskWeight(latestRisk) > riskWeight(previousRisk);
      return {
        latestRisk,
        previousRisk,
        worseningTrend,
        lastActivity: row.lastActivity || null
      };
    });

    const adherenceMap = mapByUserId(medicationRows, (row) => {
      const total = (row.taken || 0) + (row.nonTaken || 0);
      const adherenceScore = total > 0 ? Math.round(((row.taken || 0) / total) * 1000) / 10 : 100;
      return {
        adherenceScore,
        poorAdherence: adherenceScore < 70
      };
    });

    const ranked = patients.map((patient) => {
      const alerts = alertMap.get(patient._id.toString()) || { criticalAlerts: 0, missedCheckins: 0 };
      const health = healthMap.get(patient._id.toString()) || {
        latestRisk: 'Unknown',
        previousRisk: 'Unknown',
        worseningTrend: false,
        lastActivity: null
      };
      const adherence = adherenceMap.get(patient._id.toString()) || { adherenceScore: 100, poorAdherence: false };

      const band = triageBand({
        criticalAlerts: alerts.criticalAlerts,
        worseningTrend: health.worseningTrend,
        poorAdherence: adherence.poorAdherence,
        missedCheckins: alerts.missedCheckins
      });

      const reasonCodes = toReasonCodes({
        criticalAlerts: alerts.criticalAlerts,
        worseningTrend: health.worseningTrend,
        missedCheckins: alerts.missedCheckins,
        poorAdherence: adherence.poorAdherence,
        latestRisk: health.latestRisk
      });

      const urgencyScore = (
        (alerts.criticalAlerts * 100) +
        (health.worseningTrend ? 40 : 0) +
        (alerts.missedCheckins * 15) +
        (adherence.poorAdherence ? 20 : 0) +
        riskWeight(health.latestRisk)
      );

      return {
        _id: patient._id,
        name: patient.name,
        email: patient.email,
        timezone: patient.timezone || 'UTC',
        healthLogSchedule: patient.healthLogSchedule || null,
        latestRisk: health.latestRisk,
        previousRisk: health.previousRisk,
        worseningTrend: health.worseningTrend,
        criticalAlerts: alerts.criticalAlerts,
        missedCheckins: alerts.missedCheckins,
        adherenceScore: adherence.adherenceScore,
        triageBand: band,
        urgencyScore,
        reasonCodes,
        lastActivity: health.lastActivity
      };
    });

    ranked.sort((a, b) => {
      if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
      return new Date(b.lastActivity || 0).getTime() - new Date(a.lastActivity || 0).getTime();
    });

    res.status(200).json(ranked);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get linked patient unified timeline for doctor
// @route   GET /api/doctor/patients/:id/timeline
const getPatientTimeline = async (req, res) => {
  try {
    const doctor = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!doctor) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const { page, limit } = parsePagination(req.query);
    const timeline = await getTimelineForUser({
      userId: req.params.id,
      eventType: req.query.eventType,
      page,
      limit
    });

    res.status(200).json(timeline);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getPatients,
  getTriageInbox,
  getPatientTimeline,
  getPatientHealth,
  getPatientAlerts,
  getPatientReports,
  getPatientBloodReports,
  getPatientAdherence,
  getPatientOverview
};
