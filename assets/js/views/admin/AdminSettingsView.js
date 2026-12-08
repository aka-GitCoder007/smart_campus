import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { validators, validateFields } from '../../utils/validators.js';
import { settingsService } from '../../services/settingsService.js';
import { authService } from '../../services/authService.js';
import { themeService } from '../../services/themeService.js';
import { renderThemeModeSelectorHtml, bindThemeModeSelector } from '../../components/CampusEclipseToggle.js';
import { BentoCard } from '../../components/Cards.js';
import { FormField, applyFormErrors } from '../../components/FormControls.js';
import { openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader } from '../../components/States.js';
import { toast } from '../../components/Toast.js';
import { applyAccessibilityPreferences } from '../student/StudentSettingsView.js';

export async function renderAdminSettingsView({ user, onProfileUpdated }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const [cfgRes, prefsRes] = await Promise.all([
    settingsService.getSystemConfig(),
    settingsService.getPreferences(user.id)
  ]);

  let config = cfgRes.ok ? { ...cfgRes.data } : {};
  let prefs = prefsRes.ok ? { ...prefsRes.data } : { reducedMotion: false, largeText: false };

  function draw() {
    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Admin Settings</h1>
            <p class="text-secondary-dc mb-0">Configure institution metadata, provisional demo policies, theme appearance, and demo dataset reset.</p>
          </div>
        </div>

        <div class="dc-bento-grid">
          <!-- 15.1 Institution Settings -->
          ${BentoCard({
            title: 'Institution Settings',
            subtitle: 'Fictional institutional identity displayed across portals',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <form id="adm-inst-form" novalidate>
                ${FormField({ id: 'inst-name', name: 'institutionName', label: 'Institution Name', value: config.institutionName || '', required: true })}
                ${FormField({ id: 'inst-term', name: 'academicTerm', label: 'Active Academic Session', value: config.academicTerm || '', required: true })}
                <div class="row g-3">
                  <div class="col-sm-6">${FormField({ id: 'inst-email', name: 'institutionEmail', type: 'email', label: 'Contact Email', value: config.institutionEmail || '', required: true })}</div>
                  <div class="col-sm-6">${FormField({ id: 'inst-phone', name: 'institutionPhone', label: 'Contact Number', value: config.institutionPhone || '', required: true })}</div>
                </div>
                ${FormField({ id: 'inst-addr', name: 'institutionAddress', label: 'Campus Address', value: config.institutionAddress || '', required: true })}
                <button type="submit" class="btn btn-dc-primary btn-sm">${renderIcon('save', 14)}<span>Save Institution Info</span></button>
              </form>
            `
          })}

          <!-- 15.2 Academic & Provisional Demo Policies -->
          ${BentoCard({
            title: 'Provisional Academic & Workflow Policies',
            subtitle: 'Simulated toggles directly affect Student, Faculty, and Helpdesk workflows',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <form id="adm-policy-form" novalidate>
                ${FormField({ id: 'pol-thresh', name: 'lowAttendanceThreshold', type: 'number', label: 'Demo Attendance Threshold (%)', value: String(config.lowAttendanceThreshold ?? 75), required: true })}
                <div class="d-flex flex-column gap-2 mb-3">
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pol-corr" name="allowAdminAttendanceCorrection" ${config.allowAdminAttendanceCorrection ? 'checked' : ''} />
                    <label class="form-check-label text-body-sm" for="pol-corr">Allow audited admin attendance corrections</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pol-reg" name="allowStudentSelfRegistration" ${config.allowStudentSelfRegistration ? 'checked' : ''} />
                    <label class="form-check-label text-body-sm" for="pol-reg">Allow provisional student self-registration</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pol-app" name="requireStudentApproval" ${config.requireStudentApproval ? 'checked' : ''} />
                    <label class="form-check-label text-body-sm" for="pol-app">Require admin approval for new self-registered students</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pol-pub" name="allowFacultyPublishResults" ${config.allowFacultyPublishResults ? 'checked' : ''} />
                    <label class="form-check-label text-body-sm" for="pol-pub">Allow faculty to publish assessment results</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pol-reopen" name="allowTicketReopen" ${config.allowTicketReopen ? 'checked' : ''} />
                    <label class="form-check-label text-body-sm" for="pol-reopen">Allow reopening resolved/closed support tickets</label>
                  </div>
                </div>
                <button type="submit" class="btn btn-dc-primary btn-sm">${renderIcon('check', 14)}<span>Apply Provisional Policies</span></button>
              </form>
            `
          })}

          <!-- 15.3 Campus Eclipse Appearance -->
          ${BentoCard({
            title: 'Appearance & Accessibility (Campus Eclipse)',
            subtitle: 'Theme preference persists across roles and logout',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <div id="admin-theme-selector-mount" class="mb-4">${renderThemeModeSelectorHtml()}</div>
              <div class="d-flex flex-column gap-2 pt-2 border-top">
                <div class="form-check form-switch">
                  <input class="form-check-input" type="checkbox" role="switch" id="adm-pref-rm" ${prefs.reducedMotion ? 'checked' : ''} />
                  <label class="form-check-label text-body-sm fw-medium" for="adm-pref-rm">Reduce UI motion and circular theme reveal</label>
                </div>
                <div class="form-check form-switch">
                  <input class="form-check-input" type="checkbox" role="switch" id="adm-pref-lt" ${prefs.largeText ? 'checked' : ''} />
                  <label class="form-check-label text-body-sm fw-medium" for="adm-pref-lt">Increase base text size (16px)</label>
                </div>
              </div>
            `
          })}

          <!-- 15.4 Admin Profile & 15.5 Demo Data Reset -->
          <div class="dc-span-6 d-flex flex-column gap-4">
            ${BentoCard({
              title: 'Administrator Profile',
              subtitle: 'Update display identity or simulate password change (passwords are never stored)',
              spanClass: '',
              bodyHtml: `
                <form id="adm-prof-form" novalidate class="mb-3">
                  <div class="row g-2">
                    <div class="col-sm-6">${FormField({ id: 'adm-p-name', name: 'name', label: 'Full Name', value: user.name, required: true })}</div>
                    <div class="col-sm-6">${FormField({ id: 'adm-p-email', name: 'email', type: 'email', label: 'Email', value: user.email, required: true })}</div>
                  </div>
                  <button type="submit" class="btn btn-sm btn-dc-secondary">Save Admin Profile</button>
                </form>
                <hr />
                <form id="adm-pwd-form" novalidate>
                  <div class="row g-2">
                    <div class="col-sm-4"><input type="password" name="currentPassword" class="form-control form-control-sm" placeholder="Current password" required aria-label="Current password" /></div>
                    <div class="col-sm-4"><input type="password" name="newPassword" class="form-control form-control-sm" placeholder="New (8+ chars)" required aria-label="New password" /></div>
                    <div class="col-sm-4"><input type="password" name="confirmPassword" class="form-control form-control-sm" placeholder="Confirm password" required aria-label="Confirm new password" /></div>
                  </div>
                  <button type="submit" class="btn btn-sm btn-dc-ghost mt-2">Simulate Password Change</button>
                </form>
              `
            })}

            ${BentoCard({
              title: 'Demo Data Management',
              subtitle: 'Canonical seed restoration',
              spanClass: '',
              bodyHtml: `
                <p class="text-caption mb-3">
                  Resetting demo data restores all students, faculty, departments, courses, subjects, enrollments, attendance, marks, announcements, tickets, and campus resources back to the baseline seed dataset.
                </p>
                <button type="button" class="btn btn-dc-danger btn-sm" id="adm-settings-reset-demo">
                  ${renderIcon('rotate-ccw', 14)}
                  <span>Reset Fictional Demo Data</span>
                </button>
              `
            })}
          </div>
        </div>
      </div>
    `;

    refreshIcons(main);

    const themeMount = main.querySelector('#admin-theme-selector-mount');
    bindThemeModeSelector(themeMount);
    const unsub = themeService.subscribe(() => {
      const el = document.getElementById('admin-theme-selector-mount');
      if (!el) return unsub();
      el.innerHTML = renderThemeModeSelectorHtml();
      refreshIcons(el);
      bindThemeModeSelector(el);
    });

    const saveA11y = async () => {
      prefs.reducedMotion = Boolean(main.querySelector('#adm-pref-rm')?.checked);
      prefs.largeText = Boolean(main.querySelector('#adm-pref-lt')?.checked);
      await settingsService.savePreferences(user.id, prefs);
      applyAccessibilityPreferences(prefs);
      toast.success('Accessibility Updated', 'Preferences persisted.');
    };
    main.querySelector('#adm-pref-rm')?.addEventListener('change', saveA11y);
    main.querySelector('#adm-pref-lt')?.addEventListener('change', saveA11y);

    const instForm = main.querySelector('#adm-inst-form');
    instForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(instForm).entries());
      const validation = validateFields(values, {
        institutionName: [validators.required('Institution Name')],
        academicTerm: [validators.required('Academic Session')],
        institutionEmail: [validators.required('Email'), validators.email],
        institutionPhone: [validators.required('Phone'), validators.phone],
        institutionAddress: [validators.required('Address')]
      });
      applyFormErrors(instForm, validation.errors);
      if (!validation.isValid) return;

      const res = await settingsService.updateSystemConfig(values);
      if (res.ok) {
        config = res.data;
        toast.success('Institution Info Saved', 'Updated across command centre.');
      }
    });

    const polForm = main.querySelector('#adm-policy-form');
    polForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(polForm);
      const thresh = Number(fd.get('lowAttendanceThreshold'));
      if (Number.isNaN(thresh) || thresh < 0 || thresh > 100) {
        return toast.error('Invalid Threshold', 'Attendance threshold must be between 0 and 100.');
      }
      const res = await settingsService.updateSystemConfig({
        lowAttendanceThreshold: thresh,
        allowAdminAttendanceCorrection: Boolean(fd.get('allowAdminAttendanceCorrection')),
        allowStudentSelfRegistration: Boolean(fd.get('allowStudentSelfRegistration')),
        requireStudentApproval: Boolean(fd.get('requireStudentApproval')),
        allowFacultyPublishResults: Boolean(fd.get('allowFacultyPublishResults')),
        allowTicketReopen: Boolean(fd.get('allowTicketReopen'))
      });
      if (res.ok) {
        config = res.data;
        toast.success('Policies Applied', 'Provisional demo workflows updated immediately.');
      }
    });

    const profForm = main.querySelector('#adm-prof-form');
    profForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(profForm).entries());
      const validation = validateFields(values, {
        name: [validators.required('Name')],
        email: [validators.required('Email'), validators.email]
      });
      applyFormErrors(profForm, validation.errors);
      if (!validation.isValid) return;
      await settingsService.updateAdminProfile(user.id, values);
      toast.success('Admin Profile Updated', 'Topbar identity updated.');
      if (typeof onProfileUpdated === 'function') onProfileUpdated();
    });

    const pwdForm = main.querySelector('#adm-pwd-form');
    pwdForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(pwdForm).entries());
      if (!values.currentPassword || String(values.newPassword).length < 8 || values.newPassword !== values.confirmPassword) {
        return toast.error('Invalid Password Input', 'Ensure new password is 8+ characters and matches confirmation.');
      }
      pwdForm.reset();
      toast.info('Password Change Simulated', 'No password was stored. Production password updates belong to PHP.');
    });

    main.querySelector('#adm-settings-reset-demo')?.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Reset All Fictional Demo Data?',
        message: 'This overwrites all modified students, faculty, attendance, marks, tickets, announcements, and policies with the canonical seed dataset.',
        confirmLabel: 'Reset Demo Data',
        tone: 'danger',
        onConfirm: async () => {
          await settingsService.resetDemoData();
          await authService.demoLogin(user.role);
          toast.success('Demo Data Restored', 'Canonical seed dataset restored.');
          window.location.reload();
        }
      });
    });
  }

  draw();
}
