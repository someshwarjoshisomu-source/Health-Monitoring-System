const mongoose = require('mongoose');

const medicationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Please add medication name'],
    trim: true
  },
  dosage: {
    type: String,
    required: [true, 'Please add dosage'],
    trim: true
  },
  frequency: {
    type: String,
    enum: ['daily', 'twice_daily', 'thrice_daily', 'weekly'],
    default: 'daily'
  },
  times: {
    type: [String], // ["08:00", "20:00"]
    required: [true, 'Please add at least one time'],
    validate: {
      validator: (v) => v.length > 0,
      message: 'At least one time must be specified'
    }
  },
  startDate: {
    type: Date,
    default: Date.now
  },
  endDate: {
    type: Date,
    default: null
  },
  active: {
    type: Boolean,
    default: true
  },
  refill: {
    totalUnits: {
      type: Number,
      min: 0,
      default: 0
    },
    unitsRemaining: {
      type: Number,
      min: 0,
      default: 0
    },
    lowStockThreshold: {
      type: Number,
      min: 0,
      default: 5
    },
    lastRefilledAt: {
      type: Date,
      default: null
    }
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Medication', medicationSchema);
