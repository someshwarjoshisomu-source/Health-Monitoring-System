const dotenv = require('dotenv');

dotenv.config();

const parseNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const config = {
  app: {
    port: parseNumber(process.env.PORT, 5000),
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET || 'development-jwt-secret',
  },
  database: {
    mongoUri: process.env.MONGO_URI || '',
  },
  services: {
    ml: {
      baseUrl: process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000',
      timeoutMs: parseNumber(process.env.ML_TIMEOUT_MS, 3000),
    },
    push: {
      subject: process.env.PUSH_VAPID_SUBJECT || '',
      publicKey: process.env.PUSH_VAPID_PUBLIC_KEY || '',
      privateKey: process.env.PUSH_VAPID_PRIVATE_KEY || '',
    }
  },
};

module.exports = config;
