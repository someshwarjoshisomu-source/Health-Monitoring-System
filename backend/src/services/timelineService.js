const HealthRecord = require('../models/HealthRecord');
const MedicationLog = require('../models/MedicationLog');
const BloodReport = require('../models/BloodReport');
const Alert = require('../models/Alert');
const DoctorReport = require('../models/DoctorReport');

const ALLOWED_EVENT_TYPES = new Set([
  'health_log',
  'medication',
  'blood_report',
  'alert',
  'doctor_report'
]);

const parseFilters = (eventType) => {
  if (!eventType) {
    return [...ALLOWED_EVENT_TYPES];
  }

  const requested = String(eventType)
    .split(',')
    .map((type) => type.trim())
    .filter((type) => ALLOWED_EVENT_TYPES.has(type));

  return requested.length ? requested : [...ALLOWED_EVENT_TYPES];
};

const toSeverity = (value, map) => map[value] || 'info';

const buildHealthEvents = (records) => records.map((record) => ({
  id: `health:${record._id}`,
  eventType: 'health_log',
  occurredAt: record.createdAt,
  severity: toSeverity(record.riskLevel, { High: 'critical', Medium: 'warning', Low: 'normal' }),
  sourceLabel: 'Health Check-In',
  title: `${record.logSlot === 'evening' ? 'Evening' : 'Morning'} check-in logged`,
  description: `HR ${record.heartRate} bpm, Sleep ${record.sleep}h, Activity ${record.activity} min`,
  metadata: {
    logSlot: record.logSlot,
    localDate: record.localDate,
    riskLevel: record.riskLevel || 'Unknown',
    entrySource: record.entrySource || 'manual'
  }
}));

const buildMedicationEvents = (logs) => logs.map((log) => ({
  id: `medication:${log._id}`,
  eventType: 'medication',
  occurredAt: log.takenAt || log.scheduledTime,
  severity: toSeverity(log.status, { missed: 'critical', skipped: 'warning', taken: 'normal', pending: 'info' }),
  sourceLabel: 'Medication',
  title: `${log.medication?.name || 'Medication'} ${log.status}`,
  description: `Scheduled ${new Date(log.scheduledTime).toLocaleString()}`,
  metadata: {
    status: log.status,
    dosage: log.medication?.dosage || '',
    takenWithFood: log.takenWithFood,
    takenLate: log.takenLate,
    skipReason: log.skipReason || ''
  }
}));

const buildBloodReportEvents = (reports) => reports.map((report) => ({
  id: `blood:${report._id}`,
  eventType: 'blood_report',
  occurredAt: report.reportDate || report.createdAt,
  severity: toSeverity(report.analysis?.overallRisk, { High: 'critical', Medium: 'warning', Low: 'normal' }),
  sourceLabel: 'Blood Report',
  title: report.reportLabel || 'Blood panel analyzed',
  description: report.analysis?.doctorSummary || report.analysis?.summary || 'Blood report processed',
  metadata: {
    overallRisk: report.analysis?.overallRisk || 'Unknown',
    severityLabel: report.analysis?.severityLabel || 'Normal',
    labName: report.labName || ''
  }
}));

const buildAlertEvents = (alerts) => alerts.map((alert) => ({
  id: `alert:${alert._id}`,
  eventType: 'alert',
  occurredAt: alert.createdAt,
  severity: toSeverity(alert.priority, { HIGH: 'critical', MEDIUM: 'warning', LOW: 'info' }),
  sourceLabel: 'Alert',
  title: alert.type,
  description: alert.message,
  metadata: {
    status: alert.status,
    category: alert.category,
    nextStep: alert.metadata?.nextStep || '',
    escalationRule: alert.metadata?.escalationRule || ''
  }
}));

const buildDoctorReportEvents = (reports) => reports.map((report) => ({
  id: `doctor_report:${report._id}`,
  eventType: 'doctor_report',
  occurredAt: report.createdAt,
  severity: toSeverity(report.systemState, { Critical: 'critical', Emergency: 'critical', Warning: 'warning', Normal: 'normal' }),
  sourceLabel: 'Doctor Report',
  title: `Clinical report: ${report.systemState || 'Normal'}`,
  description: report.summary || 'Doctor report generated',
  metadata: {
    systemState: report.systemState || 'Normal',
    doctorName: report.doctor?.name || '',
    recommendations: report.report?.recommendations || []
  }
}));

const parsePagination = (query) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  return { page, limit };
};

const getTimelineForUser = async ({ userId, eventType, page, limit }) => {
  const filters = parseFilters(eventType);

  const loaders = [];

  if (filters.includes('health_log')) {
    loaders.push(
      HealthRecord.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(80)
        .lean()
        .then(buildHealthEvents)
    );
  }
  if (filters.includes('medication')) {
    loaders.push(
      MedicationLog.find({ user: userId })
        .sort({ scheduledTime: -1 })
        .limit(80)
        .populate('medication', 'name dosage')
        .lean()
        .then(buildMedicationEvents)
    );
  }
  if (filters.includes('blood_report')) {
    loaders.push(
      BloodReport.find({ user: userId })
        .sort({ reportDate: -1, createdAt: -1 })
        .limit(80)
        .lean()
        .then(buildBloodReportEvents)
    );
  }
  if (filters.includes('alert')) {
    loaders.push(
      Alert.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(80)
        .lean()
        .then(buildAlertEvents)
    );
  }
  if (filters.includes('doctor_report')) {
    loaders.push(
      DoctorReport.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(80)
        .populate('doctor', 'name')
        .lean()
        .then(buildDoctorReportEvents)
    );
  }

  const loadedEventGroups = await Promise.all(loaders);
  const merged = loadedEventGroups
    .flat()
    .sort((left, right) => new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime());

  const total = merged.length;
  const startIndex = (page - 1) * limit;
  const items = merged.slice(startIndex, startIndex + limit);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      hasMore: startIndex + limit < total
    }
  };
};

module.exports = {
  parsePagination,
  getTimelineForUser
};
