import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId, guardDuplicateSubmission } from './apiClient.js';
import { storageService } from './storageService.js';
import { formatPercentage } from '../utils/formatters.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const facultyService = {
  async getAll(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = db.faculty.map((f) => {
        const dept = db.departments.find((d) => d.id === f.departmentId);
        const assignments = db.facultyAssignments.filter((a) => a.facultyId === f.id);
        const assignedLabels = assignments.map((a) => {
          const sub = db.subjects.find((s) => s.id === a.subjectId);
          return sub ? `${sub.code} (Sec ${a.section})` : a.subjectId;
        });
        return {
          ...f,
          departmentName: dept?.name || '—',
          departmentCode: dept?.code || '—',
          assignedCount: assignments.length,
          assignedSubjectIds: assignments.map((a) => a.subjectId),
          assignedLabels
        };
      });

      if (filters.departmentId && filters.departmentId !== 'ALL') {
        list = list.filter((f) => f.departmentId === filters.departmentId);
      }
      if (filters.status && filters.status !== 'ALL') {
        list = list.filter((f) => f.status === filters.status);
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        list = list.filter((f) =>
          f.name.toLowerCase().includes(q) ||
          f.facultyCode.toLowerCase().includes(q) ||
          f.email.toLowerCase().includes(q) ||
          f.designation.toLowerCase().includes(q)
        );
      }
      return list;
    });
  },

  async getProfile(userIdOrFacultyId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const faculty = db.faculty.find(
        (f) => f.userId === userIdOrFacultyId || f.id === userIdOrFacultyId
      );
      if (!faculty) throw new Error('Faculty profile not found.');

      const dept = db.departments.find((d) => d.id === faculty.departmentId);
      const assignments = db.facultyAssignments
        .filter((a) => a.facultyId === faculty.id)
        .map((a) => {
          const subject = db.subjects.find((s) => s.id === a.subjectId);
          const course = db.courses.find((c) => c.id === a.courseId);
          return { ...a, subject, course };
        });
      const schedule = db.timetables
        .filter((t) => t.facultyId === faculty.id)
        .map((t) => {
          const subject = db.subjects.find((s) => s.id === t.subjectId);
          return { ...t, subjectCode: subject?.code || '—', subjectName: subject?.name || '—' };
        });

      return {
        ...faculty,
        departmentName: dept?.name || '—',
        departmentCode: dept?.code || '—',
        assignments,
        schedule
      };
    });
  },

  async updateProfile(facultyId, permittedFields) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const idx = db.faculty.findIndex((f) => f.id === facultyId);
      if (idx === -1) throw new Error('Faculty record not found.');

      const candidateEmail = 'email' in permittedFields
        ? String(permittedFields.email || '').trim()
        : db.faculty[idx].email;
      validationService.ensureUniqueFacultyIdentity(db, {
        email: candidateEmail,
        facultyCode: db.faculty[idx].facultyCode,
        excludeFacultyId: facultyId,
        excludeUserId: db.faculty[idx].userId
      });

      // Faculty ID, designation, departmentId, and assigned subjects remain read-only
      const allowed = ['name', 'email', 'phone', 'officeRoom', 'officeHours', 'specialization'];
      for (const key of allowed) {
        if (key in permittedFields) {
          db.faculty[idx][key] = String(permittedFields[key] || '').trim();
        }
      }

      if (db.faculty[idx].userId) {
        const user = db.users.find((u) => u.id === db.faculty[idx].userId);
        if (user) {
          if ('name' in permittedFields) user.name = db.faculty[idx].name;
          if ('email' in permittedFields) user.email = db.faculty[idx].email;
          const sess = storageService.getDemoSession();
          if (sess && sess.userId === user.id) {
            storageService.setDemoSession({ ...sess, name: user.name }, Boolean(sess.rememberMe));
          }
        }
      }

      validationService.appendActivityLog(db, {
        actorId: db.faculty[idx].userId || facultyId,
        actor: db.faculty[idx].name,
        actorRole: ROLES.FACULTY,
        actionType: 'PROFILE_UPDATED',
        targetEntity: facultyId,
        action: `Updated faculty profile (${db.faculty[idx].facultyCode})`,
        summary: `Updated contact details for ${db.faculty[idx].name}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId, action: 'profile' });
      return db.faculty[idx];
    });
  },

  async getAssignedClasses(facultyId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return db.facultyAssignments
        .filter((a) => a.facultyId === facultyId)
        .map((a) => {
          const subject = db.subjects.find((s) => s.id === a.subjectId);
          const course = db.courses.find((c) => c.id === a.courseId);
          const enrolledIds = db.enrollments
            .filter((e) => e.subjectId === a.subjectId)
            .map((e) => e.studentId);
          const schedule = db.timetables.filter(
            (t) => t.facultyId === facultyId && t.subjectId === a.subjectId
          );
          const sessions = db.attendance.filter((att) => att.subjectId === a.subjectId);
          let totalMarks = 0;
          let totalPresent = 0;
          for (const s of sessions) {
            for (const r of s.records) {
              totalMarks += 1;
              if (r.status === 'Present') totalPresent += 1;
            }
          }
          const assessments = (db.assessments || []).filter((asm) => asm.subjectId === a.subjectId);

          return {
            ...a,
            subjectCode: subject?.code || '—',
            subjectName: subject?.name || '—',
            credits: subject?.credits || 0,
            overview: subject?.overview || '',
            courseCode: course?.code || '—',
            courseName: course?.name || '—',
            enrolledCount: enrolledIds.length,
            weeklySchedule: schedule,
            sessionsConducted: sessions.length,
            averageAttendance: formatPercentage(totalPresent, totalMarks),
            assessmentsCount: assessments.length,
            draftAssessmentsCount: assessments.filter((asm) => asm.status === 'Draft').length
          };
        });
    });
  },

  async getClassDetails(facultyId, subjectId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const assignment = db.facultyAssignments.find(
        (a) => a.facultyId === facultyId && a.subjectId === subjectId
      );
      if (!assignment) {
        throw new Error('Unauthorized: this class is not assigned to your faculty profile.');
      }

      const subject = db.subjects.find((s) => s.id === subjectId);
      const course = db.courses.find((c) => c.id === assignment.courseId);
      const enrolledStudentIds = new Set(
        db.enrollments.filter((e) => e.subjectId === subjectId).map((e) => e.studentId)
      );
      const enrolledStudents = db.students.filter((s) => enrolledStudentIds.has(s.id));
      const timetable = db.timetables.filter((t) => t.facultyId === facultyId && t.subjectId === subjectId);
      const recentSessions = db.attendance
        .filter((a) => a.subjectId === subjectId)
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      const assessments = (db.assessments || []).filter((asm) => asm.subjectId === subjectId);

      return {
        assignment,
        subject,
        course,
        enrolledStudents,
        timetable,
        recentSessions,
        assessments
      };
    });
  },

  async getAssignedStudents(facultyId, filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const myAssignments = db.facultyAssignments.filter((a) => a.facultyId === facultyId);
      const assignedSubjectIds = myAssignments.map((a) => a.subjectId);

      const enrolledStudentIds = new Set(
        db.enrollments
          .filter((e) => assignedSubjectIds.includes(e.subjectId))
          .map((e) => e.studentId)
      );

      let list = db.students
        .filter((s) => enrolledStudentIds.has(s.id))
        .map((s) => {
          const dept = db.departments.find((d) => d.id === s.departmentId);
          const course = db.courses.find((c) => c.id === s.courseId);
          const relevantSubjectIds = db.enrollments
            .filter((e) => e.studentId === s.id && assignedSubjectIds.includes(e.subjectId))
            .map((e) => e.subjectId);

          // Attendance strictly across faculty's assigned subjects
          let conducted = 0;
          let attended = 0;
          for (const subId of relevantSubjectIds) {
            for (const session of db.attendance.filter((a) => a.subjectId === subId)) {
              const rec = session.records.find((r) => r.studentId === s.id);
              if (rec) {
                conducted += 1;
                if (rec.status === 'Present') attended += 1;
              }
            }
          }

          const assignmentForCourse = myAssignments.find((a) => relevantSubjectIds.includes(a.subjectId));

          return {
            ...s,
            departmentName: dept?.name || '—',
            courseCode: course?.code || '—',
            section: assignmentForCourse?.section || 'A',
            relevantSubjectIds,
            assignedSubjects: relevantSubjectIds
              .map((id) => db.subjects.find((sub) => sub.id === id))
              .filter(Boolean),
            relevantAttendancePct: formatPercentage(attended, conducted),
            relevantConducted: conducted,
            relevantAttended: attended
          };
        });

      if (filters.subjectId && filters.subjectId !== 'ALL') {
        list = list.filter((s) => s.relevantSubjectIds.includes(filters.subjectId));
      }
      if (filters.courseId && filters.courseId !== 'ALL') {
        list = list.filter((s) => s.courseId === filters.courseId);
      }
      if (filters.semester && filters.semester !== 'ALL') {
        list = list.filter((s) => String(s.semester) === String(filters.semester));
      }
      if (filters.search) {
        const q = filters.search.toLowerCase();
        list = list.filter((s) =>
          s.name.toLowerCase().includes(q) || s.rollNumber.toLowerCase().includes(q)
        );
      }
      return list;
    });
  },

  async getStudentScopedDetails(facultyId, studentId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const assignedSubjectIds = db.facultyAssignments
        .filter((a) => a.facultyId === facultyId)
        .map((a) => a.subjectId);

      const relevantSubjectIds = db.enrollments
        .filter((e) => e.studentId === studentId && assignedSubjectIds.includes(e.subjectId))
        .map((e) => e.subjectId);

      if (relevantSubjectIds.length === 0) {
        throw new Error('Unauthorized: student is not enrolled in any of your assigned classes.');
      }

      const student = db.students.find((s) => s.id === studentId);
      if (!student) throw new Error('Student not found.');
      const course = db.courses.find((c) => c.id === student.courseId);
      const dept = db.departments.find((d) => d.id === student.departmentId);

      const subjectStats = relevantSubjectIds.map((subId) => {
        const subject = db.subjects.find((s) => s.id === subId);
        let conducted = 0;
        let attended = 0;
        for (const sess of db.attendance.filter((a) => a.subjectId === subId)) {
          const rec = sess.records.find((r) => r.studentId === studentId);
          if (rec) {
            conducted += 1;
            if (rec.status === 'Present') attended += 1;
          }
        }
        return {
          subjectId: subId,
          code: subject?.code || '—',
          name: subject?.name || '—',
          conducted,
          attended,
          percentage: formatPercentage(attended, conducted)
        };
      });

      const publishedMarks = db.marks
        .filter((m) => m.studentId === studentId && relevantSubjectIds.includes(m.subjectId) && m.published)
        .map((m) => {
          const sub = db.subjects.find((s) => s.id === m.subjectId);
          return { ...m, subjectCode: sub?.code || '—', subjectName: sub?.name || '—' };
        });

      return {
        academicIdentity: {
          id: student.id,
          name: student.name,
          rollNumber: student.rollNumber,
          registrationNumber: student.registrationNumber || '—',
          courseCode: course?.code || '—',
          courseName: course?.name || '—',
          departmentName: dept?.name || '—',
          semester: student.semester,
          status: student.status
        },
        subjectStats,
        publishedMarks
      };
    });
  },

  async getDashboardSummary(facultyId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const myAssignments = db.facultyAssignments.filter((a) => a.facultyId === facultyId);
      const subjectIds = myAssignments.map((a) => a.subjectId);

      const uniqueStudents = new Set(
        db.enrollments.filter((e) => subjectIds.includes(e.subjectId)).map((e) => e.studentId)
      );

      const today = new Date();
      const todayIso = today.toISOString().slice(0, 10);
      const todayName = today.toLocaleDateString('en-US', { weekday: 'long' });

      const todaysSchedule = db.timetables
        .filter((t) => t.facultyId === facultyId && t.day === todayName)
        .sort((a, b) => a.startTime.localeCompare(b.startTime))
        .map((t) => {
          const sub = db.subjects.find((s) => s.id === t.subjectId);
          const assignment = myAssignments.find((a) => a.subjectId === t.subjectId);
          const course = db.courses.find((c) => c.id === t.courseId);
          const slotLabel = `${t.startTime} - ${t.endTime}`;
          const isMarked = db.attendance.some(
            (att) => att.subjectId === t.subjectId && att.date === todayIso && att.sessionSlot === slotLabel
          );
          return {
            ...t,
            subjectCode: sub?.code || '—',
            subjectName: sub?.name || '—',
            courseCode: course?.code || '—',
            section: assignment?.section || 'A',
            slotLabel,
            attendanceMarked: isMarked
          };
        });

      const pendingAttendance = todaysSchedule.filter((s) => !s.attendanceMarked);
      const draftAssessments = (db.assessments || []).filter(
        (asm) => asm.facultyId === facultyId && asm.status === 'Draft'
      );

      const classAttendanceOverview = myAssignments.map((a) => {
        const sub = db.subjects.find((s) => s.id === a.subjectId);
        const sessions = db.attendance.filter((att) => att.subjectId === a.subjectId);
        let marksTotal = 0;
        let presentTotal = 0;
        for (const sess of sessions) {
          for (const rec of sess.records) {
            marksTotal += 1;
            if (rec.status === 'Present') presentTotal += 1;
          }
        }
        return {
          subjectId: a.subjectId,
          subjectCode: sub?.code || '—',
          subjectName: sub?.name || '—',
          sessionsCount: sessions.length,
          averagePct: formatPercentage(presentTotal, marksTotal)
        };
      });

      return {
        assignedClassesCount: myAssignments.length,
        assignedStudentsCount: uniqueStudents.size,
        pendingAttendanceCount: pendingAttendance.length,
        draftAssessmentsCount: draftAssessments.length,
        todaysSchedule,
        pendingAttendance,
        draftAssessments,
        classAttendanceOverview,
        recentActivity: db.activityLogs.slice(0, 6)
      };
    });
  },

  async create(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const email = String(payload.email || '').trim();
      const facultyCode = String(payload.facultyCode || `FAC-${Math.floor(100 + Math.random() * 900)}`).trim();
      guardDuplicateSubmission(`faculty:create:${email.toLowerCase()}:${facultyCode.toLowerCase()}`);

      const dept = db.departments.find((d) => d.id === payload.departmentId && d.status !== 'Archived');
      if (!dept) throw new Error('Valid active department is required.');
      validationService.ensureUniqueFacultyIdentity(db, { email, facultyCode });

      const record = {
        id: generateId('FAC'),
        userId: null,
        facultyCode,
        name: payload.name.trim(),
        email,
        departmentId: payload.departmentId,
        designation: payload.designation.trim(),
        phone: (payload.phone || '').trim(),
        officeRoom: (payload.officeRoom || '').trim(),
        status: payload.status || 'Active'
      };
      db.faculty.push(record);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'FACULTY_CREATED',
        targetEntity: record.id,
        action: `Added faculty member ${record.name} (${record.facultyCode})`,
        summary: `${dept.code} • ${record.designation}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId: record.id, action: 'create' });
      return record;
    });
  },

  async update(facultyId, payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const idx = db.faculty.findIndex((f) => f.id === facultyId);
      if (idx === -1) throw new Error('Faculty member not found.');

      const email = String(payload.email ?? db.faculty[idx].email).trim();
      validationService.ensureUniqueFacultyIdentity(db, {
        email,
        facultyCode: payload.facultyCode ?? db.faculty[idx].facultyCode,
        excludeFacultyId: facultyId,
        excludeUserId: db.faculty[idx].userId
      });

      db.faculty[idx] = {
        ...db.faculty[idx],
        ...payload,
        email
      };

      if (db.faculty[idx].userId) {
        const user = db.users.find((u) => u.id === db.faculty[idx].userId);
        if (user) {
          user.name = db.faculty[idx].name;
          user.email = db.faculty[idx].email;
          user.status = db.faculty[idx].status;
          const sess = storageService.getDemoSession();
          if (sess && sess.userId === user.id) {
            storageService.setDemoSession({ ...sess, name: user.name }, Boolean(sess.rememberMe));
          }
        }
      }

      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'FACULTY_UPDATED',
        targetEntity: facultyId,
        action: `Updated faculty profile for ${db.faculty[idx].name}`,
        summary: `Updated department/contact metadata`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId, action: 'update' });
      return db.faculty[idx];
    });
  },

  async assignClass({ facultyId, subjectId, section = 'A', actorRole = ROLES.ADMIN }) {
    return simulateRequest(() => {
      if (actorRole === ROLES.FACULTY || actorRole === ROLES.STUDENT) {
        const err = new Error('Unauthorized: only Administrators may assign faculty to classes.');
        err.code = 'FORBIDDEN';
        err.httpStatus = 403;
        throw err;
      }
      const db = storageService.getDatabase();
      const fac = db.faculty.find((f) => f.id === facultyId && f.status !== 'Archived');
      const sub = db.subjects.find((s) => s.id === subjectId && s.status !== 'Archived');
      if (!fac || !sub) throw new Error('Valid active faculty member and subject are required.');

      if (fac.departmentId !== sub.departmentId) {
        throw new Error('Department mismatch: faculty department must match subject department.');
      }

      const duplicate = db.facultyAssignments.some(
        (a) => a.facultyId === facultyId && a.subjectId === subjectId && a.section === section
      );
      if (duplicate) {
        const err = new Error('This faculty assignment already exists.');
        err.code = 'CONFLICT';
        err.httpStatus = 409;
        throw err;
      }

      // Check timetable overlap against existing slots for this faculty member
      const newSlots = db.timetables.filter((t) => t.subjectId === subjectId);
      const existingSlots = db.timetables.filter((t) => t.facultyId === facultyId);
      for (const ns of newSlots) {
        const conflict = existingSlots.find(
          (es) => es.day === ns.day && ns.startTime < es.endTime && es.startTime < ns.endTime
        );
        if (conflict) {
          throw new Error(`Timetable conflict detected on ${ns.day} (${ns.startTime}–${ns.endTime}).`);
        }
      }

      const assignment = {
        id: generateId('FA'),
        facultyId,
        subjectId,
        courseId: sub.courseId,
        semester: sub.semester,
        section
      };
      db.facultyAssignments.push(assignment);

      // Update unassigned timetable slots for this subject to point to newly assigned faculty
      for (const slot of db.timetables) {
        if (slot.subjectId === subjectId && !slot.facultyId) {
          slot.facultyId = facultyId;
        }
      }

      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'FACULTY_ASSIGNED',
        targetEntity: assignment.id,
        action: `Assigned ${fac.name} to ${sub.code} (Sec ${section})`,
        summary: `${fac.facultyCode} ↔ ${sub.code} Sec ${section}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ASSIGNMENT_UPDATED, { facultyId, subjectId, section });
      return assignment;
    });
  },

  async removeAssignment(assignmentId, actorRole = ROLES.ADMIN) {
    return simulateRequest(() => {
      if (actorRole === ROLES.FACULTY || actorRole === ROLES.STUDENT) {
        const err = new Error('Unauthorized: only Administrators may remove faculty assignments.');
        err.code = 'FORBIDDEN';
        err.httpStatus = 403;
        throw err;
      }
      const db = storageService.getDatabase();
      const idx = db.facultyAssignments.findIndex((a) => a.id === assignmentId);
      if (idx === -1) throw new Error('Assignment not found.');
      const [removed] = db.facultyAssignments.splice(idx, 1);
      // Preserves historical attendance and marks intact
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'ASSIGNMENT_REMOVED',
        targetEntity: assignmentId,
        action: `Removed faculty assignment ${removed.subjectId} (Sec ${removed.section})`,
        summary: 'Historical teaching records preserved'
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ASSIGNMENT_UPDATED, { facultyId: removed.facultyId, removed: true });
      return removed;
    });
  },

  async setStatus(facultyId, nextStatus) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const faculty = db.faculty.find((f) => f.id === facultyId);
      if (!faculty) throw new Error('Faculty member not found.');
      faculty.status = nextStatus;

      if (faculty.userId) {
        const user = db.users.find((u) => u.id === faculty.userId);
        if (user) user.status = nextStatus;
      }

      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'ACCOUNT_STATUS_CHANGED',
        targetEntity: facultyId,
        action: `Changed faculty ${faculty.name} status to ${nextStatus}`,
        summary: `Faculty status -> ${nextStatus}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.FACULTY_UPDATED, { facultyId, status: nextStatus });
      return faculty;
    });
  },

  async archive(facultyId) {
    return this.setStatus(facultyId, 'Archived');
  },

  async toggleStatus(facultyId) {
    const db = storageService.getDatabase();
    const fac = db.faculty.find((f) => f.id === facultyId);
    const next = fac?.status === 'Active' ? 'Inactive' : 'Active';
    return this.setStatus(facultyId, next);
  }
};
