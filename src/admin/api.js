import { handleDemoRequest } from './demoStore';

const TOKEN_KEY = 'elara_admin_jwt';
export const API_BASE = import.meta.env?.VITE_API_BASE_URL || '';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function isDemoSession() {
  return getToken() === 'demo-local-token';
}

export function imageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  return `${API_BASE}${url}`;
}

export async function apiFetch(path, options = {}) {
  // If already logged in using demo local session, handle locally
  if (isDemoSession() && path !== '/api/admin/login') {
    return handleDemoRequest(path, options);
  }

  const token = getToken();
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body: isFormData ? options.body : options.body ? JSON.stringify(options.body) : undefined,
    });

    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};

    // If backend isn't running (Vite proxy returns 500/502/504 empty response on login), fall back to demo auth
    if (path === '/api/admin/login' && !res.ok && !data.error && res.status >= 500) {
      return handleDemoRequest(path, options);
    }

    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  } catch (err) {
    // Network error on login when backend server is stopped -> use local demo credentials
    if (path === '/api/admin/login' && err instanceof TypeError) {
      return handleDemoRequest(path, options);
    }
    throw err;
  }
}
