import { apiFetch } from './apiClient.js';
import { authService } from './authService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const ticketService = {
  async getAll(filters = {}) {
    const role = authService.getCachedRole();
    if (role !== 'student' && role !== 'admin') {
      return { ok: true, status: 200, data: [] };
    }
    const path = role === 'student' ? '/student/support-tickets' : '/admin/support-tickets';
    return apiFetch(path, {
      method: 'GET',
      query: {
        status: filters.status,
        category: filters.category,
        departmentId: filters.departmentId,
        search: filters.search
      }
    });
  },

  async getDetails(ticketId) {
    const role = authService.getCachedRole();
    const prefix = role === 'student' ? '/student/support-tickets' : '/admin/support-tickets';
    return apiFetch(`${prefix}/${encodeURIComponent(ticketId)}`, { method: 'GET' });
  },

  async create(payload) {
    const res = await apiFetch('/student/support-tickets', { method: 'POST', body: payload });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.TICKET_CREATED, { ticketId: res.data?.id }, { broadcast: false });
    }
    return res;
  },

  async addReply(ticketId, { message }) {
    const role = authService.getCachedRole();
    const prefix = role === 'student' ? '/student/support-tickets' : '/admin/support-tickets';
    const res = await apiFetch(`${prefix}/${encodeURIComponent(ticketId)}/reply`, {
      method: 'POST',
      body: { message }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.TICKET_REPLIED, { ticketId, replyId: res.data?.id }, { broadcast: false });
    }
    return res;
  },

  async reply(ticketId, payload) {
    return this.addReply(ticketId, payload);
  },

  async updateStatus(ticketId, status) {
    const res = await apiFetch(`/admin/support-tickets/${encodeURIComponent(ticketId)}/status`, {
      method: 'PATCH',
      body: { status }
    });
    if (res.ok) {
      appEvents.emit(APP_EVENTS.TICKET_STATUS_CHANGED, { ticketId, status }, { broadcast: false });
    }
    return res;
  }
};
