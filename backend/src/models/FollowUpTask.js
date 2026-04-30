const mongoose = require('mongoose');

const followUpTaskSchema = new mongoose.Schema({
  report: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'DoctorReport',
    required: true
  },
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    trim: true,
    required: true
  },
  description: {
    type: String,
    trim: true,
    default: ''
  },
  dueDate: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['open', 'completed'],
    default: 'open'
  },
  completedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

followUpTaskSchema.index({ patient: 1, status: 1, dueDate: 1 });

module.exports = mongoose.model('FollowUpTask', followUpTaskSchema);
