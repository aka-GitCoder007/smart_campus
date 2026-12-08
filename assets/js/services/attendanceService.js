import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId, guardDuplicateSubmission } from './apiClient.js';
import { storageService } from './storageService.js';
import { formatPercentage } from '../utils/formatters.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const attendanceService = {
  async getRecords(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      let sessions = db.attendance.map((session) => {
        const subject = db.subjects.find((s) => s.id === session.subjectId);
        return {
          ...session,
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—'
        };
      });

      if (filters.subjectId) {
        sessions = sessions.filter((s) => s.subjectId === filters.subjectId);
      }
      if (filters.dateFrom) {
        sessions = sessions.filter((s) => s.date >= filters.dateFrom);
      }
      if (filters.dateTo) {
        sessions = sessions.filter((s) => s.date <= filters.dateTo);
      }
      return sessions;
    });
  },

  async getStudentRecords(studentId, filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const rows = [];

      for (const session of db.attendance) {
        const entry = session.records.find((r) => r.studentId === studentId);
        if (!entry) continue;
        if (filters.subjectId && filters.subjectId !== 'ALL' && session.subjectId !== filters.subjectId) continue;
        if (filters.status && filters.status !== 'ALL' && entry.status !== filters.status) continue;
        if (filters.dateFrom && session.date < filters.dateFrom) continue;
        if (filters.dateTo && session.date > filters.dateTo) continue;

        const subject = db.subjects.find((s) => s.id === session.subjectId);
        const faculty = db.faculty.find((f) => f.id === session.markedByFacultyId);
        rows.push({
          id: `${session.id}-${studentId}`,
          sessionId: session.id,
          date: session.date,
          sessionSlot: session.sessionSlot,
          subjectId: session.subjectId,
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—',
          facultyName: faculty?.name || '—',
          status: entry.status
        });
      }

      rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      return rows;
    });
  },

  async getStudentSummary(studentId, filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const threshold = db.systemConfig.lowAttendanceThreshold;
      const enrolledSubjectIds = db.enrollments
        .filter((e) => e.studentId === studentId)
        .map((e) => e.subjectId);

      let totalConducted = 0;
      let totalAttended = 0;
      const bySubject = [];

      for (const subjectId of enrolledSubjectIds) {
        if (filters.subjectId && filters.subjectId !== 'ALL' && subjectId !== filters.subjectId) continue;
        const subject = db.subjects.find((s) => s.id === subjectId);
        const assignment = db.facultyAssignments.find((a) => a.subjectId === subjectId);
        const faculty = assignment ? db.faculty.find((f) => f.id === assignment.facultyId) : null;
        let sessions = db.attendance.filter((a) => a.subjectId === subjectId);

        if (filters.dateFrom) sessions = sessions.filter((a) => a.date >= filters.dateFrom);
        if (filters.dateTo) sessions = sessions.filter((a) => a.date <= filters.dateTo);

        let conducted = 0;
        let attended = 0;

        for (const session of sessions) {
          const rec = session.records.find((r) => r.studentId === studentId);
          if (rec) {
            conducted += 1;
            if (rec.status === 'Present') attended += 1;
          }
        }

        totalConducted += conducted;
        totalAttended += attended;
        const percentage = formatPercentage(attended, conducted);
        bySubject.push({
          subjectId,
          subjectCode: subject?.code || '—',
          subjectName: subject?.name || '—',
          facultyName: faculty?.name || 'Unassigned',
          conducted,
          attended,
          missed: conducted - attended,
          percentage,
          isBelowThreshold: conducted > 0 && percentage < threshold
        });
      }

      const overallPercentage = formatPercentage(totalAttended, totalConducted);
      return {
        threshold,
        totalConducted,
        totalAttended,
        totalMissed: totalConducted - totalAttended,
        overallPercentage,
        isBelowThreshold: totalConducted > 0 && overallPercentage < threshold,
        bySubject
      };
    });
  },

  async getSummary(studentId, filters = {}) {
    return this.getStudentSummary(studentId, filters);
  },

  async getClassSessions({ subjectId, date }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const targetDate = new Date(`${date}T00:00:00`);
      const dayName = Number.isNaN(targetDate.getTime())
        ? null
        : targetDate.toLocaleDateString('en-US', { weekday: 'long' });

      const scheduledSlots = db.timetables
        .filter((t) => t.subjectId === subjectId && (!dayName || t.day === dayName))
        .map((t) => `${t.startTime} - ${t.endTime}`);

      const existingForDate = db.attendance
        .filter((a) => a.subjectId === subjectId && a.date === date)
        .map((a) => a.sessionSlot);

      const allSlots = Array.from(new Set([...scheduledSlots, ...existingForDate]));
      if (allSlots.length === 0) {
        allSlots.push('09:00 - 10:00', '11:30 - 12:30');
      }

      return allSlots.map((slot) => ({
        sessionSlot: slot,
        isScheduled: scheduledSlots.includes(slot),
        alreadyMarked: existingForDate.includes(slot)
      }));
    }, { delayMs: 40 });
  },

  async getSessionRecords({ subjectId, date, sessionSlot, facultyId }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (facultyId) {
        const ownsClass = db.facultyAssignments.some(
          (a) => a.facultyId === facultyId && a.subjectId === subjectId
        );
        if (!ownsClass) throw new Error('Unauthorized: class not assigned to this faculty member.');
      }

      const enrolledIds = db.enrollments
        .filter((e) => e.subjectId === subjectId)
        .map((e) => e.studentId);

      const enrolledStudents = db.students
        .filter((s) => enrolledIds.includes(s.id) && s.status !== 'Inactive')
        .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));

      const existingSession = db.attendance.find(
        (a) => a.subjectId === subjectId && a.date === date && a.sessionSlot === sessionSlot
      );

      return {
        existingSession: existingSession || null,
        canEditExisting: Boolean(db.systemConfig.allowFacultyAttendanceEdit),
        students: enrolledStudents.map((s) => {
          const existingRec = existingSession?.records.find((r) => r.studentId === s.id);
          return {
            studentId: s.id,
            rollNumber: s.rollNumber,
            name: s.name,
            status: existingRec ? existingRec.status : null // Unmarked initially unless existing
          };
        })
      };
    });
  },

  async saveSessionRecords({ subjectId, date, sessionSlot, markedByFacultyId, records }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const todayIso = new Date().toISOString().slice(0, 10);
      if (date > todayIso) {
        throw new Error('Future attendance sessions cannot be submitted as completed.');
      }

      const ownsClass = db.facultyAssignments.some(
        (a) => a.facultyId === markedByFacultyId && a.subjectId === subjectId
      );
      if (!ownsClass) {
        throw new Error('Unauthorized: cannot submit attendance for an unassigned class.');
      }

      const unmarked = records.filter((r) => r.status !== 'Present' && r.status !== 'Absent');
      if (unmarked.length > 0) {
        throw new Error(`Cannot save: ${unmarked.length} student(s) remain unmarked.`);
      }

      // Deduplicate by studentId to enforce unique relationship (student <-> class session)
      const uniqueMap = new Map();
      for (const r of records) {
        uniqueMap.set(r.studentId, { studentId: r.studentId, status: r.status });
      }
      const cleanRecords = Array.from(uniqueMap.values());

      const existingIdx = db.attendance.findIndex(
        (a) => a.subjectId === subjectId && a.date === date && a.sessionSlot === sessionSlot
      );

      const subject = db.subjects.find((s) => s.id === subjectId);
      const faculty = db.faculty.find((f) => f.id === markedByFacultyId);
      const actorName = faculty?.name || markedByFacultyId;

      if (existingIdx !== -1) {
        if (!db.systemConfig.allowFacultyAttendanceEdit) {
          throw new Error(`Attendance for ${date} (${sessionSlot}) already exists and editing is disabled by policy.`);
        }
        db.attendance[existingIdx].records = cleanRecords;
        db.attendance[existingIdx].markedByFacultyId = markedByFacultyId;
        validationService.appendActivityLog(db, {
          actorId: faculty?.userId || markedByFacultyId,
          actor: actorName,
          actorRole: ROLES.FACULTY,
          actionType: 'ATTENDANCE_UPDATED',
          targetEntity: db.attendance[existingIdx].id,
          action: `Updated attendance for ${subject?.code || subjectId} (${date}, ${sessionSlot})`,
          summary: `${cleanRecords.length} student records updated`
        });
        storageService.saveDatabase(db);
        appEvents.emit(APP_EVENTS.ATTENDANCE_UPDATED, { subjectId, date, sessionSlot, updated: true });
        return { session: db.attendance[existingIdx], updated: true };
      }

      guardDuplicateSubmission(`att:${subjectId}:${date}:${sessionSlot}`, 1200);
      const newSession = {
        id: generateId('ATT'),
        subjectId,
        date,
        sessionSlot,
        markedByFacultyId,
        records: cleanRecords
      };

      db.attendance.push(newSession);
      validationService.appendActivityLog(db, {
        actorId: faculty?.userId || markedByFacultyId,
        actor: actorName,
        actorRole: ROLES.FACULTY,
        actionType: 'ATTENDANCE_SUBMITTED',
        targetEntity: newSession.id,
        action: `Marked attendance for ${subject?.code || subjectId} (${date}, ${sessionSlot})`,
        summary: `${cleanRecords.length} student records saved`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ATTENDANCE_UPDATED, { subjectId, date, sessionSlot, updated: false });
      return { session: newSession, updated: false };
    });
  },

  async saveRecords({ subjectId, date, sessionSlot, markedByFacultyId, records }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const duplicate = db.attendance.some(
        (a) => a.subjectId === subjectId && a.date === date && a.sessionSlot === sessionSlot
      );
      if (duplicate) {
        throw new Error(`Attendance for ${date} (${sessionSlot}) has already been submitted.`);
      }

      const newSession = {
        id: generateId('ATT'),
        subjectId,
        date,
        sessionSlot,
        markedByFacultyId,
        records
      };

      db.attendance.push(newSession);
      db.activityLogs.unshift({
        id: generateId('ACT'),
        actor: markedByFacultyId,
        action: `Marked attendance for ${subjectId} on ${date}`,
        timestamp: new Date().toISOString()
      });
      storageService.saveDatabase(db);
      return newSession;
    });
  },

  async getInstitutionSummary(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const threshold = db.systemConfig.lowAttendanceThreshold;

      let sessions = db.attendance.map((sess) => {
        const sub = db.subjects.find((s) => s.id === sess.subjectId);
        const dept = sub ? db.departments.find((d) => d.id === sub.departmentId) : null;
        const course = sub ? db.courses.find((c) => c.id === sub.courseId) : null;
        const fac = db.faculty.find((f) => f.id === sess.markedByFacultyId);
        const presentCount = sess.records.filter((r) => r.status === 'Present').length;
        const absentCount = sess.records.filter((r) => r.status === 'Absent').length;
        return {
          ...sess,
          departmentId: sub?.departmentId || null,
          departmentCode: dept?.code || '—',
          courseId: sub?.courseId || null,
          courseCode: course?.code || '—',
          subjectCode: sub?.code || '—',
          subjectName: sub?.name || '—',
          facultyName: fac?.name || '—',
          presentCount,
          absentCount,
          recordedCount: presentCount + absentCount,
          submissionStatus: 'Submitted'
        };
      });

      if (filters.departmentId && filters.departmentId !== 'ALL') {
        sessions = sessions.filter((s) => s.departmentId === filters.departmentId);
      }
      if (filters.subjectId && filters.subjectId !== 'ALL') {
        sessions = sessions.filter((s) => s.subjectId === filters.subjectId);
      }
      if (filters.dateFrom) sessions = sessions.filter((s) => s.date >= filters.dateFrom);
      if (filters.dateTo) sessions = sessions.filter((s) => s.date <= filters.dateTo);

      let totalRecorded = 0;
      let totalPresent = 0;
      let totalAbsent = 0;
      for (const s of sessions) {
        totalRecorded += s.recordedCount;
        totalPresent += s.presentCount;
        totalAbsent += s.absentCount;
      }

      const overallPercentage = formatPercentage(totalPresent, totalRecorded);

      // Missing attendance submissions for today's scheduled slots
      const today = new Date();
      const todayIso = today.toISOString().slice(0, 10);
      const todayName = today.toLocaleDateString('en-US', { weekday: 'long' });
      const missingSessions = db.timetables
        .filter((tt) => tt.day === todayName)
        .filter((tt) => {
          const slot = `${tt.startTime} - ${tt.endTime}`;
          return !db.attendance.some((a) => a.subjectId === tt.subjectId && a.date === todayIso && a.sessionSlot === slot);
        })
        .map((tt) => {
          const sub = db.subjects.find((s) => s.id === tt.subjectId);
          const fac = db.faculty.find((f) => f.id === tt.facultyId);
          return {
            date: todayIso,
            sessionSlot: `${tt.startTime} - ${tt.endTime}`,
            subjectId: tt.subjectId,
            subjectCode: sub?.code || '—',
            subjectName: sub?.name || '—',
            facultyName: fac?.name || '—',
            submissionStatus: 'Missing'
          };
        });

      const byDepartment = db.departments.map((d) => {
        const deptSessions = sessions.filter((s) => s.departmentId === d.id);
        let rec = 0;
        let pres = 0;
        deptSessions.forEach((s) => { rec += s.recordedCount; pres += s.presentCount; });
        return { code: d.code, name: d.name, percentage: formatPercentage(pres, rec), recorded: rec };
      });

      const bySubject = db.subjects.map((sub) => {
        const subSessions = sessions.filter((s) => s.subjectId === sub.id);
        let rec = 0;
        let pres = 0;
        subSessions.forEach((s) => { rec += s.recordedCount; pres += s.presentCount; });
        return { code: sub.code, name: sub.name, percentage: formatPercentage(pres, rec), recorded: rec };
      }).filter((x) => x.recorded > 0);

      return {
        threshold,
        totalRecorded,
        totalPresent,
        totalAbsent,
        overallPercentage,
        missingCount: missingSessions.length,
        missingSessions,
        sessions: sessions.sort((a, b) => (a.date < b.date ? 1 : -1)),
        byDepartment,
        bySubject,
        corrections: db.attendanceCorrections || []
      };
    });
  },

  async getSessionDetails(sessionId) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const session = db.attendance.find((a) => a.id === sessionId);
      if (!session) throw new Error('Attendance session not found.');
      const subject = db.subjects.find((s) => s.id === session.subjectId);
      const faculty = db.faculty.find((f) => f.id === session.markedByFacultyId);
      return {
        ...session,
        subjectCode: subject?.code || '—',
        subjectName: subject?.name || '—',
        facultyName: faculty?.name || '—',
        allowCorrection: Boolean(db.systemConfig.allowAdminAttendanceCorrection),
        records: session.records.map((r) => {
          const stu = db.students.find((s) => s.id === r.studentId);
          return {
            ...r,
            studentName: stu?.name || r.studentId,
            rollNumber: stu?.rollNumber || '—'
          };
        })
      };
    });
  },

  async adminCorrectRecord({ sessionId, studentId, newStatus, reason, actorName = 'Administrator' }) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (!db.systemConfig.allowAdminAttendanceCorrection) {
        throw new Error('Administrative attendance corrections are disabled in Academic Preferences.');
      }
      if (!reason || String(reason).trim().length < 5) {
        throw new Error('A correction reason (minimum 5 characters) is required.');
      }
      const session = db.attendance.find((a) => a.id === sessionId);
      if (!session) throw new Error('Attendance session not found.');
      const entry = session.records.find((r) => r.studentId === studentId);
      if (!entry) throw new Error('Student entry not found.');

      const previousStatus = entry.status;
      if (previousStatus === newStatus) {
        throw new Error('New status matches current status.');
      }

      entry.status = newStatus;
      const now = new Date().toISOString();
      if (!db.attendanceCorrections) db.attendanceCorrections = [];
      const correction = {
        id: generateId('COR'),
        sessionId,
        studentId,
        previousStatus,
        newStatus,
        reason: String(reason).trim(),
        actorName,
        timestamp: now
      };
      db.attendanceCorrections.unshift(correction);
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: actorName,
        actorRole: ROLES.ADMIN,
        actionType: 'ATTENDANCE_CORRECTED',
        targetEntity: sessionId,
        action: `Corrected attendance (${studentId}: ${previousStatus} → ${newStatus})`,
        summary: correction.reason
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.ATTENDANCE_UPDATED, { sessionId, studentId, corrected: true });
      return correction;
    });
  },

  async correctRecord(sessionId, studentId, newStatus) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const session = db.attendance.find((a) => a.id === sessionId);
      if (!session) throw new Error('Attendance session not found.');
      const entry = session.records.find((r) => r.studentId === studentId);
      if (!entry) throw new Error('Student attendance entry not found.');
      entry.status = newStatus;
      storageService.saveDatabase(db);
      return session;
    });
  }
};
