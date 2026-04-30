const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { restrictTo } = require('../middleware/roleMiddleware');
const {
  getPatients,
  getTriageInbox,
  getPatientTimeline,
  getPatientHealth,
  getPatientAlerts,
  getPatientReports,
  getPatientBloodReports,
  getPatientAdherence,
  getPatientOverview
} = require('../controllers/doctorController');

router.use(protect);
router.use(restrictTo('doctor'));

router.get('/patients', getPatients);
router.get('/triage', getTriageInbox);
router.get('/patients/:id/overview', getPatientOverview);
router.get('/patients/:id/timeline', getPatientTimeline);
router.get('/patients/:id/health', getPatientHealth);
router.get('/patients/:id/alerts', getPatientAlerts);
router.get('/patients/:id/reports', getPatientReports);
router.get('/patients/:id/blood-reports', getPatientBloodReports);
router.get('/patients/:id/adherence', getPatientAdherence);

module.exports = router;
