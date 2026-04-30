const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');

const app = require('../src/server');
const User = require('../src/models/User');

const buildToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('User settings API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should block doctors from updating patient-only settings', async () => {
    const doctorId = '507f1f77bcf86cd799439011';

    User.findById
      .mockReturnValueOnce({
        select: jest.fn().mockResolvedValue({ id: doctorId, role: 'doctor' })
      });

    const response = await request(app)
      .patch('/api/users/me-settings')
      .set('Authorization', `Bearer ${buildToken(doctorId)}`)
      .send({
        timezone: 'Asia/Kolkata',
        healthLogSchedule: { morningTime: '07:00', eveningTime: '21:30' }
      });

    expect(response.statusCode).toBe(403);
  });

  it('should allow patients to update timezone and schedule', async () => {
    const patientId = '507f1f77bcf86cd799439012';
    const patientDoc = {
      id: patientId,
      _id: patientId,
      name: 'Patient',
      email: 'patient@test.com',
      role: 'patient',
      timezone: 'UTC',
      healthLogSchedule: {
        morningTime: '08:00',
        eveningTime: '21:00',
        reminderLeadMinutes: 5
      },
      doctorId: null,
      save: jest.fn().mockResolvedValue()
    };

    User.findById
      .mockReturnValueOnce({
        select: jest.fn().mockResolvedValue({ id: patientId, role: 'patient' })
      })
      .mockResolvedValueOnce(patientDoc);

    const response = await request(app)
      .patch('/api/users/me-settings')
      .set('Authorization', `Bearer ${buildToken(patientId)}`)
      .send({
        timezone: 'Kolkata',
        healthLogSchedule: {
          morningTime: '06:45',
          eveningTime: '20:30',
          reminderLeadMinutes: 5
        }
      });

    expect(response.statusCode).toBe(200);
    expect(patientDoc.save).toHaveBeenCalled();
    expect(response.body.timezone).toBe('Asia/Kolkata');
    expect(response.body.healthLogSchedule.morningTime).toBe('06:45');
    expect(response.body.healthLogSchedule.eveningTime).toBe('20:30');
  });
});
