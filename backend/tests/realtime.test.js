const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/services/realtimeHub', () => ({
  addClient: jest.fn(),
  removeClient: jest.fn(),
  publishToUser: jest.fn(),
  publishToUsers: jest.fn()
}));

const app = require('../src/server');
const User = require('../src/models/User');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Realtime SSE handshake', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects stream request without token', async () => {
    const response = await request(app).get('/api/realtime/stream');
    expect(response.statusCode).toBe(401);
  });

  it('rejects stream request with invalid token', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue(null)
    });

    const response = await request(app)
      .get('/api/realtime/stream?token=invalid-token');

    expect(response.statusCode).toBe(401);
  });
});
