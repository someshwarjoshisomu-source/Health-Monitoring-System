const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { analyzeBloodReport, parseBloodReportUpload, getBloodReports, getBloodReport } = require('../controllers/bloodReportController');

router.use(protect);

router.post('/parse-upload', parseBloodReportUpload);
router.post('/analyze', analyzeBloodReport);
router.get('/', getBloodReports);
router.get('/:id', getBloodReport);

module.exports = router;
