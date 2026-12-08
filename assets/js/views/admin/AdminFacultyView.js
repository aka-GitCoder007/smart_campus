import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { getInitials } from '../../utils/formatters.js';
import { validators, validateFields } from '../../utils/validators.js';
import { facultyService } from '../../services/facultyService.js';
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

export async function renderAdminFacultyView({ queryParams = {} }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const [facRes, deptRes, subRes] = await Promise.all([
    facultyService.getAll(),
    departmentService.getAll(),
    academicService.getSubjects()
  ]);

  let facultyList = facRes.ok ? facRes.data : [];
  const departments = (deptRes.ok ? deptRes.data : []).filter((d) => d.status !== 'Archived');
  const subjects = (subRes.ok ? subRes.data : []).filter((s) => s.status !== 'Archived');

  async function reload() {
    const res = await facultyService.getAll();
    if (res.ok) {
      facultyList = res.data;
      draw();
    }
  }

  function openFacultyModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? `Edit Faculty — ${existing.name}` : 'Add Faculty Member',
      bodyHtml: `
        <form id="adm-fac-form" novalidate>
          ${FormField({ id: 'fac-m-name', name: 'name', label: 'Full Name', value: existing?.name || '', required: true })}
          ${FormField({ id: 'fac-m-email', name: 'email', type: 'email', label: 'Institutional Email', value: existing?.email || '', required: true })}
          <div class="row g-3">
            <div class="col-sm-6">${FormField({ id: 'fac-m-code', name: 'facultyCode', label: 'Faculty ID', value: existing?.facultyCode || '', placeholder: 'e.g. FAC-CS-310', required: true, readonly: isEdit })}</div>
            <div class="col-sm-6">${FormField({ id: 'fac-m-phone', name: 'phone', label: 'Phone Number', value: existing?.phone || '' })}</div>
          </div>
          <div class="row g-3">
            <div class="col-sm-6">
              ${SelectField({
                id: 'fac-m-dept',
                name: 'departmentId',
                label: 'Department',
                value: existing?.departmentId || departments[0]?.id || '',
                required: true,
                options: departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))
              })}
            </div>
            <div class="col-sm-6">${FormField({ id: 'fac-m-desig', name: 'designation', label: 'Designation', value: existing?.designation || 'Assistant Professor', required: true })}</div>
          </div>
          ${FormField({ id: 'fac-m-room', name: 'officeRoom', label: 'Office Room', value: existing?.officeRoom || '' })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-fac-form" class="btn btn-dc-primary">${isEdit ? 'Save Changes' : 'Create Faculty'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-fac-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            name: [validators.required('Full Name'), validators.minLength(2, 'Full Name')],
            email: [validators.required('Email'), validators.email],
            facultyCode: [validators.required('Faculty ID')],
            departmentId: [validators.required('Department')],
            designation: [validators.required('Designation')],
            phone: [validators.phone]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = isEdit
            ? await facultyService.update(existing.id, values)
            : await facultyService.create(values);

          if (!res.ok) return toast.error('Save Failed', res.error);
          close();
          toast.success(isEdit ? 'Faculty Updated' : 'Faculty Created', `${res.data.name} saved.`);
          await reload();
        });
      }
    });
  }

  function openAssignClassModal(fac) {
    const deptSubjects = subjects.filter((s) => s.departmentId === fac.departmentId);
    openModal({
      title: `Assign Class — ${fac.name}`,
      bodyHtml: `
        <form id="adm-fac-assign-form" novalidate>
          <p class="text-caption mb-3">Department: <strong>${escapeHtml(fac.departmentName)}</strong>. Duplicate assignments and timetable conflicts are blocked.</p>
          ${SelectField({
            id: 'assign-sub',
            name: 'subjectId',
            label: 'Department Subject / Class',
            required: true,
            options: deptSubjects.length === 0
              ? [{ value: '', label: 'No active subjects in department' }]
              : deptSubjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name} (Sem ${s.semester})` }))
          })}
          ${FormField({ id: 'assign-sec', name: 'section', label: 'Section', value: 'A', required: true })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-fac-assign-form" class="btn btn-dc-primary">Assign Class</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-fac-assign-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          if (!values.subjectId) return toast.error('Missing Subject', 'No subject available in this department.');
          const res = await facultyService.assignClass({
            facultyId: fac.id,
            subjectId: values.subjectId,
            section: values.section.trim().toUpperCase()
          });
          if (!res.ok) return toast.error('Assignment Blocked', res.error);
          close();
          toast.success('Class Assigned', 'Faculty portal class list updated.');
          await reload();
        });
      }
    });
  }

  async function openFacultyDrawer(facId) {
    const res = await facultyService.getProfile(facId);
    if (!res.ok) return toast.error('Error', res.error);
    const fac = res.data;

    openDrawer({
      title: fac.name,
      position: 'right',
      bodyHtml: `
        <div class="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
          <span class="dc-avatar dc-avatar-lg">${escapeHtml(getInitials(fac.name))}</span>
          <div>
            <div class="fw-bold">${escapeHtml(fac.name)}</div>
            <div class="text-caption">${escapeHtml(fac.facultyCode)} • ${escapeHtml(fac.designation)}</div>
            <div class="mt-1">${StatusBadge({ label: fac.status })}</div>
          </div>
        </div>

        <div class="p-3 rounded-3 border mb-4 text-body-sm" style="border-color:var(--color-border);background:var(--color-surface-subtle);">
          <div><strong>Department:</strong> ${escapeHtml(fac.departmentName)}</div>
          <div><strong>Email:</strong> ${escapeHtml(fac.email)}</div>
          <div><strong>Phone:</strong> ${escapeHtml(fac.phone || '—')}</div>
          <div><strong>Office:</strong> ${escapeHtml(fac.officeRoom || '—')}</div>
        </div>

        <h3 class="dc-card-title mb-2">Assigned Classes (${fac.assignments.length})</h3>
        <div class="d-flex flex-column gap-2 mb-4">
          ${fac.assignments.length === 0 ? '<p class="text-caption">No classes assigned.</p>' : fac.assignments.map((a) => `
            <div class="p-2 rounded-3 border d-flex justify-content-between align-items-center" style="border-color:var(--color-border);">
              <div>
                <div class="fw-semibold text-body-sm">${escapeHtml(a.subject?.code || '—')} — ${escapeHtml(a.subject?.name || '—')}</div>
                <div class="text-caption">${escapeHtml(a.course?.code || '—')} • Sem ${a.semester} (Sec ${escapeHtml(a.section)})</div>
              </div>
              <button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-rem-assign="${escapeHtml(a.id)}">Unassign</button>
            </div>
          `).join('')}
        </div>

        <h3 class="dc-card-title mb-2">Teaching Schedule (${fac.schedule.length})</h3>
        <div class="d-flex flex-column gap-2">
          ${fac.schedule.length === 0 ? '<p class="text-caption mb-0">No timetable slots.</p>' : fac.schedule.map((s) => `
            <div class="p-2 rounded-3 border text-caption d-flex justify-content-between" style="border-color:var(--color-border);">
              <span><strong>${escapeHtml(s.day)}</strong> • ${escapeHtml(s.subjectCode)} (${escapeHtml(s.room)})</span>
              <span>${escapeHtml(s.startTime)}–${escapeHtml(s.endTime)}</span>
            </div>
          `).join('')}
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-dc-secondary" data-drawer-close>Close</button>`,
      onMount: (drawerEl, close) => {
        drawerEl.querySelectorAll('[data-rem-assign]').forEach((btn) => {
          btn.addEventListener('click', () => {
            openConfirmDialog({
              title: 'Remove Assignment?',
              message: 'Historical attendance and marks remain preserved.',
              confirmLabel: 'Remove',
              tone: 'danger',
              onConfirm: async () => {
                await facultyService.removeAssignment(btn.dataset.remAssign);
                close();
                toast.info('Assignment Removed', 'Historical academic data preserved.');
                await reload();
              }
            });
          });
        });
      }
    });
  }

  function draw() {
    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Faculty Management</h1>
            <p class="text-secondary-dc mb-0">Manage faculty accounts, department assignments, and class workloads (${facultyList.length} records).</p>
          </div>
          <button type="button" class="btn btn-dc-primary" id="adm-add-fac-btn">
            ${renderIcon('plus', 16)}
            <span>Add Faculty</span>
          </button>
        </div>

        ${BentoCard({
          title: 'Faculty Directory',
          subtitle: 'Updating assignments reflects directly in Faculty My Classes while preserving historical records',
          spanClass: 'dc-span-12',
          bodyHtml: `<div id="adm-faculty-table-mount"></div>`
        })}
      </div>
    `;

    refreshIcons(main);
    main.querySelector('#adm-add-fac-btn')?.addEventListener('click', () => openFacultyModal(null));

    createDataTable('adm-faculty-table-mount', {
      rows: facultyList,
      searchable: true,
      searchPlaceholder: 'Search faculty by name, ID, designation...',
      pageSize: 6,
      defaultSortKey: 'name',
      filters: [
        { key: 'departmentId', label: 'Department', options: departments.map((d) => ({ value: d.id, label: d.code })) },
        { key: 'status', label: 'Status', options: ['Active', 'Inactive', 'Archived'] }
      ],
      columns: [
        {
          key: 'name',
          label: 'Faculty',
          sortable: true,
          render: (r) => `
            <div class="d-flex align-items-center gap-2">
              <span class="dc-avatar">${escapeHtml(getInitials(r.name))}</span>
              <div>
                <div class="fw-semibold">${escapeHtml(r.name)}</div>
                <div class="text-caption">${escapeHtml(r.email)}</div>
              </div>
            </div>
          `
        },
        { key: 'facultyCode', label: 'Faculty ID', sortable: true },
        { key: 'departmentCode', label: 'Dept', sortable: true },
        { key: 'designation', label: 'Designation', sortable: true },
        {
          key: 'assignedCount',
          label: 'Assigned Classes',
          render: (r) => r.assignedLabels.length === 0
            ? `<span class="text-caption">None</span>`
            : r.assignedLabels.map((lbl) => `<span class="dc-badge dc-badge-indigo me-1 mb-1">${escapeHtml(lbl)}</span>`).join('')
        },
        { key: 'status', label: 'Status', sortable: true, render: (r) => StatusBadge({ label: r.status }) },
        {
          key: 'actions',
          label: 'Actions',
          render: (r) => `
            <div class="d-flex flex-wrap gap-1">
              <button type="button" class="btn btn-sm btn-dc-secondary" data-fac-view="${escapeHtml(r.id)}">View</button>
              <button type="button" class="btn btn-sm btn-dc-secondary" data-fac-edit="${escapeHtml(r.id)}">Edit</button>
              <button type="button" class="btn btn-sm btn-dc-primary" data-fac-assign="${escapeHtml(r.id)}">Assign</button>
              ${r.status === 'Active'
                ? `<button type="button" class="btn btn-sm btn-dc-ghost" data-fac-status="${escapeHtml(r.id)}" data-next="Inactive">Deactivate</button>`
                : `<button type="button" class="btn btn-sm btn-dc-ghost" data-fac-status="${escapeHtml(r.id)}" data-next="Active">Activate</button>`
              }
              ${r.status !== 'Archived'
                ? `<button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-fac-status="${escapeHtml(r.id)}" data-next="Archived">Archive</button>`
                : ''
              }
            </div>
          `
        }
      ],
      onAfterRender: (mount) => {
        mount.querySelectorAll('[data-fac-view]').forEach((b) => b.addEventListener('click', () => openFacultyDrawer(b.dataset.facView)));
        mount.querySelectorAll('[data-fac-edit]').forEach((b) => {
          b.addEventListener('click', () => {
            const fac = facultyList.find((f) => f.id === b.dataset.facEdit);
            if (fac) openFacultyModal(fac);
          });
        });
        mount.querySelectorAll('[data-fac-assign]').forEach((b) => {
          b.addEventListener('click', () => {
            const fac = facultyList.find((f) => f.id === b.dataset.facAssign);
            if (fac) openAssignClassModal(fac);
          });
        });
        mount.querySelectorAll('[data-fac-status]').forEach((b) => {
          b.addEventListener('click', () => {
            const fac = facultyList.find((f) => f.id === b.dataset.facStatus);
            const next = b.dataset.next;
            if (!fac) return;
            openConfirmDialog({
              title: `${next === 'Archived' ? 'Archive' : 'Update Status for'} ${fac.name}?`,
              message: `Set faculty status to "${next}"? Historical attendance and marks remain preserved.`,
              confirmLabel: `Set ${next}`,
              tone: next === 'Active' ? 'primary' : 'danger',
              onConfirm: async () => {
                await facultyService.setStatus(fac.id, next);
                toast.success('Faculty Updated', `${fac.name} is now ${next}.`);
                await reload();
              }
            });
          });
        });
      }
    });
  }

  draw();
  if (queryParams.action === 'add') {
    openFacultyModal(null);
  }
}
