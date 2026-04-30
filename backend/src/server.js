const express = require('express');
const cors = require('cors');
const config = require('./config/env');
const connectDB = require('./config/db');
const {
  requestIdMiddleware,
  apiLogger,
  errorLogger,
  attachRequestLoggers
} = require('./middleware/logger');

// Connect to Database
connectDB();

const app = express();

// Core Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Logging Middleware
app.use(requestIdMiddleware);
app.use(apiLogger);
app.use(attachRequestLoggers);

// Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/health', require('./routes/healthRoutes'));
app.use('/api/alerts', require('./routes/alertRoutes'));
app.use('/api/medications', require('./routes/medicationRoutes'));
app.use('/api/blood-reports', require('./routes/bloodReportRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));
app.use('/api/doctor', require('./routes/doctorRoutes'));
app.use('/api/caregiver', require('./routes/caregiverRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/chat', require('./routes/chatRoutes'));
app.use('/api/realtime', require('./routes/realtimeRoutes'));

// Basic Route for testing
app.get('/', (req, res) => {
  res.send('Health Monitoring API is running...');
});

// Error logging middleware (must be after routes)
app.use(errorLogger);

// Centralized error handler
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    message: err.message || 'Internal Server Error',
    requestId: req.requestId
  });
});

const PORT = config.app.port;

// Export app for testing purposes
if (require.main === module) {
  // Start reminder scheduler
  const { startReminderScheduler } = require('./scheduler/reminderCron');
  startReminderScheduler();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
