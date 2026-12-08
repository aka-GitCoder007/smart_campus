import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId, guardDuplicateSubmission } from './apiClient.js';
import { storageService } from './storageService.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const academicService = {
  async getCourses() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return db.courses.map((c) => ({
        ...c,
        departmentName: db.departments.find((d) => d.id === c.departmentId)?.name || '—',
        enrollmentCount: db.students.filter((s) => s.courseId === c.id && s.status !== 'Archived').length
      }));
    });
  },

  async getSubjects(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = db.subjects.map((sub) => {
        const assignment = db.facultyAssignments.find((a) => a.subjectId === sub.id);
        const faculty = assignment ? db.faculty.find((f) => f.id === assignment.facultyId) : null;
        const course = db.courses.find((c) => c.id === sub.courseId);
        return {
          ...sub,
          courseCode: course?.code || '—',
          facultyId: faculty?.id || null,
          facultyName: faculty?.name || 'Unassigned'
        };
      });

      if (filters.courseId) list = list.filter((s) => s.courseId === filters.courseId);
      if (filters.semester) list = list.filter((s) => Number(s.semester) === Number(filters.semester));
      if (filters.studentId) {
        const enrolledIds = new Set(
          db.enrollments.filter((e) => e.studentId === filters.studentId).map((e) => e.subjectId)
        );
        list = list.filter((s) => enrolledIds.has(s.id));
      }
      return list;
    });
  },

  async getTimetable(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = db.timetables.map((slot) => {
        const subject = db.subjects.find((s) => s.id === slot.subjectId);
        const faculty = db.faculty.find((f) => f.id === slot.facultyId);
        const course = db.courses.find((c) => c.id === slot.courseId);
        return {
          ...slot,
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—',
          courseCode: course?.code || '—',
          facultyName: faculty?.name || 'Unassigned'
        };
      });
      if (filters.courseId) list = list.filter((t) => t.courseId === filters.courseId);
      if (filters.semester) list = list.filter((t) => Number(t.semester) === Number(filters.semester));
      if (filters.facultyId) list = list.filter((t) => t.facultyId === filters.facultyId);
      if (filters.day) list = list.filter((t) => t.day === filters.day);
      return list;
    });
  },

  async getMarks(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = db.marks.map((m) => {
        const student = db.students.find((s) => s.id === m.studentId);
        const subject = db.subjects.find((sub) => sub.id === m.subjectId);
        const assessment = m.assessmentId ? (db.assessments || []).find((a) => a.id === m.assessmentId) : null;
        const isPublished = assessment ? assessment.status === 'Published' : m.published !== false;
        return {
          ...m,
          semester: m.semester ?? subject?.semester ?? null,
          published: isPublished,
          studentName: student?.name || '—',
          rollNumber: student?.rollNumber || '—',
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—'
        };
      });
      if (filters.studentId) list = list.filter((m) => m.studentId === filters.studentId);
      if (filters.subjectId) list = list.filter((m) => m.subjectId === filters.subjectId);
      if (filters.semester) list = list.filter((m) => Number(m.semester) === Number(filters.semester));
      if (filters.assessmentName && filters.assessmentName !== 'All') {
        list = list.filter((m) => m.assessmentName === filters.assessmentName);
      }
      if (filters.onlyPublished) list = list.filter((m) => m.published);
      return list;
    });
  },

  async getAssessments(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let list = (db.assessments || []).map((asm) => {
        const subject = db.subjects.find((s) => s.id === asm.subjectId);
        const enrolledCount = db.enrollments.filter((e) => e.subjectId === asm.subjectId).length;
        const marksForAsm = db.marks.filter((m) => m.assessmentId === asm.id);
        const completedCount = marksForAsm.filter(
          (m) => m.obtainedMarks !== null && m.obtainedMarks !== undefined
        ).length;
        return {
          ...asm,
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—',
          enrolledCount,
          completedCount,
          missingCount: Math.max(0, enrolledCount - completedCount)
        };
      });

      if (filters.facultyId) list = list.filter((a) => a.facultyId === filters.facultyId);
      if (filters.subjectId) list = list.filter((a) => a.subjectId === filters.subjectId);
      if (filters.status) list = list.filter((a) => a.status === filters.status);
      return list;
    });
  },

  async createAssessment({ subjectId, facultyId, title, category, maxMarks }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (!db.systemConfig.allowFacultyCreateAssessment) {
        throw new Error('Assessment creation is currently disabled by institution configuration.');
      }
      const ownsClass = db.facultyAssignments.some(
        (a) => a.facultyId === facultyId && a.subjectId === subjectId
      );
      if (!ownsClass) throw new Error('Unauthorized: cannot create assessment for an unassigned class.');

      const max = Number(maxMarks);
      if (Number.isNaN(max) || max <= 0) throw new Error('Maximum marks must be greater than zero.');

      const subject = db.subjects.find((s) => s.id === subjectId);
      const created = {
        id: generateId('ASM'),
        subjectId,
        facultyId,
        semester: subject?.semester || 5,
        title: String(title || '').trim(),
        category,
        maxMarks: max,
        status: 'Draft',
        publishedAt: null
      };
      if (!db.assessments) db.assessments = [];
      db.assessments.unshift(created);
      storageService.saveDatabase(db);
      return created;
    });
  },

  async getAssessmentMarksEntry({ assessmentId, facultyId }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const assessment = (db.assessments || []).find((a) => a.id === assessmentId);
      if (!assessment) throw new Error('Assessment not found.');
      if (facultyId && assessment.facultyId !== facultyId) {
        throw new Error('Unauthorized: assessment belongs to another faculty member.');
      }

      const subject = db.subjects.find((s) => s.id === assessment.subjectId);
      const enrolledIds = db.enrollments
        .filter((e) => e.subjectId === assessment.subjectId)
        .map((e) => e.studentId);
      const students = db.students
        .filter((s) => enrolledIds.includes(s.id))
        .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));

      const rows = students.map((stu) => {
        const mark = db.marks.find(
          (m) => m.studentId === stu.id && (m.assessmentId === assessment.id || (m.subjectId === assessment.subjectId && m.assessmentName === assessment.title))
        );
        return {
          studentId: stu.id,
          rollNumber: stu.rollNumber,
          name: stu.name,
          maxMarks: assessment.maxMarks,
          obtainedMarks: mark ? mark.obtainedMarks : null,
          published: mark ? mark.published : false
        };
      });

      return { assessment, subject, rows };
    });
  },

  async saveMarksDraft({ assessmentId, facultyId, entries }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const assessment = (db.assessments || []).find((a) => a.id === assessmentId);
      if (!assessment) throw new Error('Assessment not found.');
      if (assessment.facultyId !== facultyId) throw new Error('Unauthorized assessment update.');

      const max = Number(assessment.maxMarks);
      if (Number.isNaN(max) || max <= 0) throw new Error('Maximum marks must be greater than zero.');

      for (const entry of entries) {
        validationService.ensureStudentEnrolled(db, entry.studentId, assessment.subjectId);
        const raw = entry.obtainedMarks;
        const isMissing = raw === '' || raw === null || raw === undefined;
        let score = null;
        if (!isMissing) {
          score = Number(raw);
          if (Number.isNaN(score) || score < 0 || score > max) {
            throw new Error(`Invalid marks for ${entry.studentId}: must be between 0 and ${max}.`);
          }
        }

        const existing = db.marks.find(
          (m) => m.studentId === entry.studentId &&
                 (m.assessmentId === assessment.id || (m.subjectId === assessment.subjectId && m.assessmentName === assessment.title))
        );
        if (existing) {
          existing.assessmentId = assessment.id;
          existing.obtainedMarks = score;
          existing.maxMarks = max;
          existing.published = assessment.status === 'Published';
          existing.updatedAt = new Date().toISOString().slice(0, 10);
        } else {
          db.marks.push({
            id: generateId('MRK'),
            assessmentId: assessment.id,
            studentId: entry.studentId,
            subjectId: assessment.subjectId,
            semester: assessment.semester,
            assessmentName: assessment.title,
            maxMarks: max,
            obtainedMarks: score,
            published: assessment.status === 'Published',
            updatedAt: new Date().toISOString().slice(0, 10)
          });
        }
      }

      const faculty = db.faculty.find((f) => f.id === facultyId);
      validationService.appendActivityLog(db, {
        actorId: faculty?.userId || facultyId,
        actor: faculty?.name || facultyId,
        actorRole: ROLES.FACULTY,
        actionType: 'MARKS_DRAFT_SAVED',
        targetEntity: assessment.id,
        action: `Saved draft marks for ${assessment.title}`,
        summary: `${entries.length} student entries recorded`
      });
      storageService.saveDatabase(db);
      return { savedCount: entries.length };
    });
  },

  async publishResults({ assessmentId, facultyId }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (!db.systemConfig.allowFacultyPublishResults) {
        throw new Error('Result publication authority is currently disabled in institution settings.');
      }
      const assessment = (db.assessments || []).find((a) => a.id === assessmentId);
      if (!assessment) throw new Error('Assessment not found.');
      if (assessment.facultyId !== facultyId) throw new Error('Unauthorized publication attempt.');

      const enrolledIds = db.enrollments
        .filter((e) => e.subjectId === assessment.subjectId)
        .map((e) => e.studentId);

      const marksForAsm = db.marks.filter((m) => m.assessmentId === assessment.id);
      const missingStudents = enrolledIds.filter((stuId) => {
        const rec = marksForAsm.find((m) => m.studentId === stuId);
        return !rec || rec.obtainedMarks === null || rec.obtainedMarks === undefined;
      });

      if (missingStudents.length > 0) {
        throw new Error(`Cannot publish: ${missingStudents.length} enrolled student(s) still have missing marks.`);
      }

      assessment.status = 'Published';
      assessment.publishedAt = new Date().toISOString();
      for (const m of marksForAsm) {
        m.published = true;
      }

      const faculty = db.faculty.find((f) => f.id === facultyId);
      const subject = db.subjects.find((s) => s.id === assessment.subjectId);
      validationService.appendActivityLog(db, {
        actorId: faculty?.userId || facultyId,
        actor: faculty?.name || facultyId,
        actorRole: ROLES.FACULTY,
        actionType: 'MARKS_PUBLISHED',
        targetEntity: assessment.id,
        action: `Published ${assessment.title} results for ${subject?.code || assessment.subjectId}`,
        summary: `${marksForAsm.length} graded records published`
      });

      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.MARKS_PUBLISHED, { assessmentId: assessment.id, subjectId: assessment.subjectId });
      return assessment;
    });
  },

  async saveMarks({ subjectId, assessmentName, maxMarks, entries }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const max = Number(maxMarks);
      if (Number.isNaN(max) || max <= 0) {
        throw new Error('Maximum marks must be greater than zero.');
      }

      for (const entry of entries) {
        const score = Number(entry.obtainedMarks);
        if (Number.isNaN(score) || score < 0 || score > max) {
          throw new Error(`Invalid marks for student ${entry.studentId}: must be between 0 and ${max}.`);
        }

        const existing = db.marks.find(
          (m) => m.studentId === entry.studentId &&
                 m.subjectId === subjectId &&
                 m.assessmentName === assessmentName
        );
        if (existing) {
          existing.obtainedMarks = score;
          existing.maxMarks = max;
          existing.updatedAt = new Date().toISOString().slice(0, 10);
        } else {
          db.marks.push({
            id: generateId('MRK'),
            studentId: entry.studentId,
            subjectId,
            assessmentName,
            maxMarks: max,
            obtainedMarks: score,
            updatedAt: new Date().toISOString().slice(0, 10)
          });
        }
      }

      storageService.saveDatabase(db);
      return { updatedCount: entries.length };
    });
  },

  async getClasses() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return (db.classes || []).map((cls) => {
        const course = db.courses.find((c) => c.id === cls.courseId);
        const subject = db.subjects.find((s) => s.id === cls.subjectId);
        const assignment = db.facultyAssignments.find((a) => a.subjectId === cls.subjectId && a.section === cls.section);
        const faculty = assignment ? db.faculty.find((f) => f.id === assignment.facultyId) : null;
        return {
          ...cls,
          courseCode: course?.code || '—',
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—',
          facultyName: faculty?.name || 'Unassigned',
          enrolledCount: db.enrollments.filter((e) => e.subjectId === cls.subjectId).length
        };
      });
    });
  },

  async createClass(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const sub = db.subjects.find((s) => s.id === payload.subjectId && s.status !== 'Archived');
      if (!sub) throw new Error('Valid active subject is required.');
      const section = String(payload.section || 'A').trim().toUpperCase();
      const session = String(payload.academicSession || db.systemConfig.academicTerm).trim();

      const dup = (db.classes || []).some(
        (c) => c.courseId === sub.courseId &&
               Number(c.semester) === Number(sub.semester) &&
               c.section === section &&
               c.subjectId === sub.id &&
               c.academicSession === session
      );
      if (dup) throw new Error('Duplicate class combination already exists.');

      const course = db.courses.find((c) => c.id === sub.courseId);
      const created = {
        id: generateId('CLS'),
        code: `${course?.code?.replace(/\s+/g, '') || 'CLS'}-S${sub.semester}-${section}-${sub.code}`,
        courseId: sub.courseId,
        semester: sub.semester,
        section,
        subjectId: sub.id,
        academicSession: session,
        status: 'Active'
      };
      if (!db.classes) db.classes = [];
      db.classes.push(created);
      storageService.saveDatabase(db);
      return created;
    });
  },

  async getEnrollments() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return db.enrollments.map((e) => {
        const student = db.students.find((s) => s.id === e.studentId);
        const subject = db.subjects.find((sub) => sub.id === e.subjectId);
        const course = student ? db.courses.find((c) => c.id === student.courseId) : null;
        return {
          ...e,
          studentName: student?.name || '—',
          rollNumber: student?.rollNumber || '—',
          courseCode: course?.code || '—',
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—'
        };
      });
    });
  },

  async addEnrollment({ studentId, subjectId }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const stu = db.students.find((s) => s.id === studentId && s.status !== 'Archived');
      const sub = db.subjects.find((s) => s.id === subjectId && s.status !== 'Archived');
      if (!stu || !sub) throw new Error('Active student and subject are required.');

      if (db.enrollments.some((e) => e.studentId === studentId && e.subjectId === subjectId)) {
        throw new Error('Student is already enrolled in this subject.');
      }

      const enrollment = {
        id: generateId('ENR'),
        studentId,
        subjectId,
        semester: sub.semester
      };
      db.enrollments.push(enrollment);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'ENROLLMENT_ADDED',
        targetEntity: enrollment.id,
        action: `Enrolled ${stu.name} (${stu.rollNumber}) in ${sub.code}`,
        summary: `${stu.id} -> ${sub.code}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ENROLLMENT_UPDATED, { studentId, subjectId, action: 'added' });
      return enrollment;
    });
  },

  async removeEnrollment(enrollmentId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const idx = db.enrollments.findIndex((e) => e.id === enrollmentId);
      if (idx === -1) throw new Error('Enrollment record not found.');
      const [removed] = db.enrollments.splice(idx, 1);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'ENROLLMENT_REMOVED',
        targetEntity: enrollmentId,
        action: `Removed enrollment ${removed.studentId} from ${removed.subjectId}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ENROLLMENT_UPDATED, { studentId: removed.studentId, subjectId: removed.subjectId, action: 'removed' });
      return removed;
    });
  },

  async saveTimetableSlot(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const sub = db.subjects.find((s) => s.id === payload.subjectId);
      const fac = db.faculty.find((f) => f.id === payload.facultyId);
      if (!sub || !fac) throw new Error('Valid subject and faculty member are required.');

      if (payload.endTime <= payload.startTime) {
        throw new Error('End time must be strictly after start time.');
      }

      const overlaps = (a, b) => a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;

      for (const slot of db.timetables) {
        if (payload.id && slot.id === payload.id) continue;
        if (!overlaps(slot, payload)) continue;

        if (slot.facultyId === payload.facultyId) {
          throw new Error(`Faculty conflict: ${fac.name} already has a class on ${slot.day} (${slot.startTime}–${slot.endTime}).`);
        }
        if (slot.room.trim().toLowerCase() === payload.room.trim().toLowerCase()) {
          throw new Error(`Classroom conflict: ${slot.room} is already booked on ${slot.day} (${slot.startTime}–${slot.endTime}).`);
        }
        if (slot.courseId === sub.courseId && Number(slot.semester) === Number(sub.semester)) {
          throw new Error(`Student group conflict: Sem ${sub.semester} already has a class on ${slot.day} (${slot.startTime}–${slot.endTime}).`);
        }
      }

      if (payload.id) {
        const idx = db.timetables.findIndex((t) => t.id === payload.id);
        if (idx === -1) throw new Error('Timetable slot not found.');
        db.timetables[idx] = {
          ...db.timetables[idx],
          ...payload,
          courseId: sub.courseId,
          semester: sub.semester,
          room: payload.room.trim()
        };
        storageService.saveDatabase(db);
        return db.timetables[idx];
      }

      const created = {
        id: generateId('TT'),
        day: payload.day,
        startTime: payload.startTime,
        endTime: payload.endTime,
        subjectId: sub.id,
        facultyId: fac.id,
        room: payload.room.trim(),
        courseId: sub.courseId,
        semester: sub.semester
      };
      db.timetables.push(created);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'TIMETABLE_UPDATED',
        targetEntity: created.id,
        action: `Added timetable slot ${sub.code} (${created.day} ${created.startTime}–${created.endTime})`,
        summary: `Historical attendance sessions unaffected`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.TIMETABLE_UPDATED, { slotId: created.id, subjectId: sub.id, facultyId: fac.id });
      return created;
    });
  },

  async removeTimetableSlot(slotId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      db.timetables = db.timetables.filter((t) => t.id !== slotId);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'TIMETABLE_UPDATED',
        targetEntity: slotId,
        action: `Removed timetable slot ${slotId}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.TIMETABLE_UPDATED, { slotId, removed: true });
      return { deletedId: slotId };
    });
  }
};
