const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

jest.mock('../src/config/db', () => jest.fn());
jest.mock('../src/models/User');
jest.mock('../src/models/BloodReport');
jest.mock('../src/services/mlService', () => ({
  analyzeBloodValuesViaMl: jest.fn().mockResolvedValue({
    abnormalities: [],
    multiFactorRisks: [],
    overallRisk: 'Low',
    severityLabel: 'Normal',
    summary: 'ok',
    doctorSummary: 'ok',
    keyFindings: [],
    recommendations: [],
    urgentActions: [],
    insights: []
  })
}));

const app = require('../src/server');
const User = require('../src/models/User');
const BloodReport = require('../src/models/BloodReport');

const tokenFor = (id) => jwt.sign({ id }, process.env.JWT_SECRET || 'test-secret');

describe('Blood ingestion pipeline', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ id: 'p-1', role: 'patient' })
    });
    BloodReport.findOne.mockReturnValue({
      sort: jest.fn().mockResolvedValue(null)
    });
    BloodReport.create.mockImplementation(async (payload) => ({ _id: 'b-1', analysis: payload.analysis, ...payload }));
  });

  it('parses uploaded report text into structured values with confidence', async () => {
    const response = await request(app)
      .post('/api/blood-reports/parse-upload')
      .set('Authorization', `Bearer ${tokenFor('p-1')}`)
      .send({
        fileName: 'lab.txt',
        rawText: 'Hemoglobin: 13.6\nWBC: 8700\nCreatinine: 1.1'
      });

    expect(response.statusCode).toBe(200);
    expect(response.body.values.hemoglobin).toBe(13.6);
    expect(response.body.values.wbc).toBe(8700);
    expect(response.body.confidence).toBeGreaterThan(0);
  });

  it('persists parsed ingestion metadata during corrected submit', async () => {
    const response = await request(app)
      .post('/api/blood-reports/analyze')
      .set('Authorization', `Bearer ${tokenFor('p-1')}`)
      .send({
        values: { hemoglobin: 13.4, cholesterol: 190 },
        sourceType: 'parsed',
        ingestion: {
          fileName: 'scan.pdf',
          extractionConfidence: 0.71,
          fieldConfidence: { hemoglobin: 0.9, cholesterol: 0.6 },
          parserWarnings: ['cholesterol low-confidence extraction'],
          correctedFields: ['cholesterol']
        }
      });

    expect(response.statusCode).toBe(201);
    expect(BloodReport.create).toHaveBeenCalledWith(expect.objectContaining({
      sourceType: 'parsed',
      ingestion: expect.objectContaining({
        fileName: 'scan.pdf',
        extractionConfidence: 0.71,
        correctedFields: ['cholesterol']
      })
    }));
  });
});
