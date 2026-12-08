import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { getInitials } from '../../utils/formatters.js';
import { facultyService } from '../../services/facultyService.js';
import { BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { createDataTable } from '../../components/DataTable.js';
import { openDrawer } from '../../components/Drawer.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderFacultyStudentsView({ user, queryParams = {} }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const profRes = await facultyService.getProfile(user.id);
  if (!profRes.ok) {
    main.innerHTML = EmptyState({ icon: 'users', title: 'Directory unavailable', description: profRes.error });
    refreshIcons(main);
    return;
  }

  const faculty = profRes.data;
  const [classesRes, studentsRes] = await Promise.all([
    facultyService.getAssignedClasses(faculty.id),
    facultyService.getAssignedStudents(faculty.id)
  ]);

  const classes = classesRes.ok ? classesRes.data : [];
  const students = studentsRes.ok ? studentsRes.data : [];

  main.innerHTML = `
    <div class="anim-page-enter d-flex flex-column gap-4">
      <div>
        <h1 class="text-page-title mb-1">Student Directory</h1>
        <p class="text-secondary-dc mb-0">Scoped strictly to students enrolled in your assigned classes (${students.length} students).</p>
      </div>

      ${BentoCard({
        title: 'Assigned Class Roster',
        subtitle: 'Click View Details to inspect attendance and published marks in your subjects only',
        spanClass: 'dc-span-12',
        bodyHtml: `<div id="fac-students-table-mount"></div>`
      })}
    </div>
  `;

  async function openStudentDetailDrawer(studentId) {
    const res = await facultyService.getStudentScopedDetails(faculty.id, studentId);
    if (!res.ok) {
      toast.error('Access Restricted', res.error);
      return;
    }
    const { academicIdentity, subjectStats, publishedMarks } = res.data;

    openDrawer({
      title: academicIdentity.name,
      position: 'right',
      bodyHtml: `
        <div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
          <span class="dc-avatar dc-avatar-lg">${escapeHtml(getInitials(academicIdentity.name))}</span>
          <div>
            <div class="fw-bold">${escapeHtml(academicIdentity.name)}</div>
            <div class="text-caption">${escapeHtml(academicIdentity.rollNumber)} • ${escapeHtml(academicIdentity.courseCode)} Sem ${escapeHtml(academicIdentity.semester)}</div>
            <div class="mt-1">${StatusBadge({ label: academicIdentity.status })}</div>
          </div>
        </div>

        <h3 class="dc-card-title mb-2">Attendance in Your Subjects</h3>
        <div class="d-flex flex-column gap-2 mb-4">
          ${subjectStats.map((s) => `
            <div class="p-3 rounded-3 border" style="border-color:var(--color-border);">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <strong>${escapeHtml(s.code)}</strong>
                ${StatusBadge({ label: `${s.percentage}%`, tone: s.conducted > 0 && s.percentage < 75 ? 'warning' : 'success', showDot: false })}
              </div>
              <div class="text-caption">${escapeHtml(s.name)} • ${s.attended}/${s.conducted} sessions attended</div>
            </div>
          `).join('')}
        </div>

        <h3 class="dc-card-title mb-2">Published Assessment Performance</h3>
        ${publishedMarks.length === 0 ? '<p class="text-caption mb-0">No published assessment marks in your subjects yet.</p>' : `
          <div class="d-flex flex-column gap-2">
            ${publishedMarks.map((m) => `
              <div class="p-2 rounded-3 border d-flex justify-content-between align-items-center" style="border-color:var(--color-border);">
                <div>
                  <div class="fw-semibold text-body-sm">${escapeHtml(m.subjectCode)} — ${escapeHtml(m.assessmentName)}</div>
                </div>
                <span class="fw-bold">${m.obtainedMarks === null ? 'Pending' : `${m.obtainedMarks}/${m.maxMarks}`}</span>
              </div>
            `).join('')}
          </div>
        `}
      `,
      footerHtml: `<button type="button" class="btn btn-dc-secondary" data-drawer-close>Close</button>`
    });
  }

  const courseOpts = Array.from(new Set(students.map((s) => s.courseCode))).map((c) => ({ value: c, label: c }));
  const semOpts = Array.from(new Set(students.map((s) => s.semester))).map((s) => ({ value: String(s), label: `Semester ${s}` }));
  const classOpts = classes.map((c) => ({ value: c.subjectId, label: `${c.subjectCode} — ${c.subjectName}` }));

  createDataTable('fac-students-table-mount', {
    rows: students,
    searchable: true,
    searchPlaceholder: 'Search by student name or roll number...',
    pageSize: 6,
    defaultSortKey: 'rollNumber',
    emptyIcon: 'users',
    emptyTitle: 'No assigned students found',
    emptyDescription: 'No students match your current search or class filters.',
    filters: [
      {
        key: 'subjectFilter',
        label: 'Assigned Class',
        options: classOpts,
        predicate: (row, val) => row.relevantSubjectIds.includes(val)
      },
      { key: 'courseCode', label: 'Course', options: courseOpts },
      { key: 'semester', label: 'Semester', options: semOpts }
    ],
    columns: [
      {
        key: 'name',
        label: 'Student',
        sortable: true,
        render: (r) => `
          <div class="d-flex align-items-center gap-2">
            <span class="dc-avatar">${escapeHtml(getInitials(r.name))}</span>
            <span class="fw-semibold">${escapeHtml(r.name)}</span>
          </div>
        `
      },
      { key: 'rollNumber', label: 'Roll Number', sortable: true },
      { key: 'courseCode', label: 'Course', sortable: true },
      { key: 'semester', label: 'Semester', sortable: true, render: (r) => `Sem ${escapeHtml(r.semester)}` },
      { key: 'section', label: 'Section', sortable: true },
      {
        key: 'relevantAttendancePct',
        label: 'Relevant Attendance',
        sortable: true,
        render: (r) => StatusBadge({
          label: `${r.relevantAttendancePct}% (${r.relevantAttended}/${r.relevantConducted})`,
          tone: r.relevantConducted > 0 && r.relevantAttendancePct < 75 ? 'warning' : 'success',
          showDot: false
        })
      },
      {
        key: 'actions',
        label: 'Actions',
        render: (r) => `
          <button type="button" class="btn btn-sm btn-dc-secondary" data-stu-drawer="${escapeHtml(r.id)}">
            ${renderIcon('eye', 14)}
            <span>View Details</span>
          </button>
        `
      }
    ],
    onAfterRender: (mount) => {
      mount.querySelectorAll('[data-stu-drawer]').forEach((btn) => {
        btn.addEventListener('click', () => openStudentDetailDrawer(btn.dataset.stuDrawer));
      });
    }
  });

  if (queryParams.subjectId) {
    const filterSel = main.querySelector('[data-dt-filter="subjectFilter"]');
    if (filterSel) {
      filterSel.value = queryParams.subjectId;
      filterSel.dispatchEvent(new Event('change'));
    }
  }
}
