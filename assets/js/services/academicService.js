import { apiFetch } from './apiClient.js';
import { authService } from './authService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const academicService = {
  async getCourses(options = {}) {
    const path = options?.public ? '/public/courses' : '/admin/courses';
    return apiFetch(path, { method: 'GET' });
  },

  async getSubjects(filters = {}) {
    if (filters.studentId || authService.getCachedRole() === 'student') {
      return apiFetch('/student/subjects', { method: 'GET' });
    }
    return apiFetch('/admin/subjects', { method: 'GET', query: filters });
  },

  async getTimetable(filters = {}) {
    if (authService.getCachedRole() === 'student') {
      return apiFetch('/student/timetable', { method: 'GET', query: { day: filters.day } });
    }
    return apiFetch('/admin/timetable', { method: 'GET', query: filters });
  },

  async getMarks(filters = {}) {
    return apiFetch('/student/marks', {
      method: 'GET',
      query: { semester: filters.semester, assessmentName: filters.assessmentName }
    });
  },

  async getAssessments(filters = {}) {
    const role = authService.getCachedRole();
    const path = role === 'faculty' ? '/faculty/assessments' : '/admin/assessments';
    return apiFetch(path, { method: 'GET', query: filters });
  },

  async createAssessment(payload) {
    const role = authService.getCachedRole();
    const path = role === 'faculty' ? '/faculty/assessments' : '/admin/assessments';
    return apiFetch(path, { method: 'POST', body: payload });
  },

  async getAssessmentMarksEntry({ assessmentId }) {
    return apiFetch(`/faculty/assessments/${encodeURIComponent(assessmentId)}/marks`, { method: 'GET' });
  },

  async saveMarksDraft({ assessmentId, entries }) {
    return apiFetch(`/faculty/assessments/${encodeURIComponent(assessmentId)}/marks`, {
      method: 'PUT',
      body: { entries }
    });
  },

  async publishResults({ assessmentId }) {
    const res = await apiFetch(`/faculty/assessments/${encodeURIComponent(assessmentId)}/publish`, {
      method: 'POST',
      body: {}
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.MARKS_PUBLISHED, { assessmentId }, { broadcast: false });
    }
    return res;
  },

  async getClasses() {
    return apiFetch('/admin/classes', { method: 'GET' });
  },

  async createClass(payload) {
    return apiFetch('/admin/classes', { method: 'POST', body: payload });
  },

  async getEnrollments() {
    return apiFetch('/admin/enrollments', { method: 'GET' });
  },

  async addEnrollment(payload) {
    const res = await apiFetch('/admin/enrollments', { method: 'POST', body: payload });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ENROLLMENT_UPDATED, { ...payload, action: 'added' }, { broadcast: false });
    }
    return res;
  },

  async removeEnrollment(enrollmentId) {
    const res = await apiFetch(`/admin/enrollments/${encodeURIComponent(enrollmentId)}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.ENROLLMENT_UPDATED, { enrollmentId, action: 'removed' }, { broadcast: false });
    }
    return res;
  },

  async saveTimetableSlot(payload) {
    const isUpdate = Boolean(payload?.id);
    const res = await apiFetch(
      isUpdate ? `/admin/timetable/${encodeURIComponent(payload.id)}` : '/admin/timetable',
      { method: isUpdate ? 'PATCH' : 'POST', body: payload }
    );
    if (res.ok) {
      appEvents.emit(APP_EVENTS.TIMETABLE_UPDATED, { slotId: res.data?.id }, { broadcast: false });
    }
    return res;
  },

  async removeTimetableSlot(slotId) {
    const res = await apiFetch(`/admin/timetable/${encodeURIComponent(slotId)}`, {
      method: 'DELETE'
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.TIMETABLE_UPDATED, { slotId, removed: true }, { broadcast: false });
    }
    return res;
  }
};
