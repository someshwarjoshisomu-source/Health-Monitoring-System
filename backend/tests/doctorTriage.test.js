const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/Alert');
jest.mock('../src/models/HealthRecord');
jest.mock('../src/models/MedicationLog');
jest.mock('../src/models/DoctorReport');
jest.mock('../src/models/BloodReport');

const app = require('../src/server');
const User = require('../src/models/User');
const Alert = require('../src/models/Alert');
const HealthRecord = require('../src/models/HealthRecord');
const MedicationLog = require('../src/models/MedicationLog');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Doctor triage inbox', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should block non-doctor access to triage endpoint', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'patient-1', role: 'patient' })
    });

    const response = await request(app)
      .get('/api/doctor/triage')
      .set('Authorization', `Bearer ${tokenFor('patient-1')}`);

    expect(response.statusCode).toBe(403);
  });

  it('should rank patients by urgency using batched queries', async () => {
    const doctorId = 'doctor-1';
    const p1 = '507f1f77bcf86cd799439101';
    const p2 = '507f1f77bcf86cd799439102';

    User.findById
      .mockReturnValueOnce({
        select: jest.fn().mockResolvedValue({
          id: doctorId,
          role: 'doctor',
          patients: [p1, p2]
        })
      })
      .mockReturnValueOnce({
        select: jest.fn().mockResolvedValue({
          _id: doctorId,
          patients: [p1, p2]
        })
      });

    User.find.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          { _id: p1, name: 'Critical Patient', email: 'c@test.com', timezone: 'UTC', healthLogSchedule: null },
          { _id: p2, name: 'Stable Patient', email: 's@test.com', timezone: 'UTC', healthLogSchedule: null }
        ])
      })
    });

    Alert.aggregate.mockResolvedValue([
      { _id: p1, criticalAlerts: 2, missedCheckins: 1 },
      { _id: p2, criticalAlerts: 0, missedCheckins: 0 }
    ]);
    HealthRecord.aggregate.mockResolvedValue([
      { _id: p1, riskHistory: ['High', 'Medium'], lastActivity: new Date('2026-04-28T10:00:00.000Z') },
      { _id: p2, riskHistory: ['Low', 'Low'], lastActivity: new Date('2026-04-28T09:00:00.000Z') }
    ]);
    MedicationLog.aggregate.mockResolvedValue([
      { _id: p1, taken: 4, nonTaken: 4 },
      { _id: p2, taken: 8, nonTaken: 0 }
    ]);

    const response = await request(app)
      .get('/api/doctor/triage')
      .set('Authorization', `Bearer ${tokenFor(doctorId)}`);

    expect(response.statusCode).toBe(200);
    expect(response.body[0].name).toBe('Critical Patient');
    expect(response.body[0].triageBand).toBe('critical');
    expect(response.body[0].reasonCodes).toContain('critical_alert_unresolved');

    // Perf guardrail: one batched call per collection path
    expect(User.find).toHaveBeenCalledTimes(1);
    expect(Alert.aggregate).toHaveBeenCalledTimes(1);
    expect(HealthRecord.aggregate).toHaveBeenCalledTimes(1);
    expect(MedicationLog.aggregate).toHaveBeenCalledTimes(1);
  });
});
