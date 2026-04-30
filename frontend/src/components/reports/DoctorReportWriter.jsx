import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, FileText } from 'lucide-react';
import api from '../../services/api';

const stateBadge = (state) => state === 'Critical' || state === 'Emergency'
  ? 'bg-red-100 text-red-700'
  : state === 'Warning'
    ? 'bg-yellow-100 text-yellow-700'
    : 'bg-green-100 text-green-700';

const DoctorReportWriter = () => {
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [taskForm, setTaskForm] = useState({ title: '', description: '', dueDate: '' });
  const [form, setForm] = useState({
    symptoms: '',
    heartRate: '',
    bloodPressure: '',
    sleep: '',
    activity: '',
    notes: ''
  });

  const selectedPatient = useMemo(
    () => patients.find((patient) => patient._id === selectedPatientId) || null,
    [patients, selectedPatientId]
  );

  const fetchPatients = async () => {
    const response = await api.get('/api/users/linked-patients');
    setPatients(response.data || []);
  };

  const fetchReports = async (patientId) => {
    if (!patientId) {
      setReports([]);
      return;
    }

    const response = await api.get('/api/reports', { params: { patientId } });
    setReports(response.data || []);
  };

  const fetchTasks = async (patientId) => {
    if (!patientId) {
      setTasks([]);
      return;
    }
    const response = await api.get('/api/reports/follow-up-tasks/list', { params: { patientId } });
    setTasks(response.data || []);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchPatients();
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchReports(selectedPatientId);
      void fetchTasks(selectedPatientId);
    }, 0);

    return () => clearTimeout(timer);
  }, [selectedPatientId]);

  const submitComment = async () => {
    if (!selectedReport?._id || !commentText.trim()) return;
    try {
      await api.post(`/api/reports/${selectedReport._id}/comments`, { comment: commentText.trim() });
      setCommentText('');
      await fetchReports(selectedPatientId);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to add comment');
    }
  };

  const assignTask = async () => {
    if (!selectedReport?._id || !taskForm.title || !taskForm.dueDate) return;
    try {
      await api.post(`/api/reports/${selectedReport._id}/follow-up-tasks`, taskForm);
      setTaskForm({ title: '', description: '', dueDate: '' });
      await fetchTasks(selectedPatientId);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to assign task');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const symptoms = form.symptoms.split(',').map((value) => value.trim()).filter(Boolean);
    if (!selectedPatientId) {
      setError('Please select a patient before generating report.');
      return;
    }

    if (!symptoms.length) {
      setError('Enter at least one symptom.');
      return;
    }

    const healthData = {};
    if (form.heartRate) healthData.heartRate = Number(form.heartRate);
    if (form.bloodPressure) healthData.bloodPressure = form.bloodPressure;
    if (form.sleep) healthData.sleep = Number(form.sleep);
    if (form.activity) healthData.activity = Number(form.activity);

    setSubmitting(true);
    try {
      const response = await api.post('/api/reports/generate', {
        patientId: selectedPatientId,
        symptoms,
        healthData,
        notes: form.notes
      });
      setSelectedReport(response.data);
      await fetchReports(selectedPatientId);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to generate report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Doctor Report Writer</h3>
        <p className="mt-1 text-sm text-gray-500">Generate a clinical report for a linked patient.</p>
      </div>

      <div className="mb-4">
        <label className="mb-1 block text-sm font-medium text-gray-700">Select Patient</label>
        <select
          value={selectedPatientId}
          onChange={(event) => {
            setSelectedReport(null);
            setSelectedPatientId(event.target.value);
          }}
          className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
        >
          <option value="">Select Patient</option>
          {patients.map((patient) => (
            <option key={patient._id} value={patient._id}>
              {patient.name} ({patient.email})
            </option>
          ))}
        </select>
        {selectedPatient && (
          <p className="mt-2 text-xs text-blue-700">
            Generating report for: <span className="font-semibold">{selectedPatient.name}</span>
          </p>
        )}
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Symptoms (comma-separated)</label>
          <textarea
            rows="2"
            value={form.symptoms}
            onChange={(event) => setForm({ ...form, symptoms: event.target.value })}
            className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            placeholder="e.g. headache, fatigue"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input type="number" value={form.heartRate} onChange={(event) => setForm({ ...form, heartRate: event.target.value })} className="rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="Heart Rate (bpm)" />
          <input type="text" value={form.bloodPressure} onChange={(event) => setForm({ ...form, bloodPressure: event.target.value })} className="rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="Blood Pressure" />
          <input type="number" value={form.sleep} onChange={(event) => setForm({ ...form, sleep: event.target.value })} className="rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="Sleep (hours)" />
          <input type="number" value={form.activity} onChange={(event) => setForm({ ...form, activity: event.target.value })} className="rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="Activity (min)" />
        </div>

        <textarea
          rows="2"
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
          className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          placeholder="Additional notes..."
        />

        <button
          type="submit"
          disabled={submitting || !selectedPatientId}
          className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-blue-300"
        >
          {submitting ? 'Generating...' : 'Generate Report'}
        </button>
      </form>

      <div className="mt-6 rounded-lg border border-gray-100 p-4">
        <h4 className="mb-3 text-sm font-semibold text-gray-900">Previous Reports</h4>
        {!reports.length ? (
          <p className="text-sm text-gray-500">No reports for selected patient.</p>
        ) : selectedReport ? (
          <div className="space-y-3">
            <button
              onClick={() => setSelectedReport(null)}
              className="inline-flex items-center text-sm font-medium text-blue-700 hover:text-blue-800"
            >
              <ChevronLeft className="mr-1 h-4 w-4" /> Back to report list
            </button>
            <div className="rounded-lg border border-gray-100 p-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-900">
                  {new Date(selectedReport.createdAt).toLocaleString()}
                </p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${stateBadge(selectedReport.systemState)}`}>
                  {selectedReport.systemState}
                </span>
              </div>
              <p className="text-sm text-gray-700">{selectedReport.summary}</p>
              <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Doctor Comments</p>
                <div className="mt-2 space-y-2">
                  {(selectedReport.comments || []).slice(-4).map((item, index) => (
                    <div key={`${item.createdAt}-${index}`} className="text-sm text-gray-700">
                      • {item.comment}
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                    className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
                    placeholder="Add follow-up comment"
                  />
                  <button type="button" onClick={submitComment} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700">Add</button>
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Follow-Up Tasks</p>
                <div className="mt-2 space-y-2">
                  {tasks.slice(0, 5).map((task) => (
                    <div key={task._id} className="text-sm text-gray-700">
                      • {task.title} ({task.status}) due {new Date(task.dueDate).toLocaleDateString()}
                    </div>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
                  <input
                    value={taskForm.title}
                    onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })}
                    className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
                    placeholder="Task title"
                  />
                  <input
                    type="date"
                    value={taskForm.dueDate}
                    onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })}
                    className="rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  />
                  <button type="button" onClick={assignTask} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700">Assign task</button>
                </div>
                <textarea
                  rows="2"
                  value={taskForm.description}
                  onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })}
                  className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  placeholder="Optional task description"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {reports.slice(0, 5).map((report) => (
              <button
                key={report._id}
                onClick={() => setSelectedReport(report)}
                className="flex w-full items-center justify-between rounded-lg border border-gray-100 p-2 text-left hover:bg-gray-50"
              >
                <div className="flex items-center">
                  <FileText className="mr-2 h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-700">{new Date(report.createdAt).toLocaleDateString()}</span>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${stateBadge(report.systemState)}`}>
                  {report.systemState}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DoctorReportWriter;
