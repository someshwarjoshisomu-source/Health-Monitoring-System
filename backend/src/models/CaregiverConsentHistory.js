const mongoose = require('mongoose');

const caregiverConsentHistorySchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  caregiver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  action: {
    type: String,
    enum: ['linked', 'unlinked'],
    required: true
  },
  actorRole: {
    type: String,
    enum: ['patient', 'system'],
    default: 'patient'
  },
  metadata: {
    type: Object,
    default: {}
  }
}, {
  timestamps: true
});

caregiverConsentHistorySchema.index({ patient: 1, createdAt: -1 });
caregiverConsentHistorySchema.index({ caregiver: 1, createdAt: -1 });

module.exports = mongoose.model('CaregiverConsentHistory', caregiverConsentHistorySchema);
