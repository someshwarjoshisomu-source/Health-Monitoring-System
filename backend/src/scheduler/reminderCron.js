const cron = require('node-cron');
const Medication = require('../models/Medication');
const MedicationLog = require('../models/MedicationLog');
const User = require('../models/User');
const HealthRecord = require('../models/HealthRecord');
const { createAlertIfNotExists, resolveAlertsByDedupeKeys } = require('../services/alertService');
const { getLocalDateKey, getLocalTime, getSchedule, toMinutes } = require('../utils/healthSchedule');
const { logSystem, logError } = require('../utils/logger');

const pad = (value) => String(value).padStart(2, '0');

const getLocalMinutes = (date, timeZone) => {
  const [hours, minutes] = getLocalTime(date, timeZone).split(':').map(Number);
  return (hours * 60) + minutes;
};

const getDateKeyDayNumber = (dateKey) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / (24 * 60 * 60 * 1000));
};

const getUtcDateForLocalDateTime = ({ dateKey, time, timeZone }) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  let guess = new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const localDateKey = getLocalDateKey(guess, timeZone);
    const localTime = getLocalTime(guess, timeZone);
    const dayDelta = getDateKeyDayNumber(dateKey) - getDateKeyDayNumber(localDateKey);
    const minuteDelta = (dayDelta * 1440) + (toMinutes(time) - toMinutes(localTime));

    if (minuteDelta === 0) {
      break;
    }

    guess = new Date(guess.getTime() + (minuteDelta * 60 * 1000));
  }

  return guess;
};

const createMedicationLogsAndAlerts = async (now) => {
  const medications = await Medication.find({
    active: true,
    startDate: { $lte: now },
    $or: [
      { endDate: null },
      { endDate: { $gte: now } }
    ]
  }).populate('user', 'timezone');

  const remindersByUser = new Map();

  for (const med of medications) {
    const timeZone = med.user?.timezone || 'UTC';
    const localDate = getLocalDateKey(now, timeZone);
    const localCurrentTime = getLocalTime(now, timeZone);

    for (const medTime of med.times || []) {
      if (medTime !== localCurrentTime) {
        continue;
      }

      const scheduled = getUtcDateForLocalDateTime({
        dateKey: localDate,
        time: medTime,
        timeZone
      });

      const existing = await MedicationLog.findOne({
        medication: med._id,
        scheduledTime: scheduled
      });

      if (!existing) {
        await MedicationLog.create({
          medication: med._id,
          user: med.user._id || med.user,
          scheduledTime: scheduled,
          status: 'pending'
        });
      }

      const reminderKey = `${med.user._id || med.user}:${scheduled.toISOString()}`;
      if (!remindersByUser.has(reminderKey)) {
        remindersByUser.set(reminderKey, {
          user: med.user._id || med.user,
          scheduled,
          scheduledTime: medTime,
          timezone: timeZone,
          medications: []
        });
      }

      remindersByUser.get(reminderKey).medications.push({
        id: med._id,
        name: med.name,
        dosage: med.dosage
      });
    }
  }

  for (const reminder of remindersByUser.values()) {
    const medicationSummary = reminder.medications
      .map((medication) => `${medication.name} ${medication.dosage}`)
      .join(', ');

    await createAlertIfNotExists({
      user: reminder.user,
      type: 'Medication',
      priority: reminder.medications.length > 1 ? 'MEDIUM' : 'LOW',
      message: `Medication reminder: take ${medicationSummary} at ${reminder.scheduledTime}.`,
      dedupeKey: `med-reminder:${reminder.user}:${reminder.scheduled.toISOString()}`,
      category: 'medication',
      metadata: {
        scheduledTime: reminder.scheduledTime,
        timezone: reminder.timezone,
        medicationId: reminder.medications[0]?.id || null
      }
    });
  }
};

const markMissedMedicationLogs = async (now) => {
  const oneHourAgo = new Date(now.getTime() - (60 * 60 * 1000));
  const overdue = await MedicationLog.find({
    status: 'pending',
    $or: [
      { snoozedUntil: null },
      { snoozedUntil: { $lt: now } }
    ],
    scheduledTime: { $lt: oneHourAgo }
  }).populate('medication', 'name dosage');

  for (const log of overdue) {
    log.status = 'missed';
    await log.save();

    const scheduledTime = `${pad(log.scheduledTime.getHours())}:${pad(log.scheduledTime.getMinutes())}`;
    await createAlertIfNotExists({
      user: log.user,
      type: 'Medication',
      priority: 'MEDIUM',
      message: `Missed medication dose: ${log.medication?.name || 'Medication'} ${log.medication?.dosage || ''} scheduled at ${scheduledTime}.`,
      dedupeKey: `med-missed:${log._id}`,
      category: 'medication',
      metadata: {
        scheduledTime,
        medicationId: log.medication?._id || null,
        nextStep: 'Take the next scheduled dose on time. Do not double-dose unless a clinician advised it.',
        escalationRule: 'If you miss 2+ doses this week, contact your doctor to review adherence barriers.'
      }
    });

    await resolveAlertsByDedupeKeys([
      `med-reminder:${log.user}:${log.scheduledTime.toISOString()}`
    ]);
  }
};

