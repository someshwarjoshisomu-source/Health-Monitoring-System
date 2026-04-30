const User = require('../models/User');
const HealthRecord = require('../models/HealthRecord');
const Alert = require('../models/Alert');
const Medication = require('../models/Medication');
const FollowUpTask = require('../models/FollowUpTask');
const CaregiverConsentHistory = require('../models/CaregiverConsentHistory');
const CaregiverActivityLog = require('../models/CaregiverActivityLog');
const { createAlertIfNotExists } = require('../services/alertService');
const { parsePagination, getTimelineForUser } = require('../services/timelineService');

const ensureLinkedPatient = async (caregiverId, patientId) => {
  const caregiver = await User.findById(caregiverId).select('caredPatients');
  if (!caregiver?.caredPatients?.some((id) => id.toString() === patientId)) {
    return null;
  }
  return caregiver;
};

const logCaregiverActivity = async ({ caregiverId, patientId, action, details = {} }) => {
  if (!caregiverId || !patientId || !action) {
    return;
  }
  await CaregiverActivityLog.create({
    caregiver: caregiverId,
    patient: patientId,
    action,
    details
  });
};

const getLinkedPatients = async (req, res) => {
  try {
    const caregiver = await User.findById(req.user.id)
      .populate('caredPatients', 'name email timezone healthLogSchedule');

    res.status(200).json(caregiver?.caredPatients || []);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getPatientOverview = async (req, res) => {
  try {
    const linked = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!linked) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const [patient, latestHealth, activeAlerts, meds] = await Promise.all([
      User.findById(req.params.id).select('name email timezone healthLogSchedule'),
      HealthRecord.findOne({ user: req.params.id }).sort({ createdAt: -1 }).lean(),
      Alert.find({ user: req.params.id, status: 'Active' }).sort({ createdAt: -1 }).limit(10).lean(),
      Medication.find({ user: req.params.id, active: true })
        .sort({ createdAt: -1 })
        .select('name dosage times frequency refill')
        .lean()
    ]);

    await logCaregiverActivity({
      caregiverId: req.user.id,
      patientId: req.params.id,
      action: 'view_overview'
    });

    res.status(200).json({
      patient,
      latestHealth: latestHealth ? {
        heartRate: latestHealth.heartRate,
        sleep: latestHealth.sleep,
        activity: latestHealth.activity,
        riskLevel: latestHealth.riskLevel,
        localDate: latestHealth.localDate,
        logSlot: latestHealth.logSlot,
        loggedAt: latestHealth.createdAt
      } : null,
      alerts: activeAlerts,
      medications: meds
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getPatientAlerts = async (req, res) => {
  try {
    const linked = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!linked) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const alerts = await Alert.find({ user: req.params.id }).sort({ createdAt: -1 }).limit(50);
    await logCaregiverActivity({
      caregiverId: req.user.id,
      patientId: req.params.id,
      action: 'view_alerts',
      details: { count: alerts.length }
    });
    res.status(200).json(alerts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const emergencyAssist = async (req, res) => {
  try {
    const linked = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!linked) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const dedupeKey = `caregiver-assist:${req.user.id}:${req.params.id}:${new Date().toISOString().slice(0, 16)}`;
    const alert = await createAlertIfNotExists({
      user: req.params.id,
      type: 'SOS',
      priority: 'HIGH',
      category: 'sos',
      dedupeKey,
      message: `Emergency assist requested by caregiver (${req.user.name || 'Caregiver'}).`,
      metadata: {
        surfacedToDoctor: true,
        triggerReason: 'Caregiver observed urgent concern',
        nextStep: 'Contact patient immediately and follow emergency protocol.',
        escalationRule: 'If patient unreachable, call emergency services.',
        quickAction: {
          label: 'Open Alerts',
          actionType: 'navigate',
          targetUrl: '/alerts'
        }
      }
    });

    await logCaregiverActivity({
      caregiverId: req.user.id,
      patientId: req.params.id,
      action: 'emergency_assist_triggered',
      details: { alertId: alert._id.toString() }
    });
    res.status(201).json(alert);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getPatientTimeline = async (req, res) => {
  try {
    const linked = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!linked) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const { page, limit } = parsePagination(req.query);
    const timeline = await getTimelineForUser({
      userId: req.params.id,
      eventType: req.query.eventType,
      page,
      limit
    });

    await logCaregiverActivity({
      caregiverId: req.user.id,
      patientId: req.params.id,
      action: 'view_timeline',
      details: {
        page,
        limit,
        eventType: req.query.eventType || 'all'
      }
    });

    return res.status(200).json(timeline);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getPatientTasks = async (req, res) => {
  try {
    const linked = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!linked) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const tasks = await FollowUpTask.find({ patient: req.params.id })
      .sort({ dueDate: 1, createdAt: -1 })
      .populate('doctor', 'name email')
      .lean();

    await logCaregiverActivity({
      caregiverId: req.user.id,
      patientId: req.params.id,
      action: 'view_tasks',
      details: { count: tasks.length }
    });

    return res.status(200).json(tasks);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getPatientConsentHistory = async (req, res) => {
  try {
    const linked = await ensureLinkedPatient(req.user.id, req.params.id);
    if (!linked) {
      return res.status(403).json({ message: 'Patient not linked to you' });
    }

    const history = await CaregiverConsentHistory.find({
      patient: req.params.id,
      caregiver: req.user.id
    })
      .sort({ createdAt: -1 })
      .lean();

    await logCaregiverActivity({
      caregiverId: req.user.id,
      patientId: req.params.id,
      action: 'view_consent_history',
      details: { count: history.length }
    });

    return res.status(200).json(history);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCaregiverPreferences = async (req, res) => {
  try {
    const caregiver = await User.findById(req.user.id).select('caregiverPreferences role');
    if (!caregiver || caregiver.role !== 'caregiver') {
      return res.status(403).json({ message: 'Only caregivers can access this setting' });
    }
    return res.status(200).json(caregiver.caregiverPreferences || {});
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const updateCaregiverPreferences = async (req, res) => {
  try {
    const caregiver = await User.findById(req.user.id).select('caregiverPreferences role');
    if (!caregiver || caregiver.role !== 'caregiver') {
      return res.status(403).json({ message: 'Only caregivers can update this setting' });
    }

    const next = req.body || {};
    caregiver.caregiverPreferences = {
      notifyAlerts: next.notifyAlerts !== undefined ? Boolean(next.notifyAlerts) : caregiver.caregiverPreferences?.notifyAlerts ?? true,
      notifyMedications: next.notifyMedications !== undefined ? Boolean(next.notifyMedications) : caregiver.caregiverPreferences?.notifyMedications ?? true,
      notifyDailySummary: next.notifyDailySummary !== undefined ? Boolean(next.notifyDailySummary) : caregiver.caregiverPreferences?.notifyDailySummary ?? false
    };
    await caregiver.save();

    return res.status(200).json(caregiver.caregiverPreferences);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const getCaregiverActivityLog = async (req, res) => {
  try {
    const query = { caregiver: req.user.id };
    if (req.query.patientId) {
      const linked = await ensureLinkedPatient(req.user.id, req.query.patientId);
      if (!linked) {
        return res.status(403).json({ message: 'Patient not linked to you' });
      }
      query.patient = req.query.patientId;
    }

    const logs = await CaregiverActivityLog.find(query)
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('patient', 'name email')
      .lean();

    return res.status(200).json(logs);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getLinkedPatients,
  getPatientOverview,
  getPatientAlerts,
  emergencyAssist,
  getPatientTimeline,
  getPatientTasks,
  getPatientConsentHistory,
  getCaregiverPreferences,
  updateCaregiverPreferences,
  getCaregiverActivityLog
};
