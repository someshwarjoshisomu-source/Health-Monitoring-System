const Alert = require('../models/Alert');
const { createAlertIfNotExists } = require('../services/alertService');

const isLinkedDoctorForUser = (user, ownerId) => (
  user.role === 'doctor' &&
  Array.isArray(user.patients) &&
  user.patients.some((patientId) => patientId.toString() === ownerId.toString())
);

// @desc    Get alerts for a user
// @route   GET /api/alerts
// @access  Private
const getAlerts = async (req, res) => {
  try {
    let query = { user: req.user.id };

    if (req.user.role === 'doctor') {
      if (!Array.isArray(req.user.patients) || req.user.patients.length === 0) {
        query = { user: req.user.id };
      } else {
        query = {
          $or: [
            { user: req.user.id },
            { user: { $in: req.user.patients } }
          ]
        };
      }
    }

    const alerts = await Alert.find(query).sort({ createdAt: -1 });
    res.status(200).json(alerts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create an SOS alert
// @route   POST /api/alerts/sos
// @access  Private
const createSOS = async (req, res) => {
  try {
    const alert = await createAlertIfNotExists({
      user: req.user.id,
      type: 'SOS',
      priority: 'HIGH',
      category: 'sos',
      message: 'Emergency SOS triggered by user!'
    });
    
    res.status(201).json(alert);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Mark alert as resolved
// @route   PUT /api/alerts/:id/resolve
// @access  Private
const resolveAlert = async (req, res) => {
  try {
    const alert = await Alert.findById(req.params.id);
    if (!alert) return res.status(404).json({ message: 'Alert not found' });

    const isOwner = alert.user.toString() === req.user.id;
    const isLinkedDoctor = isLinkedDoctorForUser(req.user, alert.user);

    if (!isOwner && !isLinkedDoctor) {
      return res.status(403).json({ message: 'Not authorized to resolve this alert' });
    }

    alert.status = 'Resolved';
    alert.resolvedAt = new Date();
    await alert.save();

    res.status(200).json(alert);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getAlerts,
  createSOS,
  resolveAlert
};
