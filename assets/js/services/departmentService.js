import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId } from './apiClient.js';
import { storageService } from './storageService.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const departmentService = {
  async getAll() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return db.departments.map((dept) => ({
        ...dept,
        studentCount: db.students.filter((s) => s.departmentId === dept.id && s.status !== 'Archived').length,
        facultyCount: db.faculty.filter((f) => f.departmentId === dept.id && f.status !== 'Archived').length,
        courseCount: db.courses.filter((c) => c.departmentId === dept.id && c.status !== 'Archived').length
      }));
    });
  },

  async save(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const code = String(payload.code || '').trim().toUpperCase();

      if (payload.id) {
        const idx = db.departments.findIndex((d) => d.id === payload.id);
        if (idx === -1) throw new Error('Department not found.');
        if (db.departments.some((d) => d.id !== payload.id && d.code.toUpperCase() === code)) {
          throw new Error(`Department code "${code}" already exists.`);
        }
        db.departments[idx] = { ...db.departments[idx], ...payload, code };
        validationService.appendActivityLog(db, {
          actorId: 'ADMIN',
          actor: 'Administrator',
          actorRole: ROLES.ADMIN,
          actionType: 'DEPARTMENT_UPDATED',
          targetEntity: payload.id,
          action: `Updated department ${db.departments[idx].name} (${code})`
        });
        storageService.saveDatabase(db);
        appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { entity: 'department', id: payload.id });
        return db.departments[idx];
      }

      if (db.departments.some((d) => d.code.toUpperCase() === code)) {
        throw new Error(`Department code "${code}" already exists.`);
      }

      const created = {
        id: generateId('DEPT'),
        code,
        name: payload.name.trim(),
        headName: (payload.headName || 'Unassigned').trim(),
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        building: payload.building.trim(),
        status: 'Active'
      };
      db.departments.push(created);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'DEPARTMENT_CREATED',
        targetEntity: created.id,
        action: `Created department ${created.name} (${code})`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { entity: 'department', id: created.id });
      return created;
    });
  },

  async archive(deptId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const dept = db.departments.find((d) => d.id === deptId);
      if (!dept) throw new Error('Department not found.');

      const activeCourses = db.courses.filter((c) => c.departmentId === deptId && c.status !== 'Archived').length;
      const activeFaculty = db.faculty.filter((f) => f.departmentId === deptId && f.status !== 'Archived').length;
      const activeStudents = db.students.filter((s) => s.departmentId === deptId && s.status !== 'Archived').length;

      if (activeCourses > 0 || activeFaculty > 0 || activeStudents > 0) {
        throw new Error(
          `Cannot archive ${dept.name}: ${activeCourses} active course(s), ${activeFaculty} faculty, and ${activeStudents} student(s) depend on it.`
        );
      }

      dept.status = 'Archived';
      storageService.saveDatabase(db);
      return dept;
    });
  },

  async saveCourse(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const code = String(payload.code || '').trim();
      const dept = db.departments.find((d) => d.id === payload.departmentId && d.status !== 'Archived');
      if (!dept) throw new Error('Valid active parent department is required.');

      if (payload.id) {
        const idx = db.courses.findIndex((c) => c.id === payload.id);
        if (idx === -1) throw new Error('Course not found.');
        if (db.courses.some((c) => c.id !== payload.id && c.code.toLowerCase() === code.toLowerCase())) {
          throw new Error(`Course code "${code}" already exists.`);
        }
        db.courses[idx] = {
          ...db.courses[idx],
          ...payload,
          code,
          durationYears: Number(payload.durationYears || 4),
          totalSemesters: Number(payload.totalSemesters || 8)
        };
        storageService.saveDatabase(db);
        return db.courses[idx];
      }

      if (db.courses.some((c) => c.code.toLowerCase() === code.toLowerCase())) {
        throw new Error(`Course code "${code}" already exists.`);
      }

      const created = {
        id: generateId('CRS'),
        code,
        name: payload.name.trim(),
        departmentId: payload.departmentId,
        durationYears: Number(payload.durationYears || 4),
        totalSemesters: Number(payload.totalSemesters || 8),
        status: 'Active'
      };
      db.courses.push(created);
      storageService.saveDatabase(db);
      return created;
    });
  },

  async archiveCourse(courseId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const course = db.courses.find((c) => c.id === courseId);
      if (!course) throw new Error('Course not found.');

      const activeSubjects = db.subjects.filter((s) => s.courseId === courseId && s.status !== 'Archived').length;
      const activeStudents = db.students.filter((s) => s.courseId === courseId && s.status !== 'Archived').length;
      if (activeSubjects > 0 || activeStudents > 0) {
        throw new Error(
          `Cannot archive ${course.code}: ${activeSubjects} active subject(s) and ${activeStudents} student(s) depend on it.`
        );
      }
      course.status = 'Archived';
      storageService.saveDatabase(db);
      return course;
    });
  },

  async saveSubject(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const code = String(payload.code || '').trim().toUpperCase();
      const course = db.courses.find((c) => c.id === payload.courseId && c.status !== 'Archived');
      if (!course) throw new Error('Valid active course is required.');

      const sem = Number(payload.semester);
      if (Number.isNaN(sem) || sem < 1 || sem > course.totalSemesters) {
        throw new Error(`Semester must be between 1 and ${course.totalSemesters} for ${course.code}.`);
      }

      if (payload.id) {
        const idx = db.subjects.findIndex((s) => s.id === payload.id);
        if (idx === -1) throw new Error('Subject not found.');
        if (db.subjects.some((s) => s.id !== payload.id && s.courseId === course.id && s.code.toUpperCase() === code)) {
          throw new Error(`Subject code "${code}" already exists in ${course.code}.`);
        }
        db.subjects[idx] = {
          ...db.subjects[idx],
          ...payload,
          code,
          departmentId: course.departmentId,
          semester: sem,
          credits: Number(payload.credits || 3)
        };
        storageService.saveDatabase(db);
        return db.subjects[idx];
      }

      if (db.subjects.some((s) => s.courseId === course.id && s.code.toUpperCase() === code)) {
        throw new Error(`Subject code "${code}" already exists in ${course.code}.`);
      }

      const created = {
        id: generateId('SUB'),
        code,
        name: payload.name.trim(),
        courseId: course.id,
        departmentId: course.departmentId,
        semester: sem,
        credits: Number(payload.credits || 3),
        subjectType: payload.subjectType || 'Core',
        status: 'Active',
        maxInternalMarks: 30,
        maxFinalMarks: 70,
        overview: (payload.overview || '').trim()
      };
      db.subjects.push(created);
      storageService.saveDatabase(db);
      return created;
    });
  },

  async archiveSubject(subjectId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const sub = db.subjects.find((s) => s.id === subjectId);
      if (!sub) throw new Error('Subject not found.');

      const activeEnrollments = db.enrollments.filter((e) => e.subjectId === subjectId).length;
      const activeAssignments = db.facultyAssignments.filter((a) => a.subjectId === subjectId).length;
      if (activeEnrollments > 0 || activeAssignments > 0) {
        throw new Error(
          `Cannot archive ${sub.code}: ${activeEnrollments} enrollment(s) and ${activeAssignments} faculty assignment(s) depend on it.`
        );
      }
      sub.status = 'Archived';
      storageService.saveDatabase(db);
      return sub;
    });
  }
};
