import { useEffect, useState } from 'react';
import { ChevronLeft, FileText } from 'lucide-react';
import api from '../../services/api';
import { EmptyState, ErrorState } from '../ui/ViewStates';

const stateBadge = (state) => state === 'Critical' || state === 'Emergency'
  ? 'bg-red-100 text-red-700'
  : state === 'Warning'
    ? 'bg-yellow-100 text-yellow-700'
    : 'bg-green-100 text-green-700';

const SectionBlock = ({ title, content }) => {
  if (!content) return null;

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <pre className="mt-1 whitespace-pre-wrap font-sans text-sm text-gray-700">{content}</pre>
    </div>
  );
};

const PatientReports = () => {
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [viewError, setViewError] = useState('');

  useEffect(() => {
    const loadReports = async () => {
      try {
        const [response, taskResponse] = await Promise.all([
          api.get('/api/reports'),
          api.get('/api/reports/follow-up-tasks/list')
        ]);
        setReports(response.data || []);
        setTasks(taskResponse.data || []);
        setViewError('');
      } catch (error) {
        console.error('Failed to fetch reports', error);
        setViewError('Unable to load reports right now. Please try again shortly.');
      }
    };

    void loadReports();
  }, []);

  const markTaskComplete = async (taskId) => {
    try {
      await api.patch(`/api/reports/follow-up-tasks/${taskId}/complete`);
      const response = await api.get('/api/reports/follow-up-tasks/list');
      setTasks(response.data || []);
    } catch (error) {
      console.error('Failed to complete task', error);
    }
  };

  if (selectedReport) {
    return (
      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <button
          onClick={() => setSelectedReport(null)}
          className="mb-4 inline-flex items-center text-sm font-medium text-blue-700 hover:text-blue-800"
        >
          <ChevronLeft className="mr-1 h-4 w-4" /> Back to My Reports
        </button>

        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Report Details</h3>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${stateBadge(selectedReport.systemState)}`}>
            {selectedReport.systemState}
          </span>
        </div>

        <p className="mb-4 text-xs text-gray-500">
          {new Date(selectedReport.createdAt).toLocaleString()}
        </p>

        <div className="space-y-5">
          <SectionBlock title="Summary" content={selectedReport.summary} />

          <SectionBlock title="Patient Info" content={selectedReport.report?.patientInfo} />
          <SectionBlock title="Symptoms" content={selectedReport.report?.symptoms} />
          <SectionBlock title="Observations" content={selectedReport.report?.observations} />

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Risk Flags</p>
            {(selectedReport.report?.riskFlags || []).length > 0 ? (
              <ul className="mt-2 space-y-1 text-sm text-red-700">
                {selectedReport.report.riskFlags.map((item) => (
                  <li key={item}>- {item}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-green-700">No risk flags identified.</p>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Recommendations</p>
            <ul className="mt-2 space-y-1 text-sm text-gray-700">
              {(selectedReport.report?.recommendations || []).map((item) => (
                <li key={item}>- {item}</li>
              ))}
            </ul>
          </div>

          {selectedReport.notes && (
            <SectionBlock title="Doctor Notes" content={selectedReport.notes} />
          )}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Follow-Up Tasks</p>
            {(tasks.filter((task) => task.report === selectedReport._id || task.report?._id === selectedReport._id)).length > 0 ? (
              <div className="mt-2 space-y-2">
                {tasks
                  .filter((task) => task.report === selectedReport._id || task.report?._id === selectedReport._id)
                  .map((task) => (
                    <div key={task._id} className="rounded-lg border border-gray-100 p-3 text-sm text-gray-700">
                      <p className="font-semibold">{task.title}</p>
                      <p className="text-xs text-gray-500">Due: {new Date(task.dueDate).toLocaleDateString()}</p>
                      <p className="mt-1">{task.description}</p>
                      <div className="mt-2">
                        {task.status === 'completed' ? (
                          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700">Completed</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => markTaskComplete(task._id)}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            Mark Complete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="mt-1 text-sm text-gray-500">No follow-up tasks assigned.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
      <h3 className="text-lg font-semibold text-gray-900">My Reports</h3>
      <p className="mt-1 text-sm text-gray-500">Review your medical reports generated by your doctor.</p>

      {viewError ? (
        <ErrorState message={viewError} />
      ) : !reports.length ? (
        <div className="mt-4"><EmptyState title="No reports yet" message="Once your doctor publishes a report, you will see it here with follow-up guidance." /></div>
      ) : (
        <div className="mt-5 space-y-2">
          {reports.map((report) => (
            <button
              key={report._id}
              onClick={() => setSelectedReport(report)}
              className={`flex w-full items-center justify-between rounded-lg border p-3 text-left hover:bg-gray-50 ${
                report.systemState === 'Critical' || report.systemState === 'Emergency'
                  ? 'border-red-200 bg-red-50/40'
                  : 'border-gray-100'
              }`}
            >
              <div className="flex items-center">
                <FileText className="mr-3 h-4 w-4 text-gray-400" />
                <div>
                  <p className="text-sm font-medium text-gray-900">{new Date(report.createdAt).toLocaleDateString()}</p>
                  <p className="text-xs text-gray-500">Tap to view full report</p>
                </div>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${stateBadge(report.systemState)}`}>
                {report.systemState}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default PatientReports;
