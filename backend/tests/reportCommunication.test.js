const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/DoctorReport');
jest.mock('../src/models/FollowUpTask');
jest.mock('../src/services/alertService', () => ({
  createAlertIfNotExists: jest.fn().mockResolvedValue({})
}));

const app = require('../src/server');
const User = require('../src/models/User');
const DoctorReport = require('../src/models/DoctorReport');
const FollowUpTask = require('../src/models/FollowUpTask');
const { createAlertIfNotExists } = require('../src/services/alertService');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Doctor-patient communication primitives', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('blocks non-linked doctor from assigning follow-up tasks', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'doc-1', role: 'doctor', patients: ['p-1'] })
    });

    DoctorReport.findById.mockResolvedValue({
      _id: 'r-1',
      user: 'p-9'
    });

    const response = await request(app)
      .post('/api/reports/r-1/follow-up-tasks')
      .set('Authorization', `Bearer ${tokenFor('doc-1')}`)
      .send({ title: 'Log BP', dueDate: '2026-05-01' });

    expect(response.statusCode).toBe(403);
  });

  it('creates task and triggers assignment notification', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'doc-1', role: 'doctor', patients: ['p-1'] })
    });

    DoctorReport.findById.mockResolvedValue({
      _id: 'r-1',
      user: 'p-1'
    });

    FollowUpTask.create.mockResolvedValue({
      _id: 't-1',
      report: 'r-1',
      patient: 'p-1',
      doctor: 'doc-1',
      title: 'Log BP twice daily',
      status: 'open'
    });

    const response = await request(app)
      .post('/api/reports/r-1/follow-up-tasks')
      .set('Authorization', `Bearer ${tokenFor('doc-1')}`)
      .send({ title: 'Log BP twice daily', dueDate: '2026-05-01' });

    expect(response.statusCode).toBe(201);
    expect(createAlertIfNotExists).toHaveBeenCalled();
  });

  it('allows only owning patient to complete follow-up task and triggers completion notification', async () => {
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'p-1', role: 'patient' })
    });

    const save = jest.fn().mockResolvedValue();
    FollowUpTask.findById.mockResolvedValue({
      _id: 't-1',
      patient: { toString: () => 'p-1' },
      doctor: 'doc-1',
      report: 'r-1',
      title: 'Log BP twice daily',
      status: 'open',
      save
    });

    const response = await request(app)
      .patch('/api/reports/follow-up-tasks/t-1/complete')
      .set('Authorization', `Bearer ${tokenFor('p-1')}`)
      .send();

    expect(response.statusCode).toBe(200);
    expect(save).toHaveBeenCalled();
    expect(createAlertIfNotExists).toHaveBeenCalled();
  });
});
