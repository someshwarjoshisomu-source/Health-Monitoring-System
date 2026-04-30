const PushSubscription = require('../models/PushSubscription');
const {
  getPublicPushKey,
  isPushConfigured,
  savePushSubscription,
  removePushSubscription
} = require('../services/pushService');

const getNotificationStatus = async (req, res) => {
  try {
    const activeSubscriptions = await PushSubscription.countDocuments({
      user: req.user.id,
      isActive: true
    });

    res.status(200).json({
      supported: isPushConfigured(),
      vapidPublicKey: getPublicPushKey(),
      activeSubscriptions
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const subscribeToPush = async (req, res) => {
  try {
    const { subscription } = req.body;

    const record = await savePushSubscription({
      userId: req.user.id,
      subscription,
      userAgent: req.headers['user-agent'] || ''
    });

    res.status(201).json({
      message: 'Push subscription saved',
      subscriptionId: record._id
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

const unsubscribeFromPush = async (req, res) => {
  try {
    const { endpoint } = req.body;
    await removePushSubscription({ userId: req.user.id, endpoint });
    res.status(200).json({ message: 'Push subscription removed' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

module.exports = {
  getNotificationStatus,
  subscribeToPush,
  unsubscribeFromPush
};
