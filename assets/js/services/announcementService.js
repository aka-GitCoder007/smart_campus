import { apiFetch } from './apiClient.js';
import { authService } from './authService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const announcementService = {
  async getAll(filters = {}) {
    const role = authService.getCachedRole();
    const path = role === 'admin' ? '/admin/announcements' : '/announcements';
    return apiFetch(path, {
      method: 'GET',
      query: { category: filters.category, search: filters.search, status: filters.status }
    });
  },

  async create(payload) {
    const role = authService.getCachedRole();
    const path = role === 'faculty' ? '/faculty/announcements' : '/admin/announcements';
    const res = await apiFetch(path, { method: 'POST', body: payload });
    if (res.ok && res.data?.status === 'Published') {
      appEvents.emit(APP_EVENTS.ANNOUNCEMENT_PUBLISHED, { id: res.data.id }, { broadcast: false });
    }
    return res;
  },

  async createDraft(payload) {
    return this.create({ ...payload, status: 'Draft' });
  },

  async update(id, updates) {
    const role = authService.getCachedRole();
    const prefix = role === 'faculty' ? '/faculty/announcements' : '/admin/announcements';
    return apiFetch(`${prefix}/${encodeURIComponent(id)}`, { method: 'PATCH', body: updates });
  },

  async updateDraft(id, updates) {
    return this.update(id, updates);
  },

  async publish(id, isAdmin = false) {
    const role = isAdmin ? 'admin' : authService.getCachedRole();
    const prefix = role === 'faculty' ? '/faculty/announcements' : '/admin/announcements';
    const res = await apiFetch(`${prefix}/${encodeURIComponent(id)}/publish`, { method: 'POST', body: {} });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ANNOUNCEMENT_PUBLISHED, { id }, { broadcast: false });
    }
    return res;
  },

  async archive(id) {
    const res = await apiFetch(`/admin/announcements/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: {}
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ANNOUNCEMENT_PUBLISHED, { id, archived: true }, { broadcast: false });
    }
    return res;
  },

  async remove(id) {
    return apiFetch(`/faculty/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async markAsRead(announcementId) {
    const res = await apiFetch(`/announcements/${encodeURIComponent(announcementId)}/read`, {
      method: 'POST',
      body: {}
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ANNOUNCEMENT_READ, { id: announcementId }, { broadcast: false });
    }
    return res;
  }
};
