import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId } from './apiClient.js';
import { storageService } from './storageService.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const announcementService = {
  async getAll(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = [...db.announcements];

      if (filters.authorId) {
        list = list.filter((a) => a.authorId === filters.authorId);
      }

      if (filters.audience && filters.audience !== 'All') {
        if (filters.audience === 'Students') {
          const stu = filters.studentId ? db.students.find((s) => s.id === filters.studentId) : null;
          const enrolledIds = filters.studentId
            ? new Set(db.enrollments.filter((e) => e.studentId === filters.studentId).map((e) => e.subjectId))
            : null;

          list = list.filter((a) => {
            if (a.audience === 'Everyone' || a.audience === 'Students') return true;
            if (a.audience === 'Department') {
              return !stu || a.targetDepartmentId === stu.departmentId;
            }
            if (a.audience === 'Course') {
              return !stu || a.targetCourseId === stu.courseId;
            }
            if (a.audience === 'Class') {
              if (!enrolledIds) return true;
              return (a.targetSubjectIds || []).some((subId) => enrolledIds.has(subId));
            }
            return false;
          });
        } else if (filters.audience === 'Faculty') {
          const fac = filters.facultyUserId ? db.faculty.find((f) => f.userId === filters.facultyUserId) : null;
          list = list.filter((a) => {
            if (a.audience === 'Everyone' || a.audience === 'Faculty') return true;
            if (filters.facultyUserId && a.authorId === filters.facultyUserId) return true;
            if (a.audience === 'Department' && fac) return a.targetDepartmentId === fac.departmentId;
            return false;
          });
        } else {
          list = list.filter((a) => a.audience === 'Everyone' || a.audience === filters.audience);
        }
      }

      if (filters.status) list = list.filter((a) => a.status === filters.status);
      if (filters.category && filters.category !== 'All') {
        list = list.filter((a) => a.category === filters.category);
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        list = list.filter((a) =>
          a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q)
        );
      }

      list.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0);
      });

      return list;
    });
  },

  async create(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (payload.authorRole === ROLES.FACULTY) {
        if (payload.audience === 'Everyone' && !db.systemConfig.allowFacultyCampusWideAnnouncements) {
          throw new Error('Campus-wide announcements are disabled for faculty. Select assigned classes instead.');
        }
        if (payload.audience === 'Department' || payload.audience === 'Course') {
          throw new Error('Faculty cannot broadcast to institutional departments or courses. Select Class or Faculty.');
        }
        if (payload.audience === 'Class') {
          const fac = db.faculty.find((f) => f.userId === payload.authorId || f.id === payload.authorId);
          const assignedSet = new Set(
            db.facultyAssignments.filter((fa) => fa.facultyId === fac?.id).map((fa) => fa.subjectId)
          );
          const unauthorized = (payload.targetSubjectIds || []).some((id) => !assignedSet.has(id));
          if (unauthorized) {
            throw new Error('Unauthorized: faculty may only publish announcements to their own assigned classes.');
          }
        }
      }
      if (payload.audience === 'Department' && !payload.targetDepartmentId) {
        throw new Error('Select a target department.');
      }
      if (payload.audience === 'Course' && !payload.targetCourseId) {
        throw new Error('Select a target course.');
      }
      if (payload.audience === 'Class' && (!payload.targetSubjectIds || payload.targetSubjectIds.length === 0)) {
        throw new Error('Select at least one target class.');
      }

      const isPublished = (payload.status || 'Published') === 'Published';
      const item = {
        id: generateId('ANN'),
        title: payload.title.trim(),
        content: payload.content.trim(),
        category: payload.category || 'General',
        priority: payload.priority || 'Normal',
        audience: payload.audience || 'Everyone',
        targetDepartmentId: payload.targetDepartmentId || null,
        targetCourseId: payload.targetCourseId || null,
        targetSubjectIds: payload.targetSubjectIds || [],
        status: payload.status || 'Published',
        isPinned: Boolean(payload.isPinned),
        publishedAt: isPublished ? (payload.publishedAt || new Date().toISOString()) : null,
        authorId: payload.authorId || null,
        authorName: payload.authorName || 'Administration',
        readByUserIds: []
      };
      db.announcements.unshift(item);

      if (isPublished && payload.authorName) {
        validationService.appendActivityLog(db, {
          actorId: payload.authorId || 'ADMIN',
          actor: payload.authorName,
          actorRole: payload.authorRole || ROLES.ADMIN,
          actionType: 'ANNOUNCEMENT_PUBLISHED',
          targetEntity: item.id,
          action: `Published announcement: ${item.title}`,
          summary: `Target: ${item.audience}`
        });
      }

      storageService.saveDatabase(db);
      if (isPublished) {
        appEvents.emit(APP_EVENTS.ANNOUNCEMENT_PUBLISHED, { id: item.id, audience: item.audience });
      }
      return item;
    });
  },

  async createDraft(payload) {
    return this.create({ ...payload, status: 'Draft' });
  },

  async updateDraft(id, updates) {
    return this.update(id, updates);
  },

  async publish(id, isAdmin = false) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (!isAdmin && !db.systemConfig.allowFacultyAnnouncementPublish) {
        throw new Error('Announcement publishing is disabled in institution configuration.');
      }
      const idx = db.announcements.findIndex((a) => a.id === id);
      if (idx === -1) throw new Error('Announcement not found.');
      db.announcements[idx].status = 'Published';
      db.announcements[idx].publishedAt = new Date().toISOString();
      validationService.appendActivityLog(db, {
        actorId: db.announcements[idx].authorId || 'ADMIN',
        actor: db.announcements[idx].authorName || 'Administrator',
        actorRole: isAdmin ? ROLES.ADMIN : ROLES.FACULTY,
        actionType: 'ANNOUNCEMENT_PUBLISHED',
        targetEntity: id,
        action: `Published announcement: ${db.announcements[idx].title}`,
        summary: `Target: ${db.announcements[idx].audience}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ANNOUNCEMENT_PUBLISHED, { id, audience: db.announcements[idx].audience });
      return db.announcements[idx];
    });
  },

  async archive(id) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const idx = db.announcements.findIndex((a) => a.id === id);
      if (idx === -1) throw new Error('Announcement not found.');
      db.announcements[idx].status = 'Archived';
      db.announcements[idx].isPinned = false;
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ANNOUNCEMENT_PUBLISHED, { id, archived: true });
      return db.announcements[idx];
    });
  },

  async update(id, updates) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const idx = db.announcements.findIndex((a) => a.id === id);
      if (idx === -1) throw new Error('Announcement not found.');
      db.announcements[idx] = { ...db.announcements[idx], ...updates };
      storageService.saveDatabase(db);
      return db.announcements[idx];
    });
  },

  async remove(id) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      db.announcements = db.announcements.filter((a) => a.id !== id);
      storageService.saveDatabase(db);
      return { deletedId: id };
    });
  },

  async markAsRead(announcementId, userId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const item = db.announcements.find((a) => a.id === announcementId);
      if (item && userId && !item.readByUserIds.includes(userId)) {
        item.readByUserIds.push(userId);
        storageService.saveDatabase(db);
        appEvents.emit(APP_EVENTS.ANNOUNCEMENT_READ, { id: announcementId, userId });
      }
      return item;
    }, { delayMs: 40 });
  }
};
