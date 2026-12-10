import { apiFetch } from './apiClient.js';

export const adminService = {
  async getDashboardSummary(filters = {}) {
    return apiFetch('/admin/dashboard', { method: 'GET', query: filters });
  },

  async getActivity(filters = {}) {
    return apiFetch('/admin/activity', { method: 'GET', query: filters });
  }
};
