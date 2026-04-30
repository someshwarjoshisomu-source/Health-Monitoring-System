const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/Medication');
jest.mock('../src/models/MedicationLog');
jest.mock('../src/models/User');
jest.mock('../src/services/alertService', () => ({
  createAlertIfNotExists: jest.fn().mockResolvedValue({}),
  resolveAlertsByDedupeKeys: jest.fn().mockResolvedValue({})
}));

const app = require('../src/server');
const Medication = require('../src/models/Medication');
const MedicationLog = require('../src/models/MedicationLog');
const User = require('../src/models/User');
const { createAlertIfNotExists } = require('../src/services/alertService');
const { runReminderCycle } = require('../src/scheduler/reminderCron');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Medication habit system', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('supports snooze lifecycle with valid snooze interval', async () => {
    const patientId = '507f1f77bcf86cd799439013';
    const medId = '507f1f77bcf86cd799439111';

    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: patientId, role: 'patient', timezone: 'UTC' })
    });

    Medication.findById.mockResolvedValue({
      _id: medId,
      user: { toString: () => patientId },
      name: 'Atorvastatin'
    });
    MedicationLog.findOne.mockResolvedValue(null);
    MedicationLog.create.mockImplementation(async (payload) => ({ _id: 'log-1', ...payload }));

    const response = await request(app)
      .post(`/api/medications/${medId}/snooze`)
      .set('Authorization', `Bearer ${tokenFor(patientId)}`)
      .send({ scheduledTime: '08:00', snoozeMinutes: 10 });

    expect(response.statusCode).toBe(200);
    expect(MedicationLog.create).toHaveBeenCalledWith(expect.objectContaining({
      status: 'pending',
      snoozedUntil: expect.any(Date)
    }));
  });

  it('calculates adherence analytics for daily/weekly/monthly windows', async () => {
    const patientId = '507f1f77bcf86cd799439014';
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - (60 * 60 * 1000));
    const twoDaysAgo = new Date(now.getTime() - (2 * 24 * 60 * 60 * 1000));

    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: patientId, role: 'patient', timezone: 'UTC' })
    });

    MedicationLog.find.mockResolvedValue([
      { status: 'taken', scheduledTime: oneHourAgo },
      { status: 'missed', scheduledTime: oneHourAgo },
      { status: 'taken', scheduledTime: twoDaysAgo }
    ]);
    Medication.find.mockResolvedValue([]);

    const response = await request(app)
      .get('/api/medications/adherence')
      .set('Authorization', `Bearer ${tokenFor(patientId)}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.analytics.daily.adherenceScore).toBe(50);
    expect(response.body.analytics.weekly.adherenceScore).toBe(66.7);
    expect(response.body.analytics.monthly.adherenceScore).toBe(66.7);
  });

  it('creates low-stock refill alert during reminder cycle', async () => {
    const patientId = '507f1f77bcf86cd799439015';

    Medication.find
      .mockReturnValueOnce({
        populate: jest.fn().mockResolvedValue([])
      })
      .mockResolvedValueOnce([
        {
          _id: 'med-low-1',
          user: patientId,
          name: 'Metformin',
          refill: {
            unitsRemaining: 3,
            lowStockThreshold: 5
          },
          active: true
        }
      ]);

    MedicationLog.find.mockReturnValue({
      populate: jest.fn().mockResolvedValue([])
    });
    User.find.mockReturnValue({
      select: jest.fn().mockResolvedValue([])
    });

    await runReminderCycle();

    expect(createAlertIfNotExists).toHaveBeenCalledWith(expect.objectContaining({
      category: 'medication',
      dedupeKey: expect.stringContaining('med-refill:'),
      message: expect.stringContaining('Refill reminder')
    }));
  });
});
