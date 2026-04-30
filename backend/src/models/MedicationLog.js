const mongoose = require('mongoose');

const medicationLogSchema = new mongoose.Schema({
  medication: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medication',
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  scheduledTime: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'taken', 'missed', 'skipped'],
    default: 'pending'
  },
  takenAt: {
    type: Date,
    default: null
  },
  snoozedUntil: {
    type: Date,
    default: null
  },
  takenWithFood: {
    type: Boolean,
    default: null
  },
  takenLate: {
    type: Boolean,
    default: false
  },
  skipReason: {
    type: String,
    trim: true,
    default: ''
  }
}, {
  timestamps: true
});

// Compound index for efficient queries
medicationLogSchema.index({ user: 1, scheduledTime: -1 });
medicationLogSchema.index({ medication: 1, scheduledTime: -1 });

module.exports = mongoose.model('MedicationLog', medicationLogSchema);
