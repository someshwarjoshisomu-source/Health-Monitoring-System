jest.mock('../src/models/Alert');
jest.mock('../src/models/User');
jest.mock('../src/services/pushService', () => ({
  sendAlertPushNotification: jest.fn().mockResolvedValue()
}));
jest.mock('../src/utils/logger', () => ({
  logAction: jest.fn(),
  logError: jest.fn()
}));

const Alert = require('../src/models/Alert');
const User = require('../src/models/User');
const { createAlertIfNotExists } = require('../src/services/alertService');

describe('Alert service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should enrich alerts with actionable metadata template', async () => {
    Alert.findOne.mockResolvedValue(null);
    User.findById.mockResolvedValue({ role: 'doctor' });
    Alert.create.mockImplementation(async (payload) => ({ _id: 'a1', ...payload }));

    const alert = await createAlertIfNotExists({
      user: '507f1f77bcf86cd799439011',
      type: 'High Risk',
      priority: 'HIGH',
      message: 'High risk event',
      category: 'risk',
      dedupeKey: 'risk-1',
      metadata: { disableCareTeamFanout: true }
    });

    expect(Alert.create).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({
        triggerReason: expect.any(String),
        nextStep: expect.any(String),
        escalationRule: expect.any(String),
        reviewAfterMinutes: expect.any(Number)
      })
    }));
    expect(alert.metadata.nextStep).toBeTruthy();
  });

  it('should return existing alert when dedupe key already exists', async () => {
    const existing = { _id: 'existing', dedupeKey: 'dedupe-1' };
    Alert.findOne.mockResolvedValue(existing);

    const alert = await createAlertIfNotExists({
      user: '507f1f77bcf86cd799439011',
      type: 'Medication',
      message: 'Take med now',
      category: 'medication',
      dedupeKey: 'dedupe-1',
      metadata: { disableCareTeamFanout: true }
    });

    expect(alert).toEqual(existing);
    expect(Alert.create).not.toHaveBeenCalled();
  });

  it('should fan out high-risk patient alerts to linked doctor and opted-in caregiver', async () => {
    Alert.findOne.mockResolvedValue(null);
    Alert.create.mockImplementation(async (payload) => ({ _id: `${payload.user}-alert`, ...payload }));
    User.findById.mockResolvedValue({
      _id: 'patient-1',
      role: 'patient',
      doctorId: 'doctor-1',
      caregivers: ['caregiver-1', 'caregiver-2']
    });
    User.find.mockResolvedValue([
      { _id: 'caregiver-1', caregiverPreferences: { notifyAlerts: true, notifyMedications: true } },
      { _id: 'caregiver-2', caregiverPreferences: { notifyAlerts: false, notifyMedications: true } }
    ]);

    await createAlertIfNotExists({
      user: 'patient-1',
      type: 'High Risk',
      priority: 'HIGH',
      message: 'Escalate',
      category: 'risk',
      dedupeKey: 'risk:1'
    });

    expect(Alert.create).toHaveBeenCalledWith(expect.objectContaining({
      user: 'patient-1'
    }));
    expect(Alert.create).toHaveBeenCalledWith(expect.objectContaining({
      user: 'doctor-1',
      dedupeKey: 'risk:1:doctor:doctor-1'
    }));
    expect(Alert.create).toHaveBeenCalledWith(expect.objectContaining({
      user: 'caregiver-1',
      dedupeKey: 'risk:1:caregiver:caregiver-1'
    }));
    expect(Alert.create).not.toHaveBeenCalledWith(expect.objectContaining({
      user: 'caregiver-2'
    }));
  });

  it('should fan out medication reminders only to caregivers with medication notifications enabled', async () => {
    Alert.findOne.mockResolvedValue(null);
    Alert.create.mockImplementation(async (payload) => ({ _id: `${payload.user}-alert`, ...payload }));
    User.findById.mockResolvedValue({
      _id: 'patient-1',
      role: 'patient',
      doctorId: 'doctor-1',
      caregivers: ['caregiver-1', 'caregiver-2']
    });
    User.find.mockResolvedValue([
      { _id: 'caregiver-1', caregiverPreferences: { notifyAlerts: true, notifyMedications: false } },
      { _id: 'caregiver-2', caregiverPreferences: { notifyAlerts: false, notifyMedications: true } }
    ]);

    await createAlertIfNotExists({
      user: 'patient-1',
      type: 'Medication',
      priority: 'LOW',
      message: 'Take medication',
      category: 'medication',
      dedupeKey: 'med:1'
    });

    expect(Alert.create).toHaveBeenCalledWith(expect.objectContaining({
      user: 'caregiver-2',
      dedupeKey: 'med:1:caregiver:caregiver-2'
    }));
    expect(Alert.create).not.toHaveBeenCalledWith(expect.objectContaining({
      user: 'caregiver-1'
    }));
  });
});
