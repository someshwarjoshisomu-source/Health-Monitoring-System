const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { restrictTo } = require('../middleware/roleMiddleware');
const {
  generateReport,
  getReports,
  getReport,
  addReportComment,
  assignFollowUpTask,
  getFollowUpTasks,
  completeFollowUpTask
} = require('../controllers/reportController');

router.use(protect);

router.post('/generate', restrictTo('doctor'), generateReport);
router.get('/follow-up-tasks/list', getFollowUpTasks);
router.patch('/follow-up-tasks/:taskId/complete', restrictTo('patient'), completeFollowUpTask);
router.get('/', getReports);
router.post('/:id/comments', restrictTo('doctor'), addReportComment);
router.post('/:id/follow-up-tasks', restrictTo('doctor'), assignFollowUpTask);
router.get('/:id', getReport);

module.exports = router;
