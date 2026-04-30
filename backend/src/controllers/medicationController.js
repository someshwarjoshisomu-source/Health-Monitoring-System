const Medication = require('../models/Medication');
const MedicationLog = require('../models/MedicationLog');
const { createAlertIfNotExists, resolveAlertsByDedupeKeys } = require('../services/alertService');
const { getLocalDateKey, getLocalTime, resolveTimeZone } = require('../utils/healthSchedule');

const buildUtcForLocalTime = ({ dateKey, time, timeZone }) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  let guess = new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const localDateKey = getLocalDateKey(guess, timeZone);
    const localTime = getLocalTime(guess, timeZone);
    const dayDelta = new Date(`${dateKey}T00:00:00Z`).getTime() - new Date(`${localDateKey}T00:00:00Z`).getTime();
    const minuteDelta = Math.round(dayDelta / (60 * 1000)) + (
      Number(time.split(':')[0]) * 60 + Number(time.split(':')[1])
    ) - (
      Number(localTime.split(':')[0]) * 60 + Number(localTime.split(':')[1])
    );

    if (minuteDelta === 0) break;
    guess = new Date(guess.getTime() + (minuteDelta * 60 * 1000));
  }

  return guess;
};

const calculateDaysRemaining = (medication) => {
  const dailyDoses = Math.max(1, medication.times?.length || 1);
  const remaining = medication.refill?.unitsRemaining || 0;
  return Math.floor(remaining / dailyDoses);
};

