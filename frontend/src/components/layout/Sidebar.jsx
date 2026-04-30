import { useContext } from 'react';
import { NavLink } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import { Activity, LayoutDashboard, Settings, User as UserIcon, LogOut, Pill, Droplets, FileText, Users, MessageCircle } from 'lucide-react';
import SOSButton from '../alerts/SOSButton';

const Sidebar = () => {
  const { user, logout } = useContext(AuthContext);

  const isDoctor = user?.role === 'doctor';
  const isCaregiver = user?.role === 'caregiver';

  const patientNav = [
    { name: 'Dashboard', path: '/dashboard', icon: <LayoutDashboard className="w-5 h-5 mr-3" /> },
    { name: 'Medications', path: '/medications', icon: <Pill className="w-5 h-5 mr-3" /> },
    { name: 'Blood Reports', path: '/blood-reports', icon: <Droplets className="w-5 h-5 mr-3" /> },
    { name: 'My Reports', path: '/reports', icon: <FileText className="w-5 h-5 mr-3" /> },
    { name: 'Chat', path: '/chat', icon: <MessageCircle className="w-5 h-5 mr-3" /> },
    { name: 'Profile', path: '/profile', icon: <UserIcon className="w-5 h-5 mr-3" /> },
    { name: 'Settings', path: '/settings', icon: <Settings className="w-5 h-5 mr-3" /> },
  ];

  const doctorNav = [
    { name: 'Doctor Dashboard', path: '/doctor', icon: <Users className="w-5 h-5 mr-3" /> },
    { name: 'Chat', path: '/chat', icon: <MessageCircle className="w-5 h-5 mr-3" /> },
    { name: 'Profile', path: '/profile', icon: <UserIcon className="w-5 h-5 mr-3" /> },
    { name: 'Settings', path: '/settings', icon: <Settings className="w-5 h-5 mr-3" /> },
  ];

  const caregiverNav = [
    { name: 'Caregiver Dashboard', path: '/caregiver', icon: <Users className="w-5 h-5 mr-3" /> },
    { name: 'Profile', path: '/profile', icon: <UserIcon className="w-5 h-5 mr-3" /> },
    { name: 'Settings', path: '/settings', icon: <Settings className="w-5 h-5 mr-3" /> },
  ];

  const navItems = isDoctor ? doctorNav : isCaregiver ? caregiverNav : patientNav;
  const roleLabel = isDoctor ? 'Doctor' : isCaregiver ? 'Caregiver' : 'Patient';
  const roleColors = isDoctor
    ? 'bg-purple-50 border-purple-100 text-purple-500'
    : isCaregiver
      ? 'bg-emerald-50 border-emerald-100 text-emerald-600'
      : 'bg-blue-50 border-blue-100 text-blue-500';

  return (
    <aside className="w-64 bg-white border-r border-gray-200 hidden md:flex flex-col h-screen fixed left-0 top-0 z-20">
      <div className="h-16 flex items-center px-6 border-b border-gray-100">
        <Activity className="h-6 w-6 text-blue-700 mr-2" />
        <span className="text-xl font-bold text-gray-900 tracking-tight">Health<span className="text-blue-700">Monitor</span></span>
      </div>

      <div className="px-4 py-6">
        <div className={`rounded-xl p-4 mb-6 border ${roleColors}`}>
          <p className="text-xs font-medium uppercase tracking-wider mb-1">{roleLabel}</p>
          <p className="font-semibold text-gray-900 truncate">{user?.name || 'User'}</p>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.name}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                }`
              }
            >
              {item.icon}
              {item.name}
            </NavLink>
          ))}
        </nav>
      </div>

      {!isDoctor && !isCaregiver && <SOSButton />}

      <div className="mt-auto px-4 py-4 border-t border-gray-100">
        <button
          onClick={logout}
          className="flex items-center w-full px-4 py-2 text-sm font-medium text-gray-600 rounded-xl hover:bg-gray-50 hover:text-gray-900 transition-colors"
        >
          <LogOut className="w-5 h-5 mr-3" />
          Sign Out
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
