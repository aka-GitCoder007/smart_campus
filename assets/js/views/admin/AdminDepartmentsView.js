import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { validators, validateFields } from '../../utils/validators.js';
import { departmentService } from '../../services/departmentService.js';
import { academicService } from '../../services/academicService.js';
import { renderTabs } from '../../components/Tabs.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, SelectField, applyFormErrors } from '../../components/FormControls.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderAdminDepartmentsView({ queryParams = {} }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  let departments = [];
  let courses = [];
  let subjects = [];
  let activeTab = 'departments';

  async function loadAll() {
    const [dRes, cRes, sRes] = await Promise.all([
      departmentService.getAll(),
      academicService.getCourses(),
      academicService.getSubjects()
    ]);
    departments = dRes.ok ? dRes.data : [];
    courses = cRes.ok ? cRes.data : [];
    subjects = sRes.ok ? sRes.data : [];
    draw();
  }

  function openDeptModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? `Edit Department — ${existing.code}` : 'Create Department',
      bodyHtml: `
        <form id="adm-dept-form" novalidate>
          <div class="row g-3">
            <div class="col-sm-4">${FormField({ id: 'd-code', name: 'code', label: 'Code', value: existing?.code || '', placeholder: 'e.g. AI', required: true })}</div>
            <div class="col-sm-8">${FormField({ id: 'd-name', name: 'name', label: 'Department Name', value: existing?.name || '', required: true })}</div>
          </div>
          ${FormField({ id: 'd-head', name: 'headName', label: 'Department Head', value: existing?.headName || '' })}
          <div class="row g-3">
            <div class="col-sm-6">${FormField({ id: 'd-email', name: 'email', type: 'email', label: 'Office Email', value: existing?.email || '', required: true })}</div>
            <div class="col-sm-6">${FormField({ id: 'd-phone', name: 'phone', label: 'Office Phone', value: existing?.phone || '', required: true })}</div>
          </div>
          ${FormField({ id: 'd-bldg', name: 'building', label: 'Building / Block', value: existing?.building || '', required: true })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-dept-form" class="btn btn-dc-primary">${isEdit ? 'Save Department' : 'Create Department'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-dept-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            code: [validators.required('Code'), validators.minLength(2, 'Code')],
            name: [validators.required('Name')],
            email: [validators.required('Email'), validators.email],
            phone: [validators.required('Phone'), validators.phone],
            building: [validators.required('Building')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = await departmentService.save(isEdit ? { id: existing.id, ...values } : values);
          if (!res.ok) return toast.error('Save Failed', res.error);
          close();
          toast.success(isEdit ? 'Department Updated' : 'Department Created', `${res.data.name} saved.`);
          await loadAll();
        });
      }
    });
  }

  function openCourseModal(existing = null) {
    const isEdit = Boolean(existing);
    const activeDepts = departments.filter((d) => d.status !== 'Archived');
    openModal({
      title: isEdit ? `Edit Course — ${existing.code}` : 'Create Course',
      bodyHtml: `
        <form id="adm-course-form" novalidate>
          <div class="row g-3">
            <div class="col-sm-4">${FormField({ id: 'c-code', name: 'code', label: 'Course Code', value: existing?.code || '', placeholder: 'e.g. M.Tech AI', required: true })}</div>
            <div class="col-sm-8">${FormField({ id: 'c-name', name: 'name', label: 'Course Name', value: existing?.name || '', required: true })}</div>
          </div>
          ${SelectField({
            id: 'c-dept',
            name: 'departmentId',
            label: 'Parent Department',
            value: existing?.departmentId || activeDepts[0]?.id || '',
            required: true,
            options: activeDepts.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))
          })}
          <div class="row g-3">
            <div class="col-sm-6">${FormField({ id: 'c-dur', name: 'durationYears', type: 'number', label: 'Duration (Years)', value: String(existing?.durationYears || 4), required: true })}</div>
            <div class="col-sm-6">${FormField({ id: 'c-sem', name: 'totalSemesters', type: 'number', label: 'Total Semesters', value: String(existing?.totalSemesters || 8), required: true })}</div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-course-form" class="btn btn-dc-primary">${isEdit ? 'Save Course' : 'Create Course'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-course-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            code: [validators.required('Code')],
            name: [validators.required('Name')],
            departmentId: [validators.required('Department')],
            durationYears: [validators.required('Duration'), validators.numberRange(1, 6, 'Duration')],
            totalSemesters: [validators.required('Semesters'), validators.numberRange(1, 12, 'Semesters')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = await departmentService.saveCourse(isEdit ? { id: existing.id, ...values } : values);
          if (!res.ok) return toast.error('Save Failed', res.error);
          close();
          toast.success(isEdit ? 'Course Updated' : 'Course Created', `${res.data.code} saved.`);
          await loadAll();
        });
      }
    });
  }

  function openSubjectModal(existing = null) {
    const isEdit = Boolean(existing);
    const activeCourses = courses.filter((c) => c.status !== 'Archived');
    openModal({
      title: isEdit ? `Edit Subject — ${existing.code}` : 'Create Subject',
      bodyHtml: `
        <form id="adm-sub-form" novalidate>
          <div class="row g-3">
            <div class="col-sm-4">${FormField({ id: 's-code', name: 'code', label: 'Subject Code', value: existing?.code || '', placeholder: 'e.g. CS-505', required: true })}</div>
            <div class="col-sm-8">${FormField({ id: 's-name', name: 'name', label: 'Subject Name', value: existing?.name || '', required: true })}</div>
          </div>
          ${SelectField({
            id: 's-course',
            name: 'courseId',
            label: 'Course',
            value: existing?.courseId || activeCourses[0]?.id || '',
            required: true,
            options: activeCourses.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` }))
          })}
          <div class="row g-3">
            <div class="col-sm-4">${FormField({ id: 's-sem', name: 'semester', type: 'number', label: 'Semester', value: String(existing?.semester || 1), required: true })}</div>
            <div class="col-sm-4">${FormField({ id: 's-cred', name: 'credits', type: 'number', label: 'Credits', value: String(existing?.credits || 3), required: true })}</div>
            <div class="col-sm-4">${SelectField({ id: 's-type', name: 'subjectType', label: 'Type', value: existing?.subjectType || 'Core', options: ['Core', 'Lab', 'Elective'] })}</div>
          </div>
          ${FormField({ id: 's-over', name: 'overview', label: 'Overview', value: existing?.overview || '' })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-sub-form" class="btn btn-dc-primary">${isEdit ? 'Save Subject' : 'Create Subject'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-sub-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            code: [validators.required('Subject Code')],
            name: [validators.required('Subject Name')],
            courseId: [validators.required('Course')],
            semester: [validators.required('Semester'), validators.numberRange(1, 12, 'Semester')],
            credits: [validators.required('Credits'), validators.numberRange(1, 10, 'Credits')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = await departmentService.saveSubject(isEdit ? { id: existing.id, ...values } : values);
          if (!res.ok) return toast.error('Save Failed', res.error);
          close();
          toast.success(isEdit ? 'Subject Updated' : 'Subject Created', `${res.data.code} saved.`);
          await loadAll();
        });
      }
    });
  }

  function showDependencyWarning(errMessage) {
    openModal({
      title: 'Dependency Warning — Archival Blocked',
      size: 'sm',
      bodyHtml: `
        <div class="dc-auth-alert tone-warning mb-0">
          ${renderIcon('alert-triangle', 18)}
          <div>${escapeHtml(errMessage)}</div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Understood</button>`
    });
  }

  function draw() {
    const deptHtml = `
      <div class="d-flex justify-content-end mb-3">
        <button type="button" class="btn btn-sm btn-dc-primary" id="adm-new-dept-btn">${renderIcon('plus', 14)}<span>Create Department</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Code</th><th>Department Name</th><th>Head</th><th>Faculty</th><th>Students</th><th>Courses</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${departments.map((d) => `
              <tr>
                <td class="fw-bold">${escapeHtml(d.code)}</td>
                <td><div class="fw-semibold">${escapeHtml(d.name)}</div><div class="text-caption">${escapeHtml(d.building)}</div></td>
                <td>${escapeHtml(d.headName)}</td>
                <td>${d.facultyCount}</td>
                <td>${d.studentCount}</td>
                <td>${d.courseCount}</td>
                <td>${StatusBadge({ label: d.status })}</td>
                <td>
                  <div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-dc-secondary" data-edit-dept="${escapeHtml(d.id)}">Edit</button>
                    ${d.status !== 'Archived' ? `<button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-arch-dept="${escapeHtml(d.id)}">Archive</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const coursesHtml = `
      <div class="d-flex justify-content-end mb-3">
        <button type="button" class="btn btn-sm btn-dc-primary" id="adm-new-course-btn">${renderIcon('plus', 14)}<span>Create Course</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Code</th><th>Course Name</th><th>Department</th><th>Duration</th><th>Semesters</th><th>Enrolled</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${courses.map((c) => `
              <tr>
                <td class="fw-bold">${escapeHtml(c.code)}</td>
                <td class="fw-semibold">${escapeHtml(c.name)}</td>
                <td>${escapeHtml(c.departmentName)}</td>
                <td>${escapeHtml(c.durationYears || 4)} yrs</td>
                <td>${escapeHtml(c.totalSemesters)}</td>
                <td>${escapeHtml(c.enrollmentCount || 0)}</td>
                <td>${StatusBadge({ label: c.status })}</td>
                <td>
                  <div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-dc-secondary" data-edit-course="${escapeHtml(c.id)}">Edit</button>
                    ${c.status !== 'Archived' ? `<button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-arch-course="${escapeHtml(c.id)}">Archive</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const subjectsHtml = `
      <div class="d-flex justify-content-end mb-3">
        <button type="button" class="btn btn-sm btn-dc-primary" id="adm-new-sub-btn">${renderIcon('plus', 14)}<span>Create Subject</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Code</th><th>Subject Name</th><th>Course</th><th>Semester</th><th>Credits</th><th>Type</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${subjects.map((s) => `
              <tr>
                <td class="fw-bold">${escapeHtml(s.code)}</td>
                <td class="fw-semibold">${escapeHtml(s.name)}</td>
                <td>${escapeHtml(s.courseCode)}</td>
                <td>Sem ${escapeHtml(s.semester)}</td>
                <td>${escapeHtml(s.credits)}</td>
                <td>${StatusBadge({ label: s.subjectType || 'Core', showDot: false })}</td>
                <td>${StatusBadge({ label: s.status || 'Active' })}</td>
                <td>
                  <div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-dc-secondary" data-edit-sub="${escapeHtml(s.id)}">Edit</button>
                    ${s.status !== 'Archived' ? `<button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-arch-sub="${escapeHtml(s.id)}">Archive</button>` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div>
          <h1 class="text-page-title mb-1">Departments & Academic Structure</h1>
          <p class="text-secondary-dc mb-0">Manage departments, degree courses, and subjects with dependency protection.</p>
        </div>
        <div class="dc-card">
          <div id="adm-depts-tabs-mount"></div>
        </div>
      </div>
    `;

    const wireEvents = () => {
      refreshIcons(main);
      main.querySelector('#adm-new-dept-btn')?.addEventListener('click', () => openDeptModal(null));
      main.querySelector('#adm-new-course-btn')?.addEventListener('click', () => openCourseModal(null));
      main.querySelector('#adm-new-sub-btn')?.addEventListener('click', () => openSubjectModal(null));

      main.querySelectorAll('[data-edit-dept]').forEach((b) => b.addEventListener('click', () => openDeptModal(departments.find((d) => d.id === b.dataset.editDept))));
      main.querySelectorAll('[data-edit-course]').forEach((b) => b.addEventListener('click', () => openCourseModal(courses.find((c) => c.id === b.dataset.editCourse))));
      main.querySelectorAll('[data-edit-sub]').forEach((b) => b.addEventListener('click', () => openSubjectModal(subjects.find((s) => s.id === b.dataset.editSub))));

      main.querySelectorAll('[data-arch-dept]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Archive Department?',
            message: 'Departments with active courses, faculty, or students cannot be archived.',
            confirmLabel: 'Archive',
            tone: 'danger',
            onConfirm: async () => {
              const res = await departmentService.archive(b.dataset.archDept);
              if (!res.ok) return showDependencyWarning(res.error);
              toast.info('Archived', 'Department archived.');
              await loadAll();
            }
          });
        });
      });

      main.querySelectorAll('[data-arch-course]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Archive Course?',
            message: 'Courses with active subjects or enrolled students cannot be archived.',
            confirmLabel: 'Archive',
            tone: 'danger',
            onConfirm: async () => {
              const res = await departmentService.archiveCourse(b.dataset.archCourse);
              if (!res.ok) return showDependencyWarning(res.error);
              toast.info('Archived', 'Course archived.');
              await loadAll();
            }
          });
        });
      });

      main.querySelectorAll('[data-arch-sub]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Archive Subject?',
            message: 'Subjects with active enrollments or faculty assignments cannot be archived.',
            confirmLabel: 'Archive',
            tone: 'danger',
            onConfirm: async () => {
              const res = await departmentService.archiveSubject(b.dataset.archSub);
              if (!res.ok) return showDependencyWarning(res.error);
              toast.info('Archived', 'Subject archived.');
              await loadAll();
            }
          });
        });
      });
    };

    renderTabs({
      id: 'adm-depts-tabs-mount',
      activeKey: activeTab,
      tabs: [
        { key: 'departments', label: `Departments (${departments.length})`, icon: 'network', contentHtml: deptHtml },
        { key: 'courses', label: `Courses (${courses.length})`, icon: 'graduation-cap', contentHtml: coursesHtml },
        { key: 'subjects', label: `Subjects (${subjects.length})`, icon: 'book-open', contentHtml: subjectsHtml }
      ],
      onChange: (next) => {
        activeTab = next;
        wireEvents();
      }
    });
    wireEvents();
  }

  await loadAll();
  if (queryParams.action === 'add') {
    openDeptModal(null);
  }
}
