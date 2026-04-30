const mongoose = require('mongoose');

const bloodReportSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  sourceType: {
    type: String,
    enum: ['manual', 'parsed'],
    default: 'manual'
  },
  reportLabel: {
    type: String,
    trim: true,
    default: ''
  },
  labName: {
    type: String,
    trim: true,
    default: ''
  },
  reportDate: {
    type: Date,
    default: Date.now
  },
  fastingStatus: {
    type: String,
    enum: ['fasting', 'non_fasting', 'unknown'],
    default: 'unknown'
  },
  notes: {
    type: String,
    trim: true,
    default: ''
  },
  ingestion: {
    fileName: {
      type: String,
      trim: true,
      default: ''
    },
    extractionConfidence: {
      type: Number,
      default: null
    },
    fieldConfidence: {
      type: Object,
      default: {}
    },
    correctedFields: {
      type: [String],
      default: []
    },
    parserWarnings: {
      type: [String],
      default: []
    }
  },
  values: {
    hemoglobin: { type: Number },
    wbc: { type: Number },
    rbc: { type: Number },
    platelets: { type: Number },
    bloodSugar: { type: Number },
    cholesterol: { type: Number },
    creatinine: { type: Number }
  },
  referenceSource: {
    type: String,
    enum: ['WHO', 'Custom'],
    default: 'WHO'
  },
  analysis: {
    abnormalities: [{
      parameter: String,
      value: Number,
      normalRange: String,
      status: String,     // "low" | "normal" | "high"
      severity: String    // "normal" | "mild" | "moderate" | "severe"
    }],
    multiFactorRisks: [String],
    overallRisk: {
      type: String,
      enum: ['Low', 'Medium', 'High']
    },
    severityLabel: {
      type: String,
      default: 'Normal'
    },
    summary: {
      type: String,
      default: ''
    },
    doctorSummary: {
      type: String,
      default: ''
    },
    keyFindings: {
      type: [String],
      default: []
    },
    recommendations: {
      type: [String],
      default: []
    },
    urgentActions: {
      type: [String],
      default: []
    },
    insights: [String],
    trust: {
      modelSource: {
        type: String,
        enum: ['ml', 'fallback'],
        default: 'fallback'
      },
      confidence: {
        type: Number,
        default: null
      },
      confidenceLabel: {
        type: String,
        default: 'Not available'
      },
      whyChanged: {
        topRiskFactors: {
          type: [String],
          default: []
        },
        topProtectiveFactors: {
          type: [String],
          default: []
        }
      },
      missingDataImpact: {
        level: {
          type: String,
          enum: ['none', 'warning'],
          default: 'none'
        },
        message: {
          type: String,
          default: 'No major data-quality gaps detected.'
        }
      }
    },
    trend: {
      direction: {
        type: String,
        enum: ['first_report', 'improved', 'stable', 'worsened'],
        default: 'first_report'
      },
      summary: {
        type: String,
        default: ''
      },
      changedParameters: {
        type: [String],
        default: []
      }
    }
  }
}, {
  timestamps: true
});

bloodReportSchema.index({ user: 1, reportDate: -1, createdAt: -1 });

module.exports = mongoose.model('BloodReport', bloodReportSchema);
