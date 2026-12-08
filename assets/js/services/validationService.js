import { ROLES } from '../config/constants.js';
import { generateId } from './apiClient.js';

/**
 * Centralized Entity Relationship Validation, Mock Permission Guards,
 * and Structured Demonstration Activity Logging.
 *
 * SECURITY NOTE:
 * All checks below execute in browser memory as frontend demonstration rules.
 * Independent server-side validation, SQL foreign keys, unique constraints,
 * and role authorization remain mandatory in the PHP/MySQL backend.
 */
export const validationService = {
  /**
   * Ensures `departmentId -> courseId -> semester` forms a valid active hierarchy.
   */
  validateAcademicHierarchy(db, { departmentId, courseId, semester }) {
    const dept = db.departments.find((d) => d.id === departmentId && d.status !== 'Archived');
    if (!dept) {
      const err = new Error('Selected department was not found or is archived.');
      err.code = 'INVALID_RELATIONSHIP';
      err.httpStatus = 422;
      throw err;
    }

    const course = db.courses.find(
      (c) => c.id === courseId && c.departmentId === departmentId && c.status !== 'Archived'
    );
    if (!course) {
      const err = new Error('Selected course does not belong to the chosen active department.');
      err.code = 'INVALID_RELATIONSHIP';
      err.httpStatus = 422;
      throw err;
    }

    const sem = Number(semester);
    if (Number.isNaN(sem) || sem < 1 || sem > Number(course.totalSemesters || 8)) {
      const err = new Error(`Semester must be between 1 and ${course.totalSemesters} for ${course.code}.`);
      err.code = 'VALIDATION_ERROR';
      err.httpStatus = 422;
      throw err;
    }

    return { dept, course, semester: sem };
  },

  /**
   * Prevents duplicate student email / roll numbers across students and user directory.
   */
  ensureUniqueStudentIdentity(db, { email, rollNumber, excludeStudentId = null, excludeUserId = null }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanRoll = String(rollNumber || '').trim().toLowerCase();

    if (cleanEmail) {
      const dupStuEmail = db.students.some(
        (s) => s.id !== excludeStudentId && String(s.email || '').trim().toLowerCase() === cleanEmail
      );
      const dupUserEmail = db.users.some(
        (u) => u.id !== excludeUserId && String(u.email || '').trim().toLowerCase() === cleanEmail
      );
      if (dupStuEmail || dupUserEmail) {
        const err = new Error('Email address already exists in campus records.');
        err.code = 'CONFLICT';
        err.httpStatus = 409;
        throw err;
      }
    }

    if (cleanRoll) {
      const dupRoll = db.students.some(
        (s) => s.id !== excludeStudentId && String(s.rollNumber || '').trim().toLowerCase() === cleanRoll
      );
      const dupInstId = db.users.some(
        (u) => u.id !== excludeUserId && String(u.institutionalId || '').trim().toLowerCase() === cleanRoll
      );
      if (dupRoll || dupInstId) {
        const err = new Error('Roll number already exists in campus records.');
        err.code = 'CONFLICT';
        err.httpStatus = 409;
        throw err;
      }
    }
  },

  /**
   * Prevents duplicate email / facultyCode across faculty and user directory.
   */
  ensureUniqueFacultyIdentity(db, { email, facultyCode, excludeFacultyId = null, excludeUserId = null }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanCode = String(facultyCode || '').trim().toLowerCase();

    if (cleanEmail) {
      const dupFacEmail = db.faculty.some(
        (f) => f.id !== excludeFacultyId && String(f.email || '').trim().toLowerCase() === cleanEmail
      );
      const dupUserEmail = db.users.some(
        (u) => u.id !== excludeUserId && String(u.email || '').trim().toLowerCase() === cleanEmail
      );
      if (dupFacEmail || dupUserEmail) {
        const err = new Error('Email address already exists in campus records.');
        err.code = 'CONFLICT';
        err.httpStatus = 409;
        throw err;
      }
    }

    if (cleanCode) {
      const dupCode = db.faculty.some(
        (f) => f.id !== excludeFacultyId && String(f.facultyCode || '').trim().toLowerCase() === cleanCode
      );
      if (dupCode) {
        const err = new Error('Faculty code already exists in campus records.');
        err.code = 'CONFLICT';
        err.httpStatus = 409;
        throw err;
      }
    }
  },

  /**
   * Prevents accidental deactivation or archival of the sole active demo administrator.
   */
  ensureAtLeastOneActiveAdmin(db, targetUserId, nextStatus) {
    const restricting = nextStatus === 'Inactive' || nextStatus === 'Archived' || nextStatus === 'Pending Approval';
    if (!restricting) return;

    const target = db.users.find((u) => u.id === targetUserId);
    if (!target || target.role !== ROLES.ADMIN) return;

    const remainingActiveAdmins = db.users.filter(
      (u) => u.role === ROLES.ADMIN && u.id !== targetUserId && u.status === 'Active'
    );
    if (remainingActiveAdmins.length === 0) {
      const err = new Error('Operation blocked: at least one active Administrator demo account must remain enabled.');
      err.code = 'FORBIDDEN';
      err.httpStatus = 403;
      throw err;
    }
  },

  /**
   * Validates that an enrolled student belongs to the target subject before marking/grading.
   */
  ensureStudentEnrolled(db, studentId, subjectId) {
    const enrolled = db.enrollments.some((e) => e.studentId === studentId && e.subjectId === subjectId);
    if (!enrolled) {
      const err = new Error(`Student ${studentId} is not enrolled in subject ${subjectId}.`);
      err.code = 'INVALID_RELATIONSHIP';
      err.httpStatus = 422;
      throw err;
    }
  },

  /**
   * Appends a structured demonstration activity record without storing sensitive form values.
   * Preserves `actor`, `action`, and `timestamp` for compatibility with all existing views.
   */
  appendActivityLog(db, {
    actorId = 'SYSTEM',
    actor = 'Administrator',
    actorRole = ROLES.ADMIN,
    actionType = 'UPDATE',
    targetEntity = 'System',
    action,
    summary = ''
  }) {
    if (!Array.isArray(db.activityLogs)) db.activityLogs = [];
    const entry = {
      id: generateId('ACT'),
      actorId,
      actor,
      actorRole,
      actionType,
      targetEntity,
      action,
      summary: summary || action,
      timestamp: new Date().toISOString()
    };
    db.activityLogs.unshift(entry);
    if (db.activityLogs.length > 200) {
      db.activityLogs.length = 200;
    }
    return entry;
  }
};
