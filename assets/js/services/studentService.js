import { apiFetch } from './apiClient.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const studentService = {
  async getAll(filters = {}) {
    return apiFetch('/admin/students', { method: 'GET', query: filters });
  },

  async getProfile() {
    return apiFetch('/student/profile', { method: 'GET' });
  },

  async getFullDetails(studentId) {
    return apiFetch(`/admin/students/${encodeURIComponent(studentId)}`, { method: 'GET' });
  },

  async updateProfile(_studentId, permittedFields) {
    const res = await apiFetch('/student/profile', {
      method: 'PATCH',
      body: permittedFields
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.STUDENT_UPDATED, { studentId: res.data?.id, action: 'profile' }, { broadcast: false });
    }
    return res;
  },

  async uploadPhoto(file) {
    const formData = new FormData();
    formData.append('photo', file);
    return apiFetch('/student/profile/photo', { method: 'POST', body: formData });
  },

  async create(payload) {
    const res = await apiFetch('/admin/students', { method: 'POST', body: payload });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.STUDENT_CREATED, { studentId: res.data?.id }, { broadcast: false });
    }
    return res;
  },

  async update(studentId, payload) {
    const res = await apiFetch(`/admin/students/${encodeURIComponent(studentId)}`, {
      method: 'PATCH',
      body: payload
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.STUDENT_UPDATED, { studentId }, { broadcast: false });
    }
    return res;
  },

  async setStatus(studentId, nextStatus) {
    const res = await apiFetch(`/admin/students/${encodeURIComponent(studentId)}/status`, {
      method: 'PATCH',
      body: { status: nextStatus }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.STUDENT_UPDATED, { studentId, status: nextStatus }, { broadcast: false });
    }
    return res;
  },

  async archive(studentId) {
    return this.setStatus(studentId, 'Archived');
  }
};
