/**
 * Replaceable Async API Client Wrapper
 *
 * FUTURE INTEGRATION POINT (PHP/MySQL Backend):
 * Replace `simulateRequest` internals with `fetch('/api/v1/...')` calls
 * using CSRF headers (`X-CSRF-Token`) and HTTP-only session cookies.
 */

const SIMULATED_LATENCY_MS = 120;
const recentMutations = new Map();

const ERROR_STATUS_MAP = {
  INVALID_REQUEST: 400,
  MISSING_FIELDS: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHENTICATED: 401,
  UNAUTHORIZED: 403,
  FORBIDDEN: 403,
  ACCOUNT_RESTRICTED: 403,
  ROLE_MISMATCH: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  DUPLICATE_EMAIL: 409,
  DUPLICATE_ROLL: 409,
  DUPLICATE_SUBMISSION: 409,
  VALIDATION_ERROR: 422,
  INVALID_RELATIONSHIP: 422,
  SIMULATED_ERROR: 500,
  SERVICE_ERROR: 500
};

/**
 * Prevents rapid duplicate submissions (e.g. accidental double-clicks within `windowMs`).
 */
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

export async function simulateRequest(handler, { delayMs = SIMULATED_LATENCY_MS, forceError = null } = {}) {
  await new Promise((resolve) => setTimeout(resolve, delayMs));

  if (forceError) {
    const err = new Error(forceError);
    err.code = 'SIMULATED_ERROR';
    err.httpStatus = 500;
    throw err;
  }

  try {
    const data = handler();
    return {
      ok: true,
      status: 200,
      data,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    const code = error.code || 'SERVICE_ERROR';
    const status = error.httpStatus || ERROR_STATUS_MAP[code] || 422;
    return {
      ok: false,
      status,
      error: error.message || 'An unexpected service error occurred.',
      code
    };
  }
}

export function generateId(prefix) {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}
