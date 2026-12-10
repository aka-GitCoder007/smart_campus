import { apiFetch, setCsrfToken, clearCsrfToken } from './apiClient.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

let cachedUser = null;
let pendingSessionNotice = null;

export const DEMO_PASSWORD = 'CampusDemo123!';

/**
 * Live PHP Session Authentication Service
 */
export const authService = {
  getCachedRole() {
    return cachedUser?.role || null;
  },

  getCachedUser() {
    return cachedUser;
  },

  async getDemoAccounts() {
    return { ok: true, status: 200, data: [], timestamp: new Date().toISOString() };
  },

  async demoLogin(input) {
    const payload = typeof input === 'string'
      ? { identifier: '', password: '', role: input, rememberMe: false }
      : {
          identifier: String(input?.identifier || '').trim(),
          password: String(input?.password || ''),
          role: input?.role,
          rememberMe: Boolean(input?.rememberMe)
        };

    const res = await apiFetch('/auth/login', {
      method: 'POST',
      body: payload,
      skipCsrf: true
    });

    if (res.ok && res.data?.user) {
      cachedUser = res.data.user;
      if (res.data.csrfToken) {
        setCsrfToken(res.data.csrfToken);
      }
      appEvents.emit(APP_EVENTS.SESSION_CHANGED, {
        userId: cachedUser.id,
        role: cachedUser.role,
        action: 'login'
      }, { broadcast: false });
    }
    return res;
  },

  async demoRegister(payload) {
    const res = await apiFetch('/auth/register', {
      method: 'POST',
      body: {
        fullName: String(payload.fullName || '').trim(),
        email: String(payload.email || '').trim(),
        rollNumber: String(payload.rollNumber || '').trim(),
        departmentId: payload.departmentId,
        courseId: payload.courseId,
        semester: Number(payload.semester),
        password: String(payload.password || '')
      },
      skipCsrf: true
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.STUDENT_CREATED, { studentId: res.data?.student?.id }, { broadcast: false });
    }
    return res;
  },

  async registerProvisionalStudent(payload) {
    return this.demoRegister(payload);
  },

  async demoPasswordRecovery(email) {
    return apiFetch('/auth/forgot-password', {
      method: 'POST',
      body: { email: String(email || '').trim() },
      skipCsrf: true
    });
  },

  async simulatePasswordReset(email) {
    return this.demoPasswordRecovery(email);
  },

  async changePassword({ currentPassword, newPassword }) {
    return apiFetch('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword }
    });
  },

  getSession() {
    return cachedUser ? { userId: cachedUser.id, role: cachedUser.role, name: cachedUser.name } : null;
  },

  consumeSessionNotice() {
    const msg = pendingSessionNotice;
    pendingSessionNotice = null;
    return msg;
  },

  isAuthenticated() {
    return Boolean(cachedUser);
  },

  async getCurrentUser() {
    const res = await apiFetch('/auth/me', { method: 'GET' });
    if (res.ok && res.data?.user) {
      cachedUser = res.data.user;
      return { ok: true, status: 200, data: cachedUser, timestamp: res.timestamp };
    }

    if (res.status === 403 && res.code === 'ACCOUNT_RESTRICTED') {
      pendingSessionNotice = res.error;
    }
    cachedUser = null;
    return { ok: true, status: 200, data: null, timestamp: new Date().toISOString() };
  },

  async setAccountStatus(userId, nextStatus) {
    const res = await apiFetch(`/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: { status: nextStatus }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { userId, nextStatus }, { broadcast: false });
    }
    return res;
  },

  async logout() {
    const prev = cachedUser;
    const res = await apiFetch('/auth/logout', { method: 'POST', body: {} });
    cachedUser = null;
    clearCsrfToken();
    appEvents.emit(APP_EVENTS.SESSION_CHANGED, {
      userId: prev?.id || null,
      role: prev?.role || null,
      action: 'logout'
    }, { broadcast: false });
    return res.ok ? res : { ok: true, status: 200, data: { loggedOut: true } };
  }
};
