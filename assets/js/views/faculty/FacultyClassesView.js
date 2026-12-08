import { ROUTES } from '../../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate } from '../../utils/formatters.js';
import { facultyService } from '../../services/facultyService.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { ProgressBar } from '../../components/Progress.js';
import { openModal } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderFacultyClassesView({ user, queryParams = {}, onNavigate }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const profRes = await facultyService.getProfile(user.id);
  if (!profRes.ok) {
    main.innerHTML = EmptyState({ icon: 'presentation', title: 'Faculty record unavailable', description: profRes.error });
    refreshIcons(main);
    return;
  }

  const faculty = profRes.data;
  const classesRes = await facultyService.getAssignedClasses(faculty.id);
  const allClasses = classesRes.ok ? classesRes.data : [];

  let search = '';
  let courseFilter = 'ALL';
  let semesterFilter = 'ALL';
  let sectionFilter = 'ALL';

  async function openClassDetailModal(subjectId) {
    const res = await facultyService.getClassDetails(faculty.id, subjectId);
    if (!res.ok) {
      toast.error('Access Error', res.error);
      return;
    }
    const { assignment, subject, course, enrolledStudents, timetable, recentSessions, assessments } = res.data;

    openModal({
      title: `${subject.code} — ${subject.name}`,
      size: 'lg',
      bodyHtml: `
        <div class="d-flex flex-wrap gap-2 mb-3">
          ${StatusBadge({ label: course?.code || 'Course', tone: 'indigo', showDot: false })}
          ${StatusBadge({ label: `Semester ${assignment.semester} • Sec ${assignment.section}`, tone: 'neutral', showDot: false })}
          ${StatusBadge({ label: `${enrolledStudents.length} Students`, tone: 'success', showDot: false })}
        </div>

        <p class="text-body-sm text-secondary-dc mb-4">${escapeHtml(subject.overview || 'Assigned teaching module.')}</p>

        <div class="row g-3 mb-4">
          <div class="col-md-6">
            <h3 class="dc-card-title mb-2">Weekly Timetable</h3>
            ${timetable.length === 0 ? '<p class="text-caption">No slots scheduled.</p>' : `
              <div class="d-flex flex-column gap-2">
                ${timetable.map((t) => `
                  <div class="p-2 rounded-3 border d-flex justify-content-between text-caption" style="border-color:var(--color-border);">
                    <span><strong>${escapeHtml(t.day)}</strong> (${escapeHtml(t.room)})</span>
                    <span>${escapeHtml(t.startTime)}–${escapeHtml(t.endTime)}</span>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
          <div class="col-md-6">
            <h3 class="dc-card-title mb-2">Assessments</h3>
            ${assessments.length === 0 ? '<p class="text-caption">No assessments configured.</p>' : `
              <div class="d-flex flex-column gap-2">
                ${assessments.map((a) => `
                  <div class="p-2 rounded-3 border d-flex justify-content-between align-items-center text-caption" style="border-color:var(--color-border);">
                    <span><strong>${escapeHtml(a.title)}</strong> (${escapeHtml(a.maxMarks)}m)</span>
                    ${StatusBadge({ label: a.status })}
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>

        <h3 class="dc-card-title mb-2">Enrolled Students (${enrolledStudents.length})</h3>
        <div class="dc-table-wrap mb-4">
          <table class="dc-table">
            <thead><tr><th>Roll No</th><th>Name</th><th>Status</th></tr></thead>
            <tbody>
              ${enrolledStudents.map((s) => `
                <tr><td>${escapeHtml(s.rollNumber)}</td><td>${escapeHtml(s.name)}</td><td>${StatusBadge({ label: s.status })}</td></tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <h3 class="dc-card-title mb-2">Recent Attendance Sessions (${recentSessions.length})</h3>
        ${recentSessions.length === 0 ? '<p class="text-caption mb-0">No attendance sessions recorded yet.</p>' : `
          <div class="d-flex flex-wrap gap-2">
            ${recentSessions.slice(0, 5).map((s) => {
              const present = s.records.filter((r) => r.status === 'Present').length;
              return `<span class="dc-badge dc-badge-neutral">${escapeHtml(formatDate(s.date))} (${escapeHtml(s.sessionSlot)}): ${present}/${s.records.length} Present</span>`;
            }).join('')}
          </div>
        `}
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Close</button>
        <button type="button" class="btn btn-dc-primary" id="cls-modal-att-btn">Mark Attendance</button>
      `,
      onMount: (modalEl, close) => {
        modalEl.querySelector('#cls-modal-att-btn')?.addEventListener('click', () => {
          close();
          onNavigate(`${ROUTES.FACULTY_ATTENDANCE}?subjectId=${subjectId}`);
        });
      }
    });
  }

  function draw() {
    const courses = Array.from(new Set(allClasses.map((c) => c.courseCode)));
    const semesters = Array.from(new Set(allClasses.map((c) => c.semester)));
    const sections = Array.from(new Set(allClasses.map((c) => c.section)));

    const filtered = allClasses.filter((c) => {
      if (courseFilter !== 'ALL' && c.courseCode !== courseFilter) return false;
      if (semesterFilter !== 'ALL' && String(c.semester) !== String(semesterFilter)) return false;
      if (sectionFilter !== 'ALL' && c.section !== sectionFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        return c.subjectName.toLowerCase().includes(q) || c.subjectCode.toLowerCase().includes(q);
      }
      return true;
    });

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">My Classes</h1>
            <p class="text-secondary-dc mb-0">Classes assigned to ${escapeHtml(faculty.name)} (${allClasses.length} active assignments).</p>
          </div>
        </div>

        <!-- Filters -->
        <section class="dc-card">
          <div class="dc-toolbar mb-0">
            <div class="dc-toolbar-group">
              <div class="dc-search-box">
                <span class="dc-search-icon">${renderIcon('search', 16)}</span>
                <input type="search" id="cls-search" class="form-control" placeholder="Search assigned subjects..." value="${escapeHtml(search)}" aria-label="Search assigned classes" />
              </div>
              <select id="cls-course" class="form-select" style="width:auto;" aria-label="Filter by course">
                <option value="ALL">All Courses</option>
                ${courses.map((c) => `<option value="${escapeHtml(c)}" ${courseFilter === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
              </select>
              <select id="cls-sem" class="form-select" style="width:auto;" aria-label="Filter by semester">
                <option value="ALL">All Semesters</option>
                ${semesters.map((s) => `<option value="${s}" ${String(semesterFilter) === String(s) ? 'selected' : ''}>Semester ${s}</option>`).join('')}
              </select>
              <select id="cls-sec" class="form-select" style="width:auto;" aria-label="Filter by section">
                <option value="ALL">All Sections</option>
                ${sections.map((sec) => `<option value="${escapeHtml(sec)}" ${sectionFilter === sec ? 'selected' : ''}>Section ${escapeHtml(sec)}</option>`).join('')}
              </select>
            </div>
          </div>
        </section>

        ${filtered.length === 0 ? `
          <div class="dc-card">${EmptyState({ icon: 'presentation', title: 'No matching classes', description: 'Adjust your search or filters to view your assigned classes.' })}</div>
        ` : `
          <div class="dc-bento-grid">
            ${filtered.map((cls) => `
              <article class="dc-card dc-span-6 d-flex flex-column justify-content-between gap-3">
                <div>
                  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                    ${StatusBadge({ label: cls.subjectCode, tone: 'indigo', showDot: false })}
                    <span class="text-caption">${escapeHtml(cls.courseCode)} • Sem ${escapeHtml(cls.semester)} • Sec ${escapeHtml(cls.section)}</span>
                  </div>
                  <h2 class="dc-card-title mb-1">${escapeHtml(cls.subjectName)}</h2>
                  <div class="d-flex flex-wrap gap-3 text-caption mb-3">
                    <span><strong>${cls.enrolledCount}</strong> Enrolled Students</span>
                    <span><strong>${cls.sessionsConducted}</strong> Sessions Recorded</span>
                    <span><strong>${cls.assessmentsCount}</strong> Assessments (${cls.draftAssessmentsCount} draft)</span>
                  </div>

                  ${ProgressBar({ value: cls.averageAttendance, max: 100, label: 'Class Average Attendance', tone: cls.averageAttendance < 75 && cls.sessionsConducted > 0 ? 'warning' : 'success' })}

                  <div class="mt-3 d-flex flex-wrap gap-1">
                    ${cls.weeklySchedule.map((t) => `<span class="dc-badge dc-badge-neutral">${escapeHtml(t.day.slice(0, 3))} ${escapeHtml(t.startTime)} (${escapeHtml(t.room)})</span>`).join('')}
                  </div>
                </div>

                <div class="pt-3 border-top d-flex flex-wrap gap-2 justify-content-end">
                  <button type="button" class="btn btn-sm btn-dc-secondary" data-cls-detail="${escapeHtml(cls.subjectId)}">Details</button>
                  <button type="button" class="btn btn-sm btn-dc-secondary" data-cls-students="${escapeHtml(cls.subjectId)}">Students</button>
                  <button type="button" class="btn btn-sm btn-dc-secondary" data-cls-marks="${escapeHtml(cls.subjectId)}">Manage Marks</button>
                  <button type="button" class="btn btn-sm btn-dc-primary" data-cls-att="${escapeHtml(cls.subjectId)}">Mark Attendance</button>
                </div>
              </article>
            `).join('')}
          </div>
        `}
      </div>
    `;

    refreshIcons(main);

    const searchInput = main.querySelector('#cls-search');
    searchInput?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      search = e.target.value;
      draw();
      const next = main.querySelector('#cls-search');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
    main.querySelector('#cls-course')?.addEventListener('change', (e) => { courseFilter = e.target.value; draw(); });
    main.querySelector('#cls-sem')?.addEventListener('change', (e) => { semesterFilter = e.target.value; draw(); });
    main.querySelector('#cls-sec')?.addEventListener('change', (e) => { sectionFilter = e.target.value; draw(); });

    main.querySelectorAll('[data-cls-detail]').forEach((b) => b.addEventListener('click', () => openClassDetailModal(b.dataset.clsDetail)));
    main.querySelectorAll('[data-cls-att]').forEach((b) => b.addEventListener('click', () => onNavigate(`${ROUTES.FACULTY_ATTENDANCE}?subjectId=${b.dataset.clsAtt}`)));
    main.querySelectorAll('[data-cls-students]').forEach((b) => b.addEventListener('click', () => onNavigate(`${ROUTES.FACULTY_STUDENTS}?subjectId=${b.dataset.clsStudents}`)));
    main.querySelectorAll('[data-cls-marks]').forEach((b) => b.addEventListener('click', () => onNavigate(`${ROUTES.FACULTY_MARKS}?subjectId=${b.dataset.clsMarks}`)));
  }

  draw();
  if (queryParams.subjectId) {
    openClassDetailModal(queryParams.subjectId);
  }
}
