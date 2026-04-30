const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/CaregiverConsentHistory');

const app = require('../src/server');
const User = require('../src/models/User');
const CaregiverConsentHistory = require('../src/models/CaregiverConsentHistory');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Caregiver provisioning', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    CaregiverConsentHistory.create.mockResolvedValue({});
  });

  it('allows patient to create and link caregiver account', async () => {
    const patientDoc = {
      _id: 'p-1',
      role: 'patient',
      email: 'patient@test.com',
      timezone: 'Asia/Kolkata',
      caregivers: [],
      save: jest.fn().mockResolvedValue(true)
    };

    const caregiverDoc = {
      _id: 'cg-1',
      name: 'Care Giver',
      email: 'cg@test.com',
      caredPatients: [],
      save: jest.fn().mockResolvedValue(true)
    };

    User.findById
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ id: 'p-1', role: 'patient' }) })
      .mockResolvedValueOnce(patientDoc);
    User.findOne.mockResolvedValue(null);
    User.create.mockResolvedValue(caregiverDoc);

    const response = await request(app)
      .post('/api/users/caregivers/create')
      .set('Authorization', `Bearer ${tokenFor('p-1')}`)
      .send({ name: 'Care Giver', email: 'cg@test.com', password: 'secure123' });

    expect(response.statusCode).toBe(201);
    expect(response.body.caregiver.email).toBe('cg@test.com');
    expect(response.body.credentials.email).toBe('cg@test.com');
    expect(CaregiverConsentHistory.create).toHaveBeenCalled();
  });
});
