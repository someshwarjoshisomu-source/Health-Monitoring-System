const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/Alert');
jest.mock('../src/models/User');

const app = require('../src/server');
const Alert = require('../src/models/Alert');
const User = require('../src/models/User');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Alert ownership visibility', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return only patient-owned alerts for patient role', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'patient-1', role: 'patient' })
    });
    Alert.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([{ _id: 'a1', user: 'patient-1' }])
    });

    const response = await request(app)
      .get('/api/alerts')
      .set('Authorization', `Bearer ${tokenFor('patient-1')}`);

    expect(response.statusCode).toBe(200);
    expect(Alert.find).toHaveBeenCalledWith({ user: 'patient-1' });
  });

  it('should return only linked-patient alerts for doctor role', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({
        id: 'doctor-1',
        role: 'doctor',
        patients: ['patient-1', 'patient-2']
      })
    });
    Alert.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([{ _id: 'a2', user: 'patient-1' }])
    });

    const response = await request(app)
      .get('/api/alerts')
      .set('Authorization', `Bearer ${tokenFor('doctor-1')}`);

    expect(response.statusCode).toBe(200);
    expect(Alert.find).toHaveBeenCalledWith({
      $or: [
        { user: 'doctor-1' },
        { user: { $in: ['patient-1', 'patient-2'] } }
      ]
    });
  });
});
