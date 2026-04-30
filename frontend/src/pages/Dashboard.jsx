import { useCallback, useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import api from '../services/api';
import HealthDataForm from '../components/forms/HealthDataForm';
import RiskScoreCard from '../components/dashboard/RiskScoreCard';
import MetricsChart from '../components/charts/MetricsChart';
import MetricCard from '../components/dashboard/MetricCard';
import PageWrapper from '../components/layout/PageWrapper';
import AlertList from '../components/alerts/AlertList';
import { Activity, Moon, Footprints, Clock3, CheckCircle2 } from 'lucide-react';
import CareTimeline from '../components/timeline/CareTimeline';
import { getQueueState, processHealthQueue, registerHealthBackgroundSync } from '../services/offlineHealthQueue';

const Dashboard = () => {
  const { user, loading } = useContext(AuthContext);

  const [healthData, setHealthData] = useState([]);
  const [currentRisk, setCurrentRisk] = useState('Unknown');
  const [confidence, setConfidence] = useState(null);
  const [latestPrediction, setLatestPrediction] = useState(null);
  const [todayStatus, setTodayStatus] = useState(null);
  const [adherence, setAdherence] = useState(null);
  const [retention, setRetention] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [timelineFilter, setTimelineFilter] = useState('');
  const [timelinePage, setTimelinePage] = useState(1);
  const [timelineData, setTimelineData] = useState({ items: [], pagination: { page: 1, total: 0, hasMore: false } });
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [queueInfo, setQueueInfo] = useState(() => ({ pending: getQueueState().length, syncing: false }));
  const [systemStatus, setSystemStatus] = useState({ mlDegraded: false, message: '' });

  const fetchTimeline = useCallback(async (nextFilter = timelineFilter, nextPage = timelinePage) => {
    try {
      setTimelineLoading(true);
      const response = await api.get('/api/users/me/timeline', {
        params: {
          eventType: nextFilter || undefined,
          page: nextPage,
          limit: 5
        }
      });
      setTimelineData(response.data);
    } catch (error) {
      console.error('Failed to fetch timeline', error);
    } finally {
      setTimelineLoading(false);
    }
  }, [timelineFilter, timelinePage]);

  const fetchHealthData = useCallback(async () => {
    try {
      const [recordsResponse, summaryResponse, retentionResponse] = await Promise.all([
        api.get('/api/health'),
        api.get('/api/health/summary'),
        api.get('/api/health/retention')
      ]);

      setHealthData(recordsResponse.data);
      setCurrentRisk(summaryResponse.data.currentRisk || 'Unknown');
      setConfidence(summaryResponse.data.currentConfidence ?? null);
      setLatestPrediction(summaryResponse.data.latestPrediction);
      setTodayStatus(summaryResponse.data.todayStatus);
      setAdherence(summaryResponse.data.adherence);
      setSystemStatus(summaryResponse.data.systemStatus || { mlDegraded: false, message: '' });
      setRetention(retentionResponse.data);
      void fetchTimeline(timelineFilter, timelinePage);
    } catch (error) {
      console.error('Failed to fetch health data', error);
    } finally {
      setFetching(false);
    }
  }, [fetchTimeline, timelineFilter, timelinePage]);

  useEffect(() => {
    if (user) {
      const timer = setTimeout(() => {
        void fetchHealthData();
      }, 0);

      return () => clearTimeout(timer);
    }

    return undefined;
  }, [user, fetchHealthData]);

  const handleDataAdded = useCallback((newData) => {
    setHealthData((previous) => [newData.record, ...previous]);
    setCurrentRisk(newData.prediction.riskLevel);
    setConfidence(newData.prediction.confidence);
    setLatestPrediction({
      summary: newData.prediction.summary,
      riskFactors: newData.prediction.riskFactors,
      protectiveFactors: newData.prediction.protectiveFactors,
      recommendations: newData.prediction.recommendations,
      inputQuality: newData.prediction.inputQuality,
      predictionEngine: newData.prediction.predictionEngine,
      trust: newData.trust
    });
    setTodayStatus(newData.todayStatus);
    void fetchHealthData();
    void fetchTimeline(timelineFilter, 1);
  }, [fetchHealthData, fetchTimeline, timelineFilter]);

  useEffect(() => {
    const syncQueue = async () => {
      setQueueInfo((previous) => ({ ...previous, syncing: true }));
      await processHealthQueue({
        onSuccess: (data) => handleDataAdded(data),
        onUpdate: (queue) => setQueueInfo({ pending: queue.length, syncing: false })
      });
      setQueueInfo((previous) => ({ ...previous, syncing: false }));
    };

    const timer = setInterval(() => {
      if (navigator.onLine) {
        void syncQueue();
      }
    }, 12000);

    const handleOnline = () => { void syncQueue(); };
    const handleSwMessage = (event) => {
      if (event.data?.type === 'HEALTH_SYNC_REQUEST') {
        void syncQueue();
      }
    };

    void registerHealthBackgroundSync();
    window.addEventListener('online', handleOnline);
    navigator.serviceWorker?.addEventListener?.('message', handleSwMessage);

    return () => {
      clearInterval(timer);
      window.removeEventListener('online', handleOnline);
      navigator.serviceWorker?.removeEventListener?.('message', handleSwMessage);
    };
  }, [handleDataAdded]);

  const handleTimelineFilterChange = (value) => {
    setTimelineFilter(value);
    setTimelinePage(1);
    void fetchTimeline(value, 1);
  };

  const handleTimelinePageChange = (page) => {
    setTimelinePage(page);
    void fetchTimeline(timelineFilter, page);
  };

  if (loading || fetching) return <div className="flex h-screen items-center justify-center bg-[#f8fafc]"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700"></div></div>;

  const latestRecord = healthData.length > 0 ? healthData[0] : null;
  const currentSlotKey = todayStatus?.currentSlot === 'evening' ? 'evening' : 'morning';
  const activeSlot = todayStatus ? todayStatus[currentSlotKey] : null;

  return (
    <PageWrapper>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Health Dashboard</h1>
        <p className="text-sm text-gray-500 mt-1">Real-time vital monitoring and risk prediction overview.</p>
      </div>

      {/* Alerts Area */}
      <AlertList />
      {systemStatus.mlDegraded && (
        <div className="mb-6 rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm font-semibold text-yellow-900">
          Degraded mode: {systemStatus.message}
        </div>
      )}

      {(queueInfo.pending > 0 || queueInfo.syncing) && (
        <div className="mb-6 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
          {queueInfo.syncing ? 'Syncing offline check-ins...' : `${queueInfo.pending} offline check-in(s) queued for sync.`}
        </div>
      )}

      {/* Top Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <MetricCard 
          title="Heart Rate" 
          value={latestRecord?.heartRate} 
          unit="bpm" 
          icon={<Activity className="h-6 w-6 text-red-500" />}
          colorClass="bg-red-50 text-red-700"
        />
        <MetricCard 
          title="Sleep" 
          value={latestRecord?.sleep} 
          unit="hrs" 
          icon={<Moon className="h-6 w-6 text-indigo-500" />}
          colorClass="bg-indigo-50 text-indigo-700"
        />
        <MetricCard 
          title="Activity" 
          value={latestRecord?.activity} 
          unit="min" 
          icon={<Footprints className="h-6 w-6 text-green-500" />}
          colorClass="bg-green-50 text-green-700"
        />
      </div>

      {todayStatus && adherence && (
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Today&apos;s Check-Ins</p>
            <div className="mt-4 space-y-3">
              {['morning', 'evening'].map((slot) => (
                <div key={slot} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-900 capitalize">{slot}</p>
                    <p className="text-xs text-gray-500">{todayStatus[slot].scheduledTime}</p>
                  </div>
                  {todayStatus[slot].logged ? (
                    <span className="inline-flex items-center rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
                      <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Logged
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-yellow-100 px-2.5 py-1 text-xs font-semibold text-yellow-700">
                      <Clock3 className="mr-1 h-3.5 w-3.5" /> Pending
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Logging Adherence</p>
            <div className="mt-4">
              <p className="text-3xl font-bold text-gray-900">{adherence.last7Days.adherenceScore}%</p>
              <p className="mt-1 text-sm text-gray-500">Last 7 days</p>
              <p className="mt-4 text-sm text-gray-700">
                Completed {adherence.last7Days.completed} of {adherence.last7Days.expected} expected check-ins.
              </p>
              <p className="mt-2 text-xs text-gray-500">
                30-day adherence: {adherence.last30Days.adherenceScore}%
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Current Routine</p>
            <p className="mt-4 text-lg font-bold text-blue-900 capitalize">{todayStatus.currentSlot} check-in window</p>
            <p className="mt-2 text-sm text-blue-900">
              Scheduled for {activeSlot?.scheduledTime || '--:--'} in {todayStatus.timeZone}.
            </p>
            <p className="mt-2 text-sm text-blue-800">
              Reminder lead time: {todayStatus.reminderLeadMinutes} minutes before check-in.
            </p>
          </div>
        </div>
      )}

      {retention && (
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-4">
          <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Weekly Summary</p>
            <p className="mt-3 text-3xl font-bold text-gray-900">{retention.weeklySummary.completedDays}/7</p>
            <p className="mt-1 text-sm text-gray-600">days completed</p>
          </div>
          <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Streak</p>
            <p className="mt-3 text-3xl font-bold text-emerald-900">{retention.streak.consecutiveCompletedDays} days</p>
            <p className="mt-1 text-sm text-emerald-800">consecutive full check-ins</p>
          </div>
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Progress Insight</p>
            <p className="mt-3 text-sm font-semibold text-blue-900">{retention.progressInsights.sleep.text}</p>
            <p className="mt-1 text-xs text-blue-800">{retention.progressInsights.activity.text}</p>
          </div>
          <div className="rounded-xl border border-yellow-100 bg-yellow-50 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-yellow-700">Positive Reinforcement</p>
            <p className="mt-3 text-sm font-semibold text-yellow-900">{retention.reinforcementMessage}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Risk Score & Form */}
        <div className="lg:col-span-1 space-y-8">
          <RiskScoreCard
            riskLevel={currentRisk}
            confidence={confidence}
            summary={latestPrediction?.summary}
            predictionEngine={latestPrediction?.predictionEngine}
            riskFactors={latestPrediction?.riskFactors}
            recommendations={latestPrediction?.recommendations}
            trust={latestPrediction?.trust}
          />
          {user?.role !== 'caregiver' && (
            <HealthDataForm
              onDataAdded={handleDataAdded}
              onQueued={() => setQueueInfo({ pending: getQueueState().length, syncing: false })}
              todayStatus={todayStatus}
              recentRecords={healthData}
            />
          )}
        </div>

        {/* Right Column: Charts */}
        <div className="lg:col-span-2 space-y-8">
          {latestPrediction?.inputQuality && (
            <div className={`rounded-xl border p-4 shadow-sm ${
              latestPrediction.inputQuality.status === 'good'
                ? 'border-green-100 bg-green-50 text-green-900'
                : latestPrediction.inputQuality.status === 'fallback'
                  ? 'border-yellow-100 bg-yellow-50 text-yellow-900'
                  : 'border-orange-100 bg-orange-50 text-orange-900'
            }`}>
              <p className="text-sm font-semibold">Prediction quality</p>
              <p className="mt-1 text-sm">{latestPrediction.inputQuality.notes?.[0]}</p>
            </div>
          )}
          <MetricsChart data={healthData} />
          
          {/* Simple History Table */}
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 tracking-tight">Recent Entries</h3>
            <div className="overflow-hidden overflow-x-auto border border-gray-100 sm:rounded-xl">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Date</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Slot</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Heart Rate</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Sleep</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Activity</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Risk</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-50">
                  {healthData.slice(0, 5).map((record) => (
                    <tr key={record._id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {record.localDate || new Date(record.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 capitalize">{record.logSlot || '--'}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">{record.heartRate} <span className="text-gray-400 font-normal">bpm</span></td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{record.sleep} <span className="text-gray-400 font-normal">hrs</span></td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{record.activity} <span className="text-gray-400 font-normal">min</span></td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{record.riskLevel || 'Unknown'}</td>
                    </tr>
                  ))}
                  {healthData.length === 0 && (
                    <tr>
                      <td colSpan="6" className="px-6 py-8 text-center text-sm text-gray-500">No entries found. Log your first data point below.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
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
        </div>
      </div>
    </PageWrapper>
  );
};

export default Dashboard;
