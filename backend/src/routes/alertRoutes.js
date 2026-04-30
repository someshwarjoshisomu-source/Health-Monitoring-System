const express = require('express');
const router = express.Router();
const { getAlerts, createSOS, resolveAlert } = require('../controllers/alertController');
const { protect } = require('../middleware/authMiddleware');

router.route('/')
  .get(protect, getAlerts);

router.post('/sos', protect, createSOS);
router.put('/:id/resolve', protect, resolveAlert);

module.exports = router;
