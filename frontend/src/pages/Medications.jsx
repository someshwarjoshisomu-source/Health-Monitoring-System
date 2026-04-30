import { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../components/layout/PageWrapper';
import api from '../services/api';
import { Pill, Plus, Check, X, Clock, TrendingUp } from 'lucide-react';
import { EmptyState, ErrorState } from '../components/ui/ViewStates';

const Medications = () => {
  const { user, loading } = useContext(AuthContext);
  const navigate = useNavigate();
  const [meds, setMeds] = useState([]);
  const [today, setToday] = useState([]);
  const [adherence, setAdherence] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: '',
    dosage: '',
    frequency: 'daily',
    times: ['08:00'],
    refillTotalUnits: '',
    refillUnitsRemaining: '',
    lowStockThreshold: '5'
  });
  const [error, setError] = useState('');
  const [skipReason, setSkipReason] = useState('');
  const [viewError, setViewError] = useState('');

  useEffect(() => { if (!loading && !user) navigate('/login'); }, [user, loading, navigate]);

  const fetchAll = async () => {
    try {
      const [medsRes, todayRes, adhRes] = await Promise.all([
        api.get('/api/medications'),
        api.get('/api/medications/today'),
        api.get('/api/medications/adherence')
      ]);
      setMeds(medsRes.data);
      setToday(todayRes.data);
      setAdherence(adhRes.data);
      setViewError('');
    } catch (e) {
      console.error(e);
      setViewError('Unable to load medication data right now. Please refresh in a moment.');
    }
  };

  useEffect(() => {
    if (user) {
      const timer = setTimeout(() => {
        void fetchAll();
      }, 0);

      return () => clearTimeout(timer);
    }

    return undefined;
  }, [user]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/api/medications', {
        name: form.name,
        dosage: form.dosage,
        frequency: form.frequency,
        times: form.times,
        refill: {
          totalUnits: Number(form.refillTotalUnits) || 0,
          unitsRemaining: Number(form.refillUnitsRemaining || form.refillTotalUnits) || 0,
          lowStockThreshold: Number(form.lowStockThreshold) || 5
        }
      });
      setShowForm(false);
      setForm({
        name: '',
        dosage: '',
        frequency: 'daily',
        times: ['08:00'],
        refillTotalUnits: '',
        refillUnitsRemaining: '',
        lowStockThreshold: '5'
      });
      void fetchAll();
    } catch (e) { setError(e.response?.data?.message || 'Error adding medication'); }
  };

  const handleTake = async (medId, time, options = {}) => {
    try {
      await api.post(`/api/medications/${medId}/take`, { scheduledTime: time, ...options });
      void fetchAll();
    } catch (e) { console.error(e); }
  };

  const handleSnooze = async (medId, time, snoozeMinutes) => {
    try {
      await api.post(`/api/medications/${medId}/snooze`, { scheduledTime: time, snoozeMinutes });
      void fetchAll();
    } catch (e) { console.error(e); }
  };

  const handleSkip = async (medId, time) => {
    try {
      await api.post(`/api/medications/${medId}/skip`, {
        scheduledTime: time,
        reason: skipReason || 'Not taken as scheduled'
      });
      setSkipReason('');
      void fetchAll();
    } catch (e) { console.error(e); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Deactivate this medication?')) return;
    try {
      await api.delete(`/api/medications/${id}`);
      void fetchAll();
    } catch (e) { console.error(e); }
  };

  const addTimeSlot = () => setForm({ ...form, times: [...form.times, '12:00'] });
  const updateTime = (i, val) => {
    const t = [...form.times];
    t[i] = val;
    setForm({ ...form, times: t });
  };
  const removeTime = (i) => setForm({ ...form, times: form.times.filter((_, idx) => idx !== i) });

  if (loading) return <div className="flex h-screen items-center justify-center bg-[#f8fafc]"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-700"></div></div>;

  const statusColor = (s) => s === 'taken'
    ? 'bg-green-100 text-green-700'
    : s === 'missed' || s === 'skipped'
      ? 'bg-red-100 text-red-700'
      : s === 'pending'
        ? 'bg-yellow-100 text-yellow-700'
        : 'bg-gray-100 text-gray-500';

  return (
    <PageWrapper>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Medications</h1>
          <p className="text-sm text-gray-500 mt-1">Track your medications and adherence.</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="flex items-center px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors">
          <Plus className="h-4 w-4 mr-2" /> Add Medication
        </button>
      </div>

      {/* Adherence Score Card */}
      {adherence && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex items-center">
            <div className={`p-3 rounded-xl mr-4 ${adherence.adherenceScore >= 80 ? 'bg-green-50' : adherence.adherenceScore >= 50 ? 'bg-yellow-50' : 'bg-red-50'}`}>
              <TrendingUp className={`h-6 w-6 ${adherence.adherenceScore >= 80 ? 'text-green-600' : adherence.adherenceScore >= 50 ? 'text-yellow-600' : 'text-red-600'}`} />
            </div>
            <div><p className="text-xs text-gray-500 font-medium">Adherence Score</p><p className="text-2xl font-bold text-gray-900">{adherence.adherenceScore}%</p></div>
          </div>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs text-gray-500 font-medium">Taken</p><p className="text-2xl font-bold text-green-600">{adherence.taken}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs text-gray-500 font-medium">Missed</p><p className="text-2xl font-bold text-red-600">{adherence.missed}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
            <p className="text-xs text-gray-500 font-medium">Pending</p><p className="text-2xl font-bold text-yellow-600">{adherence.pending}</p>
          </div>
        </div>
      )}

      {adherence?.analytics && (
        <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">Daily</p>
            <p className="text-xl font-bold text-gray-900">{adherence.analytics.daily.adherenceScore}%</p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">Weekly</p>
            <p className="text-xl font-bold text-gray-900">{adherence.analytics.weekly.adherenceScore}%</p>
          </div>
          <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">Monthly</p>
            <p className="text-xl font-bold text-gray-900">{adherence.analytics.monthly.adherenceScore}%</p>
          </div>
        </div>
      )}

      {/* Add Medication Form */}
      {showForm && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 mb-8">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center"><Pill className="h-5 w-5 mr-2 text-blue-500" /> New Medication</h3>
          {error && <div className="mb-4 text-sm text-red-600 bg-red-50 p-2 rounded">{error}</div>}
          <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input type="text" required value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="block w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 sm:text-sm" placeholder="e.g. Metformin" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Dosage</label>
              <input type="text" required value={form.dosage} onChange={e => setForm({...form, dosage: e.target.value})} className="block w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 sm:text-sm" placeholder="e.g. 500mg" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Frequency</label>
              <select value={form.frequency} onChange={e => setForm({...form, frequency: e.target.value})} className="block w-full px-3 py-2 border border-gray-300 rounded-lg sm:text-sm">
                <option value="daily">Daily</option><option value="twice_daily">Twice Daily</option><option value="thrice_daily">Thrice Daily</option><option value="weekly">Weekly</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Times</label>
              {form.times.map((t, i) => (
                <div key={i} className="flex items-center mb-2">
                  <input type="time" value={t} onChange={e => updateTime(i, e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg sm:text-sm" />
                  {form.times.length > 1 && <button type="button" onClick={() => removeTime(i)} className="ml-2 text-red-500 hover:text-red-700"><X className="h-4 w-4" /></button>}
                </div>
              ))}
              <button type="button" onClick={addTimeSlot} className="text-xs text-blue-600 hover:text-blue-800">+ Add time</button>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Refill Total Units</label>
              <input type="number" min="0" value={form.refillTotalUnits} onChange={e => setForm({ ...form, refillTotalUnits: e.target.value })} className="block w-full px-3 py-2 border border-gray-300 rounded-lg sm:text-sm" placeholder="e.g. 30" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Units Remaining</label>
              <input type="number" min="0" value={form.refillUnitsRemaining} onChange={e => setForm({ ...form, refillUnitsRemaining: e.target.value })} className="block w-full px-3 py-2 border border-gray-300 rounded-lg sm:text-sm" placeholder="e.g. 30" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Low Stock Threshold</label>
              <input type="number" min="0" value={form.lowStockThreshold} onChange={e => setForm({ ...form, lowStockThreshold: e.target.value })} className="block w-full px-3 py-2 border border-gray-300 rounded-lg sm:text-sm" placeholder="e.g. 5" />
            </div>
            <div className="md:col-span-2"><button type="submit" className="px-6 py-2 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700">Save Medication</button></div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      {/* Today's Schedule */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center"><Clock className="h-5 w-5 mr-2 text-indigo-500" /> Today's Schedule</h3>
          {viewError ? <ErrorState message={viewError} /> : today.length === 0 ? <EmptyState title="No doses scheduled today" message="You are all clear for now. Add medications to build a daily routine." /> : (
            <div className="space-y-3">
              {today.map((item, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-lg border border-gray-50 hover:bg-gray-50">
                  <div className="flex items-center">
                    <span className={`px-2 py-1 rounded-full text-xs font-semibold mr-3 ${statusColor(item.status)}`}>{item.scheduledTime}</span>
                    <div><p className="text-sm font-medium text-gray-900">{item.name}</p><p className="text-xs text-gray-500">{item.dosage}</p></div>
                  </div>
                  {(item.status === 'upcoming' || item.status === 'pending') && (
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleTake(item.medicationId, item.scheduledTime, { takenWithFood: true, takenLate: false })} className="flex items-center px-3 py-1.5 bg-green-50 text-green-700 text-xs font-semibold rounded-lg hover:bg-green-100">
                        <Check className="h-3 w-3 mr-1" /> Taken
                      </button>
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            void handleSnooze(item.medicationId, item.scheduledTime, Number(e.target.value));
                            e.target.value = '';
                          }
                        }}
                        className="rounded-lg border border-gray-200 px-2 py-1 text-xs"
                      >
                        <option value="">Snooze</option>
                        <option value="5">5 min</option>
                        <option value="10">10 min</option>
                        <option value="15">15 min</option>
                      </select>
                      <button onClick={() => handleSkip(item.medicationId, item.scheduledTime)} className="px-2 py-1 text-xs font-semibold text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
                        Skip
                      </button>
                    </div>
                  )}
                  {item.status === 'taken' && <span className="text-xs font-semibold text-green-600">Taken</span>}
                  {item.status === 'missed' && <span className="text-xs font-semibold text-red-600">Missed</span>}
                  {item.status === 'skipped' && <span className="text-xs font-semibold text-red-600">Skipped</span>}
                </div>
              ))}
            </div>
          )}
          <div className="mt-3">
            <input
              type="text"
              value={skipReason}
              onChange={(event) => setSkipReason(event.target.value)}
              placeholder="Skip reason (optional)"
              className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Medication List */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center"><Pill className="h-5 w-5 mr-2 text-blue-500" /> Active Medications</h3>
          {viewError ? <ErrorState message={viewError} /> : meds.length === 0 ? <EmptyState title="No active medications yet" message="Add your first medicine to start reminders, adherence tracking, and refill alerts." /> : (
            <div className="space-y-3">
              {meds.map(med => (
                <div key={med._id} className="flex items-center justify-between p-3 rounded-lg border border-gray-50">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{med.name} - {med.dosage}</p>
                    <p className="text-xs text-gray-500">{med.frequency.replace('_', ' ')} at {med.times.join(', ')}</p>
                    <p className={`mt-1 text-xs ${(med.refill?.unitsRemaining || 0) <= (med.refill?.lowStockThreshold || 5) ? 'text-red-600' : 'text-gray-500'}`}>
                      Refill: {med.refill?.unitsRemaining || 0} units left
                    </p>
                  </div>
                  <button onClick={() => handleDelete(med._id)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageWrapper>
  );
};

export default Medications;
