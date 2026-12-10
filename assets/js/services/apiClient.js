/**
 * Live PHP REST API Client Wrapper
 * Uses native fetch() with credentials: 'include' and X-CSRF-Token protection.
 */

const API_BASE = (typeof window !== 'undefined' && window.__SMART_CAMPUS_API_BASE__) || '/api';

let csrfToken = null;
const recentMutations = new Map();

export function setCsrfToken(token) {
  csrfToken = token || null;
}

export function clearCsrfToken() {
  csrfToken = null;
}

export function guardDuplicateSubmission(signature, windowMs = 1500) {
  const now = Date.now();
  const last = recentMutations.get(signature);
  if (last && now - last < windowMs) {
    const err = new Error('Duplicate submission suppressed. Please wait a moment before retrying.');
    err.code = 'DUPLICATE_SUBMISSION';
    err.httpStatus = 409;
    throw err;
  }
  recentMutations.set(signature, now);
  if (recentMutations.size > 100) {
    const cutoff = now - 30000;
    for (const [k, ts] of recentMutations.entries()) {
      if (ts < cutoff) recentMutations.delete(k);
    }
  }
}

async function ensureCsrfToken() {
  if (csrfToken) return csrfToken;
  const res = await fetch(`${API_BASE}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' }
  });
  const json = await res.json().catch(() => null);
  if (json?.ok && json?.data?.csrfToken) {
    csrfToken = json.data.csrfToken;
  }
  return csrfToken;
}

/**
 * Standardized fetch wrapper preserving the { ok, status, data, error, code, fields } envelope.
 */
export async function apiFetch(path, { method = 'GET', body = null, query = null, skipCsrf = false } = {}) {
  const upperMethod = String(method).toUpperCase();
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(upperMethod);

  let url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  if (query && typeof query === 'object') {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== null && v !== undefined && v !== '' && v !== 'ALL' && v !== 'All') {
        params.set(k, String(v));
      }
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  if (isMutation && !skipCsrf) {
    await ensureCsrfToken();
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const buildHeaders = () => {
    const h = { Accept: 'application/json' };
    if (body !== null && !isFormData) h['Content-Type'] = 'application/json';
    if (isMutation && !skipCsrf && csrfToken) h['X-CSRF-Token'] = csrfToken;
    return h;
  };

  try {
    let response = await fetch(url, {
      method: upperMethod,
      credentials: 'include',
      headers: buildHeaders(),
      body: body !== null ? (isFormData ? body : JSON.stringify(body)) : undefined
    });

    let payload = await response.json().catch(() => null);

    // Retry once if CSRF token expired or rotated on server
    if (
      isMutation &&
      !skipCsrf &&
      response.status === 403 &&
      (payload?.code === 'CSRF_MISSING' || payload?.code === 'CSRF_INVALID')
    ) {
      csrfToken = null;
      await ensureCsrfToken();
      response = await fetch(url, {
        method: upperMethod,
        credentials: 'include',
        headers: buildHeaders(),
        body: body !== null ? (isFormData ? body : JSON.stringify(body)) : undefined
      });
      payload = await response.json().catch(() => null);
    }

    if (!payload || typeof payload !== 'object') {
      return {
        ok: false,
        status: response.status || 500,
        error: 'Invalid server response format.',
        code: 'SERVICE_ERROR'
      };
    }

    return payload;
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Unable to reach the Smart Campus server. Verify Apache is running.',
      code: 'NETWORK_ERROR'
    };
  }
}

export function generateId(prefix) {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}
