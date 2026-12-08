import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatPercentage } from '../../utils/formatters.js';
import { studentService } from '../../services/studentService.js';
import { academicService } from '../../services/academicService.js';
import { attendanceService } from '../../services/attendanceService.js';
import { renderTabs } from '../../components/Tabs.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { ProgressBar } from '../../components/Progress.js';
import { renderChart } from '../../components/ChartWrapper.js';
import { openModal } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function renderStudentAcademicsView({ user }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const profileRes = await studentService.getProfile(user.id);
  if (!profileRes.ok) {
    main.innerHTML = EmptyState({ icon: 'book-x', title: 'Academic profile unavailable', description: profileRes.error });
    refreshIcons(main);
    return;
  }

  const student = profileRes.data;
  const [subjectsRes, attRes, marksRes, timetableRes] = await Promise.all([
    academicService.getSubjects({ studentId: student.id }),
    attendanceService.getStudentSummary(student.id),
    academicService.getMarks({ studentId: student.id, onlyPublished: true }),
    academicService.getTimetable({ courseId: student.courseId, semester: student.semester })
  ]);

  const subjects = subjectsRes.ok ? subjectsRes.data : [];
  const attSummary = attRes.ok ? attRes.data : { bySubject: [] };
  const allMarks = marksRes.ok ? marksRes.data : [];
  const timetable = timetableRes.ok ? timetableRes.data : [];

  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  let selectedDay = WEEK_DAYS.includes(todayName) ? todayName : 'Monday';
  let selectedSemester = String(student.semester);
  let selectedAssessment = 'All';
  let activeTab = 'subjects';

  main.innerHTML = `
    <div class="anim-page-enter d-flex flex-column gap-4">
      <div>
        <h1 class="text-page-title mb-1">Academics</h1>
        <p class="text-secondary-dc mb-0">${escapeHtml(student.courseName)} • Semester ${escapeHtml(student.semester)}</p>
      </div>
      <div class="dc-card">
        <div id="academics-tabs-mount"></div>
      </div>
    </div>
  `;

  function buildSubjectsTabHtml() {
    if (subjects.length === 0) {
      return EmptyState({ icon: 'book-open', title: 'No enrolled subjects', description: 'No active subject enrollments were found for your profile.' });
    }

    return `
      <div class="dc-bento-grid">
        ${subjects.map((sub, idx) => {
          const att = attSummary.bySubject.find((a) => a.subjectId === sub.id) || { percentage: 0, attended: 0, conducted: 0 };
          const tone = att.conducted > 0 && att.percentage < (attSummary.threshold || 75) ? 'warning' : 'success';
          return `
            <article class="dc-card dc-span-6 dc-subject-card dc-card-interactive">
              <div class="dc-subject-accent-bar variant-${(idx % 4) + 1}" aria-hidden="true"></div>
              <div>
                <div class="d-flex align-items-center justify-content-between gap-2 mb-2 pt-1">
                  ${StatusBadge({ label: sub.code, tone: 'indigo', showDot: false })}
                  <span class="text-caption">${escapeHtml(sub.credits)} Credits • Sem ${escapeHtml(sub.semester)}</span>
                </div>
                <h2 class="dc-card-title mb-1">${escapeHtml(sub.name)}</h2>
                <p class="text-caption mb-3">${renderIcon('user-check', 13)} Faculty: ${escapeHtml(sub.facultyName)}</p>
                ${ProgressBar({
                  value: att.percentage,
                  max: 100,
                  label: `Attendance (${att.attended}/${att.conducted} classes)`,
                  tone
                })}
              </div>
              <div class="mt-4 pt-3 border-top d-flex justify-content-end">
                <button type="button" class="btn btn-sm btn-dc-secondary" data-open-subject="${escapeHtml(sub.id)}">
                  ${renderIcon('eye', 14)}
                  <span>View Details</span>
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function buildMarksTabHtml() {
    const semesters = Array.from(new Set([student.semester, ...allMarks.map((m) => m.semester).filter(Boolean)])).sort((a, b) => b - a);
    const publishedForSem = allMarks.filter((m) => m.published && String(m.semester) === String(selectedSemester));
    const assessments = Array.from(new Set(publishedForSem.map((m) => m.assessmentName)));
    const filteredMarks = selectedAssessment === 'All'
      ? publishedForSem
      : publishedForSem.filter((m) => m.assessmentName === selectedAssessment);

    return `
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div class="d-flex flex-wrap gap-2">
          <select id="marks-sem-select" class="form-select form-select-sm" style="width:auto;" aria-label="Filter marks by semester">
            ${semesters.map((s) => `<option value="${s}" ${String(s) === String(selectedSemester) ? 'selected' : ''}>Semester ${s}</option>`).join('')}
          </select>
          <select id="marks-assess-select" class="form-select form-select-sm" style="width:auto;" aria-label="Filter by assessment">
            <option value="All">All Assessments</option>
            ${assessments.map((a) => `<option value="${escapeHtml(a)}" ${a === selectedAssessment ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}
          </select>
        </div>
        <span class="text-caption">Official grading/CGPA rules are determined by the institution backend.</span>
      </div>

      ${publishedForSem.length === 0 ? EmptyState({
        icon: 'file-clock',
        title: 'Results unavailable',
        description: 'Your results have not been published yet for the selected semester.'
      }) : filteredMarks.length === 0 ? EmptyState({
        icon: 'clipboard-list',
        title: 'No assessments available',
        description: 'No published records match the selected assessment.'
      }) : `
        <div class="row g-4">
          <div class="col-lg-7">
            <div class="dc-table-wrap">
              <table class="dc-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Assessment</th>
                    <th>Obtained</th>
                    <th>Max</th>
                    <th>%</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredMarks.map((m) => {
                    const isMissing = m.obtainedMarks === null || m.obtainedMarks === undefined;
                    const pct = isMissing ? null : formatPercentage(m.obtainedMarks, m.maxMarks);
                    return `
                      <tr>
                        <td>
                          <div class="fw-semibold">${escapeHtml(m.subjectCode)}</div>
                          <div class="text-caption">${escapeHtml(m.subjectName)}</div>
                        </td>
                        <td>${escapeHtml(m.assessmentName)}</td>
                        <td>${isMissing ? StatusBadge({ label: 'Pending', tone: 'neutral' }) : escapeHtml(m.obtainedMarks)}</td>
                        <td>${escapeHtml(m.maxMarks)}</td>
                        <td>${pct === null ? '—' : `${pct}%`}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
          <div class="col-lg-5">
            <div class="dc-card h-100">
              <h3 class="dc-card-title mb-1">Assessment Score Overview</h3>
              <p class="dc-card-subtitle mb-3">Percentage per graded subject</p>
              <div class="dc-chart-container" style="min-height:220px;">
                <canvas id="academics-marks-chart" aria-label="Academic marks percentage chart"></canvas>
              </div>
            </div>
          </div>
        </div>
      `}
    `;
  }

  function buildTimetableTabHtml() {
    const daySlots = timetable
      .filter((t) => t.day === selectedDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    return `
      <!-- Desktop Weekly Mon-Sat Grid -->
      <div class="d-none d-md-block">
        <div class="dc-timetable-grid">
          ${WEEK_DAYS.map((day) => {
            const slots = timetable.filter((t) => t.day === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
            const isToday = day === todayName;
            return `
              <div class="dc-timetable-col ${isToday ? 'is-today' : ''}">
                <div class="d-flex align-items-center justify-content-between mb-1">
                  <span class="font-heading fw-bold" style="font-size:0.875rem;">${escapeHtml(day)}</span>
                  ${isToday ? StatusBadge({ label: 'Today', tone: 'indigo', showDot: false }) : ''}
                </div>
                ${slots.length === 0
                  ? `<div class="text-caption py-4 text-center">No scheduled classes</div>`
                  : slots.map((s) => `
                    <div class="dc-timetable-slot">
                      <div class="text-caption fw-semibold" style="color:var(--color-primary-text-accessible);">${escapeHtml(s.startTime)}–${escapeHtml(s.endTime)}</div>
                      <div class="fw-semibold mt-1" style="font-size:0.8125rem;">${escapeHtml(s.subjectCode)}</div>
                      <div class="text-caption text-truncate" title="${escapeHtml(s.subjectName)}">${escapeHtml(s.subjectName)}</div>
                      <div class="text-caption mt-1">${escapeHtml(s.room)} • ${escapeHtml(s.facultyName)}</div>
                    </div>
                  `).join('')}
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Mobile Day Selector + Vertical Timeline -->
      <div class="d-md-none">
        <div class="d-flex gap-2 overflow-auto pb-2 mb-3">
          ${WEEK_DAYS.map((day) => `
            <button
              type="button"
              class="btn btn-sm ${day === selectedDay ? 'btn-dc-primary' : 'btn-dc-secondary'} flex-shrink-0"
              data-tt-day="${escapeHtml(day)}"
            >
              ${escapeHtml(day.slice(0, 3))}${day === todayName ? ' •' : ''}
            </button>
          `).join('')}
        </div>
        ${daySlots.length === 0 ? EmptyState({
          icon: 'calendar-off',
          title: `No classes on ${selectedDay}`,
          description: 'Select another day to view scheduled lectures.'
        }) : `
          <div class="dc-timeline">
            ${daySlots.map((s) => `
              <div class="dc-timeline-item">
                <span class="dc-timeline-dot" aria-hidden="true"></span>
                <div class="fw-semibold">${escapeHtml(s.subjectCode)} — ${escapeHtml(s.subjectName)}</div>
                <div class="text-caption">${escapeHtml(s.startTime)} – ${escapeHtml(s.endTime)} • ${escapeHtml(s.room)}</div>
                <div class="text-caption">${escapeHtml(s.facultyName)}</div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderActiveTabs() {
    renderTabs({
      id: 'academics-tabs-mount',
      activeKey: activeTab,
      tabs: [
        { key: 'subjects', label: 'My Subjects', icon: 'book-open', contentHtml: buildSubjectsTabHtml() },
        { key: 'marks', label: 'Marks & Results', icon: 'award', contentHtml: buildMarksTabHtml() },
        { key: 'timetable', label: 'Class Timetable', icon: 'calendar-days', contentHtml: buildTimetableTabHtml() }
      ],
      onChange: (nextKey) => {
        activeTab = nextKey;
        wireTabInteractions();
      }
    });
    wireTabInteractions();
  }

  function wireTabInteractions() {
    refreshIcons(main);

    // Subject detail modal
    main.querySelectorAll('[data-open-subject]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = subjects.find((s) => s.id === btn.dataset.openSubject);
        if (!sub) return;
        const subSchedule = timetable.filter((t) => t.subjectId === sub.id);
        const subMarks = allMarks.filter((m) => m.subjectId === sub.id && m.published && m.obtainedMarks !== null);

        openModal({
          title: `${sub.code} — ${sub.name}`,
          size: 'lg',
          bodyHtml: `
            <div class="d-flex flex-column gap-3">
              <div>
                <h3 class="dc-card-title mb-1">Subject Overview</h3>
                <p class="text-body-sm text-secondary-dc mb-0">${escapeHtml(sub.overview || 'Core semester course syllabus.')}</p>
              </div>
              <div class="row g-3">
                <div class="col-sm-6">
                  <div class="p-3 rounded-3 border" style="border-color:var(--color-border);">
                    <div class="text-caption">Assigned Faculty</div>
                    <div class="fw-semibold mt-1">${escapeHtml(sub.facultyName)}</div>
                    <div class="text-caption mt-1">Credits: ${escapeHtml(sub.credits)} • Semester ${escapeHtml(sub.semester)}</div>
                  </div>
                </div>
                <div class="col-sm-6">
                  <div class="p-3 rounded-3 border" style="border-color:var(--color-border);">
                    <div class="text-caption">Published Assessments</div>
                    ${subMarks.length === 0
                      ? `<div class="text-caption mt-1">No graded assessments yet.</div>`
                      : subMarks.map((m) => `<div class="text-body-sm mt-1"><strong>${escapeHtml(m.assessmentName)}:</strong> ${m.obtainedMarks}/${m.maxMarks}</div>`).join('')
                    }
                  </div>
                </div>
              </div>
              <div>
                <h3 class="dc-card-title mb-2">Weekly Class Schedule</h3>
                ${subSchedule.length === 0
                  ? `<p class="text-caption mb-0">No timetable slots assigned.</p>`
                  : `<div class="d-flex flex-wrap gap-2">${subSchedule.map((s) => `<span class="dc-badge dc-badge-indigo">${escapeHtml(s.day)} ${escapeHtml(s.startTime)}–${escapeHtml(s.endTime)} (${escapeHtml(s.room)})</span>`).join('')}</div>`
                }
              </div>
            </div>
          `,
          footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close</button>`
        });
      });
    });

    // Marks filters & chart
    main.querySelector('#marks-sem-select')?.addEventListener('change', (e) => {
      selectedSemester = e.target.value;
      selectedAssessment = 'All';
      renderActiveTabs();
    });

    main.querySelector('#marks-assess-select')?.addEventListener('change', (e) => {
      selectedAssessment = e.target.value;
      renderActiveTabs();
    });

    if (activeTab === 'marks') {
      const graded = allMarks.filter((m) =>
        m.published &&
        String(m.semester) === String(selectedSemester) &&
        (selectedAssessment === 'All' || m.assessmentName === selectedAssessment) &&
        m.obtainedMarks !== null &&
        m.obtainedMarks !== undefined
      );
      if (graded.length > 0) {
        renderChart('academics-marks-chart', {
          type: 'bar',
          data: {
            labels: graded.map((g) => `${g.subjectCode}`),
            datasets: [{
              label: 'Score %',
              data: graded.map((g) => formatPercentage(g.obtainedMarks, g.maxMarks)),
              backgroundColor: '#6366F1',
              borderRadius: 8,
              maxBarThickness: 38
            }]
          },
          options: {
            scales: {
              y: { beginAtZero: true, max: 100, grid: { color: '#E2E8F0' } },
              x: { grid: { display: false } }
            }
          }
        });
      }
    }

    // Mobile timetable day buttons
    main.querySelectorAll('[data-tt-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDay = btn.dataset.ttDay;
        renderActiveTabs();
      });
    });
  }

  renderActiveTabs();
}
