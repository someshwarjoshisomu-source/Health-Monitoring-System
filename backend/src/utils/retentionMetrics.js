const { getLocalDateKey } = require('./healthSchedule');

const percentageDelta = (current, previous) => {
  if (!previous || previous === 0) return null;
  return Math.round((((current - previous) / previous) * 100) * 10) / 10;
};

const average = (values) => {
  if (!values.length) return 0;
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round((total / values.length) * 10) / 10;
};

const buildInsightText = (metricLabel, delta, betterWhenHigher) => {
  if (delta === null) return `${metricLabel} trend will appear after one full prior week of data.`;
  if (delta === 0) return `${metricLabel} is stable versus last week.`;

  const improved = betterWhenHigher ? delta > 0 : delta < 0;
  const magnitude = Math.abs(delta);
  if (improved) return `${metricLabel} improved ${magnitude}% vs last week.`;
  return `${metricLabel} dropped ${magnitude}% vs last week.`;
};

const buildRetentionMetrics = ({ user, records, now = new Date() }) => {
  const timezone = user.timezone || 'UTC';
  const todayKey = getLocalDateKey(now, timezone);
  const grouped = new Map();

  records.forEach((record) => {
    if (!grouped.has(record.localDate)) {
      grouped.set(record.localDate, []);
    }
    grouped.get(record.localDate).push(record);
  });

  const sortedDatesDesc = [...grouped.keys()].sort((left, right) => right.localeCompare(left));

  let streakDays = 0;
  const startDate = new Date(`${todayKey}T00:00:00Z`);
  for (let offset = 0; offset < 90; offset += 1) {
    const cursor = new Date(startDate);
    cursor.setUTCDate(cursor.getUTCDate() - offset);
    const dateKey = cursor.toISOString().slice(0, 10);
    const dayRecords = grouped.get(dateKey) || [];
    const slots = new Set(dayRecords.map((record) => record.logSlot));
    const complete = slots.has('morning') && slots.has('evening');
    if (!complete) break;
    streakDays += 1;
  }

  const last7Keys = sortedDatesDesc.slice(0, 7);
  const previous7Keys = sortedDatesDesc.slice(7, 14);

  const getValues = (keys, field) => keys
    .flatMap((key) => grouped.get(key) || [])
    .map((record) => Number(record[field]))
    .filter((value) => Number.isFinite(value));

  const last7SleepAvg = average(getValues(last7Keys, 'sleep'));
  const prev7SleepAvg = average(getValues(previous7Keys, 'sleep'));
  const last7ActivityAvg = average(getValues(last7Keys, 'activity'));
  const prev7ActivityAvg = average(getValues(previous7Keys, 'activity'));
  const last7HeartRateAvg = average(getValues(last7Keys, 'heartRate'));
  const prev7HeartRateAvg = average(getValues(previous7Keys, 'heartRate'));

  const sleepDelta = percentageDelta(last7SleepAvg, prev7SleepAvg);
  const activityDelta = percentageDelta(last7ActivityAvg, prev7ActivityAvg);
  const heartRateDelta = percentageDelta(last7HeartRateAvg, prev7HeartRateAvg);

  const completedDays = last7Keys.filter((key) => {
    const slots = new Set((grouped.get(key) || []).map((record) => record.logSlot));
    return slots.has('morning') && slots.has('evening');
  }).length;

  const weeklySummary = {
    completedDays,
    totalDays: 7,
    completionRate: Math.round((completedDays / 7) * 1000) / 10
  };

  const progressInsights = {
    sleep: {
      currentAvg: last7SleepAvg,
      previousAvg: prev7SleepAvg,
      deltaPercent: sleepDelta,
      text: buildInsightText('Sleep', sleepDelta, true)
    },
    activity: {
      currentAvg: last7ActivityAvg,
      previousAvg: prev7ActivityAvg,
      deltaPercent: activityDelta,
      text: buildInsightText('Activity', activityDelta, true)
    },
    heartRate: {
      currentAvg: last7HeartRateAvg,
      previousAvg: prev7HeartRateAvg,
      deltaPercent: heartRateDelta,
      text: buildInsightText('Resting heart-rate', heartRateDelta, false)
    }
  };

  const reinforcementMessage = streakDays >= 7
    ? `Amazing consistency: ${streakDays}-day streak. Your habit is building real momentum.`
    : streakDays >= 3
      ? `Great work: ${streakDays}-day streak. Keep it going with tonight's check-in.`
      : 'Nice start. Complete both check-ins daily to unlock a stronger streak.';

  return {
    weeklySummary,
    streak: {
      consecutiveCompletedDays: streakDays
    },
    progressInsights,
    reinforcementMessage
  };
};

module.exports = { buildRetentionMetrics };
