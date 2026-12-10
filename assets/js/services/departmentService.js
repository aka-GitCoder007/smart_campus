import { apiFetch } from './apiClient.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const departmentService = {
  async getAll(options = {}) {
    const path = options?.public ? '/public/departments' : '/admin/departments';
    return apiFetch(path, { method: 'GET' });
  },

  async save(payload) {
    const isUpdate = Boolean(payload?.id);
    const res = await apiFetch(
      isUpdate ? `/admin/departments/${encodeURIComponent(payload.id)}` : '/admin/departments',
      { method: isUpdate ? 'PATCH' : 'POST', body: payload }
    );
    if (res.ok) {
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { entity: 'department', id: res.data?.id }, { broadcast: false });
    }
    return res;
  },

  async archive(deptId) {
    return apiFetch(`/admin/departments/${encodeURIComponent(deptId)}/archive`, {
      method: 'POST',
      body: {}
    });
  },

  async saveCourse(payload) {
    const isUpdate = Boolean(payload?.id);
    return apiFetch(
      isUpdate ? `/admin/courses/${encodeURIComponent(payload.id)}` : '/admin/courses',
      { method: isUpdate ? 'PATCH' : 'POST', body: payload }
    );
  },

  async archiveCourse(courseId) {
    return apiFetch(`/admin/courses/${encodeURIComponent(courseId)}/archive`, {
      method: 'POST',
      body: {}
    });
  },

  async saveSubject(payload) {
    const isUpdate = Boolean(payload?.id);
    return apiFetch(
      isUpdate ? `/admin/subjects/${encodeURIComponent(payload.id)}` : '/admin/subjects',
      { method: isUpdate ? 'PATCH' : 'POST', body: payload }
    );
  },

  async archiveSubject(subjectId) {
    return apiFetch(`/admin/subjects/${encodeURIComponent(subjectId)}/archive`, {
      method: 'POST',
      body: {}
    });
  }
};
