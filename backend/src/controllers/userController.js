const User = require('../models/User');
const CaregiverConsentHistory = require('../models/CaregiverConsentHistory');
const bcrypt = require('bcryptjs');
const { resolveTimeZone } = require('../utils/healthSchedule');
const { parsePagination, getTimelineForUser } = require('../services/timelineService');

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

const buildPatientSummary = (patient) => ({
  _id: patient._id,
  name: patient.name,
  email: patient.email,
  timezone: patient.timezone || 'UTC',
  healthLogSchedule: patient.healthLogSchedule || null,
});

const buildCaregiverSummary = (caregiver) => ({
  _id: caregiver._id,
  name: caregiver.name,
  email: caregiver.email
});

const linkCaregiverToPatient = async ({ patient, caregiver }) => {
  const isAlreadyLinked = patient.caregivers?.some((id) => id.toString() === caregiver._id.toString());
  if (isAlreadyLinked) {
    return false;
  }

  patient.caregivers.push(caregiver._id);
  caregiver.caredPatients.push(patient._id);

  await Promise.all([patient.save(), caregiver.save()]);
  await CaregiverConsentHistory.create({
    patient: patient._id,
    caregiver: caregiver._id,
    action: 'linked',
    actorRole: 'patient',
    metadata: {
      patientEmail: patient.email,
      caregiverEmail: caregiver.email
    }
  });
  return true;
};

