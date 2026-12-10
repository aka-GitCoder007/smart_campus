import { apiFetch } from './apiClient.js';
import { authService } from './authService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const settingsService = {
  async getSystemConfig(options = {}) {
    const usePublic = Boolean(options?.public) || authService.getCachedRole() !== 'admin';
    const path = usePublic ? '/public/system-config' : '/admin/settings';
    return apiFetch(path, { method: 'GET' });
  },

  async updateSystemConfig(updates) {
    const res = await apiFetch('/admin/settings', { method: 'PATCH', body: updates });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, res.data, { broadcast: false });
    }
    return res;
  },

  async getUserPreferences() {
    return apiFetch('/user/preferences', { method: 'GET' });
  },

  async getPreferences(userId) {
    return this.getUserPreferences(userId);
  },

  async updateUserPreferences(_userId, prefs) {
    return apiFetch('/user/preferences', { method: 'PATCH', body: prefs });
  },

  async savePreferences(userId, prefs) {
    return this.updateUserPreferences(userId, prefs);
  },

  async resetPreferences() {
    return apiFetch('/user/preferences/reset', { method: 'POST', body: {} });
  },

  async resetDemoData() {
    return {
      ok: false,
      status: 403,
      error: 'Demo dataset reset is disabled when connected to the live PHP/MariaDB backend.',
      code: 'FORBIDDEN'
    };
  },

  async updateAdminProfile(_userId, { name, email }) {
    const res = await apiFetch('/admin/profile', { method: 'PATCH', body: { name, email } });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { adminProfileUpdated: true }, { broadcast: false });
    }
    return res;
  }
};
