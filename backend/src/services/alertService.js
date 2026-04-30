const Alert = require('../models/Alert');
const User = require('../models/User');
const { sendAlertPushNotification } = require('./pushService');
const { buildActionableMetadata } = require('./alertTemplates');
const { logAction, logError } = require('../utils/logger');
const { publishToUser } = require('./realtimeHub');

const shouldEscalateToDoctor = ({ type, category, priority }) => (
  type === 'SOS' ||
  type === 'High Risk' ||
  type === 'Missed Health Check' ||
  (type === 'Blood Report' && priority === 'HIGH') ||
  (category === 'risk' && priority === 'HIGH')
);

const fetchPatientForFanout = async (userId) => {
  const query = User.findById(userId);
  if (query && typeof query.select === 'function') {
    return query.select('role doctorId caregivers');
  }
  return query;
};

const shouldNotifyCaregiver = ({ caregiver, category }) => {
  const preferences = caregiver?.caregiverPreferences || {};
  if (category === 'medication') {
    return preferences.notifyMedications !== false;
  }
  return preferences.notifyAlerts !== false;
};

const fanoutCareTeamAlerts = async ({
  baseAlert,
  type,
  priority,
  message,
  dedupeKey,
  category,
  metadata
}) => {
  const patient = await fetchPatientForFanout(baseAlert.user);
  if (!patient || patient.role !== 'patient') {
    return;
  }

  const baseMetadata = {
    ...metadata,
    sourceAlertId: baseAlert._id.toString(),
    sourceUserId: baseAlert.user.toString(),
    sourceUserRole: 'patient',
    fanoutOrigin: true,
    disableCareTeamFanout: true
  };

  if (patient.doctorId && shouldEscalateToDoctor({ type, category, priority })) {
    await createAlertIfNotExists({
      user: patient.doctorId,
      type,
      priority,
      message,
      dedupeKey: dedupeKey ? `${dedupeKey}:doctor:${patient.doctorId}` : undefined,
      category,
      metadata: {
        ...baseMetadata,
        recipientRole: 'doctor',
        patientId: patient._id.toString()
      }
    });
  }

  if (Array.isArray(patient.caregivers) && patient.caregivers.length) {
    const caregiverQuery = User.find({
      _id: { $in: patient.caregivers },
      role: 'caregiver'
    });
    const caregivers = caregiverQuery && typeof caregiverQuery.select === 'function'
      ? await caregiverQuery.select('caregiverPreferences')
      : await caregiverQuery;

    for (const caregiver of caregivers) {
      if (!shouldNotifyCaregiver({ caregiver, category })) {
        continue;
      }

      await createAlertIfNotExists({
        user: caregiver._id,
        type,
        priority,
        message,
        dedupeKey: dedupeKey ? `${dedupeKey}:caregiver:${caregiver._id}` : undefined,
        category,
        metadata: {
          ...baseMetadata,
          recipientRole: 'caregiver',
          patientId: patient._id.toString()
        }
      });
    }
  }
};

const createAlertIfNotExists = async ({
  user,
  type,
  priority = 'MEDIUM',
  message,
  dedupeKey,
  category = 'system',
  metadata = {}
}) => {
  if (dedupeKey) {
    const existing = await Alert.findOne({ dedupeKey });
    if (existing) {
      return existing;
    }
  }

  try {
    const actionableMetadata = buildActionableMetadata({ type, category, metadata });

    const alert = await Alert.create({
      user,
      type,
      priority,
      message,
      dedupeKey,
      category,
      metadata: actionableMetadata
    });

    logAction({
      requestId: 'system',
      userId: user.toString(),
      action: 'alert.created',
      method: 'SYSTEM',
      url: 'alerts.create',
      details: {
        alertId: alert._id.toString(),
        type,
        priority,
        dedupeKey: dedupeKey || null,
        category
      }
    });

    sendAlertPushNotification(alert).catch((error) => {
      logError({
        requestId: 'system',
        userId: user.toString(),
        method: 'SYSTEM',
        url: 'push.sendAlertNotification',
        statusCode: 500,
        message: error.message,
        stack: error.stack
      });
    });

    publishToUser({
      userId: user.toString(),
      event: 'alert.created',
      payload: {
        alertId: alert._id.toString(),
        type: alert.type,
        priority: alert.priority,
        message: alert.message,
        createdAt: alert.createdAt
      }
    });

    if (!metadata?.disableCareTeamFanout) {
      await fanoutCareTeamAlerts({
        baseAlert: alert,
        type,
        priority,
        message,
        dedupeKey,
        category,
        metadata: actionableMetadata
      });
    }

    return alert;
  } catch (error) {
    if (error.code === 11000 && dedupeKey) {
      return Alert.findOne({ dedupeKey });
    }
    throw error;
  }
};

const resolveAlertsByDedupeKeys = async (dedupeKeys = []) => {
  if (!dedupeKeys.length) {
    return;
  }

  await Alert.updateMany(
    {
      dedupeKey: { $in: dedupeKeys },
      status: 'Active'
    },
    {
      $set: {
        status: 'Resolved',
        resolvedAt: new Date()
      }
    }
  );

  logAction({
    requestId: 'system',
    userId: 'system',
    action: 'alert.resolved_by_dedupe',
    method: 'SYSTEM',
    url: 'alerts.resolveByDedupe',
    details: {
      dedupeKeys
    }
  });
};

module.exports = {
  createAlertIfNotExists,
  resolveAlertsByDedupeKeys
};
