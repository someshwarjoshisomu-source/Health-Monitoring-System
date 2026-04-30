import { useEffect, useState } from 'react';
import api from '../services/api';
import { AuthContext } from './AuthContext';

export const AuthProvider = ({ children }) => {
  const readStoredToken = () => localStorage.getItem('token');

  const readStoredUser = () => {
    const storedUser = localStorage.getItem('user');
    if (!storedUser) {
      return null;
    }

    try {
      return JSON.parse(storedUser);
    } catch {
      localStorage.removeItem('user');
      return null;
    }
  };

  const clearSession = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(() => Boolean(readStoredToken()));

  useEffect(() => {
    const token = readStoredToken();

    if (!token) {
      return undefined;
    }

    let ignore = false;

    const syncCurrentUser = async () => {
      try {
        const response = await api.get('/api/auth/me');
        if (ignore) {
          return;
        }

        setUser(response.data);
        localStorage.setItem('user', JSON.stringify(response.data));
      } catch {
        if (ignore) {
          return;
        }

        clearSession();
        setUser(null);
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    syncCurrentUser();

    return () => {
      ignore = true;
    };
  }, []);

  const login = async (email, password) => {
    try {
      const response = await api.post('/api/auth/login', { email, password });
      const { token, ...userData } = response.data;
      
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(userData));
      
      setUser(userData);
      return { success: true, user: userData };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.message || 'Login failed' 
      };
    }
  };

  const register = async (payload) => {
    try {
      const response = await api.post('/api/auth/register', payload);
      const { token, ...userData } = response.data;
      
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(userData));
      
      setUser(userData);
      return { success: true, user: userData };
    } catch (error) {
      return { 
        success: false, 
        message: error.response?.data?.message || 'Registration failed' 
      };
    }
  };

  const logout = () => {
    clearSession();
    setUser(null);
  };

  const updateSessionUser = (nextUser) => {
    setUser(nextUser);
    localStorage.setItem('user', JSON.stringify(nextUser));
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateSessionUser }}>
      {children}
    </AuthContext.Provider>
  );
};
