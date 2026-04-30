const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/Conversation');
jest.mock('../src/models/Message');
jest.mock('../src/services/realtimeHub', () => ({
  publishToUsers: jest.fn(),
  addClient: jest.fn(),
  removeClient: jest.fn()
}));

const app = require('../src/server');
const User = require('../src/models/User');
const Conversation = require('../src/models/Conversation');
const Message = require('../src/models/Message');
const { publishToUsers } = require('../src/services/realtimeHub');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Chat core security and lifecycle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should block caregiver from chat APIs', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'cg-1', role: 'caregiver' })
    });

    const response = await request(app)
      .get('/api/chat/conversations')
      .set('Authorization', `Bearer ${tokenFor('cg-1')}`);

    expect(response.statusCode).toBe(403);
  });

  it('should allow doctor to send message only to linked patient and set sentAt', async () => {
    const doctor = { id: 'doc-1', role: 'doctor', patients: ['pat-1'] };

    User.findById
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue(doctor) })
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ id: 'pat-1', role: 'patient', doctorId: 'doc-1' }) });

    Conversation.findOneAndUpdate.mockResolvedValue({
      _id: 'conv-1',
      doctor: 'doc-1',
      patient: 'pat-1',
      save: jest.fn().mockResolvedValue()
    });
    Message.create.mockResolvedValue({
      _id: 'msg-1',
      conversation: 'conv-1',
      sender: 'doc-1',
      recipient: 'pat-1',
      content: 'Please log BP tonight',
      sentAt: new Date(),
      readAt: null
    });

    const response = await request(app)
      .post('/api/chat/messages')
      .set('Authorization', `Bearer ${tokenFor('doc-1')}`)
      .send({ recipientId: 'pat-1', content: 'Please log BP tonight' });

    expect(response.statusCode).toBe(201);
    expect(response.body).toHaveProperty('sentAt');
    expect(publishToUsers).toHaveBeenCalled();
  });

  it('should block doctor from messaging unlinked patient', async () => {
    const doctor = { id: 'doc-1', role: 'doctor', patients: ['pat-2'] };

    User.findById
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue(doctor) })
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ id: 'pat-1', role: 'patient', doctorId: null }) });

    const response = await request(app)
      .post('/api/chat/messages')
      .set('Authorization', `Bearer ${tokenFor('doc-1')}`)
      .send({ recipientId: 'pat-1', content: 'Hello' });

    expect(response.statusCode).toBe(403);
  });

  it('should block conversation read when user is not owner', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'pat-9', role: 'patient', doctorId: 'doc-2' })
    });
    Conversation.findById.mockResolvedValue({
      _id: 'conv-1',
      doctor: { toString: () => 'doc-1' },
      patient: { toString: () => 'pat-1' }
    });

    const response = await request(app)
      .get('/api/chat/conversations/conv-1/messages')
      .set('Authorization', `Bearer ${tokenFor('pat-9')}`);

    expect(response.statusCode).toBe(403);
  });

  it('should mark unread messages as read with readAt timestamp for recipient', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'pat-1', role: 'patient', doctorId: 'doc-1' })
    });
    Conversation.findById.mockResolvedValue({
      _id: 'conv-1',
      doctor: { toString: () => 'doc-1' },
      patient: { toString: () => 'pat-1' }
    });

    const messageRows = [
      {
        _id: 'm1',
        sender: { _id: { toString: () => 'doc-1' }, name: 'Doctor', role: 'doctor' },
        recipient: { _id: { toString: () => 'pat-1' }, name: 'Patient', role: 'patient' },
        readAt: null,
        toObject: () => ({
          _id: 'm1',
          sender: { _id: 'doc-1', name: 'Doctor', role: 'doctor' },
          recipient: { _id: 'pat-1', name: 'Patient', role: 'patient' },
          readAt: null
        })
      }
    ];

    Message.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockResolvedValue(messageRows)
        })
      })
    });
    Message.updateMany.mockResolvedValue({ modifiedCount: 1 });

    const response = await request(app)
      .get('/api/chat/conversations/conv-1/messages')
      .set('Authorization', `Bearer ${tokenFor('pat-1')}`);

    expect(response.statusCode).toBe(200);
    expect(Message.updateMany).toHaveBeenCalled();
    expect(response.body[0].readAt).not.toBeNull();
    expect(publishToUsers).toHaveBeenCalled();
  });
});