// @desc    Get all medications for user
// @route   GET /api/medications
// @access  Private (Patient)
const getMedications = async (req, res) => {
  try {
    const medications = await Medication.find({
      user: req.user.id,
      active: true
    }).sort({ createdAt: -1 });
    res.status(200).json(medications);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Add new medication
// @route   POST /api/medications
// @access  Private (Patient)
const addMedication = async (req, res) => {
  try {
    const { name, dosage, frequency, times, startDate, endDate, refill } = req.body;

    if (!name || !dosage || !times || times.length === 0) {
      return res.status(400).json({
        message: 'Please provide name, dosage, and at least one time'
      });
    }

    const medication = await Medication.create({
      user: req.user.id,
      name,
      dosage,
      frequency: frequency || 'daily',
      times,
      startDate: startDate || new Date(),
      endDate: endDate || null,
      refill: {
        totalUnits: Number(refill?.totalUnits) || 0,
        unitsRemaining: Number(refill?.unitsRemaining ?? refill?.totalUnits) || 0,
        lowStockThreshold: Number(refill?.lowStockThreshold) || 5,
        lastRefilledAt: refill?.lastRefilledAt || null
      }
    });

    if (req.logAction) {
      req.logAction('medication.created', {
        medicationId: medication._id.toString(),
        name: medication.name,
        frequency: medication.frequency,
        times: medication.times
      });
    }

    res.status(201).json(medication);
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map((val) => val.message);
      return res.status(400).json({ message: messages.join(', ') });
    }
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update medication
// @route   PUT /api/medications/:id
// @access  Private (Patient)
const updateMedication = async (req, res) => {
  try {
    const medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ message: 'Medication not found' });
    }
    if (medication.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const updated = await Medication.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (req.logAction) {
      req.logAction('medication.updated', {
        medicationId: updated._id.toString(),
        name: updated.name,
        frequency: updated.frequency,
        active: updated.active
      });
    }

    res.status(200).json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Deactivate medication
// @route   DELETE /api/medications/:id
// @access  Private (Patient)
const deleteMedication = async (req, res) => {
  try {
    const medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ message: 'Medication not found' });
    }
    if (medication.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    medication.active = false;
    await medication.save();

    if (req.logAction) {
      req.logAction('medication.deactivated', {
        medicationId: medication._id.toString(),
        name: medication.name
      });
    }

    res.status(200).json({ message: 'Medication deactivated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get today's medication schedule with log status
// @route   GET /api/medications/today
// @access  Private (Patient)
const getTodaySchedule = async (req, res) => {
  try {
    const timeZone = resolveTimeZone(req.user.timezone || 'UTC');
    const localDate = getLocalDateKey(new Date(), timeZone);
    const medications = await Medication.find({
      user: req.user.id,
      active: true
    });

    const dayStartUtc = buildUtcForLocalTime({
      dateKey: localDate,
      time: '00:00',
      timeZone
    });
    const nextDay = new Date(dayStartUtc);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);

    const logs = await MedicationLog.find({
      user: req.user.id,
      scheduledTime: { $gte: dayStartUtc, $lt: nextDay }
    });

    const schedule = [];
    for (const med of medications) {
      for (const time of med.times) {
        const scheduledTime = buildUtcForLocalTime({
          dateKey: localDate,
          time,
          timeZone
        });

        const log = logs.find(
          (l) =>
            l.medication.toString() === med._id.toString() &&
            l.scheduledTime.getTime() === scheduledTime.getTime()
        );

        schedule.push({
          medicationId: med._id,
          name: med.name,
          dosage: med.dosage,
          scheduledTime: time,
          status: log ? log.status : 'upcoming',
          logId: log ? log._id : null,
          takenWithFood: log?.takenWithFood ?? null,
          takenLate: Boolean(log?.takenLate),
          skipReason: log?.skipReason || '',
          snoozedUntil: log?.snoozedUntil || null,
          recoveryGuidance: log?.status === 'missed'
            ? 'Take the next scheduled dose on time. Do not double dose unless your clinician advised it.'
            : ''
        });
      }
    }

    // Sort by time
    schedule.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
    res.status(200).json(schedule);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Mark a dose as taken
// @route   POST /api/medications/:id/take
// @access  Private (Patient)
const takeDose = async (req, res) => {
  try {
    const medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ message: 'Medication not found' });
    }
    if (medication.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { scheduledTime, takenWithFood = null, takenLate = false } = req.body; // e.g. "08:00"
    const timeZone = resolveTimeZone(req.user.timezone || 'UTC');
    const localDate = getLocalDateKey(new Date(), timeZone);
    const scheduled = buildUtcForLocalTime({
      dateKey: localDate,
      time: scheduledTime,
      timeZone
    });

    // Find or create log
    let log = await MedicationLog.findOne({
      medication: req.params.id,
      user: req.user.id,
      scheduledTime: scheduled
    });

    if (log) {
      log.status = 'taken';
      log.takenAt = new Date();
      log.takenWithFood = takenWithFood;
      log.takenLate = Boolean(takenLate);
      log.snoozedUntil = null;
      log.skipReason = '';
      await log.save();
    } else {
      log = await MedicationLog.create({
        medication: req.params.id,
        user: req.user.id,
        scheduledTime: scheduled,
        status: 'taken',
        takenAt: new Date(),
        takenWithFood,
        takenLate: Boolean(takenLate)
      });
    }

    if (Number.isFinite(medication.refill?.unitsRemaining) && medication.refill.unitsRemaining > 0) {
      medication.refill.unitsRemaining -= 1;
      await medication.save();
    }

    const pendingLogsAtSameTime = await MedicationLog.countDocuments({
      user: req.user.id,
      scheduledTime: scheduled,
      status: 'pending'
    });

    const dedupeKeysToResolve = [`med-missed:${log._id}`];
    if (pendingLogsAtSameTime === 0) {
      dedupeKeysToResolve.push(`med-reminder:${req.user.id}:${scheduled.toISOString()}`);
    }

    await resolveAlertsByDedupeKeys(dedupeKeysToResolve);

    if (req.logAction) {
      req.logAction('medication.dose_taken', {
        medicationId: medication._id.toString(),
        medicationLogId: log._id.toString(),
        scheduledTime: scheduled.toISOString(),
        pendingLogsAtSameTime
      });
    }

    res.status(200).json(log);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Snooze a dose reminder
// @route   POST /api/medications/:id/snooze
// @access  Private (Patient)
const snoozeDose = async (req, res) => {
  try {
    const medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ message: 'Medication not found' });
    }
    if (medication.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { scheduledTime, snoozeMinutes = 5 } = req.body;
    if (![5, 10, 15].includes(Number(snoozeMinutes))) {
      return res.status(400).json({ message: 'Snooze minutes must be one of 5, 10, 15' });
    }

    const timeZone = resolveTimeZone(req.user.timezone || 'UTC');
    const localDate = getLocalDateKey(new Date(), timeZone);
    const scheduled = buildUtcForLocalTime({
      dateKey: localDate,
      time: scheduledTime,
      timeZone
    });

    let log = await MedicationLog.findOne({
      medication: req.params.id,
      user: req.user.id,
      scheduledTime: scheduled
    });

    const snoozedUntil = new Date(Date.now() + (Number(snoozeMinutes) * 60 * 1000));
    if (!log) {
      log = await MedicationLog.create({
        medication: req.params.id,
        user: req.user.id,
        scheduledTime: scheduled,
        status: 'pending',
        snoozedUntil
      });
    } else {
      log.snoozedUntil = snoozedUntil;
      await log.save();
    }

    await createAlertIfNotExists({
      user: req.user.id,
      type: 'Medication',
      priority: 'LOW',
      category: 'medication',
      dedupeKey: `med-snooze:${log._id}:${snoozedUntil.toISOString()}`,
      message: `${medication.name} snoozed for ${snoozeMinutes} minutes.`,
      metadata: {
        scheduledTime,
        medicationId: medication._id,
        reviewAfterMinutes: Number(snoozeMinutes)
      }
    });

    res.status(200).json({
      message: `Dose snoozed for ${snoozeMinutes} minutes`,
      log
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Skip a dose with reason
// @route   POST /api/medications/:id/skip
// @access  Private (Patient)
const skipDose = async (req, res) => {
  try {
    const medication = await Medication.findById(req.params.id);
    if (!medication) {
      return res.status(404).json({ message: 'Medication not found' });
    }
    if (medication.user.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { scheduledTime, reason = '' } = req.body;
    const timeZone = resolveTimeZone(req.user.timezone || 'UTC');
    const localDate = getLocalDateKey(new Date(), timeZone);
    const scheduled = buildUtcForLocalTime({
      dateKey: localDate,
      time: scheduledTime,
      timeZone
    });

    let log = await MedicationLog.findOne({
      medication: req.params.id,
      user: req.user.id,
      scheduledTime: scheduled
    });

    if (!log) {
      log = await MedicationLog.create({
        medication: req.params.id,
        user: req.user.id,
        scheduledTime: scheduled,
        status: 'skipped',
        skipReason: reason
      });
    } else {
      log.status = 'skipped';
      log.skipReason = reason;
      log.snoozedUntil = null;
      await log.save();
    }

    res.status(200).json(log);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get adherence score and stats
// @route   GET /api/medications/adherence
// @access  Private (Patient)
const getAdherence = async (req, res) => {
  try {
    const windows = [
      { key: 'daily', days: 1 },
      { key: 'weekly', days: 7 },
      { key: 'monthly', days: 30 }
    ];

    const now = new Date();
    const monthlyStart = new Date(now);
    monthlyStart.setDate(monthlyStart.getDate() - 30);

    const logs = await MedicationLog.find({
      user: req.user.id,
      scheduledTime: { $gte: monthlyStart }
    });

    const summarize = (days) => {
      const since = new Date(now);
      since.setDate(since.getDate() - days);
      const subset = logs.filter((item) => item.scheduledTime >= since);
      const taken = subset.filter((item) => item.status === 'taken').length;
      const missed = subset.filter((item) => item.status === 'missed' || item.status === 'skipped').length;
      const pending = subset.filter((item) => item.status === 'pending').length;
      const total = taken + missed;
      const adherenceScore = total > 0 ? Math.round((taken / total) * 1000) / 10 : 100;
      return { taken, missed, pending, total, adherenceScore };
    };

    const analytics = Object.fromEntries(windows.map((window) => [window.key, summarize(window.days)]));
    const activeMeds = await Medication.find({ user: req.user.id, active: true });
    const refillSummary = activeMeds.map((medication) => ({
      medicationId: medication._id,
      name: medication.name,
      unitsRemaining: medication.refill?.unitsRemaining || 0,
      daysRemaining: calculateDaysRemaining(medication),
      lowStockThreshold: medication.refill?.lowStockThreshold || 5,
      lowStock: (medication.refill?.unitsRemaining || 0) <= (medication.refill?.lowStockThreshold || 5)
    }));

    res.status(200).json({
      ...analytics.monthly,
      period: '30 days',
      analytics,
      refillSummary
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getMedications,
  addMedication,
  updateMedication,
  deleteMedication,
  getTodaySchedule,
  takeDose,
  snoozeDose,
  skipDose,
  getAdherence
};
