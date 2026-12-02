import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const SERVER_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('visionattend_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const isLoginRequest = error.config?.url?.includes('/auth/login');
      if (!isLoginRequest) {
        localStorage.removeItem('visionattend_token');
        localStorage.removeItem('visionattend_admin');
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export const resolvePhotoUrl = (photo) => {
  if (!photo) return '';
  if (photo.startsWith('data:') || photo.startsWith('http')) return photo;
  if (photo.startsWith('/uploads')) {
    return SERVER_ORIGIN ? `${SERVER_ORIGIN}${photo}` : photo;
  }
  return photo;
};

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials),
  getMe: () => api.get('/auth/me'),
  updatePassword: (payload) => api.put('/auth/password', payload),
};

export const studentApi = {
  getAll: (params) => api.get('/students', { params }),
  getById: (id) => api.get(`/students/${id}`),
  create: (data) =>
    api.post('/students', data, {
      headers: data instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {},
    }),
  update: (id, data) =>
    api.put(`/students/${id}`, data, {
      headers: data instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {},
    }),
  remove: (id) => api.delete(`/students/${id}`),
};

export const faceApi = {
  register: (payload) => api.post('/face/register', payload),
  getDescriptors: () => api.get('/face/descriptors'),
};

export const attendanceApi = {
  mark: (payload) => api.post('/attendance/mark', payload),
  getAll: (params) => api.get('/attendance', { params }),
  getToday: (params) => api.get('/attendance/today', { params }),
  getByStudent: (studentId) => api.get(`/attendance/student/${studentId}`),
  getStats: () => api.get('/attendance/stats'),
  exportCsv: (params) =>
    api.get('/attendance/export', {
      params,
      responseType: 'blob',
    }),
};

export const settingsApi = {
  get: () => api.get('/settings'),
  update: (payload) => api.put('/settings', payload),
};

export default api;

