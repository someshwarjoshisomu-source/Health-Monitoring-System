process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.PUSH_VAPID_SUBJECT = 'mailto:test@example.com';
process.env.PUSH_VAPID_PUBLIC_KEY = 'test-public-key';
process.env.PUSH_VAPID_PRIVATE_KEY = 'test-private-key';

jest.mock('../src/models/Medication');
jest.mock('../src/models/MedicationLog');
jest.mock('../src/models/User');
jest.mock('../src/models/HealthRecord');
jest.mock('../src/models/PushSubscription');
jest.mock('../src/models/Alert');
jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn().mockResolvedValue({})
}), { virtual: true });

const Medication = require('../src/models/Medication');
const MedicationLog = require('../src/models/MedicationLog');
const User = require('../src/models/User');
const HealthRecord = require('../src/models/HealthRecord');
const PushSubscription = require('../src/models/PushSubscription');
const Alert = require('../src/models/Alert');
const webPush = require('web-push');
const { runReminderCycle } = require('../src/scheduler/reminderCron');

describe('Reminder cycle integration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-04-28T02:30:00.000Z'));
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates medication reminder alert and dispatches push notification', async () => {
    const patientId = '507f1f77bcf86cd799439011';
    const medicationId = '507f1f77bcf86cd799439099';

    Medication.find.mockReturnValue({
      populate: jest.fn().mockResolvedValue([
        {
          _id: medicationId,
          user: { _id: patientId, timezone: 'Asia/Kolkata' },
          name: 'Metformin',
          dosage: '500mg',
          times: ['08:00'],
          active: true
        }
      ])
    });

    MedicationLog.findOne.mockResolvedValue(null);
    MedicationLog.create.mockResolvedValue({});
    MedicationLog.find.mockReturnValue({
      populate: jest.fn().mockResolvedValue([])
    });

    User.find.mockReturnValue({
      select: jest.fn().mockResolvedValue([])
    });
    HealthRecord.findOne.mockResolvedValue(null);

    PushSubscription.find.mockReturnValue({
      lean: jest.fn().mockResolvedValue([
        {
          _id: 'sub-1',
          endpoint: 'https://push.example/sub/1',
          keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
          isActive: true
        }
      ])
    });
    PushSubscription.updateOne.mockResolvedValue({});

    Alert.findOne.mockResolvedValue(null);
    Alert.create.mockImplementation(async (payload) => ({
      _id: 'alert-1',
      status: 'Active',
      ...payload
    }));
    Alert.updateMany.mockResolvedValue({});

    await runReminderCycle();

    expect(MedicationLog.create).toHaveBeenCalledTimes(1);
    expect(Alert.create).toHaveBeenCalledTimes(1);
    expect(Alert.create).toHaveBeenCalledWith(expect.objectContaining({
      user: patientId,
      type: 'Medication',
      category: 'medication'
    }));
    expect(webPush.sendNotification).toHaveBeenCalledTimes(1);
  });
});