const processRefillAlerts = async () => {
  let medications = await Medication.find({ active: true });
  if (medications && typeof medications.populate === 'function') {
    medications = await medications.populate();
  }
  if (!Array.isArray(medications)) {
    medications = [];
  }

  for (const medication of medications) {
    const remaining = medication.refill?.unitsRemaining || 0;
    const threshold = medication.refill?.lowStockThreshold || 5;

    if (remaining > 0 && remaining <= threshold) {
      await createAlertIfNotExists({
        user: medication.user,
        type: 'Medication',
        priority: 'MEDIUM',
        category: 'medication',
        dedupeKey: `med-refill:${medication._id}:${remaining}`,
        message: `Refill reminder: ${medication.name} is low (${remaining} unit${remaining === 1 ? '' : 's'} remaining).`,
        metadata: {
          medicationId: medication._id,
          nextStep: 'Arrange refill now to avoid missed doses.',
          reviewAfterMinutes: 720,
          escalationRule: 'If stock reaches 0, notify your doctor or pharmacy immediately.'
        }
      });
    }
  }
};

const processHealthLogReminders = async (now) => {
  const patients = await User.find({ role: 'patient' }).select('timezone healthLogSchedule doctorId');

  for (const patient of patients) {
    const timeZone = patient.timezone || 'UTC';
    const schedule = getSchedule(patient);
    const localMinutes = getLocalMinutes(now, timeZone);
    const localDate = getLocalDateKey(now, timeZone);

    for (const slotName of ['morning', 'evening']) {
      const scheduledTime = slotName === 'morning' ? schedule.morningTime : schedule.eveningTime;
      const scheduledMinutes = toMinutes(scheduledTime);
      const reminderMinutes = scheduledMinutes - schedule.reminderLeadMinutes;
      const reminderMatches = localMinutes === reminderMinutes;
      const missThresholdMatches = localMinutes === (scheduledMinutes + 120);

      if (reminderMatches) {
        const existingRecord = await HealthRecord.findOne({
          user: patient._id,
          localDate,
          logSlot: slotName
        });

        if (!existingRecord) {
          await createAlertIfNotExists({
            user: patient._id,
            type: 'Health Check',
            priority: 'LOW',
            message: `Upcoming ${slotName} health check-in at ${scheduledTime}. Please log heart rate, sleep, and activity.`,
            dedupeKey: `health-reminder:${patient._id}:${localDate}:${slotName}`,
            category: 'health_log',
            metadata: {
              localDate,
              logSlot: slotName,
              scheduledTime,
              timezone: timeZone,
              surfacedToDoctor: false
            }
          });
        }
      }

      if (missThresholdMatches) {
        const existingRecord = await HealthRecord.findOne({
          user: patient._id,
          localDate,
          logSlot: slotName
        });

        if (!existingRecord) {
          await createAlertIfNotExists({
            user: patient._id,
            type: 'Missed Health Check',
            priority: patient.doctorId ? 'HIGH' : 'MEDIUM',
            message: `Missed ${slotName} health check-in scheduled for ${scheduledTime}. Please submit the next check-in and review any barriers to logging.`,
            dedupeKey: `health-missed:${patient._id}:${localDate}:${slotName}`,
            category: 'health_log',
            metadata: {
              localDate,
              logSlot: slotName,
              scheduledTime,
              timezone: timeZone,
              surfacedToDoctor: Boolean(patient.doctorId)
            }
          });

          await resolveAlertsByDedupeKeys([
            `health-reminder:${patient._id}:${localDate}:${slotName}`
          ]);
        }
      }
    }
  }
};

const runReminderCycle = async () => {
  const now = new Date();
  await createMedicationLogsAndAlerts(now);
  await markMissedMedicationLogs(now);
  await processRefillAlerts(now);
  await processHealthLogReminders(now);
  logSystem({
    event: 'reminder_cycle_completed',
    executedAt: now.toISOString()
  });
};

const startReminderScheduler = () => {
  cron.schedule('* * * * *', async () => {
    try {
      await runReminderCycle();
    } catch (error) {
      logError({
        requestId: 'system',
        userId: 'system',
        method: 'CRON',
        url: 'scheduler.runReminderCycle',
        statusCode: 500,
        message: error.message,
        stack: error.stack
      });
    }
  });

  logSystem({
    event: 'scheduler_started',
    schedule: '* * * * *',
    name: 'medication_health_reminder'
  });
};

module.exports = {
  startReminderScheduler,
  runReminderCycle,
  getUtcDateForLocalDateTime
};
