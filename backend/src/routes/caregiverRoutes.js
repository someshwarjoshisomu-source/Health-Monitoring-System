const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { restrictTo } = require('../middleware/roleMiddleware');
const {
  getLinkedPatients,
  getPatientOverview,
  getPatientAlerts,
  emergencyAssist,
  getPatientTimeline,
  getPatientTasks,
  getPatientConsentHistory,
  getCaregiverPreferences,
  updateCaregiverPreferences,
  getCaregiverActivityLog
} = require('../controllers/caregiverController');

router.use(protect);
router.use(restrictTo('caregiver'));

router.get('/patients', getLinkedPatients);
router.get('/preferences', getCaregiverPreferences);
router.patch('/preferences', updateCaregiverPreferences);
router.get('/activity-log', getCaregiverActivityLog);
router.get('/patients/:id/overview', getPatientOverview);
router.get('/patients/:id/alerts', getPatientAlerts);
router.get('/patients/:id/timeline', getPatientTimeline);
router.get('/patients/:id/tasks', getPatientTasks);
router.get('/patients/:id/consent-history', getPatientConsentHistory);
router.post('/patients/:id/emergency-assist', emergencyAssist);

module.exports = router;
