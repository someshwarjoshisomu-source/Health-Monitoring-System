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
jest.mock('../src/models/CaregiverActivityLog');

const app = require('../src/server');
const User = require('../src/models/User');
const HealthRecord = require('../src/models/HealthRecord');
const Alert = require('../src/models/Alert');
const Medication = require('../src/models/Medication');
const CaregiverActivityLog = require('../src/models/CaregiverActivityLog');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

const chain = (data) => ({
  sort: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  lean: jest.fn().mockResolvedValue(data)
});

describe('Caregiver mode safety', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    CaregiverActivityLog.create.mockResolvedValue({});
  });

  it('allows caregiver to read only linked patient overview', async () => {
    User.findById
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ id: 'cg-1', role: 'caregiver' }) })
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ caredPatients: ['p-1'] }) })
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ _id: 'p-1', name: 'Patient 1', email: 'p1@test.com', timezone: 'UTC' }) });

    HealthRecord.findOne.mockReturnValue({
      sort: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ heartRate: 75, sleep: 7, activity: 40, riskLevel: 'Low', localDate: '2026-04-28', logSlot: 'morning', createdAt: new Date() }) })
    });
    Alert.find.mockReturnValue(chain([]));
    Medication.find.mockReturnValue(chain([]));

    const response = await request(app)
      .get('/api/caregiver/patients/p-1/overview')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.patient.name).toBe('Patient 1');
  });

  it('blocks caregiver access to unlinked patient', async () => {
    User.findById
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ id: 'cg-1', role: 'caregiver' }) })
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ caredPatients: [] }) });

    const response = await request(app)
      .get('/api/caregiver/patients/p-9/overview')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`);

    expect(response.statusCode).toBe(403);
  });

  it('blocks caregiver from medical edit and doctor report generation endpoints', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'cg-1', role: 'caregiver', caredPatients: ['p-1'] })
    });

    const healthEditResponse = await request(app)
      .post('/api/health')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`)
      .send({ heartRate: 80, sleep: 7, activity: 30 });

    const reportResponse = await request(app)
      .post('/api/reports/generate')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`)
      .send({ patientId: 'p-1', symptoms: ['headache'] });

    const doctorRouteResponse = await request(app)
      .get('/api/doctor/patients')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`);

    expect(healthEditResponse.statusCode).toBe(403);
    expect(reportResponse.statusCode).toBe(403);
    expect(doctorRouteResponse.statusCode).toBe(403);
  });
});
