import { apiFetch } from './apiClient.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const campusService = {
  async getCampusInfo() {
    return apiFetch('/campus/resources', { method: 'GET' });
  },

  async getResources() {
    return this.getCampusInfo();
  },

  async getEvents() {
    return apiFetch('/campus/events', { method: 'GET' });
  },

  async getAllAdmin() {
    return apiFetch('/admin/campus-resources', { method: 'GET' });
  },

  async saveResource(kind, payload) {
    const isUpdate = Boolean(payload?.id);
    const res = await apiFetch(
      isUpdate
        ? `/admin/campus-resources/${encodeURIComponent(kind)}/${encodeURIComponent(payload.id)}`
        : '/admin/campus-resources',
      { method: isUpdate ? 'PATCH' : 'POST', body: { ...payload, kind } }
    );
    if (res.ok) {
      appEvents.emit(APP_EVENTS.RESOURCE_PUBLISHED, { kind, id: res.data?.id }, { broadcast: false });
    }
    return res;
  },

  async setResourceStatus(kind, id, nextStatus) {
    const path = kind === 'event'
      ? `/admin/events/${encodeURIComponent(id)}`
      : `/admin/campus-resources/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`;
    const res = await apiFetch(path, { method: 'PATCH', body: { status: nextStatus } });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.RESOURCE_PUBLISHED, { kind, id, status: nextStatus }, { broadcast: false });
    }
    return res;
  },

  async saveEvent(payload) {
    const isUpdate = Boolean(payload?.id);
    const res = await apiFetch(
      isUpdate ? `/admin/events/${encodeURIComponent(payload.id)}` : '/admin/events',
      { method: isUpdate ? 'PATCH' : 'POST', body: payload }
    );
    if (res.ok) {
      appEvents.emit(APP_EVENTS.RESOURCE_PUBLISHED, { kind: 'event', id: res.data?.id }, { broadcast: false });
    }
    return res;
  }
};
