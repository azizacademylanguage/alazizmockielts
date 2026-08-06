import axios from 'axios';

// In development, Vite's proxy (see vite.config.js) forwards /api to localhost:4000.
// In production (Netlify), VITE_API_URL points directly at the Railway backend.
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const baseURL = API_BASE ? `${API_BASE}/api` : '/api';

const api = axios.create({
  baseURL,
});

// Automatically attach the admin token to admin-protected GET requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token && config.url.includes('/attempts') && config.method === 'get') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (token && config.needsAuth) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Builds a full URL for server-served files (e.g. Listening audio under /uploads/...).
// Locally this stays relative (proxy handles it); in production it points at Railway.
export function mediaUrl(path) {
  if (!path) return path;
  return `${API_BASE}${path}`;
}

export function publicApiUrl(path) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseURL}${cleanPath}`;
}

export default api;
