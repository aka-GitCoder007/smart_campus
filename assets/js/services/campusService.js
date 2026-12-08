import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId } from './apiClient.js';
import { storageService } from './storageService.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const campusService = {
  async getCampusInfo() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return {
        importantContacts: (db.campusInfo.importantContacts || []).filter((c) => (c.status || 'Published') === 'Published'),
        academicCalendar: (db.campusInfo.academicCalendar || []).filter((e) => (e.status || 'Published') === 'Published'),
        libraryInfo: db.campusInfo.libraryInfo && (db.campusInfo.libraryInfo.status || 'Published') === 'Published'
          ? db.campusInfo.libraryInfo
          : null,
        facilities: (db.campusInfo.facilities || []).filter((f) => (f.publishStatus || 'Published') === 'Published'),
        studentServices: (db.campusInfo.studentServices || []).filter((s) => (s.status || 'Published') === 'Published'),
        departments: db.departments.filter((d) => d.status !== 'Archived')
      };
    });
  },

  async getResources() {
    return this.getCampusInfo();
  },

  async getEvents() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return (db.campusInfo.academicCalendar || [])
        .filter((e) => (e.status || 'Published') === 'Published')
        .sort((a, b) => new Date(a.date) - new Date(b.date));
    });
  },

  async getAllAdmin() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return {
        ...db.campusInfo,
        departments: db.departments
      };
    });
  },

  async saveResource(kind, payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const now = new Date().toISOString();

      if (kind === 'library') {
        db.campusInfo.libraryInfo = {
          ...(db.campusInfo.libraryInfo || {}),
          name: payload.title.trim(),
          hours: payload.hours.trim(),
          capacity: payload.location.trim(),
          portalNote: payload.description.trim(),
          status: payload.status || 'Published'
        };
        storageService.saveDatabase(db);
        return db.campusInfo.libraryInfo;
      }

      const collectionKey = {
        contact: 'importantContacts',
        facility: 'facilities',
        service: 'studentServices'
      }[kind];

      if (!collectionKey) throw new Error('Unknown resource category.');
      if (!db.campusInfo[collectionKey]) db.campusInfo[collectionKey] = [];
      const list = db.campusInfo[collectionKey];

      const record = kind === 'facility'
        ? {
            id: payload.id || generateId('FACIL'),
            name: payload.title.trim(),
            location: payload.location.trim(),
            description: payload.description.trim(),
            status: payload.facilityAvailability || 'Open',
            publishStatus: payload.status || 'Published'
          }
        : {
            id: payload.id || generateId(kind === 'contact' ? 'CNT' : 'SVC'),
            title: payload.title.trim(),
            email: (payload.email || '').trim(),
            phone: (payload.phone || '').trim(),
            hours: (payload.hours || '').trim(),
            location: (payload.location || '').trim(),
            description: (payload.description || '').trim(),
            status: payload.status || 'Published'
          };

      if (payload.id) {
        const idx = list.findIndex((i) => i.id === payload.id);
        if (idx === -1) throw new Error('Resource not found.');
        list[idx] = { ...list[idx], ...record };
      } else {
        list.unshift(record);
      }

      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'RESOURCE_UPDATED',
        targetEntity: record.id,
        action: `${payload.id ? 'Updated' : 'Added'} campus ${kind}: ${payload.title}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.RESOURCE_PUBLISHED, { kind, id: record.id, status: record.status || record.publishStatus });
      return record;
    });
  },

  async setResourceStatus(kind, id, nextStatus) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (kind === 'library') {
        db.campusInfo.libraryInfo.status = nextStatus;
        storageService.saveDatabase(db);
        appEvents.emit(APP_EVENTS.RESOURCE_PUBLISHED, { kind, id: 'library', status: nextStatus });
        return db.campusInfo.libraryInfo;
      }
      const collectionKey = { contact: 'importantContacts', facility: 'facilities', service: 'studentServices', event: 'academicCalendar' }[kind];
      const item = (db.campusInfo[collectionKey] || []).find((x) => x.id === id);
      if (!item) throw new Error('Resource not found.');
      if (kind === 'facility') item.publishStatus = nextStatus;
      else item.status = nextStatus;
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'RESOURCE_STATUS_CHANGED',
        targetEntity: id,
        action: `Changed ${kind} status to ${nextStatus}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.RESOURCE_PUBLISHED, { kind, id, status: nextStatus });
      return item;
    });
  },

  async saveEvent(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (payload.endDate && payload.endDate < payload.date) {
        throw new Error('Event end date cannot be earlier than start date.');
      }
      if (!db.campusInfo.academicCalendar) db.campusInfo.academicCalendar = [];
      const event = {
        id: payload.id || generateId('CAL'),
        title: payload.title.trim(),
        category: payload.category || 'Academic',
        date: payload.date,
        endDate: payload.endDate || payload.date,
        description: (payload.description || '').trim(),
        targetAudience: payload.targetAudience || 'Everyone',
        status: payload.status || 'Published'
      };
      if (payload.id) {
        const idx = db.campusInfo.academicCalendar.findIndex((e) => e.id === payload.id);
        if (idx === -1) throw new Error('Calendar event not found.');
        db.campusInfo.academicCalendar[idx] = event;
      } else {
        db.campusInfo.academicCalendar.push(event);
      }
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'EVENT_SAVED',
        targetEntity: event.id,
        action: `${payload.id ? 'Updated' : 'Published'} academic event: ${event.title}`,
        summary: `Event status: ${event.status}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.RESOURCE_PUBLISHED, { kind: 'event', id: event.id, status: event.status });
      return event;
    });
  },

  async addFacility(payload) {
    return this.saveResource('facility', {
      title: payload.name,
      location: payload.location,
      description: payload.description,
      facilityAvailability: payload.status || 'Open',
      status: 'Published'
    });
  }
};
