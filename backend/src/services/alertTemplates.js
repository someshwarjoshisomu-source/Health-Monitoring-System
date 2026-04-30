const TEMPLATE_BY_TYPE = {
  'High Risk': {
    triggerReason: 'Your latest health check-in was classified as high risk.',
    nextStep: 'Pause activity, hydrate, and repeat your vitals after 15 minutes.',
    reviewAfterMinutes: 15,
    escalationRule: 'If heart rate remains high or symptoms worsen, contact your doctor immediately.',
    quickAction: { label: 'Log Recheck', actionType: 'navigate', targetUrl: '/dashboard' }
  },
  'Missed Health Check': {
    triggerReason: 'A scheduled health check-in was not submitted in time.',
    nextStep: 'Submit the missed check-in now and note any barrier in symptoms.',
    reviewAfterMinutes: 30,
    escalationRule: 'If two consecutive check-ins are missed, notify your doctor.',
    quickAction: { label: 'Log Now', actionType: 'navigate', targetUrl: '/dashboard' }
  },
  'Health Check': {
    triggerReason: 'A scheduled health check-in window is approaching.',
    nextStep: 'Open the dashboard and submit heart rate, sleep, and activity.',
    reviewAfterMinutes: 5,
    escalationRule: 'If check-in is still pending after 2 hours, it will be marked missed.',
    quickAction: { label: 'Open Check-In', actionType: 'navigate', targetUrl: '/dashboard' }
  },
  Medication: {
    triggerReason: 'A medication reminder was due based on your schedule.',
    nextStep: 'Take your dose and mark it as taken in Medications.',
    reviewAfterMinutes: 60,
    escalationRule: 'If dose remains pending after 1 hour, it will be marked missed.',
    quickAction: { label: 'Mark Dose', actionType: 'navigate', targetUrl: '/medications' }
  },
  'Blood Report': {
    triggerReason: 'Your blood report analysis showed values outside safer ranges.',
    nextStep: 'Review the highlighted abnormalities and follow recommendations.',
    reviewAfterMinutes: 120,
    escalationRule: 'If critical markers persist in next report, consult your doctor urgently.',
    quickAction: { label: 'Review Report', actionType: 'navigate', targetUrl: '/blood-reports' }
  },
  SOS: {
    triggerReason: 'An emergency SOS signal was manually triggered.',
    nextStep: 'Ensure patient safety immediately and contact emergency support if needed.',
    reviewAfterMinutes: 0,
    escalationRule: 'If no response from caregiver/doctor in 5 minutes, escalate to emergency services.',
    quickAction: { label: 'Acknowledge', actionType: 'resolve' }
  }
};

const TEMPLATE_BY_CATEGORY = {
  risk: TEMPLATE_BY_TYPE['High Risk'],
  health_log: TEMPLATE_BY_TYPE['Health Check'],
  medication: TEMPLATE_BY_TYPE.Medication,
  sos: TEMPLATE_BY_TYPE.SOS,
  blood_report: TEMPLATE_BY_TYPE['Blood Report'],
  system: {
    triggerReason: 'A system event created this alert.',
    nextStep: 'Review the alert details and take the suggested action.',
    reviewAfterMinutes: 30,
    escalationRule: 'If unresolved and still relevant, notify support or your care team.',
    quickAction: { label: 'Review', actionType: 'none' }
  }
};

const getActionTemplate = ({ type, category }) => {
  return TEMPLATE_BY_TYPE[type] || TEMPLATE_BY_CATEGORY[category] || TEMPLATE_BY_CATEGORY.system;
};

const buildActionableMetadata = ({ type, category, metadata = {} }) => {
  const template = getActionTemplate({ type, category });
  return {
    ...metadata,
    triggerReason: metadata.triggerReason || template.triggerReason,
    nextStep: metadata.nextStep || template.nextStep,
    reviewAfterMinutes: Number.isFinite(metadata.reviewAfterMinutes)
      ? metadata.reviewAfterMinutes
      : template.reviewAfterMinutes,
    escalationRule: metadata.escalationRule || template.escalationRule,
    quickAction: metadata.quickAction || template.quickAction || null
  };
};

module.exports = {
  buildActionableMetadata
};
