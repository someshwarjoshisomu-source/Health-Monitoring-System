const mongoose = require('mongoose');
const config = require('./env');
const { logSystem, logError } = require('../utils/logger');

const connectDB = async () => {
  try {
    if (!config.database.mongoUri) {
      throw new Error('MONGO_URI is not configured');
    }

    const conn = await mongoose.connect(config.database.mongoUri);
    logSystem({
      event: 'database_connected',
      host: conn.connection.host
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    logError({
      requestId: 'system',
      userId: 'system',
      method: 'SYSTEM',
      url: 'mongodb.connect',
      statusCode: 500,
      message: error.message,
      stack: error.stack
    });
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
