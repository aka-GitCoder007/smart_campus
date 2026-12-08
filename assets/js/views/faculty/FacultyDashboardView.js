import { ROUTES } from '../../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDateTime, animateCountUps } from '../../utils/formatters.js';
import { facultyService } from '../../services/facultyService.js';
import { StatCard, BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { renderChart } from '../../components/ChartWrapper.js';
import { EmptyState, SkeletonLoader } from '../../components/States.js';

function getGreeting(now = new Date()) {
  const hr = now.getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function getSlotStatus(startTime, endTime, now = new Date()) {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const cur = now.getHours() * 60 + now.getMinutes();
  if (cur < sh * 60 + sm) return 'Upcoming';
  if (cur <= eh * 60 + em) return 'Ongoing';
  return 'Completed';
}

export async function renderFacultyDashboardView({ user, onNavigate }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const profRes = await facultyService.getProfile(user.id);
  if (!profRes.ok) {
    main.innerHTML = EmptyState({ icon: 'user-x', title: 'Faculty profile unavailable', description: profRes.error });
    refreshIcons(main);
    return;
  }

  const faculty = profRes.data;
  const sumRes = await facultyService.getDashboardSummary(faculty.id);
  const summary = sumRes.ok ? sumRes.data : {
    assignedClassesCount: 0,
    assignedStudentsCount: 0,
    pendingAttendanceCount: 0,
    draftAssessmentsCount: 0,
    todaysSchedule: [],
    pendingAttendance: [],
    draftAssessments: [],
    classAttendanceOverview: [],
    recentActivity: []
  };

  const now = new Date();
  const formattedToday = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  main.innerHTML = `
    <div class="anim-page-enter d-flex flex-column gap-4">
      <!-- Productivity Welcome Banner -->
      <section class="dc-faculty-hero" aria-label="Faculty workspace overview">
        <div>
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            ${StatusBadge({ label: faculty.designation, tone: 'indigo', showDot: false })}
            <span class="text-caption">${escapeHtml(faculty.departmentName)} • ${escapeHtml(formattedToday)}</span>
          </div>
          <h1 class="text-page-title mb-1">${escapeHtml(getGreeting(now))}, ${escapeHtml(faculty.name)}</h1>
          <p class="text-secondary-dc mb-0">
            Manage today’s lectures, mark attendance sessions, enter assessment marks, and publish class notices.
          </p>
        </div>
        <div class="dc-faculty-hero-svg" aria-hidden="true">
          <svg viewBox="0 0 180 100" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-100 h-auto">
            <rect x="8" y="12" width="164" height="76" rx="12" stroke="var(--color-primary-indigo)" stroke-opacity="0.35" fill="var(--color-soft-lavender-50)"/>
            <rect x="24" y="28" width="64" height="8" rx="4" fill="var(--color-primary-indigo)" fill-opacity="0.7"/>
            <rect x="24" y="44" width="102" height="6" rx="3" fill="var(--color-text-secondary)" fill-opacity="0.3"/>
            <rect x="24" y="60" width="42" height="14" rx="5" fill="var(--color-primary)" fill-opacity="0.85"/>
            <rect x="74" y="60" width="42" height="14" rx="5" fill="var(--color-accent)" fill-opacity="0.5"/>
            <circle cx="144" cy="48" r="14" fill="var(--color-success-bg)" stroke="var(--color-success)"/>
            <path d="M138 48L142 52L150 44" stroke="var(--color-success)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
      </section>

      <!-- Four Productivity Stat Cards -->
      <section class="dc-bento-grid" aria-label="Teaching summary metrics">
        <a href="#/${ROUTES.FACULTY_CLASSES}" class="dc-span-3 dc-stat-link">
          ${StatCard({
            label: 'Assigned Classes',
            value: summary.assignedClassesCount,
            icon: 'presentation',
            tone: 'indigo',
            trend: 'Active semester sections'
          })}
        </a>
        <a href="#/${ROUTES.FACULTY_STUDENTS}" class="dc-span-3 dc-stat-link">
          ${StatCard({
            label: 'Assigned Students',
            value: summary.assignedStudentsCount,
            icon: 'users',
            tone: 'success',
            trend: 'Unique students across classes'
          })}
        </a>
        <a href="#/${ROUTES.FACULTY_ATTENDANCE}" class="dc-span-3 dc-stat-link">
          ${StatCard({
            label: 'Pending Attendance',
            value: summary.pendingAttendanceCount,
            icon: 'clipboard-check',
            tone: summary.pendingAttendanceCount > 0 ? 'warning' : 'success',
            trend: 'Unmarked sessions today'
          })}
        </a>
        <a href="#/${ROUTES.FACULTY_MARKS}" class="dc-span-3 dc-stat-link">
          ${StatCard({
            label: 'Draft Assessments',
            value: summary.draftAssessmentsCount,
            icon: 'award',
            tone: summary.draftAssessmentsCount > 0 ? 'warning' : 'indigo',
            trend: 'Awaiting marks or publication'
          })}
        </a>
      </section>

      <!-- Today's Teaching Schedule + Quick Actions / Pending Tasks -->
      <div class="dc-bento-grid">
        ${BentoCard({
          title: 'Today’s Teaching Schedule',
          subtitle: 'Quickly jump to attendance or marks for each scheduled session',
          spanClass: 'dc-span-8',
          headerActionHtml: `<a href="#/${ROUTES.FACULTY_CLASSES}" class="btn btn-sm btn-dc-secondary">All Classes</a>`,
          bodyHtml: summary.todaysSchedule.length === 0
            ? EmptyState({ icon: 'calendar-off', title: 'No lectures scheduled today', description: 'Use My Classes or Mark Attendance to review or log sessions.' })
            : `
              <div class="dc-table-wrap">
                <table class="dc-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Subject</th>
                      <th>Course / Sem</th>
                      <th>Room</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${summary.todaysSchedule.map((slot) => {
                      const status = getSlotStatus(slot.startTime, slot.endTime, now);
                      return `
                        <tr>
                          <td class="text-nowrap fw-medium">${escapeHtml(slot.startTime)}–${escapeHtml(slot.endTime)}</td>
                          <td>
                            <div class="fw-semibold">${escapeHtml(slot.subjectCode)}</div>
                            <div class="text-caption">${escapeHtml(slot.subjectName)}</div>
                          </td>
                          <td>${escapeHtml(slot.courseCode)} • Sem ${escapeHtml(slot.semester)} (${escapeHtml(slot.section)})</td>
                          <td>${escapeHtml(slot.room)}</td>
                          <td>${StatusBadge({ label: status })}</td>
                          <td>
                            <div class="d-flex flex-wrap gap-1">
                              <button type="button" class="btn btn-sm btn-dc-primary" data-fac-att="${escapeHtml(slot.subjectId)}">
                                ${slot.attendanceMarked ? 'View Att.' : 'Mark Att.'}
                              </button>
                              <button type="button" class="btn btn-sm btn-dc-secondary" data-fac-marks="${escapeHtml(slot.subjectId)}">Marks</button>
                              <button type="button" class="btn btn-sm btn-dc-ghost" data-fac-class="${escapeHtml(slot.subjectId)}">Class</button>
                            </div>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `
        })}

        ${BentoCard({
          title: 'Quick Actions & Pending Tasks',
          subtitle: 'Actionable shortcuts for today',
          spanClass: 'dc-span-4',
          bodyHtml: `
            <div class="d-flex flex-column gap-2 mb-4">
              <a href="#/${ROUTES.FACULTY_ATTENDANCE}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('clipboard-check', 16)}</span>
                <span>Mark Attendance</span>
              </a>
              <a href="#/${ROUTES.FACULTY_MARKS}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('award', 16)}</span>
                <span>Manage Marks</span>
              </a>
              <a href="#/${ROUTES.FACULTY_ANNOUNCEMENTS}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('megaphone', 16)}</span>
                <span>Create Announcement</span>
              </a>
              <a href="#/${ROUTES.FACULTY_STUDENTS}" class="dc-quick-action-btn">
                <span class="dc-quick-action-icon">${renderIcon('users', 16)}</span>
                <span>View Student Directory</span>
              </a>
            </div>

            <h3 class="dc-card-title mb-2">Pending Tasks</h3>
            <div class="d-flex flex-column gap-2">
              ${summary.pendingAttendance.map((p) => `
                <div class="p-2 rounded-3 border d-flex align-items-center justify-content-between gap-2" style="border-color:var(--color-border);">
                  <div class="min-w-0">
                    <div class="text-body-sm fw-semibold text-truncate">Attendance pending: ${escapeHtml(p.subjectCode)}</div>
                    <div class="text-caption">${escapeHtml(p.slotLabel)}</div>
                  </div>
                  ${StatusBadge({ label: 'Pending', tone: 'warning', showDot: false })}
                </div>
              `).join('')}
              ${summary.draftAssessments.map((d) => `
                <div class="p-2 rounded-3 border d-flex align-items-center justify-content-between gap-2" style="border-color:var(--color-border);">
                  <div class="min-w-0">
                    <div class="text-body-sm fw-semibold text-truncate">Draft marks: ${escapeHtml(d.title)}</div>
                    <div class="text-caption">Max ${escapeHtml(d.maxMarks)} marks</div>
                  </div>
                  ${StatusBadge({ label: 'Draft', tone: 'warning', showDot: false })}
                </div>
              `).join('')}
              ${summary.pendingAttendance.length === 0 && summary.draftAssessments.length === 0
                ? `<p class="text-caption mb-0">No pending attendance or draft assessments.</p>`
                : ''
              }
            </div>
          `
        })}
      </div>

      <!-- Class Attendance Chart + Recent Activity -->
      <div class="dc-bento-grid">
        ${BentoCard({
          title: 'Assigned Classes Attendance Overview',
          subtitle: 'Average attendance rate across recorded sessions',
          spanClass: 'dc-span-7',
          bodyHtml: `<div class="dc-chart-container"><canvas id="fac-dash-att-chart" aria-label="Faculty assigned classes attendance chart"></canvas></div>`
        })}

        ${BentoCard({
          title: 'Recent Activity',
          subtitle: 'Latest recorded academic actions',
          spanClass: 'dc-span-5',
          bodyHtml: summary.recentActivity.length === 0
            ? EmptyState({ icon: 'activity', title: 'No recent activity', description: 'Actions will appear here.' })
            : `
              <div class="dc-timeline">
                ${summary.recentActivity.map((act) => `
                  <div class="dc-timeline-item">
                    <span class="dc-timeline-dot" aria-hidden="true"></span>
                    <div class="text-body-sm fw-medium">${escapeHtml(act.action)}</div>
                    <div class="text-caption">${escapeHtml(act.actor)} • ${escapeHtml(formatDateTime(act.timestamp))}</div>
                  </div>
                `).join('')}
              </div>
            `
        })}
      </div>
    </div>
  `;

  refreshIcons(main);
  animateCountUps(main);

  renderChart('fac-dash-att-chart', {
    type: 'bar',
    data: {
      labels: summary.classAttendanceOverview.map((c) => c.subjectCode),
      datasets: [{
        label: 'Average Attendance %',
        data: summary.classAttendanceOverview.map((c) => c.averagePct),
        backgroundColor: ['#4F46E5', '#8B5CF6'],
        borderRadius: 8,
        maxBarThickness: 48
      }]
    },
    options: {
      scales: {
        y: { beginAtZero: true, max: 100 },
        x: { grid: { display: false } }
      }
    }
  });

  main.querySelectorAll('[data-fac-att]').forEach((btn) => {
    btn.addEventListener('click', () => onNavigate(`${ROUTES.FACULTY_ATTENDANCE}?subjectId=${btn.dataset.facAtt}`));
  });
  main.querySelectorAll('[data-fac-marks]').forEach((btn) => {
    btn.addEventListener('click', () => onNavigate(`${ROUTES.FACULTY_MARKS}?subjectId=${btn.dataset.facMarks}`));
  });
  main.querySelectorAll('[data-fac-class]').forEach((btn) => {
    btn.addEventListener('click', () => onNavigate(`${ROUTES.FACULTY_CLASSES}?subjectId=${btn.dataset.facClass}`));
  });
}
