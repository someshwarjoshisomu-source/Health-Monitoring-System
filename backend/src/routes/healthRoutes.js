const express = require('express');
const router = express.Router();
const { getHealthData, getHealthSummary, getRetentionMetrics, addHealthData } = require('../controllers/healthController');
const { protect } = require('../middleware/authMiddleware');
const { restrictTo } = require('../middleware/roleMiddleware');

router.use(protect);
router.use(restrictTo('patient'));

router.get('/summary', getHealthSummary);
router.get('/retention', getRetentionMetrics);
router.route('/')
  .get(getHealthData)
  .post(addHealthData);

module.exports = router;