// @desc    Doctor links a patient by email
// @route   POST /api/users/link
const linkPatient = async (req, res) => {
  try {
    const { patientEmail } = req.body;
    if (!patientEmail) return res.status(400).json({ message: 'Please provide patient email' });

    const normalizedEmail = patientEmail.trim().toLowerCase();
    const patient = await User.findOne({ email: normalizedEmail, role: 'patient' });
    if (!patient) return res.status(404).json({ message: 'Patient not found' });

    if (patient._id.toString() === req.user.id) {
      return res.status(400).json({ message: 'Doctors cannot link themselves as patients' });
    }

    if (patient.doctorId) {
      if (patient.doctorId.toString() === req.user.id) {
        return res.status(400).json({ message: 'Patient already linked to you' });
      }

      return res.status(409).json({
        message: 'Patient is already linked to another doctor'
      });
    }

    // Set ownership on both sides
    patient.doctorId = req.user.id;
    await patient.save();

    const doctor = await User.findById(req.user.id);
    if (!doctor.patients.some((linkedPatientId) => linkedPatientId.toString() === patient._id.toString())) {
      doctor.patients.push(patient._id);
      await doctor.save();
    }

    if (req.logAction) {
      req.logAction('doctor.patient_linked', {
        doctorId: req.user.id,
        patientId: patient._id.toString(),
        patientEmail: patient.email
      });
    }

    res.status(200).json({
      message: `Patient ${patient.name} linked successfully`,
      patient: buildPatientSummary(patient)
    });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get linked patients (doctor)
const getLinkedPatients = async (req, res) => {
  try {
    const doctor = await User.findById(req.user.id)
      .populate('patients', 'name email timezone healthLogSchedule');

    res.status(200).json(doctor.patients.map(buildPatientSummary));
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Get linked doctors (patient)
const getLinkedDoctors = async (req, res) => {
  try {
    const patient = await User.findById(req.user.id).populate('doctorId', 'name email');
    res.status(200).json(patient.doctorId ? [patient.doctorId] : []);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Unlink patient (doctor)
const unlinkPatient = async (req, res) => {
  try {
    const patient = await User.findById(req.params.id);
    if (!patient) return res.status(404).json({ message: 'Patient not found' });
    if (!patient.doctorId || patient.doctorId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Patient is not linked to you' });
    }

    patient.doctorId = null;
    await patient.save();

    const doctor = await User.findById(req.user.id);
    doctor.patients = doctor.patients.filter(p => p.toString() !== req.params.id);
    await doctor.save();

    if (req.logAction) {
      req.logAction('doctor.patient_unlinked', {
        doctorId: req.user.id,
        patientId: patient._id.toString(),
        patientEmail: patient.email
      });
    }

    res.status(200).json({ message: 'Patient unlinked' });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// @desc    Update patient timezone and health log schedule
// @route   PATCH /api/users/me-settings
const updateMySettings = async (req, res) => {
  try {
    const { timezone, healthLogSchedule } = req.body;

    const patient = await User.findById(req.user.id);
    if (!patient) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (patient.role !== 'patient') {
      return res.status(403).json({ message: 'Only patients can update these settings' });
    }

    if (typeof timezone === 'string' && timezone.trim()) {
      patient.timezone = resolveTimeZone(timezone);
    }

    if (healthLogSchedule) {
      const morningTime = healthLogSchedule.morningTime || patient.healthLogSchedule?.morningTime || '08:00';
      const eveningTime = healthLogSchedule.eveningTime || patient.healthLogSchedule?.eveningTime || '21:00';
      const reminderLeadMinutes = Number.isFinite(Number(healthLogSchedule.reminderLeadMinutes))
        ? Number(healthLogSchedule.reminderLeadMinutes)
        : (patient.healthLogSchedule?.reminderLeadMinutes ?? 5);

      if (!TIME_PATTERN.test(morningTime) || !TIME_PATTERN.test(eveningTime)) {
        return res.status(400).json({ message: 'Health log times must use HH:mm format' });
      }

      if (morningTime === eveningTime) {
        return res.status(400).json({ message: 'Morning and evening health log times must be different' });
      }

      if (reminderLeadMinutes < 0 || reminderLeadMinutes > 60) {
        return res.status(400).json({ message: 'Reminder lead time must be between 0 and 60 minutes' });
      }

      patient.healthLogSchedule = {
        morningTime,
        eveningTime,
        reminderLeadMinutes
      };
    }

    await patient.save();

    res.status(200).json({
      _id: patient.id,
      name: patient.name,
      email: patient.email,
      role: patient.role,
      timezone: patient.timezone || 'UTC',
      healthLogSchedule: patient.healthLogSchedule,
      linkedDoctor: patient.doctorId || null,
      linkedPatients: []
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get patient own unified care timeline
// @route   GET /api/users/me/timeline
const getMyTimeline = async (req, res) => {
  try {
    const patient = await User.findById(req.user.id).select('role');
    if (!patient || patient.role !== 'patient') {
      return res.status(403).json({ message: 'Only patients can access this timeline' });
    }

    const { page, limit } = parsePagination(req.query);
    const timeline = await getTimelineForUser({
      userId: req.user.id,
      eventType: req.query.eventType,
      page,
      limit
    });

    res.status(200).json(timeline);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Patient links a caregiver by email
// @route   POST /api/users/caregivers/link
const linkCaregiver = async (req, res) => {
  try {
    const { caregiverEmail } = req.body;
    if (!caregiverEmail) {
      return res.status(400).json({ message: 'Please provide caregiver email' });
    }

    const normalizedEmail = caregiverEmail.trim().toLowerCase();
    const caregiver = await User.findOne({ email: normalizedEmail, role: 'caregiver' });
    if (!caregiver) {
      return res.status(404).json({ message: 'Caregiver not found' });
    }

    const patient = await User.findById(req.user.id);
    if (!patient || patient.role !== 'patient') {
      return res.status(403).json({ message: 'Only patients can link caregivers' });
    }

    if (caregiver._id.toString() === patient._id.toString()) {
      return res.status(400).json({ message: 'You cannot link yourself as caregiver' });
    }

    const linked = await linkCaregiverToPatient({ patient, caregiver });
    if (!linked) {
      return res.status(400).json({ message: 'Caregiver already linked to you' });
    }

    res.status(200).json({
      message: `Caregiver ${caregiver.name} linked successfully`,
      caregiver: buildCaregiverSummary(caregiver)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Patient creates a caregiver account and links it
// @route   POST /api/users/caregivers/create
const createAndLinkCaregiver = async (req, res) => {
  try {
    const patient = await User.findById(req.user.id);
    if (!patient || patient.role !== 'patient') {
      return res.status(403).json({ message: 'Only patients can create caregivers' });
    }

    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '').trim();

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'name, email, and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role !== 'caregiver') {
        return res.status(409).json({ message: 'Email already exists for a non-caregiver account' });
      }

      const linked = await linkCaregiverToPatient({ patient, caregiver: existing });
      if (!linked) {
        return res.status(400).json({ message: 'Caregiver already linked to you' });
      }

      return res.status(200).json({
        message: 'Existing caregiver linked successfully',
        caregiver: buildCaregiverSummary(existing),
        credentials: {
          email,
          password
        }
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const caregiver = await User.create({
      name,
      email,
      password: hashedPassword,
      role: 'caregiver',
      timezone: patient.timezone || 'UTC'
    });

    await linkCaregiverToPatient({ patient, caregiver });

    return res.status(201).json({
      message: 'Caregiver account created and linked successfully',
      caregiver: buildCaregiverSummary(caregiver),
      credentials: {
        email,
        password
      }
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Patient unlinks caregiver
// @route   DELETE /api/users/caregivers/:id
const unlinkCaregiver = async (req, res) => {
  try {
    const patient = await User.findById(req.user.id);
    if (!patient || patient.role !== 'patient') {
      return res.status(403).json({ message: 'Only patients can unlink caregivers' });
    }

    const caregiver = await User.findById(req.params.id);
    if (!caregiver || caregiver.role !== 'caregiver') {
      return res.status(404).json({ message: 'Caregiver not found' });
    }

    const isLinked = patient.caregivers?.some((id) => id.toString() === caregiver._id.toString());
    if (!isLinked) {
      return res.status(403).json({ message: 'Caregiver is not linked to you' });
    }

    patient.caregivers = patient.caregivers.filter((id) => id.toString() !== caregiver._id.toString());
    caregiver.caredPatients = caregiver.caredPatients.filter((id) => id.toString() !== patient._id.toString());

    await Promise.all([patient.save(), caregiver.save()]);
    await CaregiverConsentHistory.create({
      patient: patient._id,
      caregiver: caregiver._id,
      action: 'unlinked',
      actorRole: 'patient',
      metadata: {
        patientEmail: patient.email,
        caregiverEmail: caregiver.email
      }
    });
    res.status(200).json({ message: 'Caregiver unlinked' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Patient gets linked caregivers
// @route   GET /api/users/caregivers
const getLinkedCaregivers = async (req, res) => {
  try {
    const patient = await User.findById(req.user.id).populate('caregivers', 'name email');
    if (!patient || patient.role !== 'patient') {
      return res.status(403).json({ message: 'Only patients can view linked caregivers' });
    }

    res.status(200).json((patient.caregivers || []).map(buildCaregiverSummary));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  linkPatient,
  getLinkedPatients,
  getLinkedDoctors,
  unlinkPatient,
  updateMySettings,
  getMyTimeline,
  createAndLinkCaregiver,
  linkCaregiver,
  unlinkCaregiver,
  getLinkedCaregivers
};
