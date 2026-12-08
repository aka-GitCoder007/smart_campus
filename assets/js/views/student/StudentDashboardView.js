import { ROUTES } from '../../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate, animateCountUps } from '../../utils/formatters.js';
import { studentService } from '../../services/studentService.js';
import { academicService } from '../../services/academicService.js';
import { attendanceService } from '../../services/attendanceService.js';
import { announcementService } from '../../services/announcementService.js';
import { ticketService } from '../../services/ticketService.js';
import { campusService } from '../../services/campusService.js';
import { StatCard, BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { renderChart } from '../../components/ChartWrapper.js';
import { EmptyState, SkeletonLoader } from '../../components/States.js';
import { openModal } from '../../components/Modal.js';

function getTimeBasedGreeting(now = new Date()) {
  const hr = now.getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getSlotStatus(startTime, endTime, now = new Date()) {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (currentMins < startMins) return 'Upcoming';
  if (currentMins <= endMins) return 'Ongoing';
  return 'Completed';
}

function getDaysRemainingLabel(isoDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate}T00:00:00`);
  const diffDays = Math.round((target - today) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'In 1 day';
  if (diffDays > 1) return `In ${diffDays} days`;
  return `${Math.abs(diffDays)}d ago`;
}

export async function renderStudentDashboardView({ user, onBadgesRefresh }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const profileRes = await studentService.getProfile(user.id);
  if (!profileRes.ok) {
    main.innerHTML = EmptyState({
      icon: 'user-x',
      title: 'Student profile unavailable',
      description: profileRes.error || 'Could not locate linked student record.'
    });
    refreshIcons(main);
    return;
  }

  const student = profileRes.data;
  const now = new Date();
  const todayName = now.toLocaleDateString('en-US', { weekday: 'long' });
  const formattedToday = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  const [subjectsRes, attSummaryRes, attRecordsRes, annRes, ticketRes, timetableRes, eventsRes] = await Promise.all([
    academicService.getSubjects({ studentId: student.id }),
    attendanceService.getStudentSummary(student.id),
    attendanceService.getStudentRecords(student.id),
    announcementService.getAll({ status: 'Published', audience: 'Students', studentId: student.id }),
    ticketService.getAll({ studentId: student.id }),
    academicService.getTimetable({ courseId: student.courseId, semester: student.semester, day: todayName }),
    campusService.getEvents()
  ]);

  const subjects = subjectsRes.ok ? subjectsRes.data : [];
  const attSummary = attSummaryRes.ok ? attSummaryRes.data : { overallPercentage: 0, totalAttended: 0, totalConducted: 0, bySubject: [] };
  const attRecords = attRecordsRes.ok ? attRecordsRes.data : [];
  const announcements = annRes.ok ? annRes.data : [];
  const tickets = ticketRes.ok ? ticketRes.data : [];
  const todaysClasses = (timetableRes.ok ? timetableRes.data : []).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const events = eventsRes.ok ? eventsRes.data : [];

  const unreadCount = announcements.filter((a) => !a.readByUserIds?.includes(user.id)).length;
  const activeTickets = tickets.filter((t) => t.status === 'Open' || t.status === 'In Progress');
  const firstName = student.name.split(/\s+/)[0] || student.name;

  main.innerHTML = `
    <div class="d-flex flex-column gap-4">
      <!-- 5.1 Personalized Hero Banner -->
      <section class="dc-student-hero dc-stagger-1" aria-label="Student welcome banner">
        <div class="dc-student-hero-shapes" aria-hidden="true">
          <span class="dc-student-hero-orb" style="width:280px;height:280px;top:-90px;right:-60px;"></span>
          <span class="dc-student-hero-orb" style="width:160px;height:160px;bottom:-60px;left:18%;"></span>
        </div>
        <div class="dc-student-hero-content">
          <div class="dc-student-hero-meta">
            ${renderIcon('calendar', 13)}
            <span>${escapeHtml(formattedToday)}</span>
            <span aria-hidden="true">•</span>
            <span>${escapeHtml(student.courseCode)} • Semester ${escapeHtml(student.semester)}</span>
          </div>
          <h1 class="text-page-title mb-2" style="color:#FFFFFF;">
            ${escapeHtml(getTimeBasedGreeting(now))}, ${escapeHtml(firstName)}!
          </h1>
          <p class="mb-0" style="color:var(--color-soft-lavender);font-size:0.9375rem;">
            Here’s what’s happening on campus today. Stay consistent with your classes and reach out to Student Support whenever you need help.
          </p>
        </div>
        <div class="dc-student-hero-svg" aria-hidden="true">
          <svg viewBox="0 0 220 130" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-100 h-auto">
            <rect x="14" y="20" width="192" height="92" rx="14" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)"/>
            <rect x="30" y="38" width="70" height="8" rx="4" fill="rgba(224,231,255,0.75)"/>
            <rect x="30" y="54" width="112" height="6" rx="3" fill="rgba(255,255,255,0.3)"/>
            <circle cx="170" cy="54" r="18" fill="rgba(224,231,255,0.22)" stroke="rgba(255,255,255,0.35)"/>
            <path d="M163 54L168 59L178 49" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            <rect x="30" y="76" width="46" height="20" rx="6" fill="rgba(255,255,255,0.2)"/>
            <rect x="84" y="76" width="46" height="20" rx="6" fill="rgba(255,255,255,0.14)"/>
            <rect x="138" y="76" width="46" height="20" rx="6" fill="rgba(255,255,255,0.14)"/>
          </svg>
        </div>
      </section>

      <!-- 5.2 Four Statistics Cards -->
      <section class="dc-bento-grid" aria-label="Student summary statistics">
        <a href="#/${ROUTES.STUDENT_ATTENDANCE}" class="dc-span-3 dc-stat-link dc-stagger-1">
          ${StatCard({
            label: 'Overall Attendance',
            value: attSummary.overallPercentage,
            suffix: '%',
            decimals: 1,
            icon: 'calendar-check',
            tone: attSummary.isBelowThreshold ? 'warning' : 'success',
            trend: `${attSummary.totalAttended} of ${attSummary.totalConducted} classes attended`
          })}
        </a>
        <a href="#/${ROUTES.STUDENT_ACADEMICS}" class="dc-span-3 dc-stat-link dc-stagger-2">
          ${StatCard({
            label: 'Enrolled Subjects',
            value: subjects.length,
            icon: 'book-open',
            tone: 'indigo',
            trend: `Semester ${student.semester} active courses`
          })}
        </a>
        <a href="#/${ROUTES.STUDENT_ANNOUNCEMENTS}" class="dc-span-3 dc-stat-link dc-stagger-3">
          ${StatCard({
            label: 'Unread Notices',
            value: unreadCount,
            icon: 'megaphone',
            tone: unreadCount > 0 ? 'warning' : 'indigo',
            trend: `${announcements.length} total campus notices`
          })}
        </a>
        <a href="#/${ROUTES.STUDENT_SUPPORT}" class="dc-span-3 dc-stat-link dc-stagger-4">
          ${StatCard({
            label: 'Active Support Tickets',
            value: activeTickets.length,
            icon: 'life-buoy',
            tone: activeTickets.length > 0 ? 'indigo' : 'success',
            trend: `${tickets.length} total submitted requests`
          })}
        </a>
      </section>

      <!-- 5.3 Attendance Analytics & 5.4 Today's Classes -->
      <div class="dc-bento-grid">
        ${BentoCard({
          title: 'Attendance Analytics',
          subtitle: 'Derived directly from recorded mock attendance sessions',
          spanClass: 'dc-span-8',
          headerActionHtml: `
            <div class="d-flex flex-wrap align-items-center gap-2">
              <select id="dash-att-range" class="form-select form-select-sm" style="width:auto;" aria-label="Filter attendance analytics date range">
                <option value="all">All Recorded Dates</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </select>
              <a href="#/${ROUTES.STUDENT_ATTENDANCE}" class="btn btn-sm btn-dc-secondary">View details</a>
            </div>
          `,
          bodyHtml: `
            <div class="dc-chart-container">
              <canvas id="dash-attendance-chart" aria-label="Student subject-wise attendance bar chart"></canvas>
            </div>
            <p id="dash-chart-summary" class="text-caption mt-3 mb-0"></p>
          `
        })}

        ${BentoCard({
          title: `Today’s Classes (${todayName})`,
          subtitle: 'Live status based on local device time',
          spanClass: 'dc-span-4',
          headerActionHtml: `<a href="#/${ROUTES.STUDENT_ACADEMICS}" class="btn btn-sm btn-dc-ghost">Timetable</a>`,
          bodyHtml: todaysClasses.length === 0
            ? EmptyState({
                icon: 'calendar-off',
                title: 'No classes today',
                description: 'You have no classes scheduled today.'
              })
            : `
              <div class="dc-timeline">
                ${todaysClasses.map((cls) => {
                  const status = getSlotStatus(cls.startTime, cls.endTime, now);
                  const tone = status === 'Ongoing' ? 'indigo' : status === 'Completed' ? 'success' : 'warning';
                  return `
                    <div class="dc-timeline-item">
                      <span class="dc-timeline-dot tone-${tone}" aria-hidden="true"></span>
                      <div class="d-flex align-items-center justify-content-between gap-2">
                        <span class="fw-semibold">${escapeHtml(cls.subjectCode)} — ${escapeHtml(cls.subjectName)}</span>
                        ${StatusBadge({ label: status })}
                      </div>
                      <div class="text-caption">${escapeHtml(cls.startTime)} – ${escapeHtml(cls.endTime)} • ${escapeHtml(cls.room)}</div>
                      <div class="text-caption">${escapeHtml(cls.facultyName)}</div>
                    </div>
                  `;
                }).join('')}
              </div>
            `
        })}
      </div>

      <!-- 5.5 Recent Announcements, 5.6 Upcoming Events, 5.7 Quick Actions -->
      <div class="dc-bento-grid">
        ${BentoCard({
          title: 'Recent Announcements',
          subtitle: 'Click any notice to read details and update read state',
          spanClass: 'dc-span-5',
          headerActionHtml: `<a href="#/${ROUTES.STUDENT_ANNOUNCEMENTS}" class="btn btn-sm btn-dc-secondary">View all</a>`,
          bodyHtml: announcements.length === 0
            ? EmptyState({ icon: 'bell-off', title: "You're all caught up", description: 'No campus announcements available.' })
            : `
              <div class="d-flex flex-column gap-2">
                ${announcements.slice(0, 3).map((ann) => {
                  const isUnread = !ann.readByUserIds?.includes(user.id);
                  return `
                    <button
                      type="button"
                      class="btn text-start p-3 rounded-3 border w-100 d-flex flex-column align-items-stretch gap-1"
                      style="border-color:var(--color-border);background:${isUnread ? 'var(--unread-tint)' : 'var(--color-surface)'};"
                      data-dash-open-ann="${escapeHtml(ann.id)}"
                    >
                      <div class="d-flex align-items-center justify-content-between gap-2 w-100 flex-wrap">
                        <div class="d-flex align-items-center gap-2 flex-wrap">
                          ${StatusBadge({ label: ann.category, tone: 'indigo', showDot: false })}
                          ${StatusBadge({ label: ann.priority })}
                        </div>
                        <span class="text-caption flex-shrink-0">${isUnread ? '<strong style="color:var(--color-primary-text-accessible);">Unread</strong>' : 'Read'}</span>
                      </div>
                      <div class="fw-semibold mt-1 text-wrap" style="color:var(--color-text-primary);">${escapeHtml(ann.title)}</div>
                      <div class="text-caption">${escapeHtml(formatDate(ann.publishedAt))} • ${escapeHtml(ann.authorName)}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            `
        })}

        ${BentoCard({
          title: 'Upcoming Academic Events',
          subtitle: 'Institutional calendar milestones',
          spanClass: 'dc-span-4',
          headerActionHtml: `<a href="#/${ROUTES.STUDENT_CAMPUS_INFO}" class="btn btn-sm btn-dc-ghost">Calendar</a>`,
          bodyHtml: events.length === 0
            ? EmptyState({ icon: 'calendar', title: 'No upcoming events', description: 'Check back later for academic dates.' })
            : `
              <div class="d-flex flex-column gap-2">
                ${events.slice(0, 3).map((ev) => `
                  <div class="d-flex align-items-center justify-content-between gap-2 p-2 rounded-3 border" style="border-color:var(--color-border);min-width:0;">
                    <div class="flex-grow-1" style="min-width:0;">
                      <div class="fw-semibold text-truncate" title="${escapeHtml(ev.title)}">${escapeHtml(ev.title)}</div>
                      <div class="text-caption text-truncate">${escapeHtml(formatDate(ev.date))} • ${escapeHtml(ev.category)}</div>
                    </div>
                    <span class="flex-shrink-0">${StatusBadge({ label: getDaysRemainingLabel(ev.date), tone: 'indigo', showDot: false })}</span>
                  </div>
                `).join('')}
              </div>
            `
        })}

        ${BentoCard({
          title: 'Quick Actions',
          subtitle: 'Frequent student shortcuts',
          spanClass: 'dc-span-3',
          bodyHtml: `
            <div class="dc-quick-actions-grid">
              <a href="#/${ROUTES.STUDENT_ACADEMICS}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('calendar-days', 17)}</span>
                <span>View Timetable</span>
              </a>
              <a href="#/${ROUTES.STUDENT_ATTENDANCE}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('check-square', 17)}</span>
                <span>Check Attendance</span>
              </a>
              <a href="#/${ROUTES.STUDENT_SUPPORT}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('life-buoy', 17)}</span>
                <span>Create Ticket</span>
              </a>
              <a href="#/${ROUTES.STUDENT_PROFILE}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('user-cog', 17)}</span>
                <span>Edit Profile</span>
              </a>
            </div>
          `
        })}
      </div>

      <!-- 5.8 Support Banner -->
      <section class="dc-support-banner" aria-label="Student support banner">
        <div class="d-flex align-items-center gap-3">
          <span class="dc-stat-icon tone-indigo">${renderIcon('headphones', 22)}</span>
          <div>
            <h2 class="dc-card-title mb-1">Need assistance?</h2>
            <p class="text-secondary-dc mb-0">Submit a support ticket for academic records, attendance queries, IT help, or campus facilities.</p>
          </div>
        </div>
        <a href="#/${ROUTES.STUDENT_SUPPORT}" class="btn btn-dc-primary">
          ${renderIcon('plus-circle', 16)}
          <span>Create Support Request</span>
        </a>
      </section>
    </div>
  `;

  refreshIcons(main);
  animateCountUps(main);

  // Render Attendance Analytics Chart with date filter
  async function updateAttendanceChart(rangeKey) {
    let dateFrom = null;
    if (rangeKey === '7d') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      dateFrom = d.toISOString().slice(0, 10);
    } else if (rangeKey === '30d') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      dateFrom = d.toISOString().slice(0, 10);
    }

    const filteredRes = dateFrom
      ? await attendanceService.getStudentSummary(student.id, { dateFrom })
      : { ok: true, data: attSummary };
    const summary = filteredRes.ok ? filteredRes.data : attSummary;

    const labels = summary.bySubject.map((s) => s.subjectCode);
    const values = summary.bySubject.map((s) => s.percentage);

    renderChart('dash-attendance-chart', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Attendance %',
            data: values,
            backgroundColor: values.map((v, idx) =>
              summary.bySubject[idx]?.conducted > 0 && v < summary.threshold ? '#D97706' : '#4F46E5'
            ),
            borderRadius: 8,
            maxBarThickness: 44
          }
        ]
      },
      options: {
        scales: {
          y: { beginAtZero: true, max: 100, grid: { color: '#E2E8F0' } },
          x: { grid: { display: false } }
        }
      }
    });

    const summaryEl = main.querySelector('#dash-chart-summary');
    if (summaryEl) {
      summaryEl.textContent = summary.totalConducted > 0
        ? `Accessible summary: ${summary.overallPercentage}% overall (${summary.totalAttended}/${summary.totalConducted} recorded sessions). Demo threshold indicator: ${summary.threshold}%.`
        : 'No recorded attendance sessions within the selected date range.';
    }
  }

  updateAttendanceChart('all');
  main.querySelector('#dash-att-range')?.addEventListener('change', (e) => {
    updateAttendanceChart(e.target.value);
  });

  // Recent Announcement Detail Modal + Mark as Read synchronization
  main.querySelectorAll('[data-dash-open-ann]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ann = announcements.find((a) => a.id === btn.dataset.dashOpenAnn);
      if (!ann) return;

      const wasUnread = !ann.readByUserIds?.includes(user.id);
      if (wasUnread) {
        await announcementService.markAsRead(ann.id, user.id);
      }

      openModal({
        title: ann.title,
        bodyHtml: `
          <div class="d-flex flex-wrap gap-2 mb-3">
            ${StatusBadge({ label: ann.category, tone: 'indigo', showDot: false })}
            ${StatusBadge({ label: ann.priority })}
          </div>
          <p class="text-body-sm mb-3">${escapeHtml(ann.content)}</p>
          <div class="text-caption text-secondary-dc border-top pt-3">
            Published by <strong>${escapeHtml(ann.authorName)}</strong> on ${escapeHtml(formatDate(ann.publishedAt))}
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close</button>`,
        onClose: () => {
          if (wasUnread && typeof onBadgesRefresh === 'function') {
            onBadgesRefresh();
          }
        }
      });
    });
  });
}
