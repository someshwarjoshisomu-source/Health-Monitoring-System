import { useEffect, useState } from 'react';
import api from '../../services/api';
import { AlertCircle, CheckCircle2, PhoneCall, Clock3, ClipboardCheck, ArrowRightCircle } from 'lucide-react';

const AlertList = () => {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAlerts = async () => {
    try {
      const response = await api.get('/api/alerts');
      setAlerts(response.data);
    } catch (error) {
      console.error('Failed to fetch alerts', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initialFetch = setTimeout(() => {
      void fetchAlerts();
    }, 0);
    // Poll for new alerts until real-time push is added.
    const interval = setInterval(() => {
      void fetchAlerts();
    }, 10000);
    return () => {
      clearTimeout(initialFetch);
      clearInterval(interval);
    };
  }, []);

  const resolveAlert = async (id) => {
    try {
      await api.put(`/api/alerts/${id}/resolve`);
      void fetchAlerts();
    } catch (error) {
      console.error('Failed to resolve alert', error);
    }
  };

  const runQuickAction = async (alert) => {
    const action = alert.metadata?.quickAction;
    if (!action || !action.actionType || action.actionType === 'none') {
      return;
    }

    if (action.actionType === 'resolve') {
      await resolveAlert(alert._id);
      return;
    }

    if (action.actionType === 'navigate' && action.targetUrl) {
      window.location.assign(action.targetUrl);
    }
  };

  const getAlertStyles = (alert) => {
    if (alert.type === 'SOS') {
      return {
        wrapper: 'bg-red-50 border-red-500',
        heading: 'text-red-800',
        body: 'text-red-700',
        icon: <PhoneCall className="h-6 w-6 text-red-600 mr-3 mt-1 animate-pulse" />
      };
    }

    if (alert.type === 'Missed Health Check') {
      return {
        wrapper: 'bg-amber-50 border-amber-500',
        heading: 'text-amber-900',
        body: 'text-amber-800',
        icon: <ClipboardCheck className="h-6 w-6 text-amber-600 mr-3 mt-1" />
      };
    }

    if (alert.type === 'Health Check') {
      return {
        wrapper: 'bg-blue-50 border-blue-500',
        heading: 'text-blue-900',
        body: 'text-blue-800',
        icon: <Clock3 className="h-6 w-6 text-blue-600 mr-3 mt-1" />
      };
    }

    return {
      wrapper: 'bg-orange-50 border-orange-500',
      heading: 'text-orange-800',
      body: 'text-orange-700',
      icon: <AlertCircle className="h-6 w-6 text-orange-600 mr-3 mt-1" />
    };
  };

  if (loading) return <div className="p-4 text-center text-sm text-gray-500 animate-pulse">Checking for alerts...</div>;

  const activeAlerts = alerts.filter(a => a.status === 'Active');

  if (activeAlerts.length === 0) {
    return null; // Don't show the component if there are no active alerts
  }

  return (
    <div className="mb-8 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900 mb-2">Active Notifications</h2>
      {activeAlerts.map((alert) => {
        const styles = getAlertStyles(alert);

        return (
        <div key={alert._id} className={`flex items-start justify-between p-4 rounded-xl shadow-sm border-l-4 ${styles.wrapper}`}>
          <div className="flex items-start">
            {styles.icon}
            <div>
              <h3 className={`text-sm font-bold uppercase tracking-wider ${styles.heading}`}>
                {alert.type}
              </h3>
              <p className={`text-sm mt-1 ${styles.body}`}>
                {alert.message}
              </p>
              <div className="mt-3 rounded-md bg-white/80 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-600">Why Triggered</p>
                <p className="mt-1 text-sm text-gray-700">{alert.metadata?.triggerReason || 'Health event triggered this alert.'}</p>
                <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-gray-600">Do This Now</p>
                <p className="mt-1 text-sm text-gray-700">{alert.metadata?.nextStep || 'Review this alert and take the recommended action.'}</p>
                <p className="mt-2 text-xs text-gray-600">
                  Review after {Number.isFinite(alert.metadata?.reviewAfterMinutes) ? alert.metadata.reviewAfterMinutes : 30} minutes.
                </p>
                <p className="mt-1 text-xs text-gray-600">{alert.metadata?.escalationRule || 'Escalate to care team if this remains unresolved.'}</p>
              </div>
              <p className="text-xs text-gray-500 mt-2">
                {new Date(alert.createdAt).toLocaleString()}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {alert.metadata?.quickAction?.actionType && alert.metadata.quickAction.actionType !== 'none' && (
              <button
                onClick={() => {
                  void runQuickAction(alert);
                }}
                className="flex items-center justify-center px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg shadow-sm hover:bg-blue-700 transition-colors"
              >
                <ArrowRightCircle className="h-4 w-4 mr-1" />
                {alert.metadata.quickAction.label || 'Take Action'}
              </button>
            )}
            <button 
              onClick={() => resolveAlert(alert._id)}
              className="flex items-center px-3 py-1.5 text-xs font-medium bg-white border border-gray-300 rounded-lg shadow-sm hover:bg-gray-50 transition-colors"
            >
              <CheckCircle2 className="h-4 w-4 mr-1 text-green-500" /> Acknowledge
            </button>
          </div>
        </div>
      )})}
    </div>
  );
};

export default AlertList;
