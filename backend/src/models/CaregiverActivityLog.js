const mongoose = require('mongoose');

const caregiverActivityLogSchema = new mongoose.Schema({
  caregiver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  action: {
    type: String,
    required: true
  },
  details: {
    type: Object,
    default: {}
  }
}, {
  timestamps: true
});

caregiverActivityLogSchema.index({ caregiver: 1, createdAt: -1 });
caregiverActivityLogSchema.index({ caregiver: 1, patient: 1, createdAt: -1 });

module.exports = mongoose.model('CaregiverActivityLog', caregiverActivityLogSchema);
