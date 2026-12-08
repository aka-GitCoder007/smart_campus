import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate } from '../../utils/formatters.js';
import { studentService } from '../../services/studentService.js';
import { academicService } from '../../services/academicService.js';
import { attendanceService } from '../../services/attendanceService.js';
import { StatCard, BentoCard } from '../../components/Cards.js';
import { ProgressRing, ProgressBar } from '../../components/Progress.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { renderChart } from '../../components/ChartWrapper.js';
import { createDataTable } from '../../components/DataTable.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';

export async function renderStudentAttendanceView({ user }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const profileRes = await studentService.getProfile(user.id);
  if (!profileRes.ok) {
    main.innerHTML = EmptyState({ icon: 'calendar-x', title: 'Attendance unavailable', description: profileRes.error });
    refreshIcons(main);
    return;
  }

  const student = profileRes.data;
  const subjectsRes = await academicService.getSubjects({ studentId: student.id });
  const enrolledSubjects = subjectsRes.ok ? subjectsRes.data : [];

  const filters = {
    subjectId: 'ALL',
    dateFrom: '',
    dateTo: ''
  };

  let historyTable = null;

  async function loadAndRender() {
    const [summaryRes, recordsRes] = await Promise.all([
      attendanceService.getStudentSummary(student.id, filters),
      attendanceService.getStudentRecords(student.id, filters)
    ]);

    const summary = summaryRes.ok
      ? summaryRes.data
      : { threshold: 75, totalConducted: 0, totalAttended: 0, totalMissed: 0, overallPercentage: 0, bySubject: [] };
    const records = recordsRes.ok ? recordsRes.data : [];

    const ringColor = summary.totalConducted === 0
      ? '#94A3B8'
      : summary.isBelowThreshold ? 'var(--color-warning)' : 'var(--color-success)';

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Attendance</h1>
            <p class="text-secondary-dc mb-0">Read-only student attendance ledger calculated as total attended / total conducted classes.</p>
          </div>
          <span class="dc-badge dc-badge-indigo">
            ${renderIcon('info', 13)}
            <span>Demo threshold: ${summary.threshold}% (configurable, not official policy)</span>
          </span>
        </div>

        <!-- Filter Controls -->
        <section class="dc-card" aria-label="Attendance filters">
          <div class="row g-3 align-items-end">
            <div class="col-md-4">
              <label for="att-subject-filter" class="form-label">Subject</label>
              <select id="att-subject-filter" class="form-select">
                <option value="ALL">All Enrolled Subjects</option>
                ${enrolledSubjects.map((s) => `<option value="${escapeHtml(s.id)}" ${filters.subjectId === s.id ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="col-md-3">
              <label for="att-date-from" class="form-label">From Date</label>
              <input id="att-date-from" type="date" class="form-control" value="${escapeHtml(filters.dateFrom)}" />
            </div>
            <div class="col-md-3">
              <label for="att-date-to" class="form-label">To Date</label>
              <input id="att-date-to" type="date" class="form-control" value="${escapeHtml(filters.dateTo)}" />
            </div>
            <div class="col-md-2 d-flex gap-2">
              <button type="button" class="btn btn-dc-secondary w-100" id="att-reset-filters">Reset</button>
            </div>
          </div>
        </section>

        <!-- 8.1 Summary Ring & Stats -->
        <section class="dc-bento-grid" aria-label="Attendance summary">
          <div class="dc-card dc-span-3 d-flex flex-column align-items-center justify-content-center text-center">
            ${ProgressRing({
              percentage: summary.overallPercentage,
              color: ringColor,
              sublabel: 'Overall'
            })}
            <div class="mt-2 text-caption">
              ${summary.totalConducted === 0
                ? 'No sessions recorded for selection'
                : summary.isBelowThreshold
                  ? `<span class="fw-semibold" style="color:var(--color-warning-dark);">${renderIcon('alert-triangle', 13)} Below ${summary.threshold}% demo threshold</span>`
                  : `<span class="fw-semibold" style="color:var(--color-success-dark);">${renderIcon('check-circle-2', 13)} Above ${summary.threshold}% demo threshold</span>`
              }
            </div>
          </div>
          <div class="dc-span-3">
            ${StatCard({ label: 'Classes Conducted', value: summary.totalConducted, icon: 'calendar', tone: 'indigo', animateCount: false, trend: 'Total recorded sessions' })}
          </div>
          <div class="dc-span-3">
            ${StatCard({ label: 'Classes Attended', value: summary.totalAttended, icon: 'check-circle-2', tone: 'success', animateCount: false, trend: 'Marked Present' })}
          </div>
          <div class="dc-span-3">
            ${StatCard({ label: 'Classes Missed', value: summary.totalMissed, icon: 'x-circle', tone: 'error', animateCount: false, trend: 'Marked Absent' })}
          </div>
        </section>

        <!-- 8.2 Subject-Wise Attendance Cards -->
        <section aria-label="Subject-wise attendance">
          <h2 class="text-section-title mb-3">Subject-wise Attendance</h2>
          ${summary.bySubject.length === 0 ? EmptyState({ icon: 'book-x', title: 'No subject records', description: 'No matching enrolled subjects found.' }) : `
            <div class="dc-bento-grid">
              ${summary.bySubject.map((sub) => {
                const statusLabel = sub.conducted === 0 ? 'No Sessions' : sub.isBelowThreshold ? 'Low Attendance Watch' : 'On Track';
                const statusTone = sub.conducted === 0 ? 'neutral' : sub.isBelowThreshold ? 'warning' : 'success';
                return `
                  <article class="dc-card dc-span-6">
                    <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
                      <div>
                        <span class="text-caption fw-semibold" style="color:var(--color-primary-text-accessible);">${escapeHtml(sub.subjectCode)}</span>
                        <h3 class="dc-card-title mb-0">${escapeHtml(sub.subjectName)}</h3>
                        <div class="text-caption">Faculty: ${escapeHtml(sub.facultyName)}</div>
                      </div>
                      ${StatusBadge({ label: statusLabel, tone: statusTone })}
                    </div>
                    <div class="my-3">
                      ${ProgressBar({ value: sub.percentage, max: 100, label: 'Attendance Rate', tone: statusTone === 'warning' ? 'warning' : 'success' })}
                    </div>
                    <div class="d-flex flex-wrap gap-3 text-caption">
                      <span><strong>Conducted:</strong> ${sub.conducted}</span>
                      <span><strong>Attended:</strong> ${sub.attended}</span>
                      <span><strong>Missed:</strong> ${sub.missed}</span>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          `}
        </section>

        <!-- 8.3 Charts -->
        <div class="dc-bento-grid">
          ${BentoCard({
            title: 'Subject Comparison',
            subtitle: 'Attendance percentage by subject',
            spanClass: 'dc-span-6',
            bodyHtml: `<div class="dc-chart-container"><canvas id="att-subject-chart" aria-label="Subject-wise attendance chart"></canvas></div>`
          })}
          ${BentoCard({
            title: 'Session Trend',
            subtitle: 'Chronological session attendance status',
            spanClass: 'dc-span-6',
            bodyHtml: `<div class="dc-chart-container"><canvas id="att-trend-chart" aria-label="Attendance trend chart"></canvas></div>`
          })}
        </div>

        <!-- 8.4 Attendance History Table -->
        ${BentoCard({
          title: 'Attendance History',
          subtitle: 'Chronological class session log (read-only)',
          spanClass: 'dc-span-12',
          bodyHtml: `<div id="att-history-table-mount"></div>`
        })}
      </div>
    `;

    refreshIcons(main);

    // Subject comparison chart
    renderChart('att-subject-chart', {
      type: 'bar',
      data: {
        labels: summary.bySubject.map((s) => s.subjectCode),
        datasets: [{
          label: 'Attendance %',
          data: summary.bySubject.map((s) => s.percentage),
          backgroundColor: summary.bySubject.map((s) => (s.isBelowThreshold ? '#D97706' : '#4F46E5')),
          borderRadius: 8,
          maxBarThickness: 42
        }]
      },
      options: {
        scales: { y: { beginAtZero: true, max: 100, grid: { color: '#E2E8F0' } }, x: { grid: { display: false } } }
      }
    });

    // Chronological trend chart (cumulative percentage over recorded sessions)
    const chrono = [...records].reverse();
    let runAttended = 0;
    const trendPoints = chrono.map((r, i) => {
      if (r.status === 'Present') runAttended += 1;
      return Number(((runAttended / (i + 1)) * 100).toFixed(1));
    });

    renderChart('att-trend-chart', {
      type: 'line',
      data: {
        labels: chrono.map((r) => formatDate(r.date, { month: 'short', day: 'numeric' })),
        datasets: [{
          label: 'Cumulative %',
          data: trendPoints,
          borderColor: '#6366F1',
          backgroundColor: 'rgba(99, 102, 241, 0.12)',
          fill: true,
          tension: 0.3
        }]
      },
      options: {
        scales: { y: { beginAtZero: true, max: 100, grid: { color: '#E2E8F0' } }, x: { grid: { display: false } } }
      }
    });

    historyTable = createDataTable('att-history-table-mount', {
      rows: records,
      searchable: true,
      searchPlaceholder: 'Search by subject or faculty...',
      pageSize: 6,
      defaultSortKey: 'date',
      defaultSortDir: 'desc',
      emptyIcon: 'calendar-off',
      emptyTitle: 'No attendance records found',
      emptyDescription: 'No recorded sessions match your current date or status filters.',
      filters: [
        { key: 'status', label: 'Status', options: ['Present', 'Absent'] }
      ],
      columns: [
        { key: 'date', label: 'Date', sortable: true, render: (r) => escapeHtml(formatDate(r.date)) },
        { key: 'subjectCode', label: 'Subject', sortable: true, render: (r) => `<strong>${escapeHtml(r.subjectCode)}</strong> — ${escapeHtml(r.subjectName)}` },
        { key: 'sessionSlot', label: 'Class Session', sortable: true },
        { key: 'facultyName', label: 'Faculty', sortable: true },
        { key: 'status', label: 'Status', sortable: true, render: (r) => StatusBadge({ label: r.status }) }
      ]
    });

    main.querySelector('#att-subject-filter')?.addEventListener('change', (e) => {
      filters.subjectId = e.target.value;
      loadAndRender();
    });
    main.querySelector('#att-date-from')?.addEventListener('change', (e) => {
      filters.dateFrom = e.target.value;
      loadAndRender();
    });
    main.querySelector('#att-date-to')?.addEventListener('change', (e) => {
      filters.dateTo = e.target.value;
      loadAndRender();
    });
    main.querySelector('#att-reset-filters')?.addEventListener('click', () => {
      filters.subjectId = 'ALL';
      filters.dateFrom = '';
      filters.dateTo = '';
      loadAndRender();
    });
  }

  await loadAndRender();
}
