// API client for Kaam Pukar backend (Postgres-backed)
// Gracefully returns null if backend is unreachable so localStorage fallback still works.

const API_BASE = '/api';

async function request(path, options = {}) {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    if (!res.ok) {
      // 502/503/504 from Vite proxy means backend is not running -> fall back to localStorage
      if (res.status >= 502) {
        return null;
      }
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP ${res.status}`);
    }
    return await res.json();
  } catch (err) {
    // Network error or backend not running -> return null for localStorage fallback
    if (err.name === 'TypeError' || err.message.includes('Failed to fetch')) {
      return null;
    }
    throw err;
  }
}

export const api = {
  health: () => request('/health'),
  fetchState: () => request('/state'),
  sendOtp: (phone) =>
    request('/auth/send-otp', { method: 'POST', body: JSON.stringify({ phone }) }),
  verifyOtp: (phone, otp, role) =>
    request('/auth/verify-otp', { method: 'POST', body: JSON.stringify({ phone, otp, role }) }),
  saveWorker: (worker) =>
    request('/workers', { method: 'POST', body: JSON.stringify(worker) }),
  postJob: (job) =>
    request('/jobs', { method: 'POST', body: JSON.stringify(job) }),
  updateJobStatus: (id, status) =>
    request(`/jobs/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  saveAgreement: (agreement, payment) =>
    request('/agreements', { method: 'POST', body: JSON.stringify({ agreement, payment }) }),
  savePayment: (payment) =>
    request('/payments', { method: 'POST', body: JSON.stringify(payment) }),
  releasePayment: (id) =>
    request(`/payments/${id}/release`, { method: 'POST' }),
  addDispute: (dispute) =>
    request('/disputes', { method: 'POST', body: JSON.stringify(dispute) }),
  resolveDispute: (id, resolution) =>
    request(`/disputes/${id}/resolve`, { method: 'POST', body: JSON.stringify({ resolution }) }),
  addReview: (review) =>
    request('/reviews', { method: 'POST', body: JSON.stringify(review) }),
  addCallback: (callback) =>
    request('/callbacks', { method: 'POST', body: JSON.stringify(callback) }),
};
