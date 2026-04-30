const express = require('express');
const router = express.Router();
const { streamEvents } = require('../controllers/realtimeController');

router.get('/stream', streamEvents);

module.exports = router;
