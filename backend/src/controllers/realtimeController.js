const jwt = require('jsonwebtoken');
const User = require('../models/User');
const config = require('../config/env');
const { addClient, removeClient } = require('../services/realtimeHub');

const authenticateRealtimeRequest = async (req) => {
  const headerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  const queryToken = req.query?.token || null;
  const token = headerToken || queryToken;

  if (!token) return null;
  const decoded = jwt.verify(token, config.auth.jwtSecret);
  const user = await User.findById(decoded.id).select('-password');
  return user || null;
};

const streamEvents = async (req, res) => {
  try {
    const user = await authenticateRealtimeRequest(req);
    if (!user) {
      return res.status(401).json({ message: 'Not authorized for realtime stream' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    addClient({ userId: user.id, res });
    res.write('event: connected\n');
    res.write(`data: ${JSON.stringify({ ok: true, userId: user.id })}\n\n`);

    const keepAlive = setInterval(() => {
      res.write('event: ping\n');
      res.write(`data: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      removeClient({ userId: user.id, res });
      res.end();
    });

    return undefined;
  } catch {
    return res.status(401).json({ message: 'Not authorized for realtime stream' });
  }
};

module.exports = { streamEvents };
