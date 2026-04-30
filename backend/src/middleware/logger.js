const { randomUUID } = require('crypto');
const { logApi, logError, logPrediction, logAction } = require('../utils/logger');

const requestIdMiddleware = (req, res, next) => {
  req.requestId = randomUUID();
  req.requestStartedAt = Date.now();
  res.setHeader('X-Request-Id', req.requestId);
  next();
};

const apiLogger = (req, res, next) => {
  res.on('finish', () => {
    logApi({
      requestId: req.requestId,
      userId: req.user ? req.user.id : 'anonymous',
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      responseTimeMs: Date.now() - req.requestStartedAt,
      ip: req.ip,
      userAgent: req.headers['user-agent'] || ''
    });
  });

  next();
};

const errorLogger = (err, req, res, next) => {
  logError({
    requestId: req.requestId || '-',
    userId: req.user ? req.user.id : 'anonymous',
    method: req.method,
    url: req.originalUrl,
    statusCode: err.statusCode || 500,
    message: err.message,
    stack: err.stack
  });
  next(err);
};

const attachRequestLoggers = (req, res, next) => {
  req.logPrediction = (data) => {
    logPrediction({
      requestId: req.requestId,
      userId: req.user ? req.user.id : 'anonymous',
      ...data
    });
  };

  req.logAction = (action, details = {}) => {
    logAction({
      requestId: req.requestId,
      userId: req.user ? req.user.id : 'anonymous',
      action,
      method: req.method,
      url: req.originalUrl,
      details
    });
  };

  next();
};

module.exports = {
  requestIdMiddleware,
  apiLogger,
  errorLogger,
  attachRequestLoggers
};
