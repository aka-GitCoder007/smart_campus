import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { getInitials } from '../../utils/formatters.js';
import { validators, validateFields } from '../../utils/validators.js';
import { facultyService } from '../../services/facultyService.js';
import { themeService } from '../../services/themeService.js';
import { renderThemeModeSelectorHtml, bindThemeModeSelector } from '../../components/CampusEclipseToggle.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, applyFormErrors } from '../../components/FormControls.js';
import { BentoCard } from '../../components/Cards.js';
import { openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderFacultyProfileView({ user, onProfileUpdated }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const res = await facultyService.getProfile(user.id);
  if (!res.ok) {
    main.innerHTML = EmptyState({ icon: 'user-x', title: 'Profile unavailable', description: res.error });
    refreshIcons(main);
    return;
  }

  let faculty = res.data;
  let isEditing = false;
  let isDirty = false;

  function draw() {
    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Faculty Profile</h1>
            <p class="text-secondary-dc mb-0">Manage contact details and workspace theme preferences. Institutional assignments are read-only.</p>
          </div>
          <div class="d-flex gap-2">
            ${!isEditing ? `
              <button type="button" class="btn btn-dc-primary" id="fac-prof-edit-btn">
                ${renderIcon('pencil', 15)}
                <span>Edit Profile</span>
              </button>
            ` : `
              <button type="button" class="btn btn-dc-secondary" id="fac-prof-cancel-btn">Cancel</button>
              <button type="submit" form="faculty-profile-form" class="btn btn-dc-primary">
                ${renderIcon('save', 15)}
                <span>Save Changes</span>
              </button>
            `}
          </div>
        </div>

        <section class="dc-card p-0 overflow-hidden">
          <div class="dc-profile-cover" aria-hidden="true"></div>
          <div class="dc-profile-header-body">
            <div class="d-flex flex-wrap align-items-start gap-3">
              ${faculty.profilePhoto
        ? `<img src="${escapeHtml(faculty.profilePhoto)}" alt="${escapeHtml(faculty.name)} profile photo" class="dc-profile-avatar-xl" />`
        : `<div class="dc-profile-avatar-xl">${escapeHtml(getInitials(faculty.name))}</div>`
      }
              <div class="dc-profile-identity-meta">
                <div class="d-flex flex-wrap align-items-center gap-2">
                  <h2 class="text-section-title mb-0">${escapeHtml(faculty.name)}</h2>
                  ${StatusBadge({ label: faculty.status })}
                </div>
                <div class="text-secondary-dc mt-1">
                  ${escapeHtml(faculty.facultyCode)} • ${escapeHtml(faculty.designation)} • ${escapeHtml(faculty.departmentName)}
                </div>
              </div>
                <div class="dc-profile-identity-meta">
                  <label for="faculty-avatar-input" class="btn btn-sm btn-dc-secondary mb-0" style="cursor:pointer;">
                    ${renderIcon('image', 14)}
                    <span>Upload Photo</span>
                  </label>
                  <input type="file" id="faculty-avatar-input" accept="image/jpeg,image/png,image/webp" class="d-none" />
                </div>
            </div>
          </div>
        </section>

        <form id="faculty-profile-form" class="dc-bento-grid" novalidate>
          <section class="dc-card dc-span-6">
            <div class="dc-card-header">
              <div>
                <h2 class="dc-card-title">Contact & Office Details</h2>
                <p class="dc-card-subtitle">${isEditing ? 'Permitted fields are editable' : 'Click Edit Profile to update'}</p>
              </div>
              ${StatusBadge({ label: isEditing ? 'Editing' : 'Permitted Fields', tone: isEditing ? 'warning' : 'indigo', showDot: false })}
            </div>

            ${FormField({ id: 'fac-name', name: 'name', label: 'Full Name', value: faculty.name, required: true, readonly: !isEditing })}
            ${FormField({ id: 'fac-email', name: 'email', type: 'email', label: 'Institutional Email', value: faculty.email, required: true, readonly: !isEditing })}
            ${FormField({ id: 'fac-phone', name: 'phone', label: 'Phone Number', value: faculty.phone || '', readonly: !isEditing })}
            ${FormField({ id: 'fac-room', name: 'officeRoom', label: 'Office Room', value: faculty.officeRoom || '', readonly: !isEditing })}
            ${FormField({ id: 'fac-hours', name: 'officeHours', label: 'Student Consultation Hours', value: faculty.officeHours || '', readonly: !isEditing })}
            ${FormField({ id: 'fac-spec', name: 'specialization', label: 'Specialization', value: faculty.specialization || '', readonly: !isEditing })}
          </section>

          <div class="dc-span-6 d-flex flex-column gap-4">
            <section class="dc-card">
              <div class="dc-card-header">
                <div>
                  <h2 class="dc-card-title">Institutional Identity</h2>
                  <p class="dc-card-subtitle">Managed by Administration (Read-only)</p>
                </div>
                ${StatusBadge({ label: 'Read-Only', tone: 'neutral', showDot: false })}
              </div>
              <div class="row g-3">
                <div class="col-sm-6">${FormField({ id: 'fac-id', label: 'Faculty ID', value: faculty.facultyCode, readonly: true, disabled: true })}</div>
                <div class="col-sm-6">${FormField({ id: 'fac-desig', label: 'Designation', value: faculty.designation, readonly: true, disabled: true })}</div>
              </div>
              ${FormField({ id: 'fac-dept', label: 'Department', value: faculty.departmentName, readonly: true, disabled: true })}

              <div class="mt-2">
                <div class="form-label">Assigned Subjects</div>
                <div class="d-flex flex-wrap gap-2">
                  ${(faculty.assignments || []).map((a) => `
                    <span class="dc-badge dc-badge-indigo">${escapeHtml(a.subject?.code || '—')} — ${escapeHtml(a.subject?.name || '—')}</span>
                  `).join('')}
                </div>
              </div>
            </section>

            ${BentoCard({
        title: 'Teaching Schedule Summary',
        subtitle: 'Weekly assigned lecture slots',
        spanClass: '',
        bodyHtml: (faculty.schedule || []).length === 0
          ? `<p class="text-caption mb-0">No timetable slots assigned.</p>`
          : `
                  <div class="d-flex flex-column gap-2">
                    ${faculty.schedule.map((s) => `
                      <div class="d-flex justify-content-between align-items-center p-2 rounded-3 border" style="border-color:var(--color-border);">
                        <div>
                          <div class="fw-semibold text-body-sm">${escapeHtml(s.day)} • ${escapeHtml(s.subjectCode)}</div>
                          <div class="text-caption">${escapeHtml(s.room)}</div>
                        </div>
                        <span class="text-caption fw-semibold">${escapeHtml(s.startTime)}–${escapeHtml(s.endTime)}</span>
                      </div>
                    `).join('')}
                  </div>
                `
      })}
          </div>
        </form>

        <!-- Theme Appearance Preferences -->
        ${BentoCard({
        title: 'Workspace Theme Appearance (Campus Eclipse)',
        subtitle: 'Persists across portals, page refreshes, and logout',
        spanClass: 'dc-span-12',
        bodyHtml: `<div id="faculty-theme-selector-mount">${renderThemeModeSelectorHtml()}</div>`
      })}
      </div>
    `;

    refreshIcons(main);

    const themeMount = main.querySelector('#faculty-theme-selector-mount');
    bindThemeModeSelector(themeMount);
    const unsubTheme = themeService.subscribe(() => {
      const el = document.getElementById('faculty-theme-selector-mount');
      if (!el) {
        unsubTheme();
        return;
      }
      el.innerHTML = renderThemeModeSelectorHtml();
      refreshIcons(el);
      bindThemeModeSelector(el);
    });

    main.querySelector('#fac-prof-edit-btn')?.addEventListener('click', () => {
      isEditing = true;
      isDirty = false;
      draw();
    });

    main.querySelector('#fac-prof-cancel-btn')?.addEventListener('click', () => {
      if (!isDirty) {
        isEditing = false;
        draw();
        return;
      }
      openConfirmDialog({
        title: 'Discard Unsaved Edits?',
        message: 'Discard your unsaved faculty profile changes?',
        confirmLabel: 'Discard',
        tone: 'danger',
        onConfirm: () => {
          isEditing = false;
          isDirty = false;
          draw();
        }
      });
    });

    const formEl = main.querySelector('#faculty-profile-form');
    main.querySelector('#faculty-avatar-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploadRes = await facultyService.uploadPhoto(file);
      if (!uploadRes.ok) {
        toast.error('Upload Failed', uploadRes.error || 'Could not upload profile photo.');
        e.target.value = '';
        return;
      }
      faculty.profilePhoto = uploadRes.data?.profilePhoto || null;
      toast.success('Profile Photo Updated', 'Your faculty profile photo has been saved.');
      draw();
    });
    formEl?.addEventListener('input', () => {
      if (isEditing) isDirty = true;
    });

    formEl?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isEditing) return;

      const values = Object.fromEntries(new FormData(formEl).entries());
      const validation = validateFields(values, {
        name: [validators.required('Full Name'), validators.minLength(2, 'Full Name')],
        email: [validators.required('Email'), validators.email],
        phone: [validators.phone]
      });
      applyFormErrors(formEl, validation.errors);
      if (!validation.isValid) return;

      const saveRes = await facultyService.updateProfile(faculty.id, values);
      if (!saveRes.ok) {
        toast.error('Update Failed', saveRes.error);
        return;
      }

      faculty = { ...faculty, ...saveRes.data };
      isEditing = false;
      isDirty = false;
      toast.success('Faculty Profile Updated', 'Changes saved and synced across the portal.');
      if (typeof onProfileUpdated === 'function') onProfileUpdated();
      else draw();
    });
  }

  draw();
}
