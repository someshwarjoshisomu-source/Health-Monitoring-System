const { buildRetentionMetrics } = require('../src/utils/retentionMetrics');

const makeRecord = ({ date, slot, sleep = 7, activity = 30, heartRate = 75 }) => ({
  localDate: date,
  logSlot: slot,
  sleep,
  activity,
  heartRate
});

describe('Retention metrics', () => {
  const user = { timezone: 'UTC' };
  const now = new Date('2026-04-29T10:00:00.000Z');

  it('should compute streak only for consecutive fully completed days', () => {
    const records = [
      makeRecord({ date: '2026-04-29', slot: 'morning' }),
      makeRecord({ date: '2026-04-29', slot: 'evening' }),
      makeRecord({ date: '2026-04-28', slot: 'morning' }),
      makeRecord({ date: '2026-04-28', slot: 'evening' }),
      makeRecord({ date: '2026-04-27', slot: 'morning' }) // broken day (missing evening)
    ];

    const result = buildRetentionMetrics({ user, records, now });
    expect(result.streak.consecutiveCompletedDays).toBe(2);
  });

  it('should compute weekly sleep comparison correctly', () => {
    const records = [];

    // Last 7 days average sleep = 8
    for (let i = 0; i < 7; i += 1) {
      const day = new Date('2026-04-29T00:00:00.000Z');
      day.setUTCDate(day.getUTCDate() - i);
      const key = day.toISOString().slice(0, 10);
      records.push(makeRecord({ date: key, slot: 'morning', sleep: 8 }));
      records.push(makeRecord({ date: key, slot: 'evening', sleep: 8 }));
    }

    // Previous 7 days average sleep = 7
    for (let i = 7; i < 14; i += 1) {
      const day = new Date('2026-04-29T00:00:00.000Z');
      day.setUTCDate(day.getUTCDate() - i);
      const key = day.toISOString().slice(0, 10);
      records.push(makeRecord({ date: key, slot: 'morning', sleep: 7 }));
      records.push(makeRecord({ date: key, slot: 'evening', sleep: 7 }));
    }

    const result = buildRetentionMetrics({ user, records, now });
    expect(result.progressInsights.sleep.currentAvg).toBe(8);
    expect(result.progressInsights.sleep.previousAvg).toBe(7);
    expect(result.progressInsights.sleep.deltaPercent).toBe(14.3);
    expect(result.progressInsights.sleep.text).toContain('improved 14.3%');
  });
});
