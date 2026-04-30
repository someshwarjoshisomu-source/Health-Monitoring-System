const METRIC_PATTERNS = {
  hemoglobin: [/hemoglobin|hb/i],
  wbc: [/wbc|white\s*blood\s*cell/i],
  rbc: [/rbc|red\s*blood\s*cell/i],
  platelets: [/platelet/i],
  bloodSugar: [/blood\s*sugar|glucose|fbs|rbs/i],
  cholesterol: [/cholesterol|total\s*chol/i],
  creatinine: [/creatinine/i]
};

const numberFromLine = (line) => {
  const match = String(line).match(/(-?\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
};

const guessMetricFromLine = (line) => {
  for (const [metric, patterns] of Object.entries(METRIC_PATTERNS)) {
    if (patterns.some((pattern) => pattern.test(line))) {
      return metric;
    }
  }
  return null;
};

const decodeContent = ({ fileContentBase64, rawText }) => {
  if (rawText) {
    return String(rawText);
  }

  if (!fileContentBase64) {
    return '';
  }

  try {
    return Buffer.from(String(fileContentBase64), 'base64').toString('utf8');
  } catch (error) {
    return '';
  }
};

const parseLabReportContent = ({ fileName = '', fileContentBase64 = '', rawText = '' }) => {
  const decodedText = decodeContent({ fileContentBase64, rawText });
  const lines = decodedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const extractedValues = {};
  const fieldConfidence = {};

  lines.forEach((line) => {
    const metric = guessMetricFromLine(line);
    if (!metric || extractedValues[metric] !== undefined) {
      return;
    }

    const value = numberFromLine(line);
    if (value === null || Number.isNaN(value)) {
      return;
    }

    extractedValues[metric] = value;
    fieldConfidence[metric] = 0.9;
  });

  const extractedCount = Object.keys(extractedValues).length;
  const totalPossible = Object.keys(METRIC_PATTERNS).length;
  const confidence = Math.round((extractedCount / totalPossible) * 100) / 100;
  const missingFields = Object.keys(METRIC_PATTERNS).filter((field) => extractedValues[field] === undefined);

  return {
    sourceType: 'parsed',
    fileName,
    extractedTextPreview: decodedText.slice(0, 2000),
    values: extractedValues,
    confidence,
    fieldConfidence,
    missingFields,
    parserWarnings: extractedCount === 0
      ? ['No recognized lab values were extracted. Please correct values manually.']
      : []
  };
};

module.exports = {
  parseLabReportContent
};
