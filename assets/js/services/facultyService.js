import { apiFetch } from './apiClient.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const facultyService = {
  async getAll(filters = {}) {
    return apiFetch('/admin/faculty', { method: 'GET', query: filters });
  },

  async getProfile(idOrUserId = null) {
    if (typeof idOrUserId === 'string' && idOrUserId.startsWith('FAC-')) {
      return apiFetch(`/admin/faculty/${encodeURIComponent(idOrUserId)}`, { method: 'GET' });
    }
    return apiFetch('/faculty/profile', { method: 'GET' });
  },

  async updateProfile(_facultyId, permittedFields) {
    const res = await apiFetch('/faculty/profile', { method: 'PATCH', body: permittedFields });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId: res.data?.id, action: 'profile' }, { broadcast: false });
    }
    return res;
  },

  async uploadPhoto(file) {
    const formData = new FormData();
    formData.append('photo', file);
    return apiFetch('/faculty/profile/photo', { method: 'POST', body: formData });
  },

  async getAssignedClasses() {
    return apiFetch('/faculty/classes', { method: 'GET' });
  },

  async getClassDetails(_facultyId, subjectId) {
    return apiFetch(`/faculty/classes/${encodeURIComponent(subjectId)}`, { method: 'GET' });
  },

  async getAssignedStudents(_facultyId, filters = {}) {
    return apiFetch('/faculty/students', { method: 'GET', query: filters });
  },

  async getStudentScopedDetails(_facultyId, studentId) {
    return apiFetch(`/faculty/students/${encodeURIComponent(studentId)}`, { method: 'GET' });
  },

  async getDashboardSummary() {
    return apiFetch('/faculty/dashboard', { method: 'GET' });
  },

  async create(payload) {
    const res = await apiFetch('/admin/faculty', { method: 'POST', body: payload });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId: res.data?.id, action: 'create' }, { broadcast: false });
    }
    return res;
  },

  async update(facultyId, payload) {
    const res = await apiFetch(`/admin/faculty/${encodeURIComponent(facultyId)}`, {
      method: 'PATCH',
      body: payload
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId, action: 'update' }, { broadcast: false });
    }
    return res;
  },

  async assignClass({ facultyId, subjectId, section = 'A' }) {
    const res = await apiFetch('/admin/assignments', {
      method: 'POST',
      body: { facultyId, subjectId, section }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ASSIGNMENT_UPDATED, { facultyId, subjectId, section }, { broadcast: false });
    }
    return res;
  },

  async removeAssignment(assignmentId) {
    const res = await apiFetch(`/admin/assignments/${encodeURIComponent(assignmentId)}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ASSIGNMENT_UPDATED, { removed: true }, { broadcast: false });
    }
    return res;
  },

  async setStatus(facultyId, nextStatus) {
    const res = await apiFetch(`/admin/faculty/${encodeURIComponent(facultyId)}/status`, {
      method: 'PATCH',
      body: { status: nextStatus }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId, status: nextStatus }, { broadcast: false });
    }
    return res;
  },

  async archive(facultyId) {
    return this.setStatus(facultyId, 'Archived');
  }
};
