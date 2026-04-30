import { useEffect, useState } from 'react';
import PageWrapper from '../components/layout/PageWrapper';
import api from '../services/api';
import { Bell, HeartPulse, Pill, ShieldAlert, Users, Clock3, ClipboardList, FileClock } from 'lucide-react';

const CaregiverDashboard = () => {
  const [patients, setPatients] = useState([]);
  const [selected, setSelected] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [assistMsg, setAssistMsg] = useState('');
  const [timeline, setTimeline] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [consentHistory, setConsentHistory] = useState([]);
  const [activityLog, setActivityLog] = useState([]);
  const [preferences, setPreferences] = useState({
    notifyAlerts: true,
    notifyMedications: true,
    notifyDailySummary: false
  });
  const [savingPreferences, setSavingPreferences] = useState(false);

  useEffect(() => {
    const fetchPatients = async () => {
      try {
        const [patientsResponse, preferencesResponse, logResponse] = await Promise.all([
          api.get('/api/caregiver/patients'),
          api.get('/api/caregiver/preferences'),
          api.get('/api/caregiver/activity-log')
        ]);
        setPatients(patientsResponse.data);
        setPreferences(preferencesResponse.data || {
          notifyAlerts: true,
          notifyMedications: true,
          notifyDailySummary: false
        });
        setActivityLog(logResponse.data || []);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };

    void fetchPatients();
  }, []);

  const loadOverview = async (patient) => {
    setSelected(patient);
    setAssistMsg('');
    try {
      const [overviewResponse, timelineResponse, tasksResponse, consentResponse, logResponse] = await Promise.all([
        api.get(`/api/caregiver/patients/${patient._id}/overview`),
        api.get(`/api/caregiver/patients/${patient._id}/timeline?limit=5&page=1`),
        api.get(`/api/caregiver/patients/${patient._id}/tasks`),
        api.get(`/api/caregiver/patients/${patient._id}/consent-history`),
        api.get(`/api/caregiver/activity-log?patientId=${patient._id}`)
      ]);
      setOverview(overviewResponse.data);
      setTimeline(timelineResponse.data?.items || []);
      setTasks(tasksResponse.data || []);
      setConsentHistory(consentResponse.data || []);
      setActivityLog(logResponse.data || []);
    } catch (error) {
      console.error(error);
    }
  };

  const updatePreference = async (key, value) => {
    const next = { ...preferences, [key]: value };
    setPreferences(next);
    setSavingPreferences(true);
    try {
      await api.patch('/api/caregiver/preferences', next);
    } catch (error) {
      console.error(error);
    } finally {
      setSavingPreferences(false);
    }
  };

  const handleEmergencyAssist = async () => {
    if (!selected) return;
    try {
      await api.post(`/api/caregiver/patients/${selected._id}/emergency-assist`);
      setAssistMsg('Emergency assist alert sent to care team.');
      if (selected) {
        await loadOverview(selected);
      }
    } catch (error) {
      setAssistMsg(error.response?.data?.message || 'Unable to send emergency assist.');
    }
  };

  if (loading) {
    return <div className="flex h-screen items-center justify-center bg-[#f8fafc]"><div className="h-12 w-12 animate-spin rounded-full border-b-2 border-blue-700"></div></div>;
  }

  return (
    <PageWrapper>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Caregiver Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">Read-only monitoring for linked patients with safe emergency escalation.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <h3 className="mb-4 flex items-center text-sm font-semibold text-gray-900"><Users className="mr-2 h-4 w-4" /> Linked Patients</h3>
          <div className="space-y-2">
            {patients.map((patient) => (
              <button
                key={patient._id}
                type="button"
                onClick={() => loadOverview(patient)}
                className={`w-full rounded-lg border p-3 text-left ${selected?._id === patient._id ? 'border-blue-300 bg-blue-50' : 'border-gray-100 hover:bg-gray-50'}`}
              >
                <p className="text-sm font-semibold text-gray-900">{patient.name}</p>
                <p className="text-xs text-gray-500">{patient.email}</p>
              </button>
            ))}
            {patients.length === 0 && (
              <p className="text-sm text-gray-500">No linked patients yet.</p>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          {!selected || !overview ? (
            <div className="rounded-xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 shadow-sm">
              Select a linked patient to view vitals, alerts, and medication schedule.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-lg font-bold text-gray-900">{overview.patient?.name}</p>
                    <p className="text-sm text-gray-500">{overview.patient?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleEmergencyAssist}
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
                  >
                    Emergency Assist
                  </button>
                </div>
                {assistMsg && <p className="mt-2 text-sm text-blue-700">{assistMsg}</p>}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-2 flex items-center text-sm font-semibold text-gray-900"><HeartPulse className="mr-2 h-4 w-4 text-red-500" /> Latest Vitals</h4>
                  {overview.latestHealth ? (
                    <div className="space-y-1 text-sm text-gray-700">
                      <p>Heart Rate: {overview.latestHealth.heartRate} bpm</p>
                      <p>Sleep: {overview.latestHealth.sleep} hrs</p>
                      <p>Activity: {overview.latestHealth.activity} min</p>
                      <p className="font-semibold">Risk: {overview.latestHealth.riskLevel}</p>
                    </div>
                  ) : <p className="text-sm text-gray-500">No health logs yet.</p>}
                </div>

                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-2 flex items-center text-sm font-semibold text-gray-900"><Bell className="mr-2 h-4 w-4 text-orange-500" /> Active Alerts</h4>
                  <div className="space-y-2">
                    {overview.alerts?.slice(0, 4).map((alert) => (
                      <div key={alert._id} className="rounded-lg bg-gray-50 px-2 py-2 text-xs text-gray-700">
                        <p className="font-semibold">{alert.type}</p>
                        <p>{alert.message}</p>
                      </div>
                    ))}
                    {!overview.alerts?.length && <p className="text-sm text-gray-500">No active alerts.</p>}
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-2 flex items-center text-sm font-semibold text-gray-900"><Pill className="mr-2 h-4 w-4 text-blue-500" /> Medication Schedule</h4>
                  <div className="space-y-2">
                    {overview.medications?.slice(0, 4).map((medication) => (
                      <div key={medication._id} className="rounded-lg bg-gray-50 px-2 py-2 text-xs text-gray-700">
                        <p className="font-semibold">{medication.name} ({medication.dosage})</p>
                        <p>{(medication.times || []).join(', ')}</p>
                      </div>
                    ))}
                    {!overview.medications?.length && <p className="text-sm text-gray-500">No active medications.</p>}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4 shadow-sm">
                <p className="flex items-center text-sm font-semibold text-yellow-800"><ShieldAlert className="mr-2 h-4 w-4" /> Safety Boundaries</p>
                <p className="mt-1 text-sm text-yellow-800">Caregiver mode is read-only. Medical edits and report generation are intentionally disabled.</p>
              </div>

              <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><Clock3 className="mr-2 h-4 w-4 text-indigo-500" /> Recent Timeline (5)</h4>
                <div className="space-y-2">
                  {timeline.map((event) => (
                    <div key={event.id} className="rounded-lg bg-gray-50 px-3 py-2">
                      <p className="text-xs font-semibold text-gray-700">{event.title}</p>
                      <p className="text-xs text-gray-500">{event.description}</p>
                    </div>
                  ))}
                  {!timeline.length && <p className="text-sm text-gray-500">No timeline events yet.</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><ClipboardList className="mr-2 h-4 w-4 text-teal-500" /> Follow-Up Tasks</h4>
                  <div className="space-y-2">
                    {tasks.slice(0, 5).map((task) => (
                      <div key={task._id} className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
                        <p className="font-semibold">{task.title}</p>
                        <p>Status: {task.status}</p>
                        <p>Due: {new Date(task.dueDate).toLocaleDateString()}</p>
                      </div>
                    ))}
                    {!tasks.length && <p className="text-sm text-gray-500">No follow-up tasks found.</p>}
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><FileClock className="mr-2 h-4 w-4 text-amber-500" /> Consent History</h4>
                  <div className="space-y-2">
                    {consentHistory.slice(0, 5).map((item) => (
                      <div key={item._id} className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
                        <p className="font-semibold capitalize">{item.action}</p>
                        <p>{new Date(item.createdAt).toLocaleString()}</p>
                      </div>
                    ))}
                    {!consentHistory.length && <p className="text-sm text-gray-500">No consent updates yet.</p>}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Notification Preferences</h3>
          <div className="space-y-2 text-sm text-gray-700">
            <label className="flex items-center justify-between">
              <span>Critical alerts</span>
              <input type="checkbox" checked={preferences.notifyAlerts} onChange={(e) => void updatePreference('notifyAlerts', e.target.checked)} />
            </label>
            <label className="flex items-center justify-between">
              <span>Medication reminders</span>
              <input type="checkbox" checked={preferences.notifyMedications} onChange={(e) => void updatePreference('notifyMedications', e.target.checked)} />
            </label>
            <label className="flex items-center justify-between">
              <span>Daily summary</span>
              <input type="checkbox" checked={preferences.notifyDailySummary} onChange={(e) => void updatePreference('notifyDailySummary', e.target.checked)} />
            </label>
            <p className="text-xs text-gray-400">{savingPreferences ? 'Saving preferences...' : 'Preferences saved automatically.'}</p>
          </div>
        </div>

        <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-gray-900">Caregiver Activity Audit</h3>
          <div className="space-y-2">
            {activityLog.slice(0, 8).map((log) => (
              <div key={log._id} className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
                <p className="font-semibold">{log.action.replaceAll('_', ' ')}</p>
                <p>{log.patient?.name || 'Patient'} • {new Date(log.createdAt).toLocaleString()}</p>
              </div>
            ))}
            {!activityLog.length && <p className="text-sm text-gray-500">No caregiver activity logged yet.</p>}
          </div>
        </div>
      </div>
    </PageWrapper>
  );
};

export default CaregiverDashboard;
