const mongoose = require('mongoose');

const doctorReportSchema = new mongoose.Schema({
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  symptoms: {
    type: [String],
    required: [true, 'Please add at least one symptom']
  },
  healthData: {
    heartRate: Number,
    bloodPressure: String,
    sleep: Number,
    activity: Number
  },
  notes: {
    type: String,
    trim: true,
    default: ''
  },
  report: {
    patientInfo: String,
    symptoms: String,
    observations: String,
    riskFlags: [String],
    recommendations: [String]
  },
  summary: String,
  systemState: {
    type: String,
    enum: ['Normal', 'Warning', 'Critical', 'Emergency'],
    default: 'Normal'
  },
  comments: [{
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    comment: {
      type: String,
      trim: true,
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  }]
}, {
  timestamps: true
});

module.exports = mongoose.model('DoctorReport', doctorReportSchema);
