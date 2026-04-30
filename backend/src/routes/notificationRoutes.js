const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getNotificationStatus,
  subscribeToPush,
  unsubscribeFromPush
} = require('../controllers/notificationController');

router.use(protect);

router.get('/status', getNotificationStatus);
router.post('/subscriptions', subscribeToPush);
router.delete('/subscriptions', unsubscribeFromPush);

module.exports = router;
