import { useContext, useMemo, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../components/layout/PageWrapper';
import api from '../services/api';
import { Bell, Clock3, Globe, CheckCircle } from 'lucide-react';
import {
  getPushPermissionState,
  subscribeToBrowserNotifications,
  supportsPushNotifications,
  unsubscribeFromBrowserNotifications
} from '../services/notifications';

const Settings = () => {
  const { user, loading, updateSessionUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [pushPermission, setPushPermission] = useState(() => getPushPermissionState());
  const [pushStatus, setPushStatus] = useState('idle');
  const [pushMessage, setPushMessage] = useState('');
  const [patientSettings, setPatientSettings] = useState({
    timezone: user?.timezone || 'UTC',
    morningTime: user?.healthLogSchedule?.morningTime || '08:00',
    eveningTime: user?.healthLogSchedule?.eveningTime || '21:00'
  });
  const isPatient = user?.role === 'patient';
  const pushSupported = useMemo(() => supportsPushNotifications(), []);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f8fafc]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700"></div>
      </div>
    );
  }

  if (!user) {
    navigate('/login');
    return null;
  }

  const handleSave = async () => {
    if (!isPatient) {
      return;
    }

    setSaving(true);
    setSaveError('');
    try {
      const response = await api.patch('/api/users/me-settings', {
        timezone: patientSettings.timezone,
        healthLogSchedule: {
          morningTime: patientSettings.morningTime,
          eveningTime: patientSettings.eveningTime,
          reminderLeadMinutes: user.healthLogSchedule?.reminderLeadMinutes ?? 5
        }
      });

      updateSessionUser(response.data);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      setSaveError(error.response?.data?.message || 'Unable to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    setPushStatus('loading');
    setPushMessage('');

    try {
      await subscribeToBrowserNotifications();
      setPushPermission(getPushPermissionState());
      setPushStatus('success');
      setPushMessage('Browser notifications are enabled for medication and health reminders.');
    } catch (error) {
      setPushStatus('error');
      setPushPermission(getPushPermissionState());
      setPushMessage(error.message || 'Unable to enable browser notifications.');
    }
  };

  const handleDisablePush = async () => {
    setPushStatus('loading');
    setPushMessage('');

    try {
      await unsubscribeFromBrowserNotifications();
      setPushPermission(getPushPermissionState());
      setPushStatus('success');
      setPushMessage('Browser notifications were disconnected for this device.');
    } catch (error) {
      setPushStatus('error');
      setPushMessage(error.message || 'Unable to disable browser notifications.');
    }
  };

  return (
    <PageWrapper>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Settings</h1>
        <p className="text-sm text-gray-500 mt-1">Configure your application preferences.</p>
      </div>

      <div className="max-w-3xl space-y-8">
        {/* Notification Settings */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
          <div className="flex items-center mb-6">
            <div className="p-2 bg-blue-50 rounded-xl mr-3">
              <Bell className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Notifications</h3>
              <p className="text-xs text-gray-500">Choose which alerts you want to receive.</p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-blue-900">Browser Push Reminders</h4>
                <p className="mt-1 text-xs text-blue-800">
                  Receive medication and health check reminders even when this tab is in the background.
                </p>
                <p className="mt-2 text-xs text-blue-700">
                  Status: {!pushSupported
                    ? 'Unsupported browser'
                    : pushPermission === 'granted'
                      ? 'Enabled'
                      : pushPermission === 'denied'
                        ? 'Blocked in browser settings'
                        : 'Not enabled'}
                </p>
              </div>

              {pushSupported && pushPermission === 'granted' ? (
                <button
                  onClick={handleDisablePush}
                  disabled={pushStatus === 'loading'}
                  className="rounded-xl border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                >
                  Disconnect
                </button>
              ) : (
                <button
                  onClick={handleEnablePush}
                  disabled={!pushSupported || pushStatus === 'loading' || pushPermission === 'denied'}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  Enable Push
                </button>
              )}
            </div>

            {pushMessage && (
              <p className={`mt-3 text-xs ${pushStatus === 'error' ? 'text-red-700' : 'text-blue-700'}`}>
                {pushMessage}
              </p>
            )}
          </div>
        </div>

        {isPatient && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
            <div className="flex items-center mb-6">
              <div className="p-2 bg-purple-50 rounded-xl mr-3">
                <Clock3 className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Daily Check-In Schedule</h3>
                <p className="text-xs text-gray-500">Keep reminders aligned with your real local routine.</p>
              </div>
            </div>

            {saveError && (
              <div className="mb-4 rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700">
                {saveError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Morning time</label>
                <input
                  type="time"
                  value={patientSettings.morningTime}
                  onChange={(event) => setPatientSettings((prev) => ({ ...prev, morningTime: event.target.value }))}
                  className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">Evening time</label>
                <input
                  type="time"
                  value={patientSettings.eveningTime}
                  onChange={(event) => setPatientSettings((prev) => ({ ...prev, eveningTime: event.target.value }))}
                  className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-gray-600">Timezone</label>
              <input
                type="text"
                value={patientSettings.timezone}
                onChange={(event) => setPatientSettings((prev) => ({ ...prev, timezone: event.target.value }))}
                className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900"
                placeholder="e.g. Asia/Kolkata"
              />
            </div>

            <p className="mt-3 text-xs text-gray-500">
              Reminder lead time remains {user.healthLogSchedule?.reminderLeadMinutes ?? 5} minutes.
            </p>

            <div className="mt-5 flex justify-end">
              <button
                onClick={handleSave}
                disabled={saving}
                className={`inline-flex items-center rounded-xl px-6 py-2.5 text-sm font-semibold text-white ${
                  saved ? 'bg-green-500' : 'bg-blue-600 hover:bg-blue-700'
                } disabled:opacity-60`}
              >
                {saved ? (
                  <>
                    <CheckCircle className="mr-2 h-4 w-4" />
                    Saved
                  </>
                ) : (
                  saving ? 'Saving...' : 'Save Schedule'
                )}
              </button>
            </div>
          </div>
        )}

        {/* Application Info */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
          <div className="flex items-center mb-6">
            <div className="p-2 bg-gray-100 rounded-xl mr-3">
              <Globe className="h-5 w-5 text-gray-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">About</h3>
              <p className="text-xs text-gray-500">Application information.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-gray-500">Version</p>
              <p className="font-medium text-gray-900">1.1.0</p>
            </div>
            <div>
              <p className="text-gray-500">ML Engine</p>
              <p className="font-medium text-gray-900">RandomForest-v1</p>
            </div>
            <div>
              <p className="text-gray-500">Backend</p>
              <p className="font-medium text-gray-900">Node.js / Express</p>
            </div>
            <div>
              <p className="text-gray-500">Database</p>
              <p className="font-medium text-gray-900">MongoDB Atlas</p>
            </div>
          </div>
        </div>
      </div>
    </PageWrapper>
  );
};

export default Settings;
