import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { getInitials } from '../../utils/formatters.js';
import { validators, validateFields } from '../../utils/validators.js';
import { studentService } from '../../services/studentService.js';
import { departmentService } from '../../services/departmentService.js';
import { academicService } from '../../services/academicService.js';
import { BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { createDataTable } from '../../components/DataTable.js';
import { FormField, SelectField, applyFormErrors } from '../../components/FormControls.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { openDrawer } from '../../components/Drawer.js';
import { SkeletonLoader } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderAdminStudentsView({ queryParams = {} }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const [stuRes, deptRes, courseRes] = await Promise.all([
    studentService.getAll(),
    departmentService.getAll(),
    academicService.getCourses()
  ]);

  let students = stuRes.ok ? stuRes.data : [];
  const departments = (deptRes.ok ? deptRes.data : []).filter((d) => d.status !== 'Archived');
  const courses = (courseRes.ok ? courseRes.data : []).filter((c) => c.status !== 'Archived');

  async function reloadTable() {
    const res = await studentService.getAll();
    if (res.ok) {
      students = res.data;
      draw();
    }
  }

  function openStudentFormModal(existing = null) {
    const isEdit = Boolean(existing);
    const initialDept = existing?.departmentId || departments[0]?.id || '';
    const initialCourses = courses.filter((c) => c.departmentId === initialDept);
    const initialCourse = existing?.courseId || initialCourses[0]?.id || '';
    const initialCourseObj = courses.find((c) => c.id === initialCourse);
    const maxSem = initialCourseObj?.totalSemesters || 8;

    openModal({
      title: isEdit ? `Edit Student — ${existing.name}` : 'Add Student',
      size: 'lg',
      bodyHtml: `
        ${isEdit ? `
          <div class="dc-auth-alert tone-warning mb-3" role="note">
            ${renderIcon('alert-triangle', 17)}
            <div>Changing department, course, or semester does not automatically migrate historical attendance or marks records.</div>
          </div>
        ` : ''}
        <form id="adm-student-form" novalidate>
          <div class="row g-3">
            <div class="col-md-6">${FormField({ id: 'stu-name', name: 'name', label: 'Full Name', value: existing?.name || '', required: true })}</div>
            <div class="col-md-6">${FormField({ id: 'stu-email', name: 'email', type: 'email', label: 'Email', value: existing?.email || '', required: true })}</div>
            <div class="col-md-6">${FormField({ id: 'stu-roll', name: 'rollNumber', label: 'Roll Number', value: existing?.rollNumber || '', required: true })}</div>
            <div class="col-md-6">${FormField({ id: 'stu-phone', name: 'phone', label: 'Phone Number', value: existing?.phone || '' })}</div>
            <div class="col-md-6">
              ${SelectField({
                id: 'stu-dept',
                name: 'departmentId',
                label: 'Department',
                value: initialDept,
                required: true,
                options: departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))
              })}
            </div>
            <div class="col-md-6">
              ${SelectField({
                id: 'stu-course',
                name: 'courseId',
                label: 'Course',
                value: initialCourse,
                required: true,
                options: initialCourses.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` }))
              })}
            </div>
            <div class="col-md-4">
              ${SelectField({
                id: 'stu-sem',
                name: 'semester',
                label: 'Semester',
                value: String(existing?.semester || 1),
                required: true,
                options: Array.from({ length: maxSem }, (_, i) => ({ value: String(i + 1), label: `Semester ${i + 1}` }))
              })}
            </div>
            <div class="col-md-4">${FormField({ id: 'stu-sec', name: 'section', label: 'Section', value: existing?.section || 'A', required: true })}</div>
            <div class="col-md-4">
              ${SelectField({
                id: 'stu-status',
                name: 'status',
                label: 'Enrollment Status',
                value: existing?.status || 'Active',
                options: ['Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived']
              })}
            </div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-student-form" class="btn btn-dc-primary">${isEdit ? 'Save Changes' : 'Create Student'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-student-form');
        const deptSel = modalEl.querySelector('#stu-dept');
        const courseSel = modalEl.querySelector('#stu-course');
        const semSel = modalEl.querySelector('#stu-sem');

        deptSel?.addEventListener('change', () => {
          const matching = courses.filter((c) => c.departmentId === deptSel.value);
          courseSel.innerHTML = matching.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('');
          const first = matching[0];
          const sCount = first?.totalSemesters || 8;
          semSel.innerHTML = Array.from({ length: sCount }, (_, i) => `<option value="${i + 1}">Semester ${i + 1}</option>`).join('');
        });

        courseSel?.addEventListener('change', () => {
          const cObj = courses.find((c) => c.id === courseSel.value);
          const sCount = cObj?.totalSemesters || 8;
          semSel.innerHTML = Array.from({ length: sCount }, (_, i) => `<option value="${i + 1}">Semester ${i + 1}</option>`).join('');
        });

        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            name: [validators.required('Full Name'), validators.minLength(2, 'Full Name')],
            email: [validators.required('Email'), validators.email],
            rollNumber: [validators.required('Roll Number'), validators.minLength(4, 'Roll Number')],
            phone: [validators.phone],
            departmentId: [validators.required('Department')],
            courseId: [validators.required('Course')],
            semester: [validators.required('Semester')],
            section: [validators.required('Section')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = isEdit
            ? await studentService.update(existing.id, values)
            : await studentService.create(values);

          if (!res.ok) {
            toast.error('Operation Failed', res.error);
            return;
          }
          close();
          toast.success(isEdit ? 'Student Updated' : 'Student Created', `${res.data.name} (${res.data.rollNumber}) saved.`);
          await reloadTable();
        });
      }
    });
  }

  async function openStudentDetailDrawer(studentId) {
    const res = await studentService.getFullDetails(studentId);
    if (!res.ok) {
      toast.error('Error', res.error);
      return;
    }
    const { student, enrolledSubjects, attendanceSummary, publishedMarks, tickets } = res.data;

    openDrawer({
      title: student.name,
      position: 'right',
      bodyHtml: `
        <div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
          <span class="dc-avatar dc-avatar-lg">${escapeHtml(getInitials(student.name))}</span>
          <div>
            <div class="fw-bold">${escapeHtml(student.name)}</div>
            <div class="text-caption">${escapeHtml(student.id)} • ${escapeHtml(student.rollNumber)}</div>
            <div class="mt-1">${StatusBadge({ label: student.status })}</div>
          </div>
        </div>

        <h3 class="dc-card-title mb-2">Personal & Academic Identity</h3>
        <div class="p-3 rounded-3 border mb-4 text-body-sm" style="border-color:var(--color-border);background:var(--color-surface-subtle);">
          <div><strong>Email:</strong> ${escapeHtml(student.email)}</div>
          <div><strong>Phone:</strong> ${escapeHtml(student.phone || '—')}</div>
          <div><strong>Department:</strong> ${escapeHtml(student.departmentName)}</div>
          <div><strong>Course:</strong> ${escapeHtml(student.courseName)} (Sem ${student.semester}, Sec ${escapeHtml(student.section)})</div>
          <div><strong>Attendance:</strong> ${attendanceSummary.percentage}% (${attendanceSummary.attended}/${attendanceSummary.conducted})</div>
        </div>

        <h3 class="dc-card-title mb-2">Enrolled Subjects (${enrolledSubjects.length})</h3>
        <div class="d-flex flex-wrap gap-1 mb-4">
          ${enrolledSubjects.length === 0 ? '<span class="text-caption">No enrolled subjects.</span>' : enrolledSubjects.map((s) => `<span class="dc-badge dc-badge-indigo">${escapeHtml(s.code)} — ${escapeHtml(s.name)}</span>`).join('')}
        </div>

        <h3 class="dc-card-title mb-2">Published Marks (${publishedMarks.length})</h3>
        <div class="d-flex flex-column gap-2 mb-4">
          ${publishedMarks.length === 0 ? '<span class="text-caption">No published marks.</span>' : publishedMarks.map((m) => `
            <div class="p-2 rounded-3 border d-flex justify-content-between text-caption" style="border-color:var(--color-border);">
              <span><strong>${escapeHtml(m.subjectCode)}</strong> — ${escapeHtml(m.assessmentName)}</span>
              <strong>${m.obtainedMarks === null ? 'Pending' : `${m.obtainedMarks}/${m.maxMarks}`}</strong>
            </div>
          `).join('')}
        </div>

        <h3 class="dc-card-title mb-2">Support Tickets (${tickets.length})</h3>
        <div class="d-flex flex-column gap-2">
          ${tickets.length === 0 ? '<span class="text-caption">No support requests submitted.</span>' : tickets.map((t) => `
            <div class="p-2 rounded-3 border d-flex justify-content-between align-items-center text-caption" style="border-color:var(--color-border);">
              <span class="text-truncate me-2">${escapeHtml(t.id)} — ${escapeHtml(t.subject)}</span>
              ${StatusBadge({ label: t.status })}
            </div>
          `).join('')}
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-dc-secondary" data-drawer-close>Close</button>`
    });
  }

  function draw() {
    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Student Management</h1>
            <p class="text-secondary-dc mb-0">Manage student records, account approvals, and non-destructive archival (${students.length} total records).</p>
          </div>
          <button type="button" class="btn btn-dc-primary" id="adm-add-student-btn">
            ${renderIcon('user-plus', 16)}
            <span>Add Student</span>
          </button>
        </div>

        ${BentoCard({
          title: 'Student Directory',
          subtitle: 'Archive preserves historical attendance, marks, and support tickets',
          spanClass: 'dc-span-12',
          bodyHtml: `<div id="adm-students-table-mount"></div>`
        })}
      </div>
    `;

    refreshIcons(main);
    main.querySelector('#adm-add-student-btn')?.addEventListener('click', () => openStudentFormModal(null));

    createDataTable('adm-students-table-mount', {
      rows: students,
      searchable: true,
      searchPlaceholder: 'Search by name, ID, roll no, or email...',
      pageSize: 6,
      defaultSortKey: 'rollNumber',
      filters: [
        { key: 'departmentId', label: 'Department', options: departments.map((d) => ({ value: d.id, label: d.code })) },
        { key: 'courseId', label: 'Course', options: courses.map((c) => ({ value: c.id, label: c.code })) },
        { key: 'semester', label: 'Semester', options: [1, 2, 3, 4, 5, 6, 7, 8].map((s) => ({ value: String(s), label: `Sem ${s}` })) },
        { key: 'status', label: 'Status', options: ['Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived'] }
      ],
      columns: [
        {
          key: 'name',
          label: 'Student',
          sortable: true,
          render: (r) => `
            <div class="d-flex align-items-center gap-2">
              <span class="dc-avatar">${escapeHtml(getInitials(r.name))}</span>
              <div>
                <div class="fw-semibold">${escapeHtml(r.name)}</div>
                <div class="text-caption">${escapeHtml(r.id)}</div>
              </div>
            </div>
          `
        },
        { key: 'rollNumber', label: 'Roll No', sortable: true },
        { key: 'departmentCode', label: 'Dept', sortable: true },
        { key: 'courseCode', label: 'Course', sortable: true },
        { key: 'semester', label: 'Sem / Sec', sortable: true, render: (r) => `Sem ${escapeHtml(r.semester)} (${escapeHtml(r.section)})` },
        { key: 'status', label: 'Status', sortable: true, render: (r) => StatusBadge({ label: r.status }) },
        {
          key: 'actions',
          label: 'Actions',
          render: (r) => `
            <div class="d-flex flex-wrap gap-1">
              <button type="button" class="btn btn-sm btn-dc-secondary" data-stu-view="${escapeHtml(r.id)}">View</button>
              <button type="button" class="btn btn-sm btn-dc-secondary" data-stu-edit="${escapeHtml(r.id)}">Edit</button>
              ${r.status === 'Pending Approval'
                ? `<button type="button" class="btn btn-sm btn-dc-primary" data-stu-status="${escapeHtml(r.id)}" data-next-status="Active">Approve</button>`
                : r.status === 'Active' || r.status === 'Provisional'
                  ? `<button type="button" class="btn btn-sm btn-dc-ghost" data-stu-status="${escapeHtml(r.id)}" data-next-status="Inactive">Deactivate</button>`
                  : `<button type="button" class="btn btn-sm btn-dc-ghost" data-stu-status="${escapeHtml(r.id)}" data-next-status="Active">Activate</button>`
              }
              ${r.status !== 'Archived'
                ? `<button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-stu-status="${escapeHtml(r.id)}" data-next-status="Archived">Archive</button>`
                : ''
              }
            </div>
          `
        }
      ],
      onAfterRender: (mount) => {
        mount.querySelectorAll('[data-stu-view]').forEach((b) => b.addEventListener('click', () => openStudentDetailDrawer(b.dataset.stuView)));
        mount.querySelectorAll('[data-stu-edit]').forEach((b) => {
          b.addEventListener('click', () => {
            const stu = students.find((s) => s.id === b.dataset.stuEdit);
            if (stu) openStudentFormModal(stu);
          });
        });
        mount.querySelectorAll('[data-stu-status]').forEach((b) => {
          b.addEventListener('click', () => {
            const stu = students.find((s) => s.id === b.dataset.stuStatus);
            const nextStatus = b.dataset.nextStatus;
            if (!stu) return;
            openConfirmDialog({
              title: `${nextStatus === 'Archived' ? 'Archive' : 'Change Status for'} ${stu.name}?`,
              message: nextStatus === 'Archived'
                ? 'Archiving preserves historical attendance, marks, and support tickets while preventing login.'
                : `Set account status to "${nextStatus}"?`,
              confirmLabel: nextStatus === 'Archived' ? 'Archive Student' : `Set ${nextStatus}`,
              tone: nextStatus === 'Archived' || nextStatus === 'Inactive' ? 'danger' : 'primary',
              onConfirm: async () => {
                const res = await studentService.setStatus(stu.id, nextStatus);
                if (!res.ok) return toast.error('Error', res.error);
                toast.success('Status Updated', `${stu.name} is now ${nextStatus}.`);
                await reloadTable();
              }
            });
          });
        });
      }
    });
  }

  draw();
  if (queryParams.action === 'add') {
    openStudentFormModal(null);
  }
}
