const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { restrictTo } = require('../middleware/roleMiddleware');
const { listConversations, sendMessage, getMessages, sendTyping } = require('../controllers/chatController');

router.use(protect);
router.use(restrictTo('doctor', 'patient'));

router.get('/conversations', listConversations);
router.post('/messages', sendMessage);
router.post('/typing', sendTyping);
router.get('/conversations/:id/messages', getMessages);

module.exports = router;
