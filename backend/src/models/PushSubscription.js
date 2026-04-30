const mongoose = require('mongoose');

const pushSubscriptionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  endpoint: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  expirationTime: {
    type: Date,
    default: null
  },
  keys: {
    p256dh: {
      type: String,
      required: true
    },
    auth: {
      type: String,
      required: true
    }
  },
  userAgent: {
    type: String,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastUsedAt: {
    type: Date,
    default: null
  },
  lastNotifiedAt: {
    type: Date,
    default: null
  },
  lastError: {
    type: String,
    default: ''
  },
  lastErrorAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

pushSubscriptionSchema.index({ user: 1, isActive: 1, updatedAt: -1 });

module.exports = mongoose.model('PushSubscription', pushSubscriptionSchema);
