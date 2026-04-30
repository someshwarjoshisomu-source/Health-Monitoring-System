import { useMemo, useState } from 'react';
import api from '../../services/api';
import { Activity, Moon, Footprints, PlusCircle, Clock3, CheckCircle2 } from 'lucide-react';
import { enqueueHealthPayload } from '../../services/offlineHealthQueue';

const PRESETS = [
  {
    key: 'feeling_normal',
    label: 'Feeling normal',
    values: { heartRate: 72, sleep: 7.5, activity: 35, symptoms: 'Feeling normal today' }
  },
  {
    key: 'slept_poorly',
    label: 'Slept poorly',
    values: { heartRate: 88, sleep: 4.5, activity: 20, symptoms: 'Poor sleep and mild fatigue' }
  },
  {
    key: 'low_activity_day',
    label: 'Low activity day',
    values: { heartRate: 82, sleep: 6.5, activity: 10, symptoms: 'Low activity day' }
  }
];

const HealthDataForm = ({ onDataAdded, onQueued = null, todayStatus, recentRecords = [] }) => {
  const [formData, setFormData] = useState({
    heartRate: '',
    sleep: '',
    activity: '',
    symptoms: ''
  });
  const [entrySource, setEntrySource] = useState('manual');
  const [entryMetadata, setEntryMetadata] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pendingSlots = useMemo(() => {
    if (!todayStatus) return [];
    return ['morning', 'evening'].filter((slot) => !todayStatus[slot]?.logged);
  }, [todayStatus]);
  const [selectedSlot, setSelectedSlot] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const effectiveSelectedSlot = selectedSlot || pendingSlots[0] || '';

  const activeSlot = useMemo(() => {
    if (!todayStatus || !effectiveSelectedSlot) {
      return null;
    }

    return effectiveSelectedSlot === 'evening' ? todayStatus.evening : todayStatus.morning;
  }, [todayStatus, effectiveSelectedSlot]);

  const currentSlotLabel = effectiveSelectedSlot === 'evening' ? 'Evening' : 'Morning';
  const slotAlreadyLogged = Boolean(activeSlot?.logged);
  const noRemainingSlots = pendingSlots.length === 0;
  const smartDefaults = useMemo(() => {
    const base = recentRecords.slice(0, 3);
    if (!base.length) {
      return null;
    }

    const average = (field) => base.reduce((sum, record) => sum + Number(record[field] || 0), 0) / base.length;
    return {
      heartRate: Math.round(average('heartRate')),
      sleep: Math.round(average('sleep') * 10) / 10,
      activity: Math.round(average('activity')),
      symptoms: '',
      baselineFromDate: base[base.length - 1]?.localDate || ''
    };
  }, [recentRecords]);
  const yesterdayRecord = useMemo(() => {
    if (!todayStatus?.date) {
      return null;
    }

    return recentRecords.find((record) => record.localDate && record.localDate < todayStatus.date) || null;
  }, [recentRecords, todayStatus]);

  const applyQuickValues = ({ values, source, metadata = {} }) => {
    setFormData({
      heartRate: values.heartRate?.toString() || '',
      sleep: values.sleep?.toString() || '',
      activity: values.activity?.toString() || '',
      symptoms: values.symptoms || ''
    });
    setEntrySource(source);
    setEntryMetadata(metadata);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (noRemainingSlots) {
      setError('Both morning and evening check-ins are already completed for today.');
      return;
    }

    if (slotAlreadyLogged) {
      setError(`Your ${currentSlotLabel.toLowerCase()} check-in has already been submitted.`);
      return;
    }
    setLoading(true);
    setError('');
    
    try {
      const payload = {
        clientSubmissionId: crypto.randomUUID(),
        heartRate: Number(formData.heartRate),
        sleep: Number(formData.sleep),
        activity: Number(formData.activity),
        symptoms: formData.symptoms,
        logSlot: effectiveSelectedSlot,
        entrySource,
        entryMetadata
      };
      
      const response = await api.post('/api/health', payload);
      onDataAdded(response.data);
      setFormData({ heartRate: '', sleep: '', activity: '', symptoms: '' });
      setEntrySource('manual');
      setEntryMetadata({});
    } catch (err) {
      if (!err.response && !navigator.onLine) {
        const payload = {
          clientSubmissionId: crypto.randomUUID(),
          heartRate: Number(formData.heartRate),
          sleep: Number(formData.sleep),
          activity: Number(formData.activity),
          symptoms: formData.symptoms,
          logSlot: effectiveSelectedSlot,
          entrySource,
          entryMetadata
        };
        const result = enqueueHealthPayload(payload);
        if (result.queued) {
          setError('You are offline. Check-in saved locally and will sync automatically.');
          if (onQueued) onQueued();
        } else {
          setError('This slot is already queued for sync.');
        }
      } else {
        setError(err.response?.data?.message || 'Error submitting data');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
      <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center">
        <PlusCircle className="mr-2 h-5 w-5 text-blue-500" /> Log Health Data
      </h3>

      {todayStatus && (
        <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-blue-900">{currentSlotLabel} health check-in</p>
              <p className="mt-1 text-xs text-blue-800">
                Scheduled at {activeSlot?.scheduledTime || '--:--'} in {todayStatus.timeZone}
              </p>
            </div>
            {slotAlreadyLogged ? (
              <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Completed
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700">
                <Clock3 className="mr-1 h-3.5 w-3.5" /> Pending
              </span>
            )}
          </div>
          <p className="mt-3 text-xs text-blue-800">
            The system accepts one morning check-in and one evening check-in per day. Your reminder is sent {todayStatus.reminderLeadMinutes} minutes before the scheduled time.
          </p>
          <div className="mt-3">
            <label className="mb-1 block text-xs font-semibold text-blue-900">Check-in slot</label>
            <select
              value={effectiveSelectedSlot}
              onChange={(e) => setSelectedSlot(e.target.value)}
              disabled={noRemainingSlots || loading}
              className="block w-full rounded-md border border-blue-200 bg-white px-3 py-2 text-sm text-blue-900"
            >
              {pendingSlots.map((slot) => (
                <option key={slot} value={slot}>
                  {slot === 'morning' ? `Morning (${todayStatus.morning?.scheduledTime || '--:--'})` : `Evening (${todayStatus.evening?.scheduledTime || '--:--'})`}
                </option>
              ))}
              {noRemainingSlots && <option value="">All check-ins completed</option>}
            </select>
          </div>
        </div>
      )}
      
      {error && <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{error}</div>}

      <div className="mb-4 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Quick Check-In</p>
        <div className="grid grid-cols-1 gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => applyQuickValues({
                  values: preset.values,
                  source: 'preset',
                  metadata: { presetKey: preset.key, presetLabel: preset.label }
                })}
                className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                disabled={loading || noRemainingSlots}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => yesterdayRecord && applyQuickValues({
                values: {
                  heartRate: yesterdayRecord.heartRate,
                  sleep: yesterdayRecord.sleep,
                  activity: yesterdayRecord.activity,
                  symptoms: yesterdayRecord.symptoms || ''
                },
                source: 'copied',
                metadata: { baselineFromDate: yesterdayRecord.localDate || '' }
              })}
              disabled={!yesterdayRecord || loading || noRemainingSlots}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              Use yesterday&apos;s values
            </button>
            <button
              type="button"
              onClick={() => smartDefaults && applyQuickValues({
                values: smartDefaults,
                source: 'defaulted',
                metadata: { baselineFromDate: smartDefaults.baselineFromDate || '' }
              })}
              disabled={!smartDefaults || loading || noRemainingSlots}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
            >
              Use smart defaults
            </button>
          </div>
        </div>
      </div>
      
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Heart Rate Input with Validation Guardrails */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
            <Activity className="h-4 w-4 mr-1 text-red-500" /> Heart Rate (bpm)
          </label>
          <input
            type="number"
            name="heartRate"
            required
            min="30"
            max="250"
            value={formData.heartRate}
            onChange={handleChange}
            onInput={() => {
              setEntrySource('manual');
              setEntryMetadata({});
            }}
            className="peer block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm invalid:[&:not(:placeholder-shown):not(:focus)]:border-red-500 invalid:[&:not(:placeholder-shown):not(:focus)]:text-red-600 focus:invalid:border-red-500 focus:invalid:ring-red-500"
            placeholder="e.g. 75"
          />
          <span className="mt-1 hidden text-sm text-red-500 peer-[&:not(:placeholder-shown):not(:focus):invalid]:block">
            Heart rate must be between 30 and 250 bpm.
          </span>
        </div>

        {/* Sleep Input */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
            <Moon className="h-4 w-4 mr-1 text-indigo-500" /> Sleep Duration (hours)
          </label>
          <input
            type="number"
            name="sleep"
            required
            min="0"
            max="24"
            step="0.5"
            value={formData.sleep}
            onChange={handleChange}
            onInput={() => {
              setEntrySource('manual');
              setEntryMetadata({});
            }}
            className="peer block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm invalid:[&:not(:placeholder-shown):not(:focus)]:border-red-500 focus:invalid:border-red-500 focus:invalid:ring-red-500"
            placeholder="e.g. 7.5"
          />
          <span className="mt-1 hidden text-sm text-red-500 peer-[&:not(:placeholder-shown):not(:focus):invalid]:block">
            Sleep must be between 0 and 24 hours.
          </span>
        </div>

        {/* Activity Input */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center">
            <Footprints className="h-4 w-4 mr-1 text-green-500" /> Activity Level (minutes)
          </label>
          <input
            type="number"
            name="activity"
            required
            min="0"
            value={formData.activity}
            onChange={handleChange}
            onInput={() => {
              setEntrySource('manual');
              setEntryMetadata({});
            }}
            className="peer block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm invalid:[&:not(:placeholder-shown):not(:focus)]:border-red-500 focus:invalid:border-red-500 focus:invalid:ring-red-500"
            placeholder="e.g. 45"
          />
          <span className="mt-1 hidden text-sm text-red-500 peer-[&:not(:placeholder-shown):not(:focus):invalid]:block">
            Activity cannot be negative.
          </span>
        </div>

        {/* Symptoms */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Symptoms (Optional)
          </label>
          <textarea
            name="symptoms"
            rows="2"
            value={formData.symptoms}
            onChange={handleChange}
            onInput={() => {
              setEntrySource('manual');
              setEntryMetadata({});
            }}
            className="block w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
            placeholder="e.g. Headache, fatigue..."
          />
        </div>

        <button
          type="submit"
          disabled={loading || slotAlreadyLogged || noRemainingSlots}
          className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-blue-300"
        >
          {loading ? 'Submitting...' : noRemainingSlots ? 'Daily Check-Ins Completed' : slotAlreadyLogged ? `${currentSlotLabel} Check-In Completed` : `Save ${currentSlotLabel} Check-In`}
        </button>
      </form>
    </div>
  );
};

export default HealthDataForm;
