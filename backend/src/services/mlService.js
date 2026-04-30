const config = require('../config/env');

const { baseUrl: mlServiceUrl, timeoutMs: mlTimeoutMs } = config.services.ml;

const deriveFallbackRisk = ({ heartRate, sleep, activity }) => {
  if (heartRate > 100 || sleep < 4) return 'High';
  if (heartRate > 85 || sleep < 6 || activity < 20) return 'Medium';
  return 'Low';
};

const buildFallbackPrediction = ({ heartRate, sleep, activity }) => {
  const riskLevel = deriveFallbackRisk({ heartRate, sleep, activity });
  const riskFactors = [];
  const protectiveFactors = [];

  if (heartRate > 100) riskFactors.push(`Heart rate is elevated at ${heartRate} bpm.`);
  else protectiveFactors.push(`Heart rate is within a safer range at ${heartRate} bpm.`);

  if (sleep < 4) riskFactors.push(`Sleep duration of ${sleep} hours is critically low.`);
  else if (sleep < 6) riskFactors.push(`Sleep duration of ${sleep} hours is below the recommended target.`);
  else protectiveFactors.push(`Sleep duration of ${sleep} hours is within a practical recovery range.`);

  if (activity < 15) riskFactors.push(`Activity is low at ${activity} minutes, which may reflect reduced daily function.`);
  else protectiveFactors.push(`Activity level of ${activity} minutes supports better recovery and conditioning.`);

  const recommendations = [];
  if (heartRate > 100) recommendations.push('Repeat the heart-rate reading after resting and hydrate if appropriate.');
  if (sleep < 6) recommendations.push('Prioritize sleep recovery and watch for repeated low-sleep patterns.');
  if (activity < 30) recommendations.push('Aim for gradual movement or light activity if clinically appropriate.');
  if (recommendations.length === 0) recommendations.push('Continue the current routine and keep logging consistently.');

  return {
    riskLevel,
    confidence: null,
    engine: 'fallback-rules-v1',
    summary: riskLevel === 'High'
      ? 'Fallback rules detected a high-risk combination of vitals that needs prompt review.'
      : riskLevel === 'Medium'
        ? 'Fallback rules detected mild-to-moderate deviations that should be monitored closely.'
        : 'Fallback rules did not detect an immediate concern in this check-in.',
    riskFactors,
    protectiveFactors,
    recommendations,
    inputQuality: {
      status: 'fallback',
      notes: ['ML service unavailable, fallback rules applied.']
    }
  };
};

const performMlRequest = async ({ path, payload, requestId }) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), mlTimeoutMs);

  try {
    const response = await fetch(`${mlServiceUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(requestId ? { 'X-Request-Id': requestId } : {})
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`ML service returned ${response.status}`);
    }

    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
};

const predictHealthRisk = async ({ heartRate, sleep, activity, requestId, logPrediction }) => {
  const payload = { heartRate, sleep, activity };

  try {
    const result = await performMlRequest({
      path: '/predict',
      payload,
      requestId
    });

    if (logPrediction) {
      logPrediction({
        type: 'health_risk',
        provider: 'ml-service',
        input: payload,
        output: result
      });
    }
    return result;
  } catch (error) {
    const fallback = buildFallbackPrediction(payload);
    if (logPrediction) {
      logPrediction({
        type: 'health_risk',
        provider: 'fallback',
        input: payload,
        error: error.name === 'AbortError' ? 'timeout' : error.message,
        output: fallback
      });
    }
    return fallback;
  }
};

const analyzeBloodValuesViaMl = async ({ values, referenceSource, requestId, logPrediction }) => {
  const payload = { ...values, referenceSource };

  try {
    const result = await performMlRequest({
      path: '/blood/analyze',
      payload,
      requestId
    });

    if (logPrediction) {
      logPrediction({
        type: 'blood_analysis',
        provider: 'ml-service',
        input: payload,
        output: result
      });
    }

    return result;
  } catch (error) {
    if (logPrediction) {
      logPrediction({
        type: 'blood_analysis',
        provider: 'ml-service',
        input: payload,
        error: error.name === 'AbortError' ? 'timeout' : error.message,
      });
    }

    return null;
  }
};

const summarizeDoctorReportViaMl = async ({ symptoms, healthData, patientName, requestId, logPrediction }) => {
  const payload = { symptoms, healthData, patientName };

  try {
    const result = await performMlRequest({
      path: '/report/summarize',
      payload,
      requestId
    });

    if (logPrediction) {
      logPrediction({
        type: 'report',
        provider: 'ml-service',
        input: payload,
        output: result
      });
    }

    return result;
  } catch (error) {
    if (logPrediction) {
      logPrediction({
        type: 'report',
        provider: 'ml-service',
        input: payload,
        error: error.name === 'AbortError' ? 'timeout' : error.message,
      });
    }

    return null;
  }
};

module.exports = {
  predictHealthRisk,
  analyzeBloodValuesViaMl,
  summarizeDoctorReportViaMl
};
