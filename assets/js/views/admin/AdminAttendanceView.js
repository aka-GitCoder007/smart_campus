import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate, formatDateTime } from '../../utils/formatters.js';
import { attendanceService } from '../../services/attendanceService.js';
import { departmentService } from '../../services/departmentService.js';
import { academicService } from '../../services/academicService.js';
import { StatCard, BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { renderChart } from '../../components/ChartWrapper.js';
import { createDataTable } from '../../components/DataTable.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderAdminAttendanceView({ user }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const [deptRes, subRes] = await Promise.all([
    departmentService.getAll(),
    academicService.getSubjects()
  ]);
  const departments = deptRes.ok ? deptRes.data : [];
  const subjects = subRes.ok ? subRes.data : [];

  const filters = { departmentId: 'ALL', subjectId: 'ALL', dateFrom: '', dateTo: '' };

  async function openSessionModal(sessionId) {
    const res = await attendanceService.getSessionDetails(sessionId);
    if (!res.ok) return toast.error('Error', res.error);
    const sess = res.data;

    openModal({
      title: `${sess.subjectCode} — ${formatDate(sess.date)} (${sess.sessionSlot})`,
      size: 'lg',
      bodyHtml: `
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <span class="text-caption">Marked by <strong>${escapeHtml(sess.facultyName)}</strong></span>
          ${StatusBadge({ label: sess.allowCorrection ? 'Corrections Enabled' : 'Corrections Disabled', tone: sess.allowCorrection ? 'indigo' : 'neutral', showDot: false })}
        </div>

        <div class="dc-table-wrap mb-3">
          <table class="dc-table">
            <thead><tr><th>Roll No</th><th>Student</th><th>Status</th>${sess.allowCorrection ? '<th>Correction</th>' : ''}</tr></thead>
            <tbody>
              ${sess.records.map((r) => `
                <tr>
                  <td>${escapeHtml(r.rollNumber)}</td>
                  <td class="fw-semibold">${escapeHtml(r.studentName)}</td>
                  <td>${StatusBadge({ label: r.status })}</td>
                  ${sess.allowCorrection ? `
                    <td>
                      <button
                        type="button"
                        class="btn btn-sm btn-dc-secondary"
                        data-correct-stu="${escapeHtml(r.studentId)}"
                        data-cur-status="${escapeHtml(r.status)}"
                        data-stu-name="${escapeHtml(r.studentName)}"
                      >
                        Change to ${r.status === 'Present' ? 'Absent' : 'Present'}
                      </button>
                    </td>
                  ` : ''}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close</button>`,
      onMount: (modalEl, close) => {
        modalEl.querySelectorAll('[data-correct-stu]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const stuId = btn.dataset.correctStu;
            const prevStatus = btn.dataset.curStatus;
            const nextStatus = prevStatus === 'Present' ? 'Absent' : 'Present';
            const stuName = btn.dataset.stuName;

            openModal({
              title: 'Authorized Attendance Correction',
              size: 'sm',
              bodyHtml: `
                <p class="text-body-sm mb-2">Student: <strong>${escapeHtml(stuName)}</strong></p>
                <div class="p-2 rounded-3 border mb-3 text-caption d-flex align-items-center gap-2" style="border-color:var(--color-border);">
                  <span>Previous: ${StatusBadge({ label: prevStatus })}</span>
                  <span>→</span>
                  <span>Updated: ${StatusBadge({ label: nextStatus })}</span>
                </div>
                <form id="att-correct-form" novalidate>
                  <label for="corr-reason" class="form-label">Correction Reason <span class="text-danger">*</span></label>
                  <textarea id="corr-reason" name="reason" rows="3" class="form-control" placeholder="Required audit justification (min 5 chars)..." required></textarea>
                </form>
              `,
              footerHtml: `
                <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
                <button type="submit" form="att-correct-form" class="btn btn-dc-primary">Confirm Correction</button>
              `,
              onMount: (corrModal, closeCorr) => {
                corrModal.querySelector('#att-correct-form')?.addEventListener('submit', async (e) => {
                  e.preventDefault();
                  const reason = corrModal.querySelector('#corr-reason')?.value || '';
                  if (reason.trim().length < 5) {
                    return toast.warning('Reason Required', 'Please enter an audit reason (minimum 5 characters).');
                  }
                  const corrRes = await attendanceService.adminCorrectRecord({
                    sessionId,
                    studentId: stuId,
                    newStatus: nextStatus,
                    reason,
                    actorName: user.name
                  });
                  if (!corrRes.ok) return toast.error('Correction Failed', corrRes.error);
                  closeCorr();
                  close();
                  toast.success('Attendance Corrected', 'Audit log updated and student attendance recalculated.');
                  await loadAndDraw();
                });
              }
            });
          });
        });
      }
    });
  }

  async function loadAndDraw() {
    const res = await attendanceService.getInstitutionSummary(filters);
    const data = res.ok ? res.data : {
      threshold: 75, totalRecorded: 0, totalPresent: 0, totalAbsent: 0,
      overallPercentage: 0, missingCount: 0, missingSessions: [], sessions: [], byDepartment: [], bySubject: [], corrections: []
    };

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Attendance Monitoring</h1>
            <p class="text-secondary-dc mb-0">Calculated strictly from valid recorded entries (${data.threshold}% provisional demo threshold).</p>
          </div>
        </div>

        <!-- Filters -->
        <section class="dc-card">
          <div class="row g-3 align-items-end">
            <div class="col-md-3">
              <label for="adm-att-dept" class="form-label">Department</label>
              <select id="adm-att-dept" class="form-select">
                <option value="ALL">All Departments</option>
                ${departments.map((d) => `<option value="${escapeHtml(d.id)}" ${filters.departmentId === d.id ? 'selected' : ''}>${escapeHtml(d.code)}</option>`).join('')}
              </select>
            </div>
            <div class="col-md-3">
              <label for="adm-att-sub" class="form-label">Subject</label>
              <select id="adm-att-sub" class="form-select">
                <option value="ALL">All Subjects</option>
                ${subjects.map((s) => `<option value="${escapeHtml(s.id)}" ${filters.subjectId === s.id ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="col-md-2">
              <label for="adm-att-from" class="form-label">From</label>
              <input id="adm-att-from" type="date" class="form-control" value="${escapeHtml(filters.dateFrom)}" />
            </div>
            <div class="col-md-2">
              <label for="adm-att-to" class="form-label">To</label>
              <input id="adm-att-to" type="date" class="form-control" value="${escapeHtml(filters.dateTo)}" />
            </div>
            <div class="col-md-2">
              <button type="button" class="btn btn-dc-secondary w-100" id="adm-att-reset">Reset</button>
            </div>
          </div>
        </section>

        <!-- Summary KPIs -->
        <section class="dc-bento-grid">
          <div class="dc-span-3">${StatCard({ label: 'Overall Attendance', value: data.overallPercentage, suffix: '%', decimals: 1, icon: 'bar-chart-3', tone: data.overallPercentage < data.threshold && data.totalRecorded > 0 ? 'warning' : 'success', animateCount: false })}</div>
          <div class="dc-span-3">${StatCard({ label: 'Recorded Entries', value: data.totalRecorded, icon: 'clipboard-list', tone: 'indigo', animateCount: false, trend: `${data.totalPresent} Present / ${data.totalAbsent} Absent` })}</div>
          <div class="dc-span-3">${StatCard({ label: 'Submitted Sessions', value: data.sessions.length, icon: 'check-circle-2', tone: 'success', animateCount: false })}</div>
          <div class="dc-span-3">${StatCard({ label: 'Missing Today', value: data.missingCount, icon: 'alert-circle', tone: data.missingCount > 0 ? 'warning' : 'success', animateCount: false })}</div>
        </section>

        <!-- Analytics Charts -->
        <div class="dc-bento-grid">
          ${BentoCard({
            title: 'Department-wise Attendance',
            subtitle: 'Valid recorded ratio per department',
            spanClass: 'dc-span-6',
            bodyHtml: `<div class="dc-chart-container"><canvas id="adm-att-dept-chart" aria-label="Department-wise attendance chart"></canvas></div>`
          })}
          ${BentoCard({
            title: 'Subject-wise Attendance',
            subtitle: 'Recorded session attendance across subjects',
            spanClass: 'dc-span-6',
            bodyHtml: `<div class="dc-chart-container"><canvas id="adm-att-sub-chart" aria-label="Subject-wise attendance chart"></canvas></div>`
          })}
        </div>

        <!-- Recorded Sessions Table -->
        ${BentoCard({
          title: 'Attendance Records',
          subtitle: 'Click View Details to inspect individual student records or apply an audited correction',
          spanClass: 'dc-span-12',
          bodyHtml: `<div id="adm-att-table-mount"></div>`
        })}

        <!-- Missing Today + Correction Audit Log -->
        <div class="dc-bento-grid">
          ${BentoCard({
            title: `Missing Submissions Today (${data.missingCount})`,
            subtitle: 'Scheduled timetable classes without attendance recorded today',
            spanClass: 'dc-span-6',
            bodyHtml: data.missingSessions.length === 0
              ? `<p class="text-caption mb-0">All scheduled sessions for today have been submitted.</p>`
              : `<div class="d-flex flex-column gap-2">
                  ${data.missingSessions.map((m) => `
                    <div class="p-2 rounded-3 border d-flex justify-content-between align-items-center" style="border-color:var(--color-border);">
                      <div>
                        <div class="fw-semibold text-body-sm">${escapeHtml(m.subjectCode)} — ${escapeHtml(m.subjectName)}</div>
                        <div class="text-caption">${escapeHtml(m.sessionSlot)} • ${escapeHtml(m.facultyName)}</div>
                      </div>
                      ${StatusBadge({ label: 'Missing' })}
                    </div>
                  `).join('')}
                </div>`
          })}
          ${BentoCard({
            title: `Correction Audit Trail (${data.corrections.length})`,
            subtitle: 'Logged administrative attendance adjustments',
            spanClass: 'dc-span-6',
            bodyHtml: data.corrections.length === 0
              ? `<p class="text-caption mb-0">No attendance corrections recorded yet.</p>`
              : `<div class="d-flex flex-column gap-2">
                  ${data.corrections.slice(0, 5).map((c) => `
                    <div class="p-2 rounded-3 border text-caption" style="border-color:var(--color-border);">
                      <div><strong>${escapeHtml(c.studentId)}</strong>: ${escapeHtml(c.previousStatus)} → <strong>${escapeHtml(c.newStatus)}</strong> by ${escapeHtml(c.actorName)}</div>
                      <div>Reason: ${escapeHtml(c.reason)} • ${escapeHtml(formatDateTime(c.timestamp))}</div>
                    </div>
                  `).join('')}
                </div>`
          })}
        </div>
      </div>
    `;

    refreshIcons(main);

    renderChart('adm-att-dept-chart', {
      type: 'bar',
      data: {
        labels: data.byDepartment.map((d) => d.code),
        datasets: [{ label: 'Attendance %', data: data.byDepartment.map((d) => d.percentage), backgroundColor: '#4F46E5', borderRadius: 8, maxBarThickness: 44 }]
      },
      options: { scales: { y: { beginAtZero: true, max: 100 }, x: { grid: { display: false } } } }
    });

    renderChart('adm-att-sub-chart', {
      type: 'bar',
      data: {
        labels: data.bySubject.map((s) => s.code),
        datasets: [{ label: 'Attendance %', data: data.bySubject.map((s) => s.percentage), backgroundColor: '#8B5CF6', borderRadius: 8, maxBarThickness: 40 }]
      },
      options: { scales: { y: { beginAtZero: true, max: 100 }, x: { grid: { display: false } } } }
    });

    createDataTable('adm-att-table-mount', {
      rows: data.sessions,
      searchable: true,
      searchPlaceholder: 'Search by subject or faculty...',
      pageSize: 6,
      columns: [
        { key: 'date', label: 'Date', sortable: true, render: (r) => escapeHtml(formatDate(r.date)) },
        { key: 'sessionSlot', label: 'Session' },
        { key: 'subjectCode', label: 'Subject', sortable: true, render: (r) => `<strong>${escapeHtml(r.subjectCode)}</strong> — ${escapeHtml(r.subjectName)}` },
        { key: 'facultyName', label: 'Faculty', sortable: true },
        { key: 'presentCount', label: 'Present', render: (r) => StatusBadge({ label: String(r.presentCount), tone: 'success', showDot: false }) },
        { key: 'absentCount', label: 'Absent', render: (r) => StatusBadge({ label: String(r.absentCount), tone: r.absentCount > 0 ? 'error' : 'neutral', showDot: false }) },
        { key: 'submissionStatus', label: 'Status', render: (r) => StatusBadge({ label: r.submissionStatus }) },
        {
          key: 'actions',
          label: 'Actions',
          render: (r) => `<button type="button" class="btn btn-sm btn-dc-secondary" data-att-sess="${escapeHtml(r.id)}">View Details</button>`
        }
      ],
      onAfterRender: (mount) => {
        mount.querySelectorAll('[data-att-sess]').forEach((b) => {
          b.addEventListener('click', () => openSessionModal(b.dataset.attSess));
        });
      }
    });

    main.querySelector('#adm-att-dept')?.addEventListener('change', (e) => { filters.departmentId = e.target.value; loadAndDraw(); });
    main.querySelector('#adm-att-sub')?.addEventListener('change', (e) => { filters.subjectId = e.target.value; loadAndDraw(); });
    main.querySelector('#adm-att-from')?.addEventListener('change', (e) => { filters.dateFrom = e.target.value; loadAndDraw(); });
    main.querySelector('#adm-att-to')?.addEventListener('change', (e) => { filters.dateTo = e.target.value; loadAndDraw(); });
    main.querySelector('#adm-att-reset')?.addEventListener('click', () => {
      filters.departmentId = 'ALL'; filters.subjectId = 'ALL'; filters.dateFrom = ''; filters.dateTo = '';
      loadAndDraw();
    });
  }

  await loadAndDraw();
}
