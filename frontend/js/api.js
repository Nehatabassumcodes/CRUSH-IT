const DEFAULT_PROD_API = '/api';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function resolveApiBase() {
  if (typeof window === 'undefined') {
    return DEFAULT_PROD_API;
  }
  if (typeof window.CRUSH_IT_API_BASE === 'string' && window.CRUSH_IT_API_BASE.trim()) {
    return window.CRUSH_IT_API_BASE.trim().replace(/\/+$/, '');
  }
  if (LOCAL_HOSTS.has(window.location.hostname)) {
    return 'http://localhost:5000/api';
  }
  // In production, never silently fall back to localhost:5000.
  return DEFAULT_PROD_API;
}

const API_BASE = resolveApiBase();

export function getApiBaseUrl() {
  return API_BASE;
}

async function request(endpoint, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({
    success: false,
    message: `Request failed with status ${response.status}`,
  }));

  if (!response.ok || payload.success === false) {
    const err = new Error(payload.message || `HTTP Error ${response.status}`);
    err.status = response.status;
    throw err;
  }

  return payload;
}

export const CrushItAPI = {
  // Notes & Trash
  getNotes: (query = '') => request(`/notes${query ? `?${query}` : ''}`),
  getTrashedNotes: () => request('/notes/trash'),
  getNoteById: (id) => request(`/notes/${id}`),
  createNote: (data) =>
    request('/notes', {
      method: 'POST',
      body: data instanceof FormData ? data : JSON.stringify(data),
    }),
  updateNote: (id, data) =>
    request(`/notes/${id}`, {
      method: 'PUT',
      body: data instanceof FormData ? data : JSON.stringify(data),
    }),
  deleteNote: (id) => request(`/notes/${id}`, { method: 'DELETE' }),
  restoreNote: (id) => request(`/notes/${id}/restore`, { method: 'PATCH' }),
  permanentDeleteNote: (id) =>
    request(`/notes/${id}/permanent`, { method: 'DELETE' }),

  // Profile
  getProfile: () => request('/profile'),
  updateProfile: (data) =>
    request('/profile', {
      method: 'PUT',
      body: data instanceof FormData ? data : JSON.stringify(data),
    }),

  // Categories
  getCategories: () => request('/categories'),
  createCategory: (data) =>
    request('/categories', { method: 'POST', body: JSON.stringify(data) }),
  updateCategory: (id, data) =>
    request(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCategory: (id) => request(`/categories/${id}`, { method: 'DELETE' }),

  // Tasks
  getTasks: (query = '') => request(`/tasks${query ? `?${query}` : ''}`),
  getTaskById: (id) => request(`/tasks/${id}`),
  createTask: (data) =>
    request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  updateTask: (id, data) =>
    request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  // Events
  getEvents: () => request('/events'),
  getEventById: (id) => request(`/events/${id}`),
  createEvent: (data) =>
    request('/events', { method: 'POST', body: JSON.stringify(data) }),
  updateEvent: (id, data) =>
    request(`/events/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteEvent: (id) => request(`/events/${id}`, { method: 'DELETE' }),

  // Activity
  getActivity: (limit = 50) => request(`/activity?limit=${limit}`),

  // AI Assistant (proxied through backend)
  aiAssist: (data) =>
    request('/ai/assist', { method: 'POST', body: JSON.stringify(data) }),
  askNotes: (question) =>
    request('/ai/ask-notes', { method: 'POST', body: JSON.stringify({ question }) }),
};
