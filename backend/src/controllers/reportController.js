const DoctorReport = require('../models/DoctorReport');
const User = require('../models/User');
const FollowUpTask = require('../models/FollowUpTask');
const { summarizeDoctorReportViaMl } = require('../services/mlService');
const { createAlertIfNotExists } = require('../services/alertService');

const isLinkedDoctorForUser = (user, ownerId) => (
  user.role === 'doctor' &&
  Array.isArray(user.patients) &&
  user.patients.some((patientId) => patientId.toString() === ownerId.toString())
);

const generateReport = async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ message: 'Only doctors can generate reports' });
    }

    const { patientId, symptoms, healthData, notes } = req.body;

    if (!patientId) {
      return res.status(400).json({ message: 'Please select a patient' });
    }

    if (!symptoms || symptoms.length === 0) {
      return res.status(400).json({ message: 'Please provide at least one symptom' });
    }

    if (!Array.isArray(req.user.patients) || !req.user.patients.some((id) => id.toString() === patientId)) {
      return res.status(403).json({ message: 'You can only generate reports for linked patients' });
    }

    const patient = await User.findById(patientId).select('name role');
    if (!patient || patient.role !== 'patient') {
      return res.status(404).json({ message: 'Selected patient not found' });
    }

    const mlReport = await summarizeDoctorReportViaMl({
      symptoms,
      healthData: healthData || {},
      patientName: patient.name,
      requestId: req.requestId,
      logPrediction: req.logPrediction
    });

    const report = mlReport ? mlReport.report : buildReport(patient, symptoms, healthData, notes);
    const summary = mlReport ? mlReport.summary : buildSummary(symptoms, healthData);
    const systemState = mlReport ? mlReport.systemState : getState(symptoms, healthData);

    if (req.logPrediction && !mlReport) {
      req.logPrediction({ type: 'report', input: { symptoms, healthData }, output: { systemState } });
    }

    const doc = await DoctorReport.create({
      doctor: req.user.id,
      user: patientId,
      symptoms,
      healthData: healthData || {},
      notes: notes || '',
      report, summary, systemState
    });
    res.status(201).json(doc);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const buildReport = (user, symptoms, hd, notes) => {
  hd = hd || {};
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const patientInfo = `Patient: ${user.name}\nDate: ${date}\nType: Health Monitoring Assessment`;
  const symptomsStr = symptoms.map((s, i) => `${i + 1}. ${s.charAt(0).toUpperCase() + s.slice(1)}`).join('\n');

  const obs = [];
  if (hd.heartRate) obs.push(`Heart Rate: ${hd.heartRate} bpm (${hd.heartRate > 100 ? 'ELEVATED' : hd.heartRate < 60 ? 'LOW' : 'NORMAL'})`);
  if (hd.bloodPressure) obs.push(`Blood Pressure: ${hd.bloodPressure} mmHg`);
  if (hd.sleep !== undefined) obs.push(`Sleep: ${hd.sleep} hrs (${hd.sleep < 5 ? 'INSUFFICIENT' : 'ADEQUATE'})`);
  if (hd.activity !== undefined) obs.push(`Activity: ${hd.activity} min (${hd.activity < 15 ? 'SEDENTARY' : 'MODERATE'})`);

  const riskFlags = [];
  if (hd.heartRate > 100) riskFlags.push('Elevated heart rate');
  if (hd.sleep < 4) riskFlags.push('Critically insufficient sleep');
  if (hd.activity < 10) riskFlags.push('Sedentary lifestyle risk');
  const critical = ['chest pain', 'difficulty breathing', 'fainting'];
  symptoms.forEach(s => { if (critical.some(c => s.toLowerCase().includes(c))) riskFlags.push(`Critical: ${s}`); });

  const recs = [];
  if (riskFlags.length > 0) recs.push('Consult a physician promptly');
  if (hd.heartRate > 100) recs.push('Monitor heart rate; avoid stimulants');
  if (hd.sleep < 6) recs.push('Improve sleep hygiene; target 7-9 hours');
  if (hd.activity < 30) recs.push('Increase daily activity to 30+ minutes');
  if (recs.length === 0) { recs.push('Continue current practices'); recs.push('Routine follow-up in 3 months'); }

  return { patientInfo, symptoms: symptomsStr, observations: obs.join('\n') || 'No data provided.', riskFlags, recommendations: recs };
};

const buildSummary = (symptoms, hd) => {
  hd = hd || {};
  const risk = (hd.heartRate > 100 || (hd.sleep && hd.sleep < 4)) ? 'elevated' : 'within expected parameters';
  return `Patient presents with ${symptoms.join(', ')}. Risk assessment: ${risk}. Continued monitoring recommended.`;
};

const getState = (symptoms, hd) => {
  hd = hd || {};
  const crit = ['chest pain', 'difficulty breathing', 'fainting'];
  if (symptoms.some(s => crit.some(c => s.toLowerCase().includes(c)))) return 'Emergency';
  if (hd.heartRate > 120 || (hd.sleep && hd.sleep < 3)) return 'Critical';
  if (hd.heartRate > 100 || (hd.sleep && hd.sleep < 5)) return 'Warning';
  return 'Normal';
};

