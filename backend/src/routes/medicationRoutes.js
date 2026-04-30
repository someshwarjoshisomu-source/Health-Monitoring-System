const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { restrictTo } = require('../middleware/roleMiddleware');
const {
  getMedications, addMedication, updateMedication,
  deleteMedication, getTodaySchedule, takeDose, snoozeDose, skipDose, getAdherence
} = require('../controllers/medicationController');

router.use(protect);
router.use(restrictTo('patient'));

router.route('/').get(getMedications).post(addMedication);
router.get('/today', getTodaySchedule);
router.get('/adherence', getAdherence);
router.route('/:id').put(updateMedication).delete(deleteMedication);
router.post('/:id/take', takeDose);
router.post('/:id/snooze', snoozeDose);
router.post('/:id/skip', skipDose);

module.exports = router;
