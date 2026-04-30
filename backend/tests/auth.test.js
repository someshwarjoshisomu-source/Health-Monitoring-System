const request = require('supertest');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const app = require('../src/server');

// Mock mongoose connect
jest.mock('../src/config/db', () => jest.fn());
const User = require('../src/models/User');

// Note: since the app connects to the database on initialization, 
// for pure unit testing without a db, we'd typically mock the database connection 
// or use mongodb-memory-server.
describe('Auth API Endpoints', () => {
  beforeAll(() => {
    // Mock the Mongoose functions
    User.findOne = jest.fn();
    User.create = jest.fn();
  });

  it('should return 400 if register fields are missing', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'test@test.com' });
      
    expect(res.statusCode).toEqual(400);
  });

  it('should register a user successfully when valid data is sent', async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockResolvedValue({
      _id: '123',
      id: '123',
      name: 'Test',
      email: 'test@test.com',
      role: 'patient',
      timezone: 'UTC',
      healthLogSchedule: {
        morningTime: '08:00',
        eveningTime: '21:00',
        reminderLeadMinutes: 5
      }
    });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test', email: 'test@test.com', password: 'password123' });
      
    expect(res.statusCode).toEqual(201);
    expect(res.body).toHaveProperty('token');
  });
});
