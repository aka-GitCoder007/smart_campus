import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { getInitials } from '../../utils/formatters.js';
import { validators, validateFields } from '../../utils/validators.js';
import { studentService } from '../../services/studentService.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, applyFormErrors } from '../../components/FormControls.js';
import { openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderStudentProfileView({ user, onProfileUpdated }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const res = await studentService.getProfile(user.id);
  if (!res.ok) {
    main.innerHTML = EmptyState({
      icon: 'user-x',
      title: 'Profile not found',
      description: res.error || 'Unable to load student profile.'
    });
    refreshIcons(main);
    return;
  }

  let student = res.data;
  let isEditing = false;
  let isDirty = false;
  let avatarPreviewUrl = student.profilePhoto || null;

  function draw() {
    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">My Profile</h1>
            <p class="text-secondary-dc mb-0">Manage your permitted personal details. Academic identifiers are read-only.</p>
          </div>
          <div class="d-flex gap-2">
            ${!isEditing ? `
              <button type="button" class="btn btn-dc-primary" id="profile-edit-btn">
                ${renderIcon('pencil', 16)}
                <span>Edit Profile</span>
              </button>
            ` : `
              <button type="button" class="btn btn-dc-secondary" id="profile-cancel-btn">Cancel</button>
              <button type="submit" form="student-profile-form" class="btn btn-dc-primary" id="profile-save-btn">
                ${renderIcon('save', 16)}
                <span>Save Changes</span>
              </button>
            `}
          </div>
        </div>

        <!-- Profile Header Card -->
        <section class="dc-card p-0 overflow-hidden">
          <div class="dc-profile-cover" aria-hidden="true"></div>
          <div class="dc-profile-header-body">
            <div class="d-flex flex-wrap align-items-start justify-content-between gap-3">
              <div class="d-flex flex-wrap align-items-start gap-3">
                ${avatarPreviewUrl
                  ? `<img src="${escapeHtml(avatarPreviewUrl)}" alt="${escapeHtml(student.name)} preview avatar" class="dc-profile-avatar-xl" />`
                  : `<div class="dc-profile-avatar-xl">${escapeHtml(getInitials(student.name))}</div>`
                }
                <div class="dc-profile-identity-meta">
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <h2 class="text-section-title mb-0">${escapeHtml(student.name)}</h2>
                    ${StatusBadge({ label: student.status })}
                  </div>
                  <div class="text-secondary-dc mt-1">
                    ${escapeHtml(student.rollNumber)} • ${escapeHtml(student.courseCode)} • ${escapeHtml(student.departmentName)} • Semester ${escapeHtml(student.semester)}
                  </div>
                </div>
              </div>

              ${isEditing ? `
                <div class="dc-profile-identity-meta">
                  <label for="profile-avatar-input" class="btn btn-sm btn-dc-secondary mb-0" style="cursor:pointer;">
                    ${renderIcon('image', 14)}
                    <span>Upload Photo</span>
                  </label>
                  <input type="file" id="profile-avatar-input" accept="image/jpeg,image/png,image/webp" class="d-none" />
                </div>
              ` : ''}
            </div>
          </div>
        </section>

        <form id="student-profile-form" class="dc-bento-grid" novalidate>
          <!-- Permitted Editable Personal Information -->
          <section class="dc-card dc-span-6">
            <div class="dc-card-header">
              <div>
                <h2 class="dc-card-title">Personal Information</h2>
                <p class="dc-card-subtitle">${isEditing ? 'Permitted fields are currently editable' : 'Click Edit Profile to update personal contact details'}</p>
              </div>
              ${StatusBadge({ label: isEditing ? 'Editing' : 'Permitted Fields', tone: isEditing ? 'warning' : 'indigo', showDot: false })}
            </div>

            ${FormField({
              id: 'prof-name',
              name: 'name',
              label: 'Full Name',
              value: student.name,
              required: true,
              readonly: !isEditing
            })}
            ${FormField({
              id: 'prof-email',
              name: 'email',
              type: 'email',
              label: 'Email Address',
              value: student.email,
              required: true,
              readonly: !isEditing
            })}
            ${FormField({
              id: 'prof-phone',
              name: 'phone',
              label: 'Phone Number',
              value: student.phone || '',
              placeholder: '+1 (555) 000-0000',
              readonly: !isEditing
            })}
            ${FormField({
              id: 'prof-dob',
              name: 'dateOfBirth',
              type: 'date',
              label: 'Date of Birth',
              value: student.dateOfBirth || '',
              readonly: !isEditing
            })}
            ${FormField({
              id: 'prof-address',
              name: 'address',
              label: 'Campus / Residential Address',
              value: student.address || '',
              readonly: !isEditing
            })}
            ${FormField({
              id: 'prof-emergency',
              name: 'emergencyContact',
              label: 'Emergency Contact',
              value: student.emergencyContact || '',
              readonly: !isEditing
            })}
          </section>

          <!-- Strictly Read-Only Academic Information -->
          <section class="dc-card dc-span-6">
            <div class="dc-card-header">
              <div>
                <h2 class="dc-card-title">Academic Information</h2>
                <p class="dc-card-subtitle">Managed by Academic Administration (Read-only)</p>
              </div>
              ${StatusBadge({ label: 'Read-Only', tone: 'neutral', showDot: false })}
            </div>

            ${FormField({ id: 'acad-roll', label: 'Roll Number', value: student.rollNumber, readonly: true, disabled: true })}
            ${FormField({ id: 'acad-reg', label: 'Registration Number', value: student.registrationNumber || 'REG-PROVISIONAL', readonly: true, disabled: true })}
            ${FormField({ id: 'acad-dept', label: 'Department', value: student.departmentName, readonly: true, disabled: true })}
            ${FormField({ id: 'acad-course', label: 'Course', value: student.courseName, readonly: true, disabled: true })}
            <div class="row g-3">
              <div class="col-sm-6">
                ${FormField({ id: 'acad-sem', label: 'Semester', value: `Semester ${student.semester}`, readonly: true, disabled: true })}
              </div>
              <div class="col-sm-6">
                ${FormField({ id: 'acad-session', label: 'Academic Session', value: student.academicSession || '2026–2027', readonly: true, disabled: true })}
              </div>
            </div>
            ${FormField({ id: 'acad-status', label: 'Enrollment Status', value: student.status, readonly: true, disabled: true })}
          </section>
        </form>
      </div>
    `;

    refreshIcons(main);

    main.querySelector('#profile-edit-btn')?.addEventListener('click', () => {
      isEditing = true;
      isDirty = false;
      draw();
    });

    main.querySelector('#profile-cancel-btn')?.addEventListener('click', () => {
      if (!isDirty) {
        isEditing = false;
        draw();
        return;
      }
      openConfirmDialog({
        title: 'Discard Unsaved Changes?',
        message: 'You have unsaved edits on your profile. Discard them and exit edit mode?',
        confirmLabel: 'Discard',
        tone: 'danger',
        onConfirm: () => {
          isEditing = false;
          isDirty = false;
          draw();
        }
      });
    });

    const formEl = main.querySelector('#student-profile-form');
    formEl?.addEventListener('input', () => {
      if (isEditing) isDirty = true;
    });

    main.querySelector('#profile-avatar-input')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const uploadRes = await studentService.uploadPhoto(file);
      if (!uploadRes.ok) {
        toast.error('Upload Failed', uploadRes.error || 'Could not upload profile photo.');
        e.target.value = '';
        return;
      }
      student.profilePhoto = uploadRes.data?.profilePhoto || null;
      avatarPreviewUrl = student.profilePhoto;
      toast.success('Profile Photo Updated', 'Your profile photo has been saved.');
      draw();
    });

    formEl?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isEditing) return;

      const values = Object.fromEntries(new FormData(formEl).entries());
      const validation = validateFields(values, {
        name: [validators.required('Full Name'), validators.minLength(2, 'Full Name')],
        email: [validators.required('Email Address'), validators.email],
        phone: [validators.phone]
      });

      applyFormErrors(formEl, validation.errors);
      if (!validation.isValid) {
        toast.error('Validation Failed', 'Please correct the highlighted personal fields.');
        return;
      }

      const saveRes = await studentService.updateProfile(student.id, values);
      if (!saveRes.ok) {
        toast.error('Update Failed', saveRes.error || 'Could not save profile changes.');
        return;
      }

      student = { ...student, ...saveRes.data };
      isEditing = false;
      isDirty = false;
      toast.success('Profile Updated', 'Your personal details have been saved in simulated demo storage.');
      if (typeof onProfileUpdated === 'function') {
        onProfileUpdated();
      } else {
        draw();
      }
    });
  }

  draw();
}
