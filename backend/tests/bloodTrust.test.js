const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/BloodReport');
jest.mock('../src/services/alertService', () => ({
  createAlertIfNotExists: jest.fn()
}));
jest.mock('../src/services/mlService', () => ({
  analyzeBloodValuesViaMl: jest.fn()
}));

const app = require('../src/server');
const User = require('../src/models/User');
const BloodReport = require('../src/models/BloodReport');
const { analyzeBloodValuesViaMl } = require('../src/services/mlService');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Blood report trust layer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'patient-1', role: 'patient', name: 'Patient' })
    });
    BloodReport.findOne.mockReturnValue({
      sort: jest.fn().mockResolvedValue(null)
    });
  });

  it('should include normalized trust fields for ML analysis', async () => {
    analyzeBloodValuesViaMl.mockResolvedValue({
      abnormalities: [],
      multiFactorRisks: ['Cardiac risk marker'],
      overallRisk: 'Medium',
      severityLabel: 'Mild',
      summary: 'Moderate deviations found',
      doctorSummary: 'Doctor summary',
      keyFindings: [],
      recommendations: ['Follow up'],
      urgentActions: [],
      insights: [],
      confidence: 0.76,
      inputQuality: { status: 'good', notes: [] }
    });

    BloodReport.create.mockImplementation(async (payload) => ({ _id: 'b1', ...payload }));

    const response = await request(app)
      .post('/api/blood-reports/analyze')
      .set('Authorization', `Bearer ${tokenFor('patient-1')}`)
      .send({ values: { bloodSugar: 120 }, referenceSource: 'WHO' });

    expect(response.statusCode).toBe(201);
    expect(response.body.analysis.trust).toEqual(expect.objectContaining({
      modelSource: 'ml',
      confidenceLabel: 'Moderate confidence',
      whyChanged: expect.objectContaining({
        topRiskFactors: expect.any(Array)
      })
    }));
  });

  it('should include consistent fallback trust explanation when ML is unavailable', async () => {
    analyzeBloodValuesViaMl.mockResolvedValue(null);
    BloodReport.create.mockImplementation(async (payload) => ({ _id: 'b2', ...payload }));

    const response = await request(app)
      .post('/api/blood-reports/analyze')
      .set('Authorization', `Bearer ${tokenFor('patient-1')}`)
      .send({ values: { bloodSugar: 145, cholesterol: 260 }, referenceSource: 'WHO' });

    expect(response.statusCode).toBe(201);
    expect(response.body.analysis.trust).toEqual(expect.objectContaining({
      modelSource: 'fallback',
      confidenceLabel: 'Not available',
      missingDataImpact: expect.objectContaining({
        level: 'warning'
      })
    }));
  });
});
