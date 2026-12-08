import { TICKET_STATUS } from '../config/constants.js';
import { simulateRequest } from './apiClient.js';
import { storageService } from './storageService.js';
import { formatPercentage } from '../utils/formatters.js';

export const adminService = {
  async getDashboardSummary(filters = {}) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const deptFilter = filters.departmentId && filters.departmentId !== 'ALL' ? filters.departmentId : null;

      const students = deptFilter
        ? db.students.filter((s) => s.departmentId === deptFilter)
        : db.students;
      const faculty = deptFilter
        ? db.faculty.filter((f) => f.departmentId === deptFilter)
        : db.faculty;
      const activeStudents = students.filter((s) => s.status === 'Active' || s.status === 'Provisional');
      const activeFaculty = faculty.filter((f) => f.status === 'Active');
      const activeDepts = db.departments.filter((d) => d.status === 'Active');
      const activeCourses = db.courses.filter((c) => c.status === 'Active' && (!deptFilter || c.departmentId === deptFilter));

      // Institution-wide valid attendance ratio (never average department percentages)
      let totalRecorded = 0;
      let totalPresent = 0;
      const subjectDeptMap = new Map(db.subjects.map((s) => [s.id, s.departmentId]));

      for (const sess of db.attendance) {
        const sessDept = subjectDeptMap.get(sess.subjectId);
        if (deptFilter && sessDept !== deptFilter) continue;
        if (filters.dateFrom && sess.date < filters.dateFrom) continue;
        if (filters.dateTo && sess.date > filters.dateTo) continue;

        for (const rec of sess.records) {
          if (rec.status === 'Present' || rec.status === 'Absent') {
            totalRecorded += 1;
            if (rec.status === 'Present') totalPresent += 1;
          }
        }
      }

      const openTickets = db.supportTickets.filter(
        (t) => t.status === TICKET_STATUS.OPEN || t.status === TICKET_STATUS.IN_PROGRESS
      );

      // Enrollment by department
      const enrollmentByDepartment = db.departments.map((d) => ({
        departmentId: d.id,
        code: d.code,
        name: d.name,
        count: db.students.filter((s) => s.departmentId === d.id && s.status !== 'Archived').length
      }));

      // Attendance by department
      const attendanceByDepartment = db.departments.map((d) => {
        const deptSubIds = new Set(db.subjects.filter((s) => s.departmentId === d.id).map((s) => s.id));
        let recCount = 0;
        let presCount = 0;
        for (const sess of db.attendance) {
          if (!deptSubIds.has(sess.subjectId)) continue;
          for (const rec of sess.records) {
            if (rec.status === 'Present' || rec.status === 'Absent') {
              recCount += 1;
              if (rec.status === 'Present') presCount += 1;
            }
          }
        }
        return {
          departmentId: d.id,
          code: d.code,
          name: d.name,
          percentage: formatPercentage(presCount, recCount),
          recorded: recCount
        };
      });

      // Enrollment trend grouped by year-month
      const trendMap = new Map();
      for (const s of students) {
        const ym = (s.enrolledAt || '2024-08').slice(0, 7);
        trendMap.set(ym, (trendMap.get(ym) || 0) + 1);
      }
      const enrollmentTrend = Array.from(trendMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, count]) => ({ period, count }));

      // Ticket status distribution
      const ticketDistribution = [
        TICKET_STATUS.OPEN,
        TICKET_STATUS.IN_PROGRESS,
        TICKET_STATUS.RESOLVED,
        TICKET_STATUS.CLOSED
      ].map((status) => ({
        status,
        count: db.supportTickets.filter((t) => t.status === status).length
      }));

      // Action Required items
      const pendingApprovals = db.students.filter((s) => s.status === 'Pending Approval');
      const draftAnnouncements = db.announcements.filter((a) => a.status === 'Draft');

      const today = new Date();
      const todayIso = today.toISOString().slice(0, 10);
      const todayName = today.toLocaleDateString('en-US', { weekday: 'long' });
      const missingAttendance = db.timetables.filter((tt) => {
        if (tt.day !== todayName) return false;
        const slot = `${tt.startTime} - ${tt.endTime}`;
        return !db.attendance.some((a) => a.subjectId === tt.subjectId && a.date === todayIso && a.sessionSlot === slot);
      });

      return {
        institutionName: db.systemConfig.institutionName,
        academicTerm: db.systemConfig.academicTerm,
        threshold: Number(db.systemConfig.lowAttendanceThreshold ?? 75),
        kpis: {
          activeStudents: activeStudents.length,
          activeFaculty: activeFaculty.length,
          departments: activeDepts.length,
          activeCourses: activeCourses.length,
          overallAttendancePct: formatPercentage(totalPresent, totalRecorded),
          openSupportTickets: openTickets.length
        },
        charts: {
          enrollmentByDepartment,
          attendanceByDepartment,
          enrollmentTrend,
          ticketDistribution
        },
        actionRequired: {
          pendingApprovalsCount: pendingApprovals.length,
          unresolvedTicketsCount: openTickets.length,
          missingAttendanceCount: missingAttendance.length,
          draftAnnouncementsCount: draftAnnouncements.length
        },
        recentActivity: (db.activityLogs || []).slice(0, 8)
      };
    });
  },

  async getActivity() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return [...(db.activityLogs || [])];
    });
  }
};
