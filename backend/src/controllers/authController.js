const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const config = require('../config/env');
const { resolveTimeZone } = require('../utils/healthSchedule');

const ALLOWED_ROLES = ['patient', 'doctor', 'caregiver'];
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Generate JWT
const generateToken = (id) => {
  return jwt.sign({ id }, config.auth.jwtSecret, {
    expiresIn: '30d',
  });
};

const sanitizeUser = (user) => ({
  _id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  timezone: user.timezone || 'UTC',
  healthLogSchedule: user.role === 'patient'
    ? user.healthLogSchedule
    : null,
  linkedDoctor: user.role === 'patient' ? user.doctorId || null : null,
  linkedPatients: user.role === 'doctor' ? (user.patients || []) : [],
  linkedCaregivers: user.role === 'patient' ? (user.caregivers || []) : [],
  caredPatients: user.role === 'caregiver' ? (user.caredPatients || []) : []
});

const normalizeSchedule = (schedule = {}) => {
  const morningTime = schedule.morningTime || '08:00';
  const eveningTime = schedule.eveningTime || '21:00';
  const reminderLeadMinutes = Number.isFinite(Number(schedule.reminderLeadMinutes))
    ? Number(schedule.reminderLeadMinutes)
    : 5;

  if (!TIME_PATTERN.test(morningTime) || !TIME_PATTERN.test(eveningTime)) {
    const error = new Error('Health log times must use HH:mm format');
    error.statusCode = 400;
    throw error;
  }

  if (morningTime === eveningTime) {
    const error = new Error('Morning and evening health log times must be different');
    error.statusCode = 400;
    throw error;
  }

  if (reminderLeadMinutes < 0 || reminderLeadMinutes > 60) {
    const error = new Error('Reminder lead time must be between 0 and 60 minutes');
    error.statusCode = 400;
    throw error;
  }

  return { morningTime, eveningTime, reminderLeadMinutes };
};

// @desc    Register new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  try {
    const { name, email, password, role, timezone, healthLogSchedule } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Please add all fields' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedRole = role || 'patient';

    if (!ALLOWED_ROLES.includes(normalizedRole)) {
      return res.status(400).json({ message: 'Invalid role selected' });
    }

    // Check if user exists
    const userExists = await User.findOne({ email: normalizedEmail });

    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Hash password with bcrypt (12 salt rounds for strong security)
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const schedule = normalizedRole === 'patient'
      ? normalizeSchedule(healthLogSchedule)
      : undefined;

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: normalizedRole,
      timezone: resolveTimeZone(timezone),
      healthLogSchedule: schedule
    });

    if (user) {
      if (req.logAction) {
        req.logAction('user.registered', {
          targetUserId: user._id.toString(),
          role: user.role,
          timezone: user.timezone || 'UTC'
        });
      }

      res.status(201).json({
        ...sanitizeUser(user),
        token: generateToken(user._id),
      });
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

// @desc    Authenticate a user
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email?.trim().toLowerCase();

    // Check for user email
    const user = await User.findOne({ email: normalizedEmail }).select('+password');

    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Compare password using bcrypt (handles salt extraction automatically)
    const isMatch = await bcrypt.compare(password, user.password);

    if (isMatch) {
      const hydratedUser = await User.findById(user._id)
        .populate('doctorId', 'name email')
        .populate('patients', 'name email timezone healthLogSchedule')
        .populate('caregivers', 'name email')
        .populate('caredPatients', 'name email timezone healthLogSchedule');

      if (req.logAction) {
        req.logAction('user.logged_in', {
          targetUserId: user._id.toString(),
          role: user.role
        });
      }

      res.json({
        ...sanitizeUser(hydratedUser),
        token: generateToken(user._id),
      });
    } else {
      res.status(401).json({ message: 'Invalid credentials' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get current authenticated user
// @route   GET /api/auth/me
// @access  Private
const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .populate('doctorId', 'name email')
      .populate('patients', 'name email timezone healthLogSchedule')
      .populate('caregivers', 'name email')
      .populate('caredPatients', 'name email timezone healthLogSchedule');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (req.logAction) {
      req.logAction('user.session_loaded', {
        targetUserId: user._id.toString(),
        role: user.role
      });
    }

    res.status(200).json(sanitizeUser(user));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  registerUser,
  loginUser,
  getCurrentUser,
};
