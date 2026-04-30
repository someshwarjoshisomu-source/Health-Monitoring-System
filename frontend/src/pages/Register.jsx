import { useContext, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';

const Register = () => {
  const { register } = useContext(AuthContext);
  const navigate = useNavigate();
  const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'patient',
    timezone: detectedTimezone,
    morningTime: '07:30',
    eveningTime: '21:30'
  });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const payload = {
      name: formData.name,
      email: formData.email,
      password: formData.password,
      role: formData.role,
      timezone: formData.timezone
    };

    if (formData.role === 'patient') {
      payload.healthLogSchedule = {
        morningTime: formData.morningTime,
        eveningTime: formData.eveningTime,
        reminderLeadMinutes: 5
      };
    }

    const result = await register(payload);
    if (result.success) {
      const homeRoute = result.user?.role === 'doctor'
        ? '/doctor'
        : result.user?.role === 'caregiver'
          ? '/caregiver'
          : '/dashboard';
      navigate(homeRoute, { replace: true });
    } else {
      setError(result.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 bg-white p-8 rounded-xl shadow-lg">
        <div className="flex flex-col items-center">
          <div className="p-3 bg-blue-100 rounded-full">
            <HeartPulse className="h-8 w-8 text-blue-600" />
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">Create your account</h2>
        </div>
        
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && <div className="bg-red-50 text-red-500 p-3 rounded text-sm text-center">{error}</div>}
          <div className="rounded-md shadow-sm -space-y-px">
            <div>
              <input
                name="name"
                type="text"
                required
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-t-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Full Name"
                onChange={handleChange}
              />
            </div>
            <div>
              <input
                name="email"
                type="email"
                required
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Email address"
                onChange={handleChange}
              />
            </div>
            <div>
              <input
                name="password"
                type="password"
                required
                minLength="6"
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-b-md focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
                placeholder="Password (min 6 chars)"
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 pt-2">
            <span className="text-sm text-gray-600">I am a:</span>
            <button type="button" onClick={() => setFormData({...formData, role: 'patient'})} className={`px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${formData.role === 'patient' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>Patient</button>
            <button type="button" onClick={() => setFormData({...formData, role: 'doctor'})} className={`px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${formData.role === 'doctor' ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>Doctor</button>
            <button type="button" onClick={() => setFormData({...formData, role: 'caregiver'})} className={`px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${formData.role === 'caregiver' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>Caregiver</button>
          </div>

          {formData.role === 'patient' && (
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 space-y-4">
              <div>
                <p className="text-sm font-semibold text-gray-900">Daily health check-in schedule</p>
                <p className="mt-1 text-xs text-gray-600">
                  We&apos;ll remind the patient 5 minutes before each logging time: one check-in after waking up and one before sleep.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Morning log time</label>
                  <input
                    name="morningTime"
                    type="time"
                    required
                    value={formData.morningTime}
                    onChange={handleChange}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Evening log time</label>
                  <input
                    name="eveningTime"
                    type="time"
                    required
                    value={formData.eveningTime}
                    onChange={handleChange}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700">Time zone</label>
                <input
                  name="timezone"
                  type="text"
                  required
                  value={formData.timezone}
                  onChange={handleChange}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900"
                />
              </div>
            </div>
          )}

          <div>
            <button
              type="submit"
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              Register
            </button>
          </div>
        </form>
        <div className="text-center">
          <p className="text-sm text-gray-600">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-blue-600 hover:text-blue-500">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Register;
