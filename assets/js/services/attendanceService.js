import { apiFetch } from './apiClient.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const attendanceService = {
  async getStudentRecords(_studentId, filters = {}) {
    return apiFetch('/student/attendance', { method: 'GET', query: filters });
  },

  async getStudentSummary(_studentId, filters = {}) {
    return apiFetch('/student/attendance/summary', { method: 'GET', query: filters });
  },

  async getSummary(studentId, filters = {}) {
    return this.getStudentSummary(studentId, filters);
  },

  async getClassSessions({ subjectId, date }) {
    return apiFetch('/faculty/attendance/sessions', {
      method: 'GET',
      query: { subjectId, date }
    });
  },

  async getSessionRecords({ subjectId, date, sessionSlot }) {
    return apiFetch('/faculty/attendance', {
      method: 'GET',
      query: { subjectId, date, sessionSlot }
    });
  },

  async saveSessionRecords({ subjectId, date, sessionSlot, records }) {
    const res = await apiFetch('/faculty/attendance', {
      method: 'PUT',
      body: { subjectId, date, sessionSlot, records }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ATTENDANCE_UPDATED, { subjectId, date, sessionSlot, updated: res.data?.updated }, { broadcast: false });
    }
    return res;
  },

  async getInstitutionSummary(filters = {}) {
    return apiFetch('/admin/attendance', { method: 'GET', query: filters });
  },

  async getSessionDetails(sessionId) {
    return apiFetch(`/admin/attendance/${encodeURIComponent(sessionId)}`, { method: 'GET' });
  },

  async adminCorrectRecord({ sessionId, studentId, newStatus, reason }) {
    const res = await apiFetch(`/admin/attendance/${encodeURIComponent(sessionId)}/correct`, {
      method: 'POST',
      body: { studentId, newStatus, reason }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ATTENDANCE_UPDATED, { sessionId, studentId, corrected: true }, { broadcast: false });
    }
    return res;
  }
};
