const jwt = require('jsonwebtoken');
const User = require('../models/User');
const config = require('../config/env');
const { logAction, logError } = require('../utils/logger');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, config.auth.jwtSecret);

      // Get user from the token
      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) {
        logAction({
          requestId: req.requestId || '-',
          userId: decoded.id || 'unknown',
          action: 'auth.user_missing',
          method: req.method,
          url: req.originalUrl,
          details: {}
        });
        return res.status(401).json({ message: 'Not authorized, user not found' });
      }

      return next();
    } catch (error) {
      logError({
        requestId: req.requestId || '-',
        userId: 'anonymous',
        method: req.method,
        url: req.originalUrl,
        statusCode: 401,
        message: error.message,
        stack: error.stack
      });
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  return res.status(401).json({ message: 'Not authorized, no token' });
};

module.exports = { protect };
