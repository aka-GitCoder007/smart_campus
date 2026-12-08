import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId, guardDuplicateSubmission } from './apiClient.js';
import { storageService } from './storageService.js';
import { formatPercentage } from '../utils/formatters.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

function syncActiveDemoSessionName(user) {
  const session = storageService.getDemoSession();
  if (session && user && session.userId === user.id) {
    storageService.setDemoSession({ ...session, name: user.name }, Boolean(session.rememberMe));
  }
}

export const studentService = {
  async getAll(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = db.students.map((s) => {
        const dept = db.departments.find((d) => d.id === s.departmentId);
        const course = db.courses.find((c) => c.id === s.courseId);
        return {
          ...s,
          section: s.section || 'A',
          departmentName: dept?.name || '—',
          departmentCode: dept?.code || '—',
          courseCode: course?.code || '—',
          courseName: course?.name || '—'
        };
      });

      if (filters.departmentId && filters.departmentId !== 'ALL') {
        list = list.filter((s) => s.departmentId === filters.departmentId);
      }
      if (filters.courseId && filters.courseId !== 'ALL') {
        list = list.filter((s) => s.courseId === filters.courseId);
      }
      if (filters.semester && filters.semester !== 'ALL') {
        list = list.filter((s) => Number(s.semester) === Number(filters.semester));
      }
      if (filters.status && filters.status !== 'ALL') {
        list = list.filter((s) => s.status === filters.status);
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        list = list.filter((s) =>
          s.name.toLowerCase().includes(q) ||
          s.rollNumber.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q)
        );
      }
      return list;
    });
  },

  async getProfile(userIdOrStudentId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const student = db.students.find(
        (s) => s.userId === userIdOrStudentId || s.id === userIdOrStudentId
      );
      if (!student) throw new Error('Student profile not found.');

      const dept = db.departments.find((d) => d.id === student.departmentId);
      const course = db.courses.find((c) => c.id === student.courseId);
      return {
        ...student,
        section: student.section || 'A',
        departmentName: dept?.name || '—',
        courseName: course?.name || '—',
        courseCode: course?.code || '—'
      };
    });
  },

  async getFullDetails(studentId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const student = db.students.find((s) => s.id === studentId);
      if (!student) throw new Error('Student not found.');

      const dept = db.departments.find((d) => d.id === student.departmentId);
      const course = db.courses.find((c) => c.id === student.courseId);
      const enrolledSubjects = db.enrollments
        .filter((e) => e.studentId === student.id)
        .map((e) => db.subjects.find((sub) => sub.id === e.subjectId))
        .filter(Boolean);

      let conducted = 0;
      let attended = 0;
      for (const sess of db.attendance) {
        const rec = sess.records.find((r) => r.studentId === student.id);
        if (rec) {
          conducted += 1;
          if (rec.status === 'Present') attended += 1;
        }
      }

      const publishedMarks = db.marks
        .filter((m) => m.studentId === student.id && m.published !== false)
        .map((m) => {
          const sub = db.subjects.find((s) => s.id === m.subjectId);
          return { ...m, subjectCode: sub?.code || '—', subjectName: sub?.name || '—' };
        });

      const tickets = db.supportTickets.filter((t) => t.studentId === student.id);

      return {
        student: {
          ...student,
          section: student.section || 'A',
          departmentName: dept?.name || '—',
          courseCode: course?.code || '—',
          courseName: course?.name || '—'
        },
        enrolledSubjects,
        attendanceSummary: {
          conducted,
          attended,
          percentage: formatPercentage(attended, conducted)
        },
        publishedMarks,
        tickets
      };
    });
  },

  async updateProfile(studentId, permittedFields) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const idx = db.students.findIndex((s) => s.id === studentId);
      if (idx === -1) throw new Error('Student record not found.');

      const candidateEmail = 'email' in permittedFields
        ? String(permittedFields.email || '').trim()
        : db.students[idx].email;
      validationService.ensureUniqueStudentIdentity(db, {
        email: candidateEmail,
        rollNumber: db.students[idx].rollNumber,
        excludeStudentId: studentId,
        excludeUserId: db.students[idx].userId
      });

      const allowed = ['name', 'email', 'phone', 'dateOfBirth', 'address', 'emergencyContact'];
      for (const key of allowed) {
        if (key in permittedFields) {
          db.students[idx][key] = String(permittedFields[key] || '').trim();
        }
      }

      if (db.students[idx].userId) {
        const user = db.users.find((u) => u.id === db.students[idx].userId);
        if (user) {
          if ('name' in permittedFields) user.name = db.students[idx].name;
          if ('email' in permittedFields) user.email = db.students[idx].email;
          syncActiveDemoSessionName(user);
        }
      }

      validationService.appendActivityLog(db, {
        actorId: db.students[idx].userId || studentId,
        actor: db.students[idx].name,
        actorRole: ROLES.STUDENT,
        actionType: 'PROFILE_UPDATED',
        targetEntity: studentId,
        action: `Updated student profile (${db.students[idx].rollNumber})`,
        summary: `Updated contact details for ${db.students[idx].name}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.STUDENT_UPDATED, { studentId, action: 'profile' });
      return db.students[idx];
    });
  },

  async create(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const email = String(payload.email || '').trim();
      const rollNumber = String(payload.rollNumber || '').trim();
      guardDuplicateSubmission(`student:create:${email.toLowerCase()}:${rollNumber.toLowerCase()}`);

      validationService.ensureUniqueStudentIdentity(db, { email, rollNumber });
      const { semester: sem } = validationService.validateAcademicHierarchy(db, {
        departmentId: payload.departmentId,
        courseId: payload.courseId,
        semester: payload.semester
      });

      const student = {
        id: generateId('STU'),
        userId: null,
        name: payload.name.trim(),
        email,
        rollNumber,
        registrationNumber: payload.registrationNumber || `REG-2026-${Math.floor(10000 + Math.random() * 90000)}`,
        academicSession: db.systemConfig.academicTerm || 'Fall 2026',
        departmentId: payload.departmentId,
        courseId: payload.courseId,
        semester: sem,
        section: payload.section || 'A',
        phone: (payload.phone || '').trim(),
        address: (payload.address || '').trim(),
        emergencyContact: (payload.emergencyContact || '').trim(),
        status: payload.status || 'Active',
        enrolledAt: new Date().toISOString().slice(0, 10)
      };

      db.students.push(student);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'STUDENT_CREATED',
        targetEntity: student.id,
        action: `Created student record ${student.name} (${student.rollNumber})`,
        summary: `${student.courseId} Sem ${student.semester}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.STUDENT_CREATED, { studentId: student.id });
      return student;
    });
  },

  async update(studentId, payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const idx = db.students.findIndex((s) => s.id === studentId);
      if (idx === -1) throw new Error('Student record not found.');

      const email = String(payload.email ?? db.students[idx].email).trim();
      const rollNumber = String(payload.rollNumber ?? db.students[idx].rollNumber).trim();

      validationService.ensureUniqueStudentIdentity(db, {
        email,
        rollNumber,
        excludeStudentId: studentId,
        excludeUserId: db.students[idx].userId
      });

      const deptId = payload.departmentId ?? db.students[idx].departmentId;
      const courseId = payload.courseId ?? db.students[idx].courseId;
      const { semester: sem } = validationService.validateAcademicHierarchy(db, {
        departmentId: deptId,
        courseId,
        semester: payload.semester ?? db.students[idx].semester
      });

      db.students[idx] = {
        ...db.students[idx],
        ...payload,
        email,
        rollNumber,
        departmentId: deptId,
        courseId,
        semester: sem
      };

      if (db.students[idx].userId) {
        const user = db.users.find((u) => u.id === db.students[idx].userId);
        if (user) {
          user.name = db.students[idx].name;
          user.email = db.students[idx].email;
          user.status = db.students[idx].status;
          syncActiveDemoSessionName(user);
        }
      }

      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'STUDENT_UPDATED',
        targetEntity: studentId,
        action: `Updated student record ${db.students[idx].name} (${db.students[idx].rollNumber})`,
        summary: `Updated status: ${db.students[idx].status}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.STUDENT_UPDATED, { studentId });
      return db.students[idx];
    });
  },

  async setStatus(studentId, nextStatus) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const student = db.students.find((s) => s.id === studentId);
      if (!student) throw new Error('Student not found.');
      student.status = nextStatus;

      if (student.userId) {
        const user = db.users.find((u) => u.id === student.userId);
        if (user) user.status = nextStatus;
      }

      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'ACCOUNT_STATUS_CHANGED',
        targetEntity: studentId,
        action: `Changed status for ${student.name} (${student.rollNumber}) to ${nextStatus}`,
        summary: `Student status updated to ${nextStatus}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.STUDENT_UPDATED, { studentId, status: nextStatus });
      return student;
    });
  },

  async archive(studentId) {
    return this.setStatus(studentId, 'Archived');
  },

  async toggleStatus(studentId) {
    const db = storageService.getDatabase();
    const stu = db.students.find((s) => s.id === studentId);
    const next = stu?.status === 'Active' ? 'Inactive' : 'Active';
    return this.setStatus(studentId, next);
  }
};
