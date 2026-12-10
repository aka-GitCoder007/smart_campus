import { ROUTES } from '../../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { validators, validateFields } from '../../utils/validators.js';
import { settingsService } from '../../services/settingsService.js';
import { authService } from '../../services/authService.js';
import { BentoCard } from '../../components/Cards.js';
import { applyFormErrors } from '../../components/FormControls.js';
import { openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader } from '../../components/States.js';
import { toast } from '../../components/Toast.js';
import { themeService } from '../../services/themeService.js';
import { renderThemeModeSelectorHtml, bindThemeModeSelector } from '../../components/CampusEclipseToggle.js';

export function applyAccessibilityPreferences(prefs = {}) {
  document.documentElement.classList.toggle('a11y-reduced-motion', Boolean(prefs.reducedMotion));
  document.documentElement.classList.toggle('a11y-large-text', Boolean(prefs.largeText));
}

export async function renderStudentSettingsView({ user }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'table' });

  const prefsRes = await settingsService.getPreferences(user.id);
  let prefs = prefsRes.ok ? { ...prefsRes.data } : {
    emailNotifs: true,
    announcementAlerts: true,
    attendanceReminders: true,
    ticketUpdates: true,
    eventNotifs: true,
    largeText: false,
    reducedMotion: false
  };

  function draw() {
    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Settings</h1>
            <p class="text-secondary-dc mb-0">Manage notification, accessibility, and simulated account preferences.</p>
          </div>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-dc-secondary" id="settings-reset-btn">
              ${renderIcon('rotate-ccw', 15)}
              <span>Reset Defaults</span>
            </button>
            <button type="button" class="btn btn-dc-primary" id="settings-save-btn">
              ${renderIcon('save', 15)}
              <span>Save Preferences</span>
            </button>
          </div>
        </div>

        <div class="dc-bento-grid">
          <!-- ACCOUNT -->
          ${BentoCard({
            title: 'Account & Profile',
            subtitle: 'Quick profile access and email preference',
            spanClass: 'dc-span-6',
            bodyHtml: `
              <div class="d-flex align-items-center justify-content-between p-3 rounded-3 border mb-3" style="border-color:var(--color-border);background:var(--color-main-bg);">
                <div>
                  <div class="fw-semibold">${escapeHtml(user.name)}</div>
                  <div class="text-caption">${escapeHtml(user.email)} • ${escapeHtml(user.institutionalId)}</div>
                </div>
                <a href="#/${ROUTES.STUDENT_PROFILE}" class="btn btn-sm btn-dc-secondary">Open Profile</a>
              </div>

              <div class="form-check form-switch mb-4">
                <input class="form-check-input" type="checkbox" role="switch" id="pref-email-notifs" ${prefs.emailNotifs ? 'checked' : ''} />
                <label class="form-check-label fw-medium" for="pref-email-notifs">Email digest summaries (Simulated preference)</label>
              </div>

              <hr />
              <h3 class="dc-card-title mb-1">Change Password (Simulated)</h3>
              <p class="text-caption mb-3">Entered passwords are never stored. Real password changes will be handled by the PHP backend.</p>
              <form id="settings-password-form" novalidate>
                <div class="mb-2">
                  <label for="pwd-current" class="form-label">Current Password</label>
                  <input id="pwd-current" name="currentPassword" type="password" class="form-control" required />
                </div>
                <div class="mb-2">
                  <label for="pwd-new" class="form-label">New Password (min 8 chars)</label>
                  <input id="pwd-new" name="newPassword" type="password" class="form-control" required />
                </div>
                <div class="mb-3">
                  <label for="pwd-confirm" class="form-label">Confirm New Password</label>
                  <input id="pwd-confirm" name="confirmPassword" type="password" class="form-control" required />
                </div>
                <button type="submit" class="btn btn-sm btn-dc-secondary">Simulate Password Change</button>
              </form>
            `
          })}

          <!-- NOTIFICATIONS & ACCESSIBILITY -->
          <div class="dc-span-6 d-flex flex-column gap-4">
            ${BentoCard({
              title: 'Notification Preferences',
              subtitle: 'Non-sensitive UI alert preferences persisted locally',
              spanClass: '',
              bodyHtml: `
                <div class="d-flex flex-column gap-3">
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pref-ann-alerts" ${prefs.announcementAlerts ? 'checked' : ''} />
                    <label class="form-check-label fw-medium" for="pref-ann-alerts">Academic & campus announcements</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pref-att-reminders" ${prefs.attendanceReminders ? 'checked' : ''} />
                    <label class="form-check-label fw-medium" for="pref-att-reminders">Attendance threshold reminders</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pref-ticket-updates" ${prefs.ticketUpdates ? 'checked' : ''} />
                    <label class="form-check-label fw-medium" for="pref-ticket-updates">Support ticket reply updates</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pref-event-notifs" ${prefs.eventNotifs ? 'checked' : ''} />
                    <label class="form-check-label fw-medium" for="pref-event-notifs">Campus event notifications</label>
                  </div>
                </div>
              `
            })}

            ${BentoCard({
              title: 'Theme Appearance (Campus Eclipse)',
              subtitle: 'Choose Campus Daylight, Campus Midnight, or follow your device OS setting',
              spanClass: '',
              bodyHtml: `<div id="student-theme-selector-mount">${renderThemeModeSelectorHtml()}</div>`
            })}

            ${BentoCard({
              title: 'Accessibility Preferences',
              subtitle: 'Immediately updates motion and typography scale across the interface',
              spanClass: '',
              bodyHtml: `
                <div class="d-flex flex-column gap-3">
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pref-reduced-motion" ${prefs.reducedMotion ? 'checked' : ''} />
                    <label class="form-check-label fw-medium" for="pref-reduced-motion">Reduce UI motion and animations</label>
                  </div>
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" role="switch" id="pref-large-text" ${prefs.largeText ? 'checked' : ''} />
                    <label class="form-check-label fw-medium" for="pref-large-text">Increase base text size (16px readable mode)</label>
                  </div>
                </div>
              `
            })}
          </div>
        </div>
      </div>
    `;

    refreshIcons(main);

    const themeMount = main.querySelector('#student-theme-selector-mount');
    bindThemeModeSelector(themeMount);
    const unsubTheme = themeService.subscribe(() => {
      const el = document.getElementById('student-theme-selector-mount');
      if (!el) {
        unsubTheme();
        return;
      }
      el.innerHTML = renderThemeModeSelectorHtml();
      refreshIcons(el);
      bindThemeModeSelector(el);
    });

    const readFormState = () => ({
      emailNotifs: Boolean(main.querySelector('#pref-email-notifs')?.checked),
      announcementAlerts: Boolean(main.querySelector('#pref-ann-alerts')?.checked),
      attendanceReminders: Boolean(main.querySelector('#pref-att-reminders')?.checked),
      ticketUpdates: Boolean(main.querySelector('#pref-ticket-updates')?.checked),
      eventNotifs: Boolean(main.querySelector('#pref-event-notifs')?.checked),
      reducedMotion: Boolean(main.querySelector('#pref-reduced-motion')?.checked),
      largeText: Boolean(main.querySelector('#pref-large-text')?.checked)
    });

    main.querySelector('#settings-save-btn')?.addEventListener('click', async () => {
      prefs = readFormState();
      await settingsService.savePreferences(user.id, prefs);
      applyAccessibilityPreferences(prefs);
      toast.success('Preferences Saved', 'Your local UI and notification preferences have been persisted.');
    });

    main.querySelector('#settings-reset-btn')?.addEventListener('click', () => {
      openConfirmDialog({
        title: 'Reset Preferences?',
        message: 'Restore default notification and accessibility preferences?',
        confirmLabel: 'Reset',
        onConfirm: async () => {
          const res = await settingsService.resetPreferences(user.id);
          if (res.ok) {
            prefs = res.data;
            applyAccessibilityPreferences(prefs);
            toast.info('Preferences Reset', 'Default preferences restored.');
            draw();
          }
        }
      });
    });

    const pwdForm = main.querySelector('#settings-password-form');
    pwdForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(pwdForm).entries());
      const validation = validateFields(values, {
        currentPassword: [validators.required('Current password')],
        newPassword: [validators.required('New password'), validators.minLength(8, 'New password')],
        confirmPassword: [
          validators.required('Confirm password'),
          (val, all) => (val === all.newPassword ? null : 'New passwords do not match.')
        ]
      });
      applyFormErrors(pwdForm, validation.errors);
      if (!validation.isValid) return;

      const res = await authService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword
      });
      if (!res.ok) {
        toast.error('Password Update Failed', res.error || 'Unable to change password.');
        return;
      }
      pwdForm.reset();
      toast.success('Password Updated', 'Your account password has been updated.');
    });
  }

  draw();
}
