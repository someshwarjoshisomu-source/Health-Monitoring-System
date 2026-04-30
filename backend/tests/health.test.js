const request = require('supertest');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const app = require('../src/server');
const HealthRecord = require('../src/models/HealthRecord');
const jwt = require('jsonwebtoken');
const { predictHealthRisk } = require('../src/services/mlService');

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/HealthRecord');
jest.mock('../src/models/User');
jest.mock('../src/services/mlService', () => ({
  predictHealthRisk: jest.fn()
}));
jest.mock('../src/services/alertService', () => ({
  createAlertIfNotExists: jest.fn(),
  resolveAlertsByDedupeKeys: jest.fn().mockResolvedValue()
}));

describe('Health Data API Endpoints', () => {
  let token;

  beforeAll(() => {
    token = jwt.sign({ id: '12345' }, process.env.JWT_SECRET || 'supersecretjwtkey12345');
    const User = require('../src/models/User');
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: '12345', role: 'patient', name: 'Test User' })
    });
  });

  it('should prevent access without token', async () => {
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toEqual(401);
  });

  it('should allow getting health data with a valid token', async () => {
    HealthRecord.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([]) });

    const res = await request(app)
      .get('/api/health')
      .set('Authorization', `Bearer ${token}`);
      
    expect(res.statusCode).toEqual(200);
  });

  it('should validate inputs before adding health data', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Authorization', `Bearer ${token}`)
      .send({ heartRate: 80 }); // Missing sleep and activity
      
    expect(res.statusCode).toEqual(400);
  });

  it('should prevent duplicate slot submission for the same day', async () => {
    HealthRecord.findOne.mockResolvedValue({
      _id: 'existing-record',
      user: '12345',
      localDate: '2026-04-28',
      logSlot: 'morning'
    });

    const res = await request(app)
      .post('/api/health')
      .set('Authorization', `Bearer ${token}`)
      .send({ heartRate: 80, sleep: 7, activity: 30, logSlot: 'morning' });

    expect(res.statusCode).toEqual(409);
  });

  it('should persist preset source metadata when provided', async () => {
    HealthRecord.findOne.mockResolvedValue(null);
    predictHealthRisk.mockResolvedValue({
      riskLevel: 'Low',
      confidence: 0.88,
      engine: 'RandomForest-v1',
      summary: 'Stable',
      riskFactors: [],
      protectiveFactors: ['Good recovery'],
      recommendations: ['Continue routine'],
      inputQuality: { status: 'good', notes: ['Input values are within range'] }
    });

    HealthRecord.create.mockResolvedValue({
      _id: 'new-record',
      heartRate: 75,
      sleep: 7,
      activity: 35,
      logSlot: 'morning',
      localDate: '2026-04-28',
      riskLevel: 'Low',
      entrySource: 'preset',
      entryMetadata: {
        presetKey: 'feeling_normal',
        presetLabel: 'Feeling normal',
        baselineFromDate: ''
      }
    });

    HealthRecord.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([])
    });

    const res = await request(app)
      .post('/api/health')
      .set('Authorization', `Bearer ${token}`)
      .send({
        heartRate: 75,
        sleep: 7,
        activity: 35,
        logSlot: 'morning',
        entrySource: 'preset',
        entryMetadata: {
          presetKey: 'feeling_normal',
          presetLabel: 'Feeling normal'
        }
      });

    expect(res.statusCode).toEqual(201);
    expect(HealthRecord.create).toHaveBeenCalledWith(expect.objectContaining({
      entrySource: 'preset',
      entryMetadata: expect.objectContaining({
        presetKey: 'feeling_normal',
        presetLabel: 'Feeling normal'
      })
    }));
    expect(res.body.trust).toEqual(expect.objectContaining({
      modelSource: 'ml',
      confidenceLabel: expect.any(String),
      whyChanged: expect.objectContaining({
        topRiskFactors: expect.any(Array)
      }),
      missingDataImpact: expect.objectContaining({
        level: expect.any(String),
        message: expect.any(String)
      })
    }));
  });

  it('should expose degraded ML mode in health summary when fallback engine is active', async () => {
    HealthRecord.findOne.mockReturnValue({
      sort: jest.fn().mockResolvedValue({
        _id: 'latest-1',
        predictionEngine: 'fallback-rules-v1',
        inputQuality: { status: 'fallback', notes: ['ML unavailable'] },
        riskLevel: 'Medium',
        confidence: null,
        predictionSummary: 'Fallback rules applied',
        riskFactors: ['Low sleep'],
        protectiveFactors: [],
        recommendations: ['Rest'],
        trust: null
      })
    });

    HealthRecord.find
      .mockReturnValueOnce({ sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }) })
      .mockReturnValueOnce({ sort: jest.fn().mockResolvedValue([]) });

    const res = await request(app)
      .get('/api/health/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.systemStatus).toEqual(expect.objectContaining({
      mlDegraded: true
    }));
  });

  it('should treat repeated clientSubmissionId as idempotent replay (no duplicate)', async () => {
    HealthRecord.findOne
      .mockResolvedValueOnce({
        _id: 'existing-record',
        localDate: '2026-04-28',
        logSlot: 'morning',
        riskLevel: 'Low',
        confidence: 0.9,
        predictionEngine: 'RandomForest-v1',
        predictionSummary: 'Stable',
        riskFactors: [],
        protectiveFactors: [],
        recommendations: [],
        inputQuality: { status: 'good', notes: [] },
        trust: null
      });
    HealthRecord.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([])
    });

    const res = await request(app)
      .post('/api/health')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientSubmissionId: 'client-submission-123',
        heartRate: 75,
        sleep: 7,
        activity: 30
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.idempotentReplay).toBe(true);
  });
});
