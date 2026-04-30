const PushSubscription = require('../models/PushSubscription');
const config = require('../config/env');
const { logAction } = require('../utils/logger');

let webPush = null;

try {
  webPush = require('web-push');
} catch (error) {
  webPush = null;
}

const pushConfig = config.services.push;

const isPushConfigured = () => Boolean(
  webPush &&
  pushConfig.publicKey &&
  pushConfig.privateKey &&
  pushConfig.subject
);

if (isPushConfigured()) {
  webPush.setVapidDetails(
    pushConfig.subject,
    pushConfig.publicKey,
    pushConfig.privateKey
  );
}

const normalizeExpiration = (expirationTime) => {
  if (!expirationTime) {
    return null;
  }

  const date = new Date(expirationTime);
  return Number.isNaN(date.getTime()) ? null : date;
};

const buildAlertNotificationPayload = (alert) => {
  const isMedicationAlert = alert.category === 'medication' || alert.type === 'Medication';
  const targetUrl = isMedicationAlert ? '/medications' : '/dashboard';
  const title = isMedicationAlert
    ? 'Medication Reminder'
    : alert.type === 'Missed Health Check'
      ? 'Missed Health Check'
      : alert.type === 'Health Check'
        ? 'Health Check Reminder'
        : alert.type;

  return {
    title,
    body: alert.message,
    tag: alert.dedupeKey || `alert:${alert._id}`,
    requireInteraction: alert.priority === 'HIGH',
    data: {
      alertId: alert._id.toString(),
      url: targetUrl,
      category: alert.category,
      priority: alert.priority,
      type: alert.type,
      metadata: alert.metadata || {}
    }
  };
};

const savePushSubscription = async ({ userId, subscription, userAgent = '' }) => {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    const error = new Error('Invalid push subscription payload');
    error.statusCode = 400;
    throw error;
  }

  return PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      $set: {
        user: userId,
        endpoint: subscription.endpoint,
        expirationTime: normalizeExpiration(subscription.expirationTime),
        keys: {
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth
        },
        userAgent,
        isActive: true,
        lastUsedAt: new Date(),
        lastError: '',
        lastErrorAt: null
      }
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true
    }
  );
};

const removePushSubscription = async ({ userId, endpoint }) => {
  if (!endpoint) {
    const error = new Error('Subscription endpoint is required');
    error.statusCode = 400;
    throw error;
  }

  await PushSubscription.updateOne(
    { user: userId, endpoint },
    {
      $set: {
        isActive: false,
        lastUsedAt: new Date()
      }
    }
  );
};

const getPublicPushKey = () => pushConfig.publicKey || '';

const sendNotificationToUser = async ({ userId, payload }) => {
  if (!isPushConfigured()) {
    return { delivered: 0, skipped: true, reason: 'push-not-configured' };
  }

  const subscriptions = await PushSubscription.find({
    user: userId,
    isActive: true
  }).lean();

  if (!subscriptions.length) {
    return { delivered: 0, skipped: true, reason: 'no-active-subscriptions' };
  }

  const now = new Date();
  let delivered = 0;

  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await webPush.sendNotification(
        {
          endpoint: subscription.endpoint,
          expirationTime: subscription.expirationTime ? new Date(subscription.expirationTime).getTime() : null,
          keys: subscription.keys
        },
        JSON.stringify(payload)
      );

      delivered += 1;
      await PushSubscription.updateOne(
        { _id: subscription._id },
        {
          $set: {
            lastUsedAt: now,
            lastNotifiedAt: now,
            lastError: '',
            lastErrorAt: null
          }
        }
      );
      logAction({
        requestId: 'system',
        userId: userId.toString(),
        action: 'push.delivered',
        method: 'SYSTEM',
        url: 'push.sendNotification',
        details: {
          endpoint: subscription.endpoint,
          tag: payload.tag || null
        }
      });
    } catch (error) {
      const deactivate = error.statusCode === 404 || error.statusCode === 410;
      await PushSubscription.updateOne(
        { _id: subscription._id },
        {
          $set: {
            isActive: deactivate ? false : subscription.isActive,
            lastUsedAt: now,
            lastError: error.message,
            lastErrorAt: now
          }
        }
      );
    }
  }));

  return { delivered, skipped: false };
};

const sendAlertPushNotification = async (alert) => sendNotificationToUser({
  userId: alert.user,
  payload: buildAlertNotificationPayload(alert)
});

module.exports = {
  isPushConfigured,
  getPublicPushKey,
  savePushSubscription,
  removePushSubscription,
  sendNotificationToUser,
  sendAlertPushNotification
};
