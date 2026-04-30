import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import api from '../../services/api';

const SOSButton = () => {
  const [status, setStatus] = useState('idle'); // idle, loading, success, error

  const handleSOS = async () => {
    if (!window.confirm("Are you sure you want to trigger an Emergency SOS Alert?")) return;
    
    setStatus('loading');
    try {
      await api.post('/api/alerts/sos');
      setStatus('success');
      
      // Reset after 5 seconds
      setTimeout(() => setStatus('idle'), 5000);
    } catch {
      setStatus('error');
      setTimeout(() => setStatus('idle'), 3000);
    }
  };

  return (
    <div className="mt-auto pt-8 border-t border-gray-200 w-full px-4 mb-6">
      <button
        onClick={handleSOS}
        disabled={status === 'loading'}
        className={`w-full flex items-center justify-center py-3 px-4 rounded-xl font-bold uppercase tracking-widest transition-all duration-300 border-2 
          ${status === 'idle' ? 'bg-white border-red-500 text-red-600 hover:bg-red-50 hover:shadow-[0_0_15px_rgba(239,68,68,0.3)]' : ''}
          ${status === 'loading' ? 'bg-gray-100 border-gray-300 text-gray-400 cursor-not-allowed' : ''}
          ${status === 'success' ? 'bg-red-600 border-red-600 text-white' : ''}
          ${status === 'error' ? 'bg-yellow-50 border-yellow-500 text-yellow-700' : ''}
        `}
      >
        <AlertTriangle className={`mr-2 h-5 w-5 ${status === 'success' ? 'animate-pulse' : ''}`} />
        {status === 'idle' && 'Emergency SOS'}
        {status === 'loading' && 'Sending...'}
        {status === 'success' && 'Alert Sent!'}
        {status === 'error' && 'Failed to send'}
      </button>
      <p className="text-center text-xs text-gray-500 mt-3 px-2">
        Tap to instantly notify caregivers and emergency contacts.
      </p>
    </div>
  );
};

export default SOSButton;
