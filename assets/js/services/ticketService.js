import { ROLES, TICKET_STATUS } from '../config/constants.js';
import { simulateRequest, generateId, guardDuplicateSubmission } from './apiClient.js';
import { storageService } from './storageService.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const ticketService = {
  async getAll(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = db.supportTickets.map((t) => {
        const student = db.students.find((s) => s.id === t.studentId);
        const dept = student ? db.departments.find((d) => d.id === student.departmentId) : null;
        const replies = db.supportReplies
          .filter((r) => r.ticketId === t.id)
          .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        return {
          ...t,
          studentName: student?.name || 'Student',
          rollNumber: student?.rollNumber || '—',
          departmentId: student?.departmentId || null,
          departmentCode: dept?.code || '—',
          departmentName: dept?.name || '—',
          replies
        };
      });

      if (filters.studentId) list = list.filter((t) => t.studentId === filters.studentId);
      if (filters.status && filters.status !== 'All') list = list.filter((t) => t.status === filters.status);
      if (filters.category && filters.category !== 'All') list = list.filter((t) => t.category === filters.category);
      if (filters.departmentId && filters.departmentId !== 'ALL') {
        list = list.filter((t) => t.departmentId === filters.departmentId);
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        list = list.filter((t) =>
          t.id.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.studentName.toLowerCase().includes(q) ||
          t.rollNumber.toLowerCase().includes(q)
        );
      }

      list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
      return list;
    });
  },

  async getDetails(ticketId, studentId = null) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const ticket = db.supportTickets.find((t) => t.id === ticketId);
      if (!ticket) throw new Error('Support ticket not found.');
      if (studentId && ticket.studentId !== studentId) {
        throw new Error('Unauthorized access to unrelated student ticket.');
      }
      const student = db.students.find((s) => s.id === ticket.studentId);
      const dept = student ? db.departments.find((d) => d.id === student.departmentId) : null;
      const replies = db.supportReplies
        .filter((r) => r.ticketId === ticket.id)
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

      return {
        ...ticket,
        studentName: student?.name || 'Student',
        rollNumber: student?.rollNumber || '—',
        departmentCode: dept?.code || '—',
        replies
      };
    });
  },

  async create(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      guardDuplicateSubmission(`ticket:create:${payload.studentId}:${String(payload.subject || '').trim().toLowerCase()}`);
      const student = db.students.find((s) => s.id === payload.studentId);
      if (!student) throw new Error('Valid student profile is required to open a support ticket.');

      const now = new Date().toISOString();
      const ticket = {
        id: generateId('TKT'),
        studentId: payload.studentId,
        userId: payload.userId || student.userId || null,
        category: payload.category,
        subject: payload.subject.trim(),
        description: payload.description.trim(),
        status: TICKET_STATUS.OPEN,
        priority: payload.priority || 'Normal',
        createdAt: now,
        updatedAt: now,
        statusHistory: [
          { status: TICKET_STATUS.OPEN, changedBy: student.name, role: ROLES.STUDENT, timestamp: now }
        ]
      };
      db.supportTickets.unshift(ticket);
      validationService.appendActivityLog(db, {
        actorId: student.userId || student.id,
        actor: student.name,
        actorRole: ROLES.STUDENT,
        actionType: 'TICKET_CREATED',
        targetEntity: ticket.id,
        action: `Created support ticket ${ticket.id}: ${ticket.subject}`,
        summary: `Category: ${ticket.category}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.TICKET_CREATED, { ticketId: ticket.id, studentId: student.id });
      return ticket;
    });
  },

  async addReply(ticketId, { authorId = null, authorName, authorRole, message, studentId = null }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const ticket = db.supportTickets.find((t) => t.id === ticketId);
      if (!ticket) throw new Error('Support ticket not found.');
      if (authorRole === ROLES.STUDENT && studentId && ticket.studentId !== studentId) {
        const err = new Error('Unauthorized access to another student’s support ticket.');
        err.code = 'FORBIDDEN';
        err.httpStatus = 403;
        throw err;
      }

      const clean = String(message || '').trim();
      if (!clean) throw new Error('Reply message cannot be empty.');

      // Prevent rapid duplicate reply submissions (double-click / repeat submit within 5s)
      const dupReply = db.supportReplies.some(
        (r) => r.ticketId === ticketId &&
               r.authorRole === authorRole &&
               r.message.trim() === clean &&
               Math.abs(Date.now() - new Date(r.createdAt).getTime()) < 5000
      );
      if (dupReply) {
        const err = new Error('Duplicate reply detected. Your message was already posted.');
        err.code = 'DUPLICATE_SUBMISSION';
        err.httpStatus = 409;
        throw err;
      }

      const now = new Date().toISOString();
      const reply = {
        id: generateId('RPL'),
        ticketId,
        authorId,
        authorName,
        authorRole,
        message: clean,
        createdAt: now
      };
      db.supportReplies.push(reply);
      ticket.updatedAt = now;
      validationService.appendActivityLog(db, {
        actorId: authorId || authorRole || 'USER',
        actor: authorName,
        actorRole: authorRole || ROLES.ADMIN,
        actionType: 'TICKET_REPLIED',
        targetEntity: ticketId,
        action: `Replied to support ticket ${ticketId}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.TICKET_REPLIED, { ticketId, replyId: reply.id, authorRole });
      return reply;
    });
  },

  async reply(ticketId, payload) {
    return this.addReply(ticketId, payload);
  },

  async updateStatus(ticketId, status, actorName = 'Administrator', actorRole = ROLES.ADMIN) {
    return simulateRequest(() => {
      if (actorRole !== ROLES.ADMIN) {
        const err = new Error('Unauthorized: only Administrators may modify support ticket statuses.');
        err.code = 'FORBIDDEN';
        err.httpStatus = 403;
        throw err;
      }
      const db = storageService.getDatabase();
      const ticket = db.supportTickets.find((t) => t.id === ticketId);
      if (!ticket) throw new Error('Support ticket not found.');

      const wasFinal = ticket.status === TICKET_STATUS.CLOSED || ticket.status === TICKET_STATUS.RESOLVED;
      const reopening = status === TICKET_STATUS.OPEN || status === TICKET_STATUS.IN_PROGRESS;
      if (wasFinal && reopening && !db.systemConfig.allowTicketReopen) {
        throw new Error('Ticket reopening is disabled by current support policy.');
      }

      const prev = ticket.status;
      const now = new Date().toISOString();
      ticket.status = status;
      ticket.updatedAt = now;
      if (!Array.isArray(ticket.statusHistory)) ticket.statusHistory = [];
      ticket.statusHistory.push({ status, changedBy: actorName, role: actorRole, timestamp: now });

      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: actorName,
        actorRole: ROLES.ADMIN,
        actionType: 'TICKET_STATUS_UPDATED',
        targetEntity: ticketId,
        action: `Updated ticket ${ticketId} status (${prev} → ${status})`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.TICKET_STATUS_CHANGED, { ticketId, previousStatus: prev, status });
      return ticket;
    });
  }
};
