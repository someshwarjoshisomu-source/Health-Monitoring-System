const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/HealthRecord');
jest.mock('../src/models/Alert');
jest.mock('../src/models/Medication');
jest.mock('../src/models/DoctorReport');
jest.mock('../src/models/BloodReport');
jest.mock('../src/models/MedicationLog');
jest.mock('../src/models/FollowUpTask');
jest.mock('../src/models/CaregiverConsentHistory');
jest.mock('../src/models/CaregiverActivityLog');

const app = require('../src/server');
const User = require('../src/models/User');
const FollowUpTask = require('../src/models/FollowUpTask');
const CaregiverConsentHistory = require('../src/models/CaregiverConsentHistory');
const CaregiverActivityLog = require('../src/models/CaregiverActivityLog');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Caregiver productization', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    CaregiverActivityLog.create.mockResolvedValue({});
  });

  it('updates caregiver notification preferences', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({
        role: 'caregiver',
        caregiverPreferences: { notifyAlerts: true, notifyMedications: true, notifyDailySummary: false },
        save: jest.fn().mockResolvedValue(true)
      })
    });

    const response = await request(app)
      .patch('/api/caregiver/preferences')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`)
      .send({ notifyAlerts: false, notifyMedications: true, notifyDailySummary: true });

    expect(response.statusCode).toBe(200);
    expect(response.body.notifyAlerts).toBe(false);
    expect(response.body.notifyDailySummary).toBe(true);
  });

  it('returns linked patient tasks and consent history safely', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ role: 'caregiver', caredPatients: ['p-1'] })
    });

    FollowUpTask.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([{ _id: 't-1', title: 'Log vitals', status: 'open' }])
        })
      })
    });

    CaregiverConsentHistory.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([{ _id: 'c-1', action: 'linked' }])
      })
    });

    const tasksResponse = await request(app)
      .get('/api/caregiver/patients/p-1/tasks')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`);
    const consentResponse = await request(app)
      .get('/api/caregiver/patients/p-1/consent-history')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`);

    expect(tasksResponse.statusCode).toBe(200);
    expect(tasksResponse.body[0].title).toBe('Log vitals');
    expect(consentResponse.statusCode).toBe(200);
    expect(consentResponse.body[0].action).toBe('linked');
  });
});
