const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { restrictTo } = require('../middleware/roleMiddleware');
const {
  linkPatient,
  getLinkedPatients,
  getLinkedDoctors,
  getLinkedCaregivers,
  unlinkPatient,
  updateMySettings,
  getMyTimeline,
  createAndLinkCaregiver,
  linkCaregiver,
  unlinkCaregiver
} = require('../controllers/userController');

router.use(protect);

router.post('/link', restrictTo('doctor'), linkPatient);
router.get('/linked-patients', restrictTo('doctor'), getLinkedPatients);
router.get('/linked-doctors', restrictTo('patient'), getLinkedDoctors);
router.get('/caregivers', restrictTo('patient'), getLinkedCaregivers);
router.post('/caregivers/create', restrictTo('patient'), createAndLinkCaregiver);
router.post('/caregivers/link', restrictTo('patient'), linkCaregiver);
router.delete('/caregivers/:id', restrictTo('patient'), unlinkCaregiver);
router.delete('/unlink/:id', restrictTo('doctor'), unlinkPatient);
router.patch('/me-settings', restrictTo('patient'), updateMySettings);
router.get('/me/timeline', restrictTo('patient'), getMyTimeline);

module.exports = router;
