import { useCallback, useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../components/layout/PageWrapper';
import api from '../services/api';
import { User, Mail, Shield, Calendar, Save, CheckCircle, Clock3, Stethoscope } from 'lucide-react';

const Profile = () => {
  const { user, loading, updateSessionUser } = useContext(AuthContext);
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [caregivers, setCaregivers] = useState([]);
  const [caregiverLoading, setCaregiverLoading] = useState(false);
  const [caregiverMessage, setCaregiverMessage] = useState('');
  const [creatingCaregiver, setCreatingCaregiver] = useState(false);
  const [createCaregiverForm, setCreateCaregiverForm] = useState({ name: '', email: '', password: '' });
  const [linkCaregiverEmail, setLinkCaregiverEmail] = useState('');
  const [settingsForm, setSettingsForm] = useState({
    timezone: user?.timezone || 'UTC',
    morningTime: user?.healthLogSchedule?.morningTime || '08:00',
    eveningTime: user?.healthLogSchedule?.eveningTime || '21:00'
  });

  const fetchCaregivers = useCallback(async () => {
    if (user?.role !== 'patient') return;
    setCaregiverLoading(true);
    try {
      const response = await api.get('/api/users/caregivers');
      setCaregivers(response.data || []);
    } catch (err) {
      setCaregiverMessage(err.response?.data?.message || 'Unable to load caregivers');
    } finally {
      setCaregiverLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchCaregivers();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchCaregivers]);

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

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (user.role === 'patient') {
        const response = await api.patch('/api/users/me-settings', {
          timezone: settingsForm.timezone,
          healthLogSchedule: {
            morningTime: settingsForm.morningTime,
            eveningTime: settingsForm.eveningTime,
            reminderLeadMinutes: user.healthLogSchedule?.reminderLeadMinutes ?? 5
          }
        });
        updateSessionUser(response.data);
      }

      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to save profile settings');
    } finally {
      setSaving(false);
    }
  };

  const roleLabel = user.role === 'doctor' ? 'Doctor' : user.role === 'caregiver' ? 'Caregiver' : 'Patient';
  const roleColor = user.role === 'doctor'
    ? 'bg-purple-100 text-purple-700'
    : user.role === 'caregiver'
      ? 'bg-violet-100 text-violet-700'
      : 'bg-blue-100 text-blue-700';

  const handleCreateCaregiver = async () => {
    setCaregiverMessage('');
    setCreatingCaregiver(true);
    try {
      const response = await api.post('/api/users/caregivers/create', createCaregiverForm);
      setCaregiverMessage(`${response.data.message} Share credentials: ${response.data.credentials.email} / ${response.data.credentials.password}`);
      setCreateCaregiverForm({ name: '', email: '', password: '' });
      await fetchCaregivers();
    } catch (err) {
      setCaregiverMessage(err.response?.data?.message || 'Unable to create caregiver');
    } finally {
      setCreatingCaregiver(false);
    }
  };

  const handleLinkExistingCaregiver = async () => {
    if (!linkCaregiverEmail.trim()) return;
    setCaregiverMessage('');
    try {
      const response = await api.post('/api/users/caregivers/link', { caregiverEmail: linkCaregiverEmail });
      setCaregiverMessage(response.data.message);
      setLinkCaregiverEmail('');
      await fetchCaregivers();
    } catch (err) {
      setCaregiverMessage(err.response?.data?.message || 'Unable to link caregiver');
    }
  };

  const handleUnlinkCaregiver = async (caregiverId) => {
    setCaregiverMessage('');
    try {
      await api.delete(`/api/users/caregivers/${caregiverId}`);
      setCaregiverMessage('Caregiver removed successfully. You can link or create a new caregiver anytime.');
      await fetchCaregivers();
    } catch (err) {
      setCaregiverMessage(err.response?.data?.message || 'Unable to unlink caregiver');
    }
  };

  return (
    <PageWrapper>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Profile</h1>
        <p className="text-sm text-gray-500 mt-1">Manage your personal information.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Profile Card */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 flex flex-col items-center text-center">
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center mb-4 shadow-lg">
              <span className="text-3xl font-bold text-white">
                {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
              </span>
            </div>
            <h2 className="text-xl font-bold text-gray-900">{user.name || 'User'}</h2>
            <p className="text-sm text-gray-500 mt-1">{user.email}</p>
            <span className={`mt-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${roleColor}`}>
              <Shield className="h-3 w-3 mr-1" />
              {roleLabel}
            </span>
            <div className="mt-6 pt-6 border-t border-gray-100 w-full">
              <div className="flex items-center justify-center text-sm text-gray-500">
                <Calendar className="h-4 w-4 mr-2" />
                Member since {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </div>
            </div>
          </div>
        </div>

        {/* Edit Form */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
            <h3 className="text-lg font-semibold text-gray-900 mb-6">Personal Information</h3>
            <form onSubmit={handleSave} className="space-y-6">
              {error && (
                <div className="rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                  <User className="h-4 w-4 mr-2 text-gray-400" />
                  Full Name
                </label>
                  <input
                    type="text"
                    value={user.name}
                    readOnly
                    className="block w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm transition-shadow"
                    placeholder="Your full name"
                  />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                  <Mail className="h-4 w-4 mr-2 text-gray-400" />
                  Email Address
                </label>
                <input
                  type="email"
                  defaultValue={user.email}
                  disabled
                  className="block w-full px-4 py-3 border border-gray-100 rounded-xl bg-gray-50 text-gray-500 text-sm cursor-not-allowed"
                />
                <p className="mt-1 text-xs text-gray-400">Email cannot be changed.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                  <Shield className="h-4 w-4 mr-2 text-gray-400" />
                  Role
                </label>
                <input
                  type="text"
                  value={roleLabel}
                  disabled
                  className="block w-full px-4 py-3 border border-gray-100 rounded-xl bg-gray-50 text-gray-500 text-sm cursor-not-allowed"
                />
              </div>

              {user.role === 'patient' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                      <Clock3 className="h-4 w-4 mr-2 text-gray-400" />
                      Health Log Schedule
                    </label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-700">
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Morning</label>
                        <input
                          type="time"
                          value={settingsForm.morningTime}
                          onChange={(e) => setSettingsForm((prev) => ({ ...prev, morningTime: e.target.value }))}
                          className="block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
                        />
                    </div>
                    <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-700">
                        <label className="mb-1 block text-xs font-semibold text-gray-600">Evening</label>
                        <input
                          type="time"
                          value={settingsForm.eveningTime}
                          onChange={(e) => setSettingsForm((prev) => ({ ...prev, eveningTime: e.target.value }))}
                          className="block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
                        />
                    </div>
                  </div>
                  <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-700">
                    <label className="mb-1 block text-xs font-semibold text-gray-600">Timezone</label>
                    <input
                      type="text"
                      value={settingsForm.timezone}
                      onChange={(e) => setSettingsForm((prev) => ({ ...prev, timezone: e.target.value }))}
                      className="block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
                      placeholder="e.g. Asia/Kolkata"
                    />
                  </div>
                  <p className="mt-2 text-xs text-gray-400">
                    Reminder lead time: {user.healthLogSchedule?.reminderLeadMinutes ?? 5} minutes before each check-in.
                  </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                      <Stethoscope className="h-4 w-4 mr-2 text-gray-400" />
                      Linked Doctor
                    </label>
                    <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-700">
                      {user.linkedDoctor
                        ? `${user.linkedDoctor.name} (${user.linkedDoctor.email})`
                        : 'No doctor linked yet'}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Caregiver Access Management</label>
                    <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 space-y-4">
                      {caregiverMessage && (
                        <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-800">{caregiverMessage}</p>
                      )}
                      <div>
                        <p className="text-xs font-semibold text-gray-600 mb-2">Linked caregivers</p>
                        {caregiverLoading ? (
                          <p className="text-sm text-gray-500">Loading caregivers...</p>
                        ) : caregivers.length === 0 ? (
                          <p className="text-sm text-gray-500">No caregiver linked yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {caregivers.map((caregiver) => (
                              <div key={caregiver._id} className="flex items-center justify-between rounded-lg bg-white border border-gray-100 px-3 py-2">
                                <div>
                                  <p className="text-sm font-semibold text-gray-900">{caregiver.name}</p>
                                  <p className="text-xs text-gray-500">{caregiver.email}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleUnlinkCaregiver(caregiver._id)}
                                  className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 rounded-lg border border-gray-100 bg-white p-3">
                        <p className="text-xs font-semibold text-gray-600">Create caregiver account (patient-controlled)</p>
                        <input
                          type="text"
                          value={createCaregiverForm.name}
                          onChange={(e) => setCreateCaregiverForm((prev) => ({ ...prev, name: e.target.value }))}
                          placeholder="Caregiver full name"
                          className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                        />
                        <input
                          type="email"
                          value={createCaregiverForm.email}
                          onChange={(e) => setCreateCaregiverForm((prev) => ({ ...prev, email: e.target.value }))}
                          placeholder="Caregiver email"
                          className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={createCaregiverForm.password}
                          onChange={(e) => setCreateCaregiverForm((prev) => ({ ...prev, password: e.target.value }))}
                          placeholder="Temporary password to share"
                          className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCreateCaregiver()}
                          disabled={creatingCaregiver}
                          className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:bg-blue-300"
                        >
                          {creatingCaregiver ? 'Creating...' : 'Create & Link Caregiver'}
                        </button>
                      </div>

                      <div className="space-y-2 rounded-lg border border-gray-100 bg-white p-3">
                        <p className="text-xs font-semibold text-gray-600">Or link an existing caregiver account by email</p>
                        <input
                          type="email"
                          value={linkCaregiverEmail}
                          onChange={(e) => setLinkCaregiverEmail(e.target.value)}
                          placeholder="Existing caregiver email"
                          className="block w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                        />
                        <button type="button" onClick={() => void handleLinkExistingCaregiver()} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                          Link Existing Caregiver
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {user.role === 'doctor' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                    <Stethoscope className="h-4 w-4 mr-2 text-gray-400" />
                    Linked Patients
                  </label>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-700">
                    {user.linkedPatients?.length || 0} patients currently assigned
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex items-center px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-200 shadow-sm ${
                    saved
                      ? 'bg-green-500 text-white hover:bg-green-600'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {saved ? (
                    <>
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Saved!
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-2" />
                      {saving ? 'Saving...' : 'Save Changes'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </PageWrapper>
  );
};

export default Profile;
