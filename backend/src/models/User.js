const mongoose = require('mongoose');

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please add a valid email'
    ]
  },
  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: 6,
    select: false // Do not return password by default
  },
  role: {
    type: String,
    enum: ['patient', 'doctor', 'caregiver'],
    default: 'patient'
  },
  timezone: {
    type: String,
    trim: true,
    default: 'UTC'
  },
  healthLogSchedule: {
    morningTime: {
      type: String,
      default: '08:00',
      validate: {
        validator: (value) => timePattern.test(value),
        message: 'Morning log time must be in HH:mm format'
      }
    },
    eveningTime: {
      type: String,
      default: '21:00',
      validate: {
        validator: (value) => timePattern.test(value),
        message: 'Evening log time must be in HH:mm format'
      }
    },
    reminderLeadMinutes: {
      type: Number,
      min: 0,
      max: 60,
      default: 5
    }
  },
  // Relationship ownership
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null // Patient's linked doctor
  },
  patients: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User' // Doctor's linked patients
  }],
  caregivers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User' // Patient-linked caregivers
  }],
  caredPatients: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User' // Caregiver-linked patients
  }],
  caregiverPreferences: {
    notifyAlerts: {
      type: Boolean,
      default: true
    },
    notifyMedications: {
      type: Boolean,
      default: true
    },
    notifyDailySummary: {
      type: Boolean,
      default: false
    }
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('User', userSchema);
