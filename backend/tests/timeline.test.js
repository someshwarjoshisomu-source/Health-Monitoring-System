const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/HealthRecord');
jest.mock('../src/models/MedicationLog');
jest.mock('../src/models/BloodReport');
jest.mock('../src/models/Alert');
jest.mock('../src/models/DoctorReport');

const app = require('../src/server');
const User = require('../src/models/User');
const HealthRecord = require('../src/models/HealthRecord');
const MedicationLog = require('../src/models/MedicationLog');
const BloodReport = require('../src/models/BloodReport');
const Alert = require('../src/models/Alert');
const DoctorReport = require('../src/models/DoctorReport');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

const mockQuery = (data) => ({
  sort: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  populate: jest.fn().mockReturnThis(),
  lean: jest.fn().mockResolvedValue(data)
});

describe('Shared care timeline', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns merged events in reverse chronological order for patient', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'patient-1', role: 'patient' })
    });

    HealthRecord.find.mockReturnValue(mockQuery([
      { _id: 'h1', createdAt: new Date('2026-04-28T10:00:00Z'), logSlot: 'morning', heartRate: 80, sleep: 8, activity: 40, localDate: '2026-04-28', riskLevel: 'Low', entrySource: 'manual' }
    ]));
    MedicationLog.find.mockReturnValue(mockQuery([
      { _id: 'm1', scheduledTime: new Date('2026-04-28T12:00:00Z'), status: 'taken', medication: { name: 'Metformin', dosage: '500mg' } }
    ]));
    BloodReport.find.mockReturnValue(mockQuery([
      { _id: 'b1', reportDate: new Date('2026-04-28T09:00:00Z'), analysis: { overallRisk: 'Medium', summary: 'Watch sugar levels' } }
    ]));
    Alert.find.mockReturnValue(mockQuery([
      { _id: 'a1', createdAt: new Date('2026-04-28T11:00:00Z'), priority: 'HIGH', type: 'High Risk', message: 'Risk spike', status: 'Active', category: 'risk', metadata: {} }
    ]));
    DoctorReport.find.mockReturnValue(mockQuery([
      { _id: 'd1', createdAt: new Date('2026-04-28T08:00:00Z'), systemState: 'Warning', summary: 'Review sleep' }
    ]));

    const response = await request(app)
      .get('/api/users/me/timeline')
      .set('Authorization', `Bearer ${tokenFor('patient-1')}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.items[0].eventType).toBe('medication');
    expect(response.body.items[1].eventType).toBe('alert');
    expect(response.body.items[2].eventType).toBe('health_log');
  });

  it('enforces doctor-patient ownership on doctor timeline endpoint', async () => {
    User.findById
      .mockReturnValueOnce({
        select: jest.fn().mockResolvedValue({ id: 'doctor-1', role: 'doctor', patients: [] })
      })
      .mockReturnValueOnce({
        patients: []
      });

    const response = await request(app)
      .get('/api/doctor/patients/patient-1/timeline')
      .set('Authorization', `Bearer ${tokenFor('doctor-1')}`);

    expect(response.statusCode).toBe(403);
  });

  it('paginates timeline results', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'patient-1', role: 'patient' })
    });

    const healthItems = Array.from({ length: 25 }).map((_, index) => ({
      _id: `h-${index}`,
      createdAt: new Date(`2026-04-${String(28 - Math.floor(index / 2)).padStart(2, '0')}T10:00:00Z`),
      logSlot: 'morning',
      heartRate: 70 + index,
      sleep: 7,
      activity: 30,
      localDate: '2026-04-28',
      riskLevel: 'Low',
      entrySource: 'manual'
    }));

    HealthRecord.find.mockReturnValue(mockQuery(healthItems));
    MedicationLog.find.mockReturnValue(mockQuery([]));
    BloodReport.find.mockReturnValue(mockQuery([]));
    Alert.find.mockReturnValue(mockQuery([]));
    DoctorReport.find.mockReturnValue(mockQuery([]));

    const response = await request(app)
      .get('/api/users/me/timeline?page=2&limit=10&eventType=health_log')
      .set('Authorization', `Bearer ${tokenFor('patient-1')}`);

    expect(response.statusCode).toBe(200);
    expect(response.body.items).toHaveLength(10);
    expect(response.body.pagination.page).toBe(2);
    expect(response.body.pagination.limit).toBe(10);
    expect(response.body.pagination.total).toBe(25);
    expect(response.body.pagination.hasMore).toBe(true);
  });
});
