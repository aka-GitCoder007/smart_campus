import { ROUTES } from '../../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDateTime, animateCountUps } from '../../utils/formatters.js';
import { adminService } from '../../services/adminService.js';
import { departmentService } from '../../services/departmentService.js';
import { StatCard, BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { renderChart } from '../../components/ChartWrapper.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';

function getGreeting(now = new Date()) {
  const hr = now.getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export async function renderAdminDashboardView({ user, onNavigate }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const filters = { departmentId: 'ALL', dateFrom: '', dateTo: '' };
  const deptsRes = await departmentService.getAll();
  const departments = deptsRes.ok ? deptsRes.data : [];

  async function loadAndDraw() {
    const res = await adminService.getDashboardSummary(filters);
    if (!res.ok) {
      main.innerHTML = EmptyState({ icon: 'alert-triangle', title: 'Command centre unavailable', description: res.error });
      refreshIcons(main);
      return;
    }

    const data = res.data;
    const now = new Date();
    const formattedToday = now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <!-- 6.1 Overview Header -->
        <section class="dc-admin-hero" aria-label="Administrator command centre overview">
          <div>
            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
              ${StatusBadge({ label: data.academicTerm, tone: 'indigo', showDot: false })}
              <span class="text-caption">${escapeHtml(data.institutionName)} • ${escapeHtml(formattedToday)}</span>
            </div>
            <h1 class="text-page-title mb-1">${escapeHtml(getGreeting(now))}, ${escapeHtml(user.name)}</h1>
            <p class="text-secondary-dc mb-0">
              Command Centre overview across students, faculty, academic operations, attendance, and support tickets.
            </p>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-dc-secondary btn-sm" data-adm-quick="${ROUTES.ADMIN_TICKETS}">
              ${renderIcon('ticket', 14)}
              <span>Review Tickets</span>
            </button>
            <button type="button" class="btn btn-dc-primary btn-sm" data-adm-quick="${ROUTES.ADMIN_STUDENTS}?action=add">
              ${renderIcon('user-plus', 14)}
              <span>Add Student</span>
            </button>
          </div>
        </section>

        <!-- 6.2 Key Statistics (6 KPI Cards) -->
        <section class="dc-bento-grid" aria-label="Institutional KPI metrics">
          <a href="#/${ROUTES.ADMIN_STUDENTS}" class="dc-span-2 dc-stat-link">
            ${StatCard({ label: 'Active Students', value: data.kpis.activeStudents, icon: 'graduation-cap', tone: 'indigo' })}
          </a>
          <a href="#/${ROUTES.ADMIN_FACULTY}" class="dc-span-2 dc-stat-link">
            ${StatCard({ label: 'Active Faculty', value: data.kpis.activeFaculty, icon: 'briefcase', tone: 'success' })}
          </a>
          <a href="#/${ROUTES.ADMIN_DEPARTMENTS}" class="dc-span-2 dc-stat-link">
            ${StatCard({ label: 'Departments', value: data.kpis.departments, icon: 'network', tone: 'indigo' })}
          </a>
          <a href="#/${ROUTES.ADMIN_DEPARTMENTS}" class="dc-span-2 dc-stat-link">
            ${StatCard({ label: 'Active Courses', value: data.kpis.activeCourses, icon: 'book-marked', tone: 'indigo' })}
          </a>
          <a href="#/${ROUTES.ADMIN_ATTENDANCE}" class="dc-span-2 dc-stat-link">
            ${StatCard({ label: 'Overall Attendance', value: data.kpis.overallAttendancePct, suffix: '%', decimals: 1, icon: 'bar-chart-3', tone: data.kpis.overallAttendancePct < (data.threshold ?? 75) ? 'warning' : 'success' })}
          </a>
          <a href="#/${ROUTES.ADMIN_TICKETS}" class="dc-span-2 dc-stat-link">
            ${StatCard({ label: 'Open Tickets', value: data.kpis.openSupportTickets, icon: 'ticket', tone: data.kpis.openSupportTickets > 0 ? 'warning' : 'success' })}
          </a>
        </section>

        <!-- Analytics Filter Bar -->
        <section class="dc-card py-3">
          <div class="row g-3 align-items-end">
            <div class="col-md-4">
              <label for="adm-dash-dept" class="form-label">Filter Metrics by Department</label>
              <select id="adm-dash-dept" class="form-select form-select-sm">
                <option value="ALL">All Departments</option>
                ${departments.map((d) => `<option value="${escapeHtml(d.id)}" ${filters.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.code)})</option>`).join('')}
              </select>
            </div>
            <div class="col-md-3">
              <label for="adm-dash-from" class="form-label">Attendance From</label>
              <input id="adm-dash-from" type="date" class="form-control form-control-sm" value="${escapeHtml(filters.dateFrom)}" />
            </div>
            <div class="col-md-3">
              <label for="adm-dash-to" class="form-label">Attendance To</label>
              <input id="adm-dash-to" type="date" class="form-control form-control-sm" value="${escapeHtml(filters.dateTo)}" />
            </div>
            <div class="col-md-2">
              <button type="button" class="btn btn-sm btn-dc-secondary w-100" id="adm-dash-reset">Reset</button>
            </div>
          </div>
        </section>

        <!-- 6.3 Analytics Charts (4 Meaningful Charts) -->
        <div class="dc-bento-grid">
          ${BentoCard({
            title: 'Student Enrollment by Department',
            subtitle: 'Active & provisional students across academic units',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <div class="dc-chart-container"><canvas id="adm-chart-enroll-dept" aria-label="Student enrollment by department chart"></canvas></div>
              <p class="text-caption mt-2 mb-0">Summary: ${data.charts.enrollmentByDepartment.map((d) => `${d.code}: ${d.count}`).join(' • ')}</p>
            `
          })}
          ${BentoCard({
            title: 'Attendance by Department',
            subtitle: 'Valid recorded attendance percentage per department',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <div class="dc-chart-container"><canvas id="adm-chart-att-dept" aria-label="Attendance by department chart"></canvas></div>
              <p class="text-caption mt-2 mb-0">Summary: ${data.charts.attendanceByDepartment.map((d) => `${d.code}: ${d.percentage}%`).join(' • ')}</p>
            `
          })}
          ${BentoCard({
            title: 'Enrollment Intake Trend',
            subtitle: 'Student cohorts grouped by enrollment month',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <div class="dc-chart-container"><canvas id="adm-chart-enroll-trend" aria-label="Student enrollment trend chart"></canvas></div>
              <p class="text-caption mt-2 mb-0">Periods recorded: ${data.charts.enrollmentTrend.map((t) => `${t.period} (${t.count})`).join(', ')}</p>
            `
          })}
          ${BentoCard({
            title: 'Support Ticket Distribution',
            subtitle: 'Current helpdesk queue breakdown',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <div class="dc-chart-container"><canvas id="adm-chart-tickets" aria-label="Support ticket status distribution chart"></canvas></div>
              <p class="text-caption mt-2 mb-0">Summary: ${data.charts.ticketDistribution.map((t) => `${t.status}: ${t.count}`).join(' • ')}</p>
            `
          })}
        </div>

        <!-- 6.5 Action Required, 6.6 Quick Actions & 6.4 Recent Activity -->
        <div class="dc-bento-grid">
          ${BentoCard({
            title: 'Action Required',
            subtitle: 'Pending administrative items requiring attention',
            spanClass: 'dc-span-4',
            bodyHtml: `
              <div class="d-flex flex-column gap-2">
                <a href="#/${ROUTES.ADMIN_STUDENTS}" class="dc-action-row">
                  <span>Pending Student Approvals</span>
                  ${StatusBadge({ label: String(data.actionRequired.pendingApprovalsCount), tone: data.actionRequired.pendingApprovalsCount > 0 ? 'warning' : 'success', showDot: false })}
                </a>
                <a href="#/${ROUTES.ADMIN_TICKETS}" class="dc-action-row">
                  <span>Unresolved Support Tickets</span>
                  ${StatusBadge({ label: String(data.actionRequired.unresolvedTicketsCount), tone: data.actionRequired.unresolvedTicketsCount > 0 ? 'warning' : 'success', showDot: false })}
                </a>
                <a href="#/${ROUTES.ADMIN_ATTENDANCE}" class="dc-action-row">
                  <span>Missing Attendance Today</span>
                  ${StatusBadge({ label: String(data.actionRequired.missingAttendanceCount), tone: data.actionRequired.missingAttendanceCount > 0 ? 'warning' : 'success', showDot: false })}
                </a>
                <a href="#/${ROUTES.ADMIN_ANNOUNCEMENTS}" class="dc-action-row">
                  <span>Draft Announcements</span>
                  ${StatusBadge({ label: String(data.actionRequired.draftAnnouncementsCount), tone: 'indigo', showDot: false })}
                </a>
              </div>
            `
          })}

          ${BentoCard({
            title: 'Quick Actions',
            subtitle: 'Direct shortcuts to core administrative workflows',
            spanClass: 'dc-span-3',
            bodyHtml: `
              <div class="dc-quick-actions-grid">
                <a href="#/${ROUTES.ADMIN_STUDENTS}?action=add" class="dc-quick-action-btn">
                  <span class="dc-quick-action-icon">${renderIcon('user-plus', 16)}</span>
                  <span>Add Student</span>
                </a>
                <a href="#/${ROUTES.ADMIN_FACULTY}?action=add" class="dc-quick-action-btn">
                  <span class="dc-quick-action-icon">${renderIcon('briefcase', 16)}</span>
                  <span>Add Faculty</span>
                </a>
                <a href="#/${ROUTES.ADMIN_DEPARTMENTS}?action=add" class="dc-quick-action-btn">
                  <span class="dc-quick-action-icon">${renderIcon('network', 16)}</span>
                  <span>Create Department</span>
                </a>
                <a href="#/${ROUTES.ADMIN_ANNOUNCEMENTS}?action=add" class="dc-quick-action-btn">
                  <span class="dc-quick-action-icon">${renderIcon('megaphone', 16)}</span>
                  <span>Create Notice</span>
                </a>
                <a href="#/${ROUTES.ADMIN_TICKETS}" class="dc-quick-action-btn">
                  <span class="dc-quick-action-icon">${renderIcon('ticket', 16)}</span>
                  <span>Support Queue</span>
                </a>
              </div>
            `
          })}

          ${BentoCard({
            title: 'Recent Activity',
            subtitle: 'Latest recorded actions across all portals',
            spanClass: 'dc-span-5',
            bodyHtml: data.recentActivity.length === 0
              ? EmptyState({ icon: 'activity', title: 'No recorded activity', description: 'Actions will appear here as users interact with the system.' })
              : `
                <div class="dc-timeline">
                  ${data.recentActivity.map((act) => `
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

    renderChart('adm-chart-enroll-dept', {
      type: 'bar',
      data: {
        labels: data.charts.enrollmentByDepartment.map((d) => d.code),
        datasets: [{
          label: 'Students',
          data: data.charts.enrollmentByDepartment.map((d) => d.count),
          backgroundColor: ['#4F46E5', '#6366F1', '#8B5CF6', '#A78BFA'],
          borderRadius: 8,
          maxBarThickness: 44
        }]
      },
      options: { scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } }, x: { grid: { display: false } } } }
    });

    renderChart('adm-chart-att-dept', {
      type: 'bar',
      data: {
        labels: data.charts.attendanceByDepartment.map((d) => d.code),
        datasets: [{
          label: 'Attendance %',
          data: data.charts.attendanceByDepartment.map((d) => d.percentage),
          backgroundColor: data.charts.attendanceByDepartment.map((d) => (d.recorded > 0 && d.percentage < (data.threshold ?? 75) ? '#D97706' : '#16A34A')),
          borderRadius: 8,
          maxBarThickness: 44
        }]
      },
      options: { scales: { y: { beginAtZero: true, max: 100 }, x: { grid: { display: false } } } }
    });

    renderChart('adm-chart-enroll-trend', {
      type: 'line',
      data: {
        labels: data.charts.enrollmentTrend.map((t) => t.period),
        datasets: [{
          label: 'Enrolled Students',
          data: data.charts.enrollmentTrend.map((t) => t.count),
          borderColor: '#6366F1',
          backgroundColor: 'rgba(99, 102, 241, 0.14)',
          fill: true,
          tension: 0.3
        }]
      },
      options: { scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } }, x: { grid: { display: false } } } }
    });

    renderChart('adm-chart-tickets', {
      type: 'doughnut',
      data: {
        labels: data.charts.ticketDistribution.map((t) => t.status),
        datasets: [{
          data: data.charts.ticketDistribution.map((t) => t.count),
          backgroundColor: ['#6366F1', '#D97706', '#16A34A', '#64748B'],
          borderWidth: 0
        }]
      },
      options: { cutout: '62%' }
    });

    main.querySelector('#adm-dash-dept')?.addEventListener('change', (e) => {
      filters.departmentId = e.target.value;
      loadAndDraw();
    });
    main.querySelector('#adm-dash-from')?.addEventListener('change', (e) => {
      filters.dateFrom = e.target.value;
      loadAndDraw();
    });
    main.querySelector('#adm-dash-to')?.addEventListener('change', (e) => {
      filters.dateTo = e.target.value;
      loadAndDraw();
    });
    main.querySelector('#adm-dash-reset')?.addEventListener('click', () => {
      filters.departmentId = 'ALL';
      filters.dateFrom = '';
      filters.dateTo = '';
      loadAndDraw();
    });

    main.querySelectorAll('[data-adm-quick]').forEach((btn) => {
      btn.addEventListener('click', () => onNavigate(btn.dataset.admQuick));
    });
  }

  await loadAndDraw();
}
