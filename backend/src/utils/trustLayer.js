const toConfidenceLabel = (confidence) => {
  if (confidence === null || confidence === undefined) return 'Not available';
  if (confidence >= 0.85) return 'High confidence';
  if (confidence >= 0.65) return 'Moderate confidence';
  return 'Low confidence';
};

const normalizeMissingDataImpact = (inputQuality, fallbackNotes = []) => {
  const notes = Array.isArray(inputQuality?.notes) ? inputQuality.notes : [];
  const combined = [...notes, ...fallbackNotes].filter(Boolean);
  const text = combined.join(' ').toLowerCase();

  if (text.includes('missing') || text.includes('incomplete')) {
    return {
      level: 'warning',
      message: 'Some data was missing/incomplete, so confidence may be reduced.'
    };
  }

  if (text.includes('fallback')) {
    return {
      level: 'warning',
      message: 'Model fallback was used, so result may be less precise.'
    };
  }

  return {
    level: 'none',
    message: 'No major data-quality gaps detected.'
  };
};

const buildHealthTrust = ({
  modelSource,
  confidence,
  riskFactors = [],
  protectiveFactors = [],
  inputQuality
}) => ({
  modelSource,
  confidence: confidence ?? null,
  confidenceLabel: toConfidenceLabel(confidence),
  whyChanged: {
    topRiskFactors: riskFactors.slice(0, 3),
    topProtectiveFactors: protectiveFactors.slice(0, 2)
  },
  missingDataImpact: normalizeMissingDataImpact(inputQuality, modelSource === 'fallback' ? ['fallback'] : [])
});

const buildBloodTrust = ({
  modelSource,
  confidence,
  abnormalities = [],
  multiFactorRisks = [],
  summary = '',
  inputQuality
}) => {
  const topRiskFactors = [];

  if (Array.isArray(multiFactorRisks)) {
    topRiskFactors.push(...multiFactorRisks.slice(0, 2));
  }

  if (Array.isArray(abnormalities)) {
    const abnormal = abnormalities
      .filter((item) => item.status && item.status !== 'normal')
      .slice(0, 2)
      .map((item) => `${item.parameter} is ${item.status} (${item.severity})`);
    topRiskFactors.push(...abnormal);
  }

  if (!topRiskFactors.length && summary) {
    topRiskFactors.push(summary);
  }

  return {
    modelSource,
    confidence: confidence ?? null,
    confidenceLabel: toConfidenceLabel(confidence),
    whyChanged: {
      topRiskFactors: topRiskFactors.slice(0, 3),
      topProtectiveFactors: []
    },
    missingDataImpact: normalizeMissingDataImpact(inputQuality, modelSource === 'fallback' ? ['fallback'] : [])
  };
};

module.exports = {
  buildHealthTrust,
  buildBloodTrust
};
