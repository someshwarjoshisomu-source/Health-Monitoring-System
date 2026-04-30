const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    enum: ['High Risk', 'Missed Activity', 'SOS', 'Medication', 'Blood Report', 'Health Check', 'Missed Health Check'],
    required: true
  },
  priority: {
    type: String,
    enum: ['LOW', 'MEDIUM', 'HIGH'],
    default: 'MEDIUM'
  },
  message: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['Active', 'Resolved'],
    default: 'Active'
  },
  dedupeKey: {
    type: String,
    unique: true,
    sparse: true
  },
  category: {
    type: String,
    enum: ['health_log', 'medication', 'risk', 'blood_report', 'sos', 'system'],
    default: 'system'
  },
  metadata: {
    localDate: {
      type: String,
      default: null
    },
    logSlot: {
      type: String,
      enum: ['morning', 'evening', null],
      default: null
    },
    scheduledTime: {
      type: String,
      default: null
    },
    timezone: {
      type: String,
      default: null
    },
    medicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medication',
      default: null
    },
    surfacedToDoctor: {
      type: Boolean,
      default: false
    },
    triggerReason: {
      type: String,
      default: ''
    },
    nextStep: {
      type: String,
      default: ''
    },
    reviewAfterMinutes: {
      type: Number,
      default: 30
    },
    escalationRule: {
      type: String,
      default: ''
    },
    quickAction: {
      label: {
        type: String,
        default: ''
      },
      actionType: {
        type: String,
        enum: ['navigate', 'resolve', 'none', ''],
        default: ''
      },
      targetUrl: {
        type: String,
        default: ''
      }
    }
  },
  resolvedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

alertSchema.index({ user: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Alert', alertSchema);
