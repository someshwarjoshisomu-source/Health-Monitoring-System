import { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../components/layout/PageWrapper';
import api from '../services/api';
import {
  Users,
  Link2,
  Unlink,
  Activity,
  Bell,
  Pill,
  Clock3,
  Droplets,
  TrendingUp,
  AlertTriangle
} from 'lucide-react';
import DoctorReportWriter from '../components/reports/DoctorReportWriter';
import CareTimeline from '../components/timeline/CareTimeline';
import { EmptyState, ErrorState } from '../components/ui/ViewStates';

const riskBadge = (risk) => risk === 'High'
  ? 'bg-red-100 text-red-700'
  : risk === 'Medium'
    ? 'bg-yellow-100 text-yellow-700'
    : risk === 'Low'
      ? 'bg-green-100 text-green-700'
      : 'bg-gray-100 text-gray-500';

const DoctorDashboard = () => {
  const { user, loading } = useContext(AuthContext);
  const navigate = useNavigate();
  const [triage, setTriage] = useState([]);
  const [selected, setSelected] = useState(null);
  const [patientData, setPatientData] = useState({
    overview: null,
    health: [],
    alerts: [],
    adherence: null,
    bloodReports: []
  });
  const [linkEmail, setLinkEmail] = useState('');
  const [linkMsg, setLinkMsg] = useState('');
  const [filter, setFilter] = useState('critical');
  const [timelineFilter, setTimelineFilter] = useState('');
  const [timelinePage, setTimelinePage] = useState(1);
  const [timelineData, setTimelineData] = useState({ items: [], pagination: { page: 1, total: 0, hasMore: false } });
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [viewError, setViewError] = useState('');
  const [selectedBloodReport, setSelectedBloodReport] = useState(null);

  const reasonLabel = {
    critical_alert_unresolved: 'Critical unresolved alerts',
    risk_trend_worsening: 'Health risk trend is worsening',
    missed_checkins: 'Missed scheduled health check-ins',
    poor_medication_adherence: 'Poor medication adherence',
    stable_low_risk: 'Stable with low risk',
    stable_monitoring: 'Stable monitoring'
  };

  const fetchPatients = async () => {
    try {
      const triageRes = await api.get('/api/doctor/triage');
      setTriage(triageRes.data);
      setViewError('');
    } catch (error) {
      console.error(error);
      setViewError('Unable to load triage data. Please retry in a moment.');
    }
  };

  useEffect(() => {
    if (!loading && !user) navigate('/login');
    if (!loading && user && user.role !== 'doctor') navigate('/dashboard');
  }, [user, loading, navigate]);

  useEffect(() => {
    if (user) {
      const timer = setTimeout(() => {
        void fetchPatients();
      }, 0);

      return () => clearTimeout(timer);
    }

    return undefined;
  }, [user]);

  const handleLink = async (e) => {
    e.preventDefault();
    setLinkMsg('');
    try {
      const res = await api.post('/api/users/link', { patientEmail: linkEmail });
      setLinkMsg(res.data.message);
      setLinkEmail('');
      void fetchPatients();
    } catch (error) {
      setLinkMsg(error.response?.data?.message || 'Failed to link');
    }
  };

  const handleUnlink = async (id) => {
    if (!window.confirm('Unlink this patient?')) return;
    try {
      await api.delete(`/api/users/unlink/${id}`);
      setSelected(null);
      setPatientData({ overview: null, health: [], alerts: [], adherence: null, bloodReports: [] });
      setTimelineData({ items: [], pagination: { page: 1, total: 0, hasMore: false } });
      void fetchPatients();
    } catch (error) {
      console.error(error);
    }
  };

  const selectPatient = async (patient) => {
    setSelected(patient);
    setSelectedBloodReport(null);
    setTimelinePage(1);
    try {
      const [overview, health, alerts, adherence, bloodReports, timeline] = await Promise.all([
        api.get(`/api/doctor/patients/${patient._id}/overview`),
        api.get(`/api/doctor/patients/${patient._id}/health`),
        api.get(`/api/doctor/patients/${patient._id}/alerts`),
        api.get(`/api/doctor/patients/${patient._id}/adherence`),
        api.get(`/api/doctor/patients/${patient._id}/blood-reports`),
        api.get(`/api/doctor/patients/${patient._id}/timeline`, {
          params: { eventType: timelineFilter || undefined, page: 1, limit: 5 }
        })
      ]);

      setPatientData({
        overview: overview.data,
        health: health.data,
        alerts: alerts.data,
        adherence: adherence.data,
        bloodReports: bloodReports.data
      });
      setTimelineData(timeline.data);
    } catch (error) {
      console.error(error);
    }
  };

  const fetchPatientTimeline = async (patientId, nextFilter = timelineFilter, nextPage = timelinePage) => {
    if (!patientId) return;
    try {
      setTimelineLoading(true);
      const response = await api.get(`/api/doctor/patients/${patientId}/timeline`, {
        params: {
          eventType: nextFilter || undefined,
          page: nextPage,
          limit: 5
        }
      });
      setTimelineData(response.data);
    } catch (error) {
      console.error(error);
    } finally {
      setTimelineLoading(false);
    }
  };

  const handleTimelineFilterChange = (value) => {
    setTimelineFilter(value);
    setTimelinePage(1);
    void fetchPatientTimeline(selected?._id, value, 1);
  };

  const handleTimelinePageChange = (page) => {
    setTimelinePage(page);
    void fetchPatientTimeline(selected?._id, timelineFilter, page);
  };

  if (loading) {
    return <div className="flex h-screen items-center justify-center bg-[#f8fafc]"><div className="h-12 w-12 animate-spin rounded-full border-b-2 border-blue-700"></div></div>;
  }

  const filtered = triage.filter((patient) => {
    if (filter === 'critical') return patient.triageBand === 'critical';
    if (filter === 'needs_review') return patient.triageBand === 'needs_review';
    if (filter === 'stable') return patient.triageBand === 'stable';
    return true;
  });
  const selectedSummary = triage.find((patient) => patient._id === selected?._id) || null;
  const latestBlood = patientData.overview?.latestBloodReport;
  const latestHealth = patientData.overview?.latestHealth;

  return (
    <PageWrapper>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Doctor Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">Monitor linked patients across daily check-ins, medication adherence, blood panels, and active alerts.</p>
      </div>

      <div className="mb-6 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <form onSubmit={handleLink} className="flex items-center gap-3">
          <Link2 className="h-5 w-5 text-blue-500" />
          <input type="email" required value={linkEmail} onChange={e => setLinkEmail(e.target.value)} className="flex-1 rounded-lg border border-gray-200 px-3 py-2 sm:text-sm" placeholder="Patient email to link" />
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Link Patient</button>
        </form>
        {linkMsg && <p className="ml-8 mt-2 text-sm text-blue-600">{linkMsg}</p>}
      </div>

      <div className="mb-6">
        <DoctorReportWriter />
      </div>

      <div className="mb-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-semibold text-gray-900">Triage Inbox</h3>
        <p className="mt-1 text-xs text-gray-500">Ranked by urgency: critical alerts, worsening risk, adherence and missed check-ins.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center text-sm font-semibold text-gray-900"><Users className="mr-2 h-4 w-4" /> Ranked Patients ({triage.length})</h3>
            <select value={filter} onChange={e => setFilter(e.target.value)} className="rounded-lg border border-gray-200 px-2 py-1 text-xs">
              <option value="critical">Critical</option>
              <option value="needs_review">Needs Review</option>
              <option value="stable">Stable</option>
              <option value="all">All</option>
            </select>
          </div>

          <div className="space-y-2">
            {filtered.map((patient) => (
              <div key={patient._id} onClick={() => selectPatient(patient)} className={`cursor-pointer rounded-lg border p-3 transition-colors ${selected?._id === patient._id ? 'border-blue-300 bg-blue-50' : 'border-gray-50 hover:bg-gray-50'}`}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-900">{patient.name}</p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${riskBadge(patient.latestRisk)}`}>{patient.latestRisk}</span>
                </div>
                <p className="mt-0.5 text-xs text-gray-500">{patient.email}</p>
                <div className="mt-1 flex items-center text-xs text-gray-400">
                  {patient.criticalAlerts > 0 && <span className="mr-3 text-red-500">{patient.criticalAlerts} critical</span>}
                  {patient.missedCheckins > 0 && <span className="mr-3 text-amber-600">{patient.missedCheckins} missed check-ins</span>}
                  <span className="mr-3">Adherence: {patient.adherenceScore}%</span>
                  {patient.lastActivity && <span>Last: {new Date(patient.lastActivity).toLocaleDateString()}</span>}
                </div>
                <div className="mt-2 space-y-1">
                  {patient.reasonCodes?.slice(0, 2).map((code) => (
                    <div key={code} className="text-[11px] text-blue-700">Why ranked: {reasonLabel[code] || code}</div>
                  ))}
                </div>
                {patient.healthLogSchedule && (
                  <div className="mt-2 flex items-center text-[11px] text-gray-500">
                    <Clock3 className="mr-1 h-3 w-3" />
                    {patient.healthLogSchedule.morningTime} / {patient.healthLogSchedule.eveningTime} ({patient.timezone})
                  </div>
                )}
              </div>
            ))}
            {viewError && <ErrorState message={viewError} />}
            {!viewError && filtered.length === 0 && <EmptyState title="No patients in this triage lane" message="Try another lane or link a patient to begin monitoring." />}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          {selected ? (
            <>
              <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{selected.name}</h3>
                  <p className="text-sm text-gray-500">{selected.email}</p>
                  {selectedSummary?.reasonCodes?.length > 0 && (
                    <div className="mt-2">
                      {selectedSummary.reasonCodes.map((code) => (
                        <p key={code} className="text-xs text-blue-700">Why ranked: {reasonLabel[code] || code}</p>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className={`rounded-full px-3 py-1 text-sm font-bold ${riskBadge(selectedSummary?.latestRisk || selected.riskLevel)}`}>{selectedSummary?.latestRisk || selected.riskLevel} Health Risk</span>
                  <button onClick={() => handleUnlink(selected._id)} className="rounded-lg p-2 text-red-500 hover:bg-red-50"><Unlink className="h-4 w-4" /></button>
                </div>
              </div>

              {patientData.adherence && (
                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="flex items-center">
                    <Pill className="mr-3 h-5 w-5 text-blue-500" />
                    <div>
                      <p className="text-xs text-gray-500">Medication Adherence</p>
                      <p className="text-xl font-bold text-gray-900">{patientData.adherence.adherenceScore}%</p>
                    </div>
                    <div className="ml-auto text-right text-xs text-gray-500">
                      <p>Taken: {patientData.adherence.taken}</p>
                      <p>Missed: {patientData.adherence.missed}</p>
                    </div>
                  </div>

                  {patientData.adherence.healthLogging && (
                    <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
                        Health logs 7d: {patientData.adherence.healthLogging.last7Days.adherenceScore}%
                      </div>
                      <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">
                        Health logs 30d: {patientData.adherence.healthLogging.last30Days.adherenceScore}%
                      </div>
                    </div>
                  )}

                  {selected.healthLogSchedule && (
                    <div className="mt-4 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
                      Daily health logs scheduled for {selected.healthLogSchedule.morningTime} and {selected.healthLogSchedule.eveningTime} in {selected.timezone}.
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><TrendingUp className="mr-2 h-4 w-4 text-green-500" /> Latest Health Risk</h4>
                  {latestHealth ? (
                    <>
                      <p className="text-2xl font-bold text-gray-900">{latestHealth.riskLevel}</p>
                      <p className="mt-2 text-sm text-gray-600">{latestHealth.predictionSummary}</p>
                      <p className="mt-2 text-xs text-gray-500">{latestHealth.logSlot} log on {new Date(latestHealth.recordedAt).toLocaleString()}</p>
                    </>
                  ) : <p className="text-sm text-gray-500">No health risk data yet.</p>}
                </div>

                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><Droplets className="mr-2 h-4 w-4 text-rose-500" /> Latest Blood Report</h4>
                  {latestBlood ? (
                    <>
                      <p className="text-2xl font-bold text-gray-900">{latestBlood.overallRisk}</p>
                      <p className="mt-1 text-sm text-rose-700">{latestBlood.severityLabel}</p>
                      <p className="mt-2 text-sm text-gray-600">{latestBlood.summary}</p>
                      {latestBlood.trend?.summary && <p className="mt-2 text-xs text-blue-700">{latestBlood.trend.summary}</p>}
                    </>
                  ) : <p className="text-sm text-gray-500">No blood report on file.</p>}
                </div>
              </div>

              <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><Bell className="mr-2 h-4 w-4 text-orange-500" /> Alerts</h4>
                {patientData.alerts.length === 0 ? <p className="text-sm text-gray-500">No alerts.</p> : (
                  <div className="space-y-2">
                    {patientData.alerts.slice(0, 5).map((alert) => (
                      <div key={alert._id} className={`rounded-lg p-2 text-sm ${alert.priority === 'HIGH' ? 'bg-red-50 text-red-700' : alert.priority === 'MEDIUM' ? 'bg-yellow-50 text-yellow-700' : alert.type === 'Health Check' ? 'bg-blue-50 text-blue-700' : 'bg-gray-50 text-gray-600'}`}>
                        <span className="font-semibold">{alert.type}</span>: {alert.message}
                        {alert.metadata?.logSlot && (
                          <div className="mt-1 text-xs opacity-80">
                            {alert.metadata.logSlot} slot | {alert.metadata.scheduledTime} | {alert.metadata.timezone}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><Droplets className="mr-2 h-4 w-4 text-rose-500" /> Blood Reports</h4>
                {patientData.bloodReports.length === 0 ? <p className="text-sm text-gray-500">No blood reports.</p> : (
                  <div className="space-y-3">
                    {patientData.bloodReports.slice(0, 3).map((report) => (
                      <button
                        key={report._id}
                        type="button"
                        onClick={() => setSelectedBloodReport(report)}
                        className="w-full rounded-lg border border-gray-100 p-3 text-left transition-colors hover:bg-gray-50"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-semibold text-gray-900">{report.reportLabel || 'Blood panel'}</p>
                            <p className="text-xs text-gray-500">{new Date(report.reportDate || report.createdAt).toLocaleDateString()} {report.labName ? `| ${report.labName}` : ''}</p>
                          </div>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${riskBadge(report.analysis?.overallRisk)}`}>{report.analysis?.overallRisk || 'Unknown'}</span>
                        </div>
                        <p className="mt-2 text-sm text-gray-700">{report.analysis?.doctorSummary || report.analysis?.summary}</p>
                        {report.analysis?.urgentActions?.length > 0 && (
                          <div className="mt-2 rounded-md bg-red-50 px-2 py-2 text-xs text-red-800">
                            <div className="flex items-center font-semibold"><AlertTriangle className="mr-1 h-3.5 w-3.5" /> Urgent</div>
                            <p className="mt-1">{report.analysis.urgentActions[0]}</p>
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {selectedBloodReport && (
                <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-gray-900">{selectedBloodReport.reportLabel || 'Blood panel details'}</h4>
                      <p className="text-xs text-gray-500">
                        {new Date(selectedBloodReport.reportDate || selectedBloodReport.createdAt).toLocaleDateString()}
                        {selectedBloodReport.labName ? ` | ${selectedBloodReport.labName}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedBloodReport(null)}
                      className="rounded-lg border border-gray-200 px-3 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                    >
                      Close
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-lg bg-gray-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Clinical Summary</p>
                      <p className="mt-2 text-sm text-gray-700">{selectedBloodReport.analysis?.summary || 'No summary available.'}</p>
                      {selectedBloodReport.analysis?.doctorSummary && (
                        <p className="mt-2 text-sm text-blue-800">{selectedBloodReport.analysis.doctorSummary}</p>
                      )}
                    </div>
                    <div className="rounded-lg bg-gray-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Trend</p>
                      <p className="mt-2 text-sm text-gray-700">{selectedBloodReport.analysis?.trend?.summary || 'No trend comparison available.'}</p>
                    </div>
                  </div>

                  {(selectedBloodReport.analysis?.keyFindings || []).length > 0 && (
                    <div className="mt-4 rounded-lg border border-gray-100 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Key Findings</p>
                      <ul className="mt-2 space-y-1 text-sm text-gray-700">
                        {selectedBloodReport.analysis.keyFindings.map((item, index) => <li key={`${item}-${index}`}>- {item}</li>)}
                      </ul>
                    </div>
                  )}

                  {(selectedBloodReport.analysis?.recommendations || []).length > 0 && (
                    <div className="mt-4 rounded-lg border border-emerald-100 bg-emerald-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Recommendations</p>
                      <ul className="mt-2 space-y-1 text-sm text-emerald-800">
                        {selectedBloodReport.analysis.recommendations.map((item, index) => <li key={`${item}-${index}`}>- {item}</li>)}
                      </ul>
                    </div>
                  )}

                  {(selectedBloodReport.analysis?.urgentActions || []).length > 0 && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-red-700">Urgent Actions</p>
                      <ul className="mt-2 space-y-1 text-sm text-red-800">
                        {selectedBloodReport.analysis.urgentActions.map((item, index) => <li key={`${item}-${index}`}>- {item}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
                <h4 className="mb-3 flex items-center text-sm font-semibold text-gray-900"><Activity className="mr-2 h-4 w-4 text-green-500" /> Recent Health Data</h4>
                {patientData.health.length === 0 ? <p className="text-sm text-gray-500">No data.</p> : (
                  <table className="w-full text-sm">
                    <thead className="text-xs uppercase text-gray-500">
                      <tr>
                        <th className="py-1 text-left">Date</th>
                        <th>Slot</th>
                        <th>HR</th>
                        <th>Sleep</th>
                        <th>Activity</th>
                        <th>Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patientData.health.slice(0, 5).map((item) => (
                        <tr key={item._id} className="border-t border-gray-50">
                          <td className="py-1.5 text-gray-600">{item.localDate || new Date(item.createdAt).toLocaleDateString()}</td>
                          <td className="text-center capitalize text-gray-500">{item.logSlot || '--'}</td>
                          <td className="text-center font-medium">{item.heartRate}</td>
                          <td className="text-center">{item.sleep}h</td>
                          <td className="text-center">{item.activity}m</td>
                          <td className="text-center">{item.riskLevel || 'Unknown'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <CareTimeline
                title="Shared Care Timeline"
                items={timelineData.items || []}
                loading={timelineLoading}
                filter={timelineFilter}
                onFilterChange={handleTimelineFilterChange}
                pagination={timelineData.pagination || { page: 1, total: 0, hasMore: false }}
                onPageChange={handleTimelinePageChange}
              />
            </>
          ) : (
            <div className="rounded-xl border border-gray-100 bg-white p-12 text-center shadow-sm">
              <Users className="mx-auto mb-3 h-12 w-12 text-gray-300" />
              <p className="text-gray-500">Select a patient to view their care summary.</p>
            </div>
          )}
        </div>
      </div>
    </PageWrapper>
  );
};

export default DoctorDashboard;
