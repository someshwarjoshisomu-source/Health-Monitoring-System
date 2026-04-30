const SLOT_ORDER = ['morning', 'evening'];
const DEFAULT_TIMEZONE = 'UTC';

const TIMEZONE_ALIASES = {
  Kolkata: 'Asia/Kolkata',
  Calcutta: 'Asia/Kolkata',
  IST: 'Asia/Kolkata'
};

const toMinutes = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const resolveTimeZone = (timeZone) => {
  const rawTimeZone = typeof timeZone === 'string' ? timeZone.trim() : '';
  const candidate = TIMEZONE_ALIASES[rawTimeZone] || rawTimeZone || DEFAULT_TIMEZONE;

  try {
    Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
};

const getTimeFormatter = (timeZone, options) => new Intl.DateTimeFormat('en-CA', {
  timeZone: resolveTimeZone(timeZone),
  hour12: false,
  ...options
});

const getLocalDateKey = (date, timeZone) => {
  const parts = getTimeFormatter(timeZone, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}`;
};

const getLocalTime = (date, timeZone) => {
  const parts = getTimeFormatter(timeZone, {
    hour: '2-digit',
    minute: '2-digit'
  }).formatToParts(date);

  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${lookup.hour}:${lookup.minute}`;
};

const getLocalMinutes = (date, timeZone) => {
  return toMinutes(getLocalTime(date, timeZone));
};

const getSchedule = (user) => {
  return {
    morningTime: user.healthLogSchedule?.morningTime || '08:00',
    eveningTime: user.healthLogSchedule?.eveningTime || '21:00',
    reminderLeadMinutes: user.healthLogSchedule?.reminderLeadMinutes ?? 5
  };
};

const getCurrentHealthSlot = (user, now = new Date()) => {
  const timeZone = resolveTimeZone(user.timezone || DEFAULT_TIMEZONE);
  const schedule = getSchedule(user);
  const localMinutes = getLocalMinutes(now, timeZone);
  const eveningMinutes = toMinutes(schedule.eveningTime);
  const slot = localMinutes < eveningMinutes ? 'morning' : 'evening';

  return {
    slot,
    dateKey: getLocalDateKey(now, timeZone),
    localTime: getLocalTime(now, timeZone),
    timeZone,
    schedule
  };
};

const getTodayHealthStatus = (user, records = [], now = new Date()) => {
  const { dateKey, slot: currentSlot, timeZone, schedule } = getCurrentHealthSlot(user, now);
  const recordsBySlot = Object.fromEntries(records.map((record) => [record.logSlot, record]));

  return {
    date: dateKey,
    timeZone,
    currentSlot,
    morning: {
      scheduledTime: schedule.morningTime,
      logged: Boolean(recordsBySlot.morning),
      recordId: recordsBySlot.morning?._id || null,
      loggedAt: recordsBySlot.morning?.loggedAtLocal || null,
      riskLevel: recordsBySlot.morning?.riskLevel || null
    },
    evening: {
      scheduledTime: schedule.eveningTime,
      logged: Boolean(recordsBySlot.evening),
      recordId: recordsBySlot.evening?._id || null,
      loggedAt: recordsBySlot.evening?.loggedAtLocal || null,
      riskLevel: recordsBySlot.evening?.riskLevel || null
    },
    completedSlots: records.length,
    remainingSlots: SLOT_ORDER.filter((slotName) => !recordsBySlot[slotName]),
    reminderLeadMinutes: schedule.reminderLeadMinutes
  };
};

const buildExpectedSlots = (user, daysBack, now = new Date()) => {
  const { slot: currentSlot } = getCurrentHealthSlot(user, now);
  const schedule = getSchedule(user);
  const expected = [];
  const currentDate = new Date(now);

  for (let dayOffset = 0; dayOffset < daysBack; dayOffset += 1) {
    const targetDate = new Date(currentDate);
    targetDate.setUTCDate(targetDate.getUTCDate() - dayOffset);
    const dateKey = getLocalDateKey(targetDate, resolveTimeZone(user.timezone || DEFAULT_TIMEZONE));

    SLOT_ORDER.forEach((slotName) => {
      if (dayOffset === 0 && slotName === 'evening' && currentSlot === 'morning') {
        return;
      }

      expected.push({
        date: dateKey,
        logSlot: slotName,
        scheduledTime: slotName === 'morning' ? schedule.morningTime : schedule.eveningTime
      });
    });
  }

  return expected;
};

const getHealthAdherence = (user, records = [], now = new Date()) => {
  const buildWindow = (daysBack) => {
    const expectedSlots = buildExpectedSlots(user, daysBack, now);
    const completedSet = new Set(records.map((record) => `${record.localDate}:${record.logSlot}`));
    const completed = expectedSlots.filter((slot) => completedSet.has(`${slot.date}:${slot.logSlot}`)).length;
    const expected = expectedSlots.length;

    return {
      completed,
      expected,
      adherenceScore: expected > 0 ? Math.round((completed / expected) * 1000) / 10 : 100
    };
  };

  return {
    last7Days: buildWindow(7),
    last30Days: buildWindow(30)
  };
};

module.exports = {
  toMinutes,
  resolveTimeZone,
  getLocalDateKey,
  getLocalTime,
  getSchedule,
  getCurrentHealthSlot,
  getTodayHealthStatus,
  getHealthAdherence
};
