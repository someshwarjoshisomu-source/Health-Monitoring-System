const HealthRecord = require('../models/HealthRecord');
const {
  getCurrentHealthSlot,
  getTodayHealthStatus,
  getHealthAdherence,
  getSchedule,
  toMinutes
} = require('../utils/healthSchedule');
const { predictHealthRisk } = require('../services/mlService');
const { createAlertIfNotExists, resolveAlertsByDedupeKeys } = require('../services/alertService');
const { buildHealthTrust } = require('../utils/trustLayer');
const { buildRetentionMetrics } = require('../utils/retentionMetrics');

// @desc    Get user health data
// @route   GET /api/health
// @access  Private
const getHealthData = async (req, res) => {
  try {
    const healthData = await HealthRecord.find({ user: req.user.id }).sort({ createdAt: -1 });
    res.status(200).json(healthData);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get health dashboard summary
// @route   GET /api/health/summary
// @access  Private
const getHealthSummary = async (req, res) => {
  try {
    const [latestRecord, recentRecords, todayRecords] = await Promise.all([
      HealthRecord.findOne({ user: req.user.id }).sort({ createdAt: -1 }),
      HealthRecord.find({ user: req.user.id })
        .sort({ createdAt: -1 })
        .limit(60),
      HealthRecord.find({
        user: req.user.id,
        localDate: getCurrentHealthSlot(req.user).dateKey
      }).sort({ createdAt: -1 })
    ]);

    const todayStatus = getTodayHealthStatus(req.user, todayRecords);
    const adherence = getHealthAdherence(req.user, recentRecords);

    res.status(200).json({
      latestRecord,
      currentRisk: latestRecord?.riskLevel || 'Unknown',
      currentConfidence: latestRecord?.confidence ?? null,
      latestPrediction: latestRecord ? {
        summary: latestRecord.predictionSummary,
        riskFactors: latestRecord.riskFactors,
        protectiveFactors: latestRecord.protectiveFactors,
        recommendations: latestRecord.recommendations,
        inputQuality: latestRecord.inputQuality,
        predictionEngine: latestRecord.predictionEngine,
        trust: latestRecord.trust || buildHealthTrust({
          modelSource: latestRecord.predictionEngine?.includes('fallback') ? 'fallback' : 'ml',
          confidence: latestRecord.confidence,
          riskFactors: latestRecord.riskFactors,
          protectiveFactors: latestRecord.protectiveFactors,
          inputQuality: latestRecord.inputQuality
        })
      } : null,
      systemStatus: {
        mlDegraded: Boolean(
          latestRecord?.predictionEngine?.includes('fallback') ||
          latestRecord?.inputQuality?.status === 'fallback'
        ),
        message: latestRecord?.predictionEngine?.includes('fallback') || latestRecord?.inputQuality?.status === 'fallback'
          ? 'ML service is currently degraded. Fallback rules are active.'
          : 'ML service operating normally.'
      },
      todayStatus,
      adherence
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Add new health data
// @route   POST /api/health
// @access  Private
const addHealthData = async (req, res) => {
  try {
    const {
      heartRate,
      sleep,
      activity,
      symptoms,
      logSlot,
      entrySource,
      entryMetadata,
      clientSubmissionId
    } = req.body;

    if (heartRate === undefined || sleep === undefined || activity === undefined) {
      return res.status(400).json({ message: 'Please provide heartRate, sleep, and activity' });
    }

    if (clientSubmissionId) {
      const existingByClientId = await HealthRecord.findOne({
        user: req.user.id,
        clientSubmissionId
      });
      if (existingByClientId) {
        const todayRecordsByClientId = await HealthRecord.find({
          user: req.user.id,
          localDate: existingByClientId.localDate
        }).sort({ createdAt: -1 });
        return res.status(200).json({
          record: existingByClientId,
          prediction: {
            riskLevel: existingByClientId.riskLevel,
            confidence: existingByClientId.confidence,
            predictionEngine: existingByClientId.predictionEngine,
            summary: existingByClientId.predictionSummary,
            riskFactors: existingByClientId.riskFactors || [],
            protectiveFactors: existingByClientId.protectiveFactors || [],
            recommendations: existingByClientId.recommendations || [],
            inputQuality: existingByClientId.inputQuality || { status: 'unknown', notes: [] },
            trust: existingByClientId.trust || null
          },
          trust: existingByClientId.trust || null,
          todayStatus: getTodayHealthStatus(req.user, todayRecordsByClientId),
          idempotentReplay: true
        });
      }
    }

    const slotInfo = getCurrentHealthSlot(req.user);
    const schedule = getSchedule(req.user);
    const requestedSlot = logSlot === 'morning' || logSlot === 'evening'
      ? logSlot
      : slotInfo.slot;
    const slotTime = requestedSlot === 'morning' ? schedule.morningTime : schedule.eveningTime;
    const localMinutesNow = toMinutes(slotInfo.localTime);
    const slotMinutes = toMinutes(slotTime);

    if (requestedSlot !== slotInfo.slot && localMinutesNow < slotMinutes) {
      return res.status(400).json({
        message: `The ${requestedSlot} health check-in can only be submitted at or after ${slotTime} (${slotInfo.timeZone}).`
      });
    }

    const selectedSlotInfo = {
      ...slotInfo,
      slot: requestedSlot
    };

    const existingRecord = await HealthRecord.findOne({
      user: req.user.id,
      localDate: selectedSlotInfo.dateKey,
      logSlot: selectedSlotInfo.slot
    });

    if (existingRecord) {
      return res.status(409).json({
        message: `You have already submitted your ${selectedSlotInfo.slot} health log for ${selectedSlotInfo.dateKey}.`
      });
    }

    const prediction = await predictHealthRisk({
      heartRate,
      sleep,
      activity,
      requestId: req.requestId,
      logPrediction: req.logPrediction
    });

    const riskLevel = prediction.riskLevel || 'Unknown';
    const confidence = prediction.confidence ?? null;
    const predictionEngine = prediction.engine || 'unknown';
    const trust = buildHealthTrust({
      modelSource: predictionEngine.includes('fallback') ? 'fallback' : 'ml',
      confidence,
      riskFactors: prediction.riskFactors || [],
      protectiveFactors: prediction.protectiveFactors || [],
      inputQuality: prediction.inputQuality || { status: 'unknown', notes: [] }
    });

    const allowedSources = ['manual', 'preset', 'copied', 'defaulted'];
    const normalizedSource = allowedSources.includes(entrySource) ? entrySource : 'manual';
    const normalizedMetadata = {
      presetKey: typeof entryMetadata?.presetKey === 'string' ? entryMetadata.presetKey : '',
      presetLabel: typeof entryMetadata?.presetLabel === 'string' ? entryMetadata.presetLabel : '',
      baselineFromDate: typeof entryMetadata?.baselineFromDate === 'string' ? entryMetadata.baselineFromDate : ''
    };

    const healthRecord = await HealthRecord.create({
      user: req.user.id,
      heartRate,
      sleep,
      activity,
      symptoms,
      entrySource: normalizedSource,
      entryMetadata: normalizedMetadata,
      logSlot: selectedSlotInfo.slot,
      localDate: selectedSlotInfo.dateKey,
      loggedAtLocal: selectedSlotInfo.localTime,
      timezone: selectedSlotInfo.timeZone,
      clientSubmissionId: clientSubmissionId || null,
      riskLevel,
      predictionSummary: prediction.summary || '',
      riskFactors: prediction.riskFactors || [],
      protectiveFactors: prediction.protectiveFactors || [],
      recommendations: prediction.recommendations || [],
      inputQuality: prediction.inputQuality || { status: 'unknown', notes: [] },
      confidence,
      predictionEngine,
      trust
    });

    await resolveAlertsByDedupeKeys([
      `health-reminder:${req.user.id}:${selectedSlotInfo.dateKey}:${selectedSlotInfo.slot}`,
      `health-missed:${req.user.id}:${selectedSlotInfo.dateKey}:${selectedSlotInfo.slot}`
    ]);

    if (riskLevel === 'High') {
      await createAlertIfNotExists({
        user: req.user.id,
        type: 'High Risk',
        priority: 'HIGH',
        message: `High risk detected during the ${selectedSlotInfo.slot} health check-in on ${selectedSlotInfo.dateKey}. Please review.`,
        dedupeKey: `health-risk:${req.user.id}:${selectedSlotInfo.dateKey}:${selectedSlotInfo.slot}`,
        category: 'risk',
        metadata: {
          localDate: selectedSlotInfo.dateKey,
          logSlot: selectedSlotInfo.slot,
          scheduledTime: selectedSlotInfo.schedule[selectedSlotInfo.slot === 'morning' ? 'morningTime' : 'eveningTime'],
          timezone: selectedSlotInfo.timeZone,
          surfacedToDoctor: Boolean(req.user.doctorId)
        }
      });
    }

    const todayRecords = await HealthRecord.find({
      user: req.user.id,
      localDate: selectedSlotInfo.dateKey
    }).sort({ createdAt: -1 });

    const todayStatus = getTodayHealthStatus(req.user, todayRecords);

    if (req.logAction) {
      req.logAction('health_record.created', {
        recordId: healthRecord._id.toString(),
        logSlot: selectedSlotInfo.slot,
        localDate: selectedSlotInfo.dateKey,
        riskLevel,
        entrySource: normalizedSource
      });
    }

    res.status(201).json({
      record: healthRecord,
      prediction: {
        riskLevel,
        confidence,
        predictionEngine,
        summary: prediction.summary || '',
        riskFactors: prediction.riskFactors || [],
        protectiveFactors: prediction.protectiveFactors || [],
        recommendations: prediction.recommendations || [],
        inputQuality: prediction.inputQuality || { status: 'unknown', notes: [] },
        trust
      },
      trust,
      todayStatus
    });
  } catch (error) {
    // Check for mongoose validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(val => val.message);
      return res.status(400).json({ message: messages.join(', ') });
    }
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This health log slot has already been submitted.' });
    }
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get retention metrics for dashboard habits
// @route   GET /api/health/retention
// @access  Private
const getRetentionMetrics = async (req, res) => {
  try {
    const records = await HealthRecord.find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .limit(200);

    const retention = buildRetentionMetrics({
      user: req.user,
      records
    });

    res.status(200).json(retention);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getHealthData,
  getHealthSummary,
  getRetentionMetrics,
  addHealthData,
};