const getReports = async (req, res) => {
  try {
    const query = req.user.role === 'doctor' ? {} : { user: req.user.id };

    if (req.user.role === 'doctor') {
      if (!req.query.patientId) {
        return res.status(400).json({ message: 'patientId is required for doctor report queries' });
      }

      if (!req.user.patients.some((p) => p.toString() === req.query.patientId)) {
        return res.status(403).json({ message: 'Patient not linked' });
      }

      query.user = req.query.patientId;
    }

    const reports = await DoctorReport.find(query)
      .sort({ createdAt: -1 })
      .populate('doctor', 'name email')
      .populate('user', 'name email');

    res.status(200).json(reports);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const getReport = async (req, res) => {
  try {
    const report = await DoctorReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found' });
    const isOwner = report.user.toString() === req.user.id;
    const isLinkedDoctor = isLinkedDoctorForUser(req.user, report.user);

    if (!isOwner && !isLinkedDoctor) {
      return res.status(403).json({ message: 'Not authorized to access this report' });
    }

    res.status(200).json(report);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const addReportComment = async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ message: 'Only doctors can add report comments' });
    }

    const report = await DoctorReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found' });

    if (!req.user.patients.some((patientId) => patientId.toString() === report.user.toString())) {
      return res.status(403).json({ message: 'Patient not linked' });
    }

    const commentText = String(req.body.comment || '').trim();
    if (!commentText) {
      return res.status(400).json({ message: 'Comment is required' });
    }

    report.comments.push({
      doctor: req.user.id,
      comment: commentText
    });
    await report.save();

    if (req.logAction) {
      req.logAction('report.comment_added', {
        reportId: report._id.toString(),
        patientId: report.user.toString()
      });
    }

    await createAlertIfNotExists({
      user: report.user,
      type: 'Health Check',
      priority: 'LOW',
      category: 'system',
      dedupeKey: `report-comment:${report._id}:${report.comments.length}`,
      message: 'Your doctor added a follow-up comment to your report.'
    });

    res.status(201).json(report.comments[report.comments.length - 1]);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const assignFollowUpTask = async (req, res) => {
  try {
    if (req.user.role !== 'doctor') {
      return res.status(403).json({ message: 'Only doctors can assign follow-up tasks' });
    }

    const report = await DoctorReport.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found' });

    if (!req.user.patients.some((patientId) => patientId.toString() === report.user.toString())) {
      return res.status(403).json({ message: 'Patient not linked' });
    }

    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;

    if (!title || !dueDate || Number.isNaN(dueDate.getTime())) {
      return res.status(400).json({ message: 'title and valid dueDate are required' });
    }

    const task = await FollowUpTask.create({
      report: report._id,
      patient: report.user,
      doctor: req.user.id,
      title,
      description,
      dueDate
    });

    if (req.logAction) {
      req.logAction('followup_task.assigned', {
        taskId: task._id.toString(),
        reportId: report._id.toString(),
        patientId: report.user.toString()
      });
    }

    await createAlertIfNotExists({
      user: report.user,
      type: 'Health Check',
      priority: 'MEDIUM',
      category: 'system',
      dedupeKey: `followup-task:${task._id}`,
      message: `New follow-up task assigned: ${task.title}`
    });

    res.status(201).json(task);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getFollowUpTasks = async (req, res) => {
  try {
    if (req.user.role === 'patient') {
      const tasks = await FollowUpTask.find({ patient: req.user.id })
        .sort({ createdAt: -1 })
        .populate('doctor', 'name email');
      return res.status(200).json(tasks);
    }

    if (req.user.role === 'doctor') {
      const patientId = req.query.patientId;
      if (!patientId) {
        return res.status(400).json({ message: 'patientId is required for doctor task queries' });
      }
      if (!req.user.patients.some((id) => id.toString() === patientId)) {
        return res.status(403).json({ message: 'Patient not linked' });
      }

      const tasks = await FollowUpTask.find({ patient: patientId })
        .sort({ createdAt: -1 })
        .populate('patient', 'name email');
      return res.status(200).json(tasks);
    }

    return res.status(403).json({ message: 'Not authorized' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const completeFollowUpTask = async (req, res) => {
  try {
    const task = await FollowUpTask.findById(req.params.taskId);
    if (!task) return res.status(404).json({ message: 'Task not found' });

    if (req.user.role !== 'patient' || task.patient.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Only owning patient can complete task' });
    }

    task.status = 'completed';
    task.completedAt = new Date();
    await task.save();

    if (req.logAction) {
      req.logAction('followup_task.completed', {
        taskId: task._id.toString(),
        patientId: req.user.id,
        reportId: task.report.toString()
      });
    }

    await createAlertIfNotExists({
      user: task.doctor,
      type: 'Health Check',
      priority: 'LOW',
      category: 'system',
      dedupeKey: `followup-task-complete:${task._id}`,
      message: `Patient completed follow-up task: ${task.title}`
    });

    res.status(200).json(task);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  generateReport,
  getReports,
  getReport,
  addReportComment,
  assignFollowUpTask,
  getFollowUpTasks,
  completeFollowUpTask
};
