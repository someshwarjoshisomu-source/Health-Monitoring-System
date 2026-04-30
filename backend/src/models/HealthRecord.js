const mongoose = require('mongoose');

const healthRecordSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  heartRate: {
    type: Number,
    required: [true, 'Please add heart rate'],
    min: [30, 'Heart rate cannot be less than 30 bpm (Safety Range Validation)'],
    max: [250, 'Heart rate cannot be more than 250 bpm (Safety Range Validation)']
  },
  sleep: {
    type: Number,
    required: [true, 'Please add sleep duration in hours'],
    min: [0, 'Sleep cannot be less than 0 hours'],
    max: [24, 'Sleep cannot be more than 24 hours']
  },
  activity: {
    type: Number, // Measured in minutes of active exercise or step equivalent
    required: [true, 'Please add activity level'],
    min: [0, 'Activity cannot be negative'],
    max: [1440, 'Activity cannot exceed 1440 minutes in a day']
  },
  symptoms: {
    type: String,
    trim: true,
    default: ''
  },
  entrySource: {
    type: String,
    enum: ['manual', 'preset', 'copied', 'defaulted'],
    default: 'manual'
  },
  entryMetadata: {
    presetKey: {
      type: String,
      default: ''
    },
    presetLabel: {
      type: String,
      default: ''
    },
    baselineFromDate: {
      type: String,
      default: ''
    }
  },
  logSlot: {
    type: String,
    enum: ['morning', 'evening'],
    required: true
  },
  localDate: {
    type: String,
    required: true
  },
  loggedAtLocal: {
    type: String,
    required: true
  },
  timezone: {
    type: String,
    required: true
  },
  clientSubmissionId: {
    type: String,
    default: null
  },
  riskLevel: {
    type: String,
    enum: ['Low', 'Medium', 'High', 'Unknown'],
    default: 'Unknown'
  },
  predictionSummary: {
    type: String,
    default: ''
  },
  riskFactors: {
    type: [String],
    default: []
  },
  protectiveFactors: {
    type: [String],
    default: []
  },
  recommendations: {
    type: [String],
    default: []
  },
  inputQuality: {
    status: {
      type: String,
      default: 'unknown'
    },
    notes: {
      type: [String],
      default: []
    }
  },
  confidence: {
    type: Number,
    default: null
  },
  predictionEngine: {
    type: String,
    default: 'fallback'
  },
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
  }
}, {
  timestamps: true
});

healthRecordSchema.index({ user: 1, localDate: 1, logSlot: 1 }, { unique: true });
healthRecordSchema.index({ user: 1, clientSubmissionId: 1 }, { unique: true, sparse: true });
healthRecordSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('HealthRecord', healthRecordSchema);
