import { ROLES } from '../config/constants.js';
import { simulateRequest } from './apiClient.js';
import { storageService } from './storageService.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const settingsService = {
  async getSystemConfig() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return { ...db.systemConfig };
    }, { delayMs: 40 });
  },

  async updateSystemConfig(updates) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if ('lowAttendanceThreshold' in updates) {
        const thresh = Number(updates.lowAttendanceThreshold);
        if (Number.isNaN(thresh) || thresh < 0 || thresh > 100) {
          throw new Error('Attendance threshold must be between 0% and 100%.');
        }
        updates.lowAttendanceThreshold = thresh;
      }
      db.systemConfig = { ...db.systemConfig, ...updates };
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'SETTINGS_UPDATED',
        targetEntity: 'systemConfig',
        action: 'Updated institution policies and preferences',
        summary: `Threshold: ${db.systemConfig.lowAttendanceThreshold}% • Approval: ${Boolean(db.systemConfig.requireStudentApproval)}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { ...db.systemConfig });
      return db.systemConfig;
    });
  },

  async getUserPreferences(userId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return db.userPreferences[userId] || {
        emailNotifs: true,
        announcementAlerts: true,
        attendanceReminders: true,
        ticketUpdates: true,
        eventNotifs: true,
        largeText: false,
        reducedMotion: false
      };
    }, { delayMs: 40 });
  },

  async getPreferences(userId) {
    return this.getUserPreferences(userId);
  },

  async updateUserPreferences(userId, prefs) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      db.userPreferences[userId] = { ...(db.userPreferences[userId] || {}), ...prefs };
      storageService.saveDatabase(db);
      return db.userPreferences[userId];
    });
  },

  async savePreferences(userId, prefs) {
    return this.updateUserPreferences(userId, prefs);
  },

  async resetPreferences(userId) {
    return simulateRequest(() => {
      const defaults = {
        emailNotifs: true,
        announcementAlerts: true,
        attendanceReminders: true,
        ticketUpdates: true,
        eventNotifs: true,
        largeText: false,
        reducedMotion: false
      };
      const db = storageService.getDatabase();
      db.userPreferences[userId] = defaults;
      storageService.saveDatabase(db);
      return defaults;
    });
  },

  async resetDemoData() {
    return simulateRequest(() => {
      const fresh = storageService.resetDemoData();
      appEvents.emit(APP_EVENTS.DEMO_RESET, { schemaVersion: fresh.meta.schemaVersion });
      return fresh;
    }, { delayMs: 150 });
  },

  async updateAdminProfile(userId, { name, email }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const user = db.users.find((u) => u.id === userId && u.role === ROLES.ADMIN);
      if (!user) throw new Error('Administrator user not found.');
      const cleanEmail = String(email || '').trim();
      if (db.users.some((u) => u.id !== userId && u.email.toLowerCase() === cleanEmail.toLowerCase())) {
        throw new Error('Email address already in use by another account.');
      }
      user.name = String(name || '').trim();
      user.email = cleanEmail;
      const sess = storageService.getDemoSession();
      if (sess && sess.userId === user.id) {
        storageService.setDemoSession({ ...sess, name: user.name }, Boolean(sess.rememberMe));
      }
      validationService.appendActivityLog(db, {
        actorId: user.id,
        actor: user.name,
        actorRole: ROLES.ADMIN,
        actionType: 'PROFILE_UPDATED',
        targetEntity: user.id,
        action: `Updated administrator profile (${user.name})`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { adminProfileUpdated: true });
      return user;
    });
  }
};
