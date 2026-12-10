import { APP_META, ROLES } from '../config/constants.js';
import { ROUTES, getDefaultRouteForRole } from '../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../utils/dom.js';
import { validators, validateFields } from '../utils/validators.js';
import { authService, DEMO_PASSWORD } from '../services/authService.js';
import { departmentService } from '../services/departmentService.js';
import { academicService } from '../services/academicService.js';
import { settingsService } from '../services/settingsService.js';
import { applyFormErrors } from '../components/FormControls.js';
import { toast } from '../components/Toast.js';
import { renderEclipseToggle, bindEclipseToggles } from '../components/CampusEclipseToggle.js';

const ROLE_OPTIONS = [
  { id: ROLES.STUDENT, label: 'Student', icon: 'graduation-cap' },
  { id: ROLES.FACULTY, label: 'Faculty', icon: 'briefcase' },
  { id: ROLES.ADMIN, label: 'Administrator', icon: 'shield' }
];

function renderSplitVisualPanel() {
  return `
    <section class="dc-auth-visual" aria-label="Smart Campus platform overview">
      <div class="dc-auth-grid-overlay" aria-hidden="true"></div>
      <div class="dc-auth-glow" aria-hidden="true"></div>

      <div class="dc-auth-visual-inner">
        <div class="dc-auth-brand">
          <span class="dc-auth-brand-badge">${renderIcon('graduation-cap', 22)}</span>
          <div>
            <div class="font-heading fw-bold" style="font-size:1.125rem;line-height:1.1;">${escapeHtml(APP_META.name)}</div>
            <div style="font-size:0.75rem;color:var(--color-soft-lavender);letter-spacing:0.04em;">${escapeHtml(APP_META.subtitle)}</div>
          </div>
        </div>

        <!-- Original Abstract Geometric Educational SVG Illustration -->
        <div class="dc-auth-illustration-wrap" aria-hidden="true">
          <svg viewBox="0 0 420 230" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-100 h-auto">
            <rect x="18" y="34" width="210" height="140" rx="18" fill="rgba(255,255,255,0.10)" stroke="rgba(255,255,255,0.24)" stroke-width="1.5"/>
            <rect x="38" y="56" width="84" height="10" rx="5" fill="rgba(224,231,255,0.55)"/>
            <rect x="38" y="76" width="142" height="8" rx="4" fill="rgba(255,255,255,0.22)"/>
            <rect x="38" y="102" width="52" height="48" rx="10" fill="rgba(99,102,241,0.45)" stroke="rgba(255,255,255,0.28)"/>
            <rect x="102" y="102" width="52" height="48" rx="10" fill="rgba(139,92,246,0.45)" stroke="rgba(255,255,255,0.28)"/>
            <rect x="166" y="102" width="42" height="48" rx="10" fill="rgba(255,255,255,0.14)"/>

            <g class="dc-auth-geo-a">
              <rect x="248" y="18" width="142" height="96" rx="16" fill="rgba(15,23,42,0.34)" stroke="rgba(224,231,255,0.34)" stroke-width="1.5"/>
              <circle cx="278" cy="48" r="14" fill="rgba(224,231,255,0.25)"/>
              <path d="M272 48L276 52L285 43" stroke="#E0E7FF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              <rect x="302" y="40" width="66" height="8" rx="4" fill="rgba(255,255,255,0.65)"/>
              <rect x="302" y="54" width="46" height="6" rx="3" fill="rgba(224,231,255,0.38)"/>
              <rect x="266" y="80" width="106" height="12" rx="6" fill="rgba(255,255,255,0.16)"/>
            </g>

            <g class="dc-auth-geo-b">
              <circle cx="322" cy="170" r="36" fill="rgba(224,231,255,0.14)" stroke="rgba(255,255,255,0.32)" stroke-width="1.5"/>
              <circle cx="322" cy="170" r="18" fill="rgba(255,255,255,0.22)"/>
              <polygon points="196,192 214,216 178,216" fill="rgba(224,231,255,0.28)"/>
            </g>
          </svg>
        </div>

        <div>
          <h1 class="dc-auth-headline">${escapeHtml(APP_META.productTagline)}</h1>
          <p class="dc-auth-lead">One intelligent platform for your entire academic journey.</p>
          <div class="dc-auth-features">
            <span class="dc-auth-feature-pill">${renderIcon('book-open', 14)}<span>Academic Management</span></span>
            <span class="dc-auth-feature-pill">${renderIcon('message-square', 14)}<span>Seamless Communication</span></span>
            <span class="dc-auth-feature-pill">${renderIcon('life-buoy', 14)}<span>Student Support</span></span>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderSuccessCheckSvg() {
  return `
    <div class="dc-success-circle" aria-hidden="true">
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
        <path class="dc-success-check-path" d="M8 16.5L13.5 22L24 10.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
  `;
}

function bindPasswordToggles(root) {
  root.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.togglePassword;
      const input = root.querySelector(`#${CSS.escape(targetId)}`);
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.setAttribute('aria-pressed', isHidden ? 'true' : 'false');
      btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
      btn.innerHTML = renderIcon(isHidden ? 'eye-off' : 'eye', 17);
      refreshIcons(btn);
    });
  });
}

/* ==========================================================================
   1. LOGIN PAGE (#/auth/login)
   ========================================================================== */
export async function renderLoginView({ onLoginSuccess, onNavigate }) {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const [configRes, accountsRes] = await Promise.all([
    settingsService.getSystemConfig({ public: true }),
    authService.getDemoAccounts()
  ]);

  const systemConfig = configRes.ok ? configRes.data : { allowStudentSelfRegistration: true };
  const demoAccounts = accountsRes.ok ? accountsRes.data : [];
  const provisionalStudents = demoAccounts.filter((u) => u.status === 'Provisional');

  let selectedRole = ROLES.STUDENT;
  let isSubmitting = false;

  appRoot.innerHTML = `
    <main id="main-content" class="dc-auth-split anim-page-enter" tabindex="-1">
      ${renderSplitVisualPanel()}

      <section class="dc-auth-panel" aria-label="Sign in form">
        <div class="dc-auth-form-container">
          <div class="d-flex align-items-center justify-content-between mb-3">
            <span class="dc-demo-env-pill">
              ${renderIcon('flask-conical', 13)}
              <span>Demo environment</span>
            </span>
            ${renderEclipseToggle({ id: 'login-eclipse-toggle' })}
          </div>

          <h2 class="text-page-title mb-1">Welcome back</h2>
          <p class="text-secondary-dc mb-4">Sign in to access your campus workspace.</p>

          <!-- Segmented Role Selector -->
          <div class="dc-role-selector" role="radiogroup" aria-label="Select portal role" id="auth-role-group">
            ${ROLE_OPTIONS.map((r, idx) => {
              const active = r.id === selectedRole;
              return `
                <button
                  type="button"
                  role="radio"
                  aria-checked="${active ? 'true' : 'false'}"
                  tabindex="${active ? '0' : '-1'}"
                  class="dc-role-option ${active ? 'is-active' : ''}"
                  data-role-option="${escapeHtml(r.id)}"
                  data-role-index="${idx}"
                >
                  ${renderIcon(r.icon, 16)}
                  <span>${escapeHtml(r.label)}</span>
                </button>
              `;
            }).join('')}
          </div>

          <!-- Status / Error Alert Region -->
          <div id="login-alert-region" aria-live="polite"></div>

          <form id="login-form" novalidate>
            <div class="mb-3">
              <label for="login-identifier" class="form-label">
                Email or institutional ID <span class="text-danger" aria-hidden="true">*</span>
              </label>
              <input
                id="login-identifier"
                name="identifier"
                type="text"
                class="form-control"
                autocomplete="username"
                placeholder="e.g. student@smartcampus.demo"
                required
              />
            </div>

            <div class="mb-3">
              <label for="login-password" class="form-label">
                Password <span class="text-danger" aria-hidden="true">*</span>
              </label>
              <div class="dc-password-wrap">
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  class="form-control"
                  autocomplete="current-password"
                  placeholder="Enter your password"
                  required
                />
                <button
                  type="button"
                  class="dc-password-toggle"
                  data-toggle-password="login-password"
                  aria-label="Show password"
                  aria-pressed="false"
                >
                  ${renderIcon('eye', 17)}
                </button>
              </div>
            </div>

            <div class="d-flex align-items-center justify-content-between mb-4">
              <div class="form-check">
                <input class="form-check-input" type="checkbox" id="login-remember" name="rememberMe" />
                <label class="form-check-label text-body-sm" for="login-remember">
                  Remember me
                </label>
              </div>
              <a href="#/${ROUTES.AUTH_FORGOT}" class="text-body-sm fw-medium text-decoration-none" style="color:var(--color-primary-text-accessible);">
                Forgot password?
              </a>
            </div>

            <button type="submit" id="login-submit-btn" class="btn btn-dc-primary w-100 py-2 dc-btn-submit">
              ${renderIcon('log-in', 17)}
              <span>Sign in</span>
            </button>
          </form>

          <!-- Student Registration Link (Visible ONLY when Student role is selected) -->
          <div id="student-register-cta" class="text-center mt-4 ${systemConfig.allowStudentSelfRegistration ? '' : 'd-none'}">
            <span class="text-secondary-dc">New student?</span>
            <a href="#/${ROUTES.AUTH_REGISTER}" class="fw-semibold text-decoration-none ms-1" style="color:var(--color-primary-text-accessible);">
              Create student account
            </a>
          </div>

          <!-- Compact Demo Access Autofill Box -->
          <div class="dc-demo-box">
            <div class="d-flex align-items-center justify-content-between flex-wrap gap-1">
              <span class="text-caption fw-semibold" style="color:var(--color-text-primary);">Demo Account Autofill</span>
              <span class="text-caption">Password: <code>${escapeHtml(DEMO_PASSWORD)}</code></span>
            </div>
            <div class="dc-demo-btn-grid">
              <button type="button" class="dc-demo-chip" data-autofill-role="student" data-autofill-email="student@smartcampus.demo">
                ${renderIcon('graduation-cap', 13)}
                <span>Student</span>
              </button>
              <button type="button" class="dc-demo-chip" data-autofill-role="faculty" data-autofill-email="faculty@smartcampus.demo">
                ${renderIcon('briefcase', 13)}
                <span>Faculty</span>
              </button>
              <button type="button" class="dc-demo-chip" data-autofill-role="admin" data-autofill-email="admin@smartcampus.demo">
                ${renderIcon('shield', 13)}
                <span>Admin</span>
              </button>
            </div>
            ${provisionalStudents.length > 0 ? `
              <div class="mt-2 pt-2 border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
                <span class="text-caption">Provisional: <strong>${escapeHtml(provisionalStudents[provisionalStudents.length - 1].email)}</strong></span>
                <button
                  type="button"
                  class="btn btn-sm btn-dc-secondary py-1 px-2"
                  data-autofill-role="student"
                  data-autofill-email="${escapeHtml(provisionalStudents[provisionalStudents.length - 1].email)}"
                >
                  Use Provisional
                </button>
              </div>
            ` : ''}
          </div>
        </div>
      </section>
    </main>
  `;

  refreshIcons(appRoot);
  bindEclipseToggles(appRoot);
  bindEclipseToggles(appRoot);
  bindPasswordToggles(appRoot);

  const formEl = appRoot.querySelector('#login-form');
  const alertEl = appRoot.querySelector('#login-alert-region');
  const submitBtn = appRoot.querySelector('#login-submit-btn');
  const registerCta = appRoot.querySelector('#student-register-cta');
  const identifierInput = appRoot.querySelector('#login-identifier');
  const passwordInput = appRoot.querySelector('#login-password');
  const roleButtons = Array.from(appRoot.querySelectorAll('[data-role-option]'));

  function setRole(nextRole) {
    selectedRole = nextRole;
    roleButtons.forEach((btn) => {
      const isSelected = btn.dataset.roleOption === nextRole;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      btn.setAttribute('tabindex', isSelected ? '0' : '-1');
    });

    if (registerCta && systemConfig.allowStudentSelfRegistration) {
      registerCta.classList.toggle('d-none', nextRole !== ROLES.STUDENT);
    }

    const placeholderMap = {
      [ROLES.STUDENT]: 'e.g. student@smartcampus.demo',
      [ROLES.FACULTY]: 'e.g. faculty@smartcampus.demo',
      [ROLES.ADMIN]: 'e.g. admin@smartcampus.demo'
    };
    if (identifierInput) identifierInput.placeholder = placeholderMap[nextRole];
    if (alertEl) alertEl.innerHTML = '';
  }

  roleButtons.forEach((btn, index) => {
    btn.addEventListener('click', () => setRole(btn.dataset.roleOption));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = roleButtons[(index + 1) % roleButtons.length];
        setRole(next.dataset.roleOption);
        next.focus();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = roleButtons[(index - 1 + roleButtons.length) % roleButtons.length];
        setRole(prev.dataset.roleOption);
        prev.focus();
      }
    });
  });

  appRoot.querySelectorAll('[data-autofill-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRole(btn.dataset.autofillRole);
      if (identifierInput) identifierInput.value = btn.dataset.autofillEmail;
      if (passwordInput) passwordInput.value = DEMO_PASSWORD;
      applyFormErrors(formEl, {});
      if (alertEl) alertEl.innerHTML = '';
      toast.info('Demo Credentials Filled', `Ready to sign in as ${btn.dataset.autofillRole.toUpperCase()}.`);
    });
  });

  formEl?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const formValues = {
      identifier: identifierInput?.value || '',
      password: passwordInput?.value || ''
    };

    const validation = validateFields(formValues, {
      identifier: [validators.required('Email or institutional ID')],
      password: [validators.required('Password')]
    });
    applyFormErrors(formEl, validation.errors);
    if (!validation.isValid) {
      if (alertEl) alertEl.innerHTML = '';
      return;
    }

    isSubmitting = true;
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="dc-inline-spinner" aria-hidden="true"></span><span>Signing in...</span>`;
    if (alertEl) alertEl.innerHTML = '';

    const rememberMe = Boolean(appRoot.querySelector('#login-remember')?.checked);
    const res = await authService.demoLogin({
      identifier: formValues.identifier,
      password: formValues.password,
      role: selectedRole,
      rememberMe
    });

    if (!res.ok) {
      isSubmitting = false;
      submitBtn.disabled = false;
      submitBtn.innerHTML = `${renderIcon('log-in', 17)}<span>Sign in</span>`;
      refreshIcons(submitBtn);

      if (alertEl) {
        alertEl.innerHTML = `
          <div class="dc-auth-alert tone-error anim-page-enter" role="alert">
            ${renderIcon('alert-circle', 18)}
            <div>${escapeHtml(res.error)}</div>
          </div>
        `;
        refreshIcons(alertEl);
      }
      return;
    }

    toast.success('Welcome back', `Signed in as ${res.data.user.name} (${res.data.user.role}).`);
    if (typeof onLoginSuccess === 'function') {
      onLoginSuccess(res.data.user);
    } else {
      onNavigate(getDefaultRouteForRole(res.data.user.role));
    }
  });
}

/* ==========================================================================
   2. STUDENT REGISTRATION PAGE (#/auth/register)
   ========================================================================== */
function computePasswordStrength(password = '') {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (!password) return { score: 0, label: 'Enter at least 8 characters', color: '#E2E8F0', pct: 0 };
  if (score <= 1) return { score, label: 'Weak — add numbers or symbols', color: 'var(--color-error)', pct: 25 };
  if (score === 2) return { score, label: 'Fair — add uppercase or symbols', color: 'var(--color-warning)', pct: 55 };
  if (score === 3) return { score, label: 'Good', color: 'var(--color-primary-indigo)', pct: 80 };
  return { score, label: 'Strong', color: 'var(--color-success)', pct: 100 };
}

export async function renderRegisterView({ onNavigate }) {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const [configRes, deptRes, courseRes] = await Promise.all([
    settingsService.getSystemConfig({ public: true }),
    departmentService.getAll({ public: true }),
    academicService.getCourses({ public: true })
  ]);

  const systemConfig = configRes.ok ? configRes.data : { allowStudentSelfRegistration: true };
  const departments = deptRes.ok ? deptRes.data : [];
  const courses = courseRes.ok ? courseRes.data : [];

  if (!systemConfig.allowStudentSelfRegistration) {
    appRoot.innerHTML = `
      <main id="main-content" class="dc-auth-split anim-page-enter" tabindex="-1">
        ${renderSplitVisualPanel()}
        <section class="dc-auth-panel">
          <div class="dc-auth-form-container text-center">
            <div class="dc-state-icon mx-auto mb-3">${renderIcon('lock', 24)}</div>
            <h2 class="text-page-title mb-2">Student Self-Registration Disabled</h2>
            <p class="text-secondary-dc mb-4">
              Self-registration is currently disabled in institution settings. Please contact the Campus Administrator to create your student account.
            </p>
            <a href="#/${ROUTES.AUTH_LOGIN}" class="btn btn-dc-primary">
              ${renderIcon('arrow-left', 16)}
              <span>Back to Sign In</span>
            </a>
          </div>
        </section>
      </main>
    `;
    refreshIcons(appRoot);
  bindEclipseToggles(appRoot);
    return;
  }

  let isSubmitting = false;

  appRoot.innerHTML = `
    <main id="main-content" class="dc-auth-split anim-page-enter" tabindex="-1">
      ${renderSplitVisualPanel()}

      <section class="dc-auth-panel is-scrollable" aria-label="Student registration form">
        <div class="dc-auth-form-container is-wide" id="register-container">
          <div class="d-flex align-items-center justify-content-between mb-3">
            <span class="dc-demo-env-pill">
              ${renderIcon('user-plus', 13)}
              <span>Provisional Student Demo</span>
            </span>
            <div class="d-flex align-items-center gap-3">
              ${renderEclipseToggle({ id: 'register-eclipse-toggle' })}
              <a href="#/${ROUTES.AUTH_LOGIN}" class="text-caption fw-semibold text-decoration-none" style="color:var(--color-primary-text-accessible);">
                Back to Sign in
              </a>
            </div>
          </div>

          <h2 class="text-page-title mb-1">Begin your campus journey</h2>
          <p class="text-secondary-dc mb-4">Create your student account.</p>

          <div id="register-alert-region" aria-live="polite"></div>

          <form id="register-form" novalidate>
            <!-- Group 1: Personal Information -->
            <div class="dc-form-group-box">
              <div class="dc-form-group-title">
                ${renderIcon('user', 14)}
                <span>Personal Information</span>
              </div>
              <div class="mb-3">
                <label for="reg-fullname" class="form-label">Full name <span class="text-danger" aria-hidden="true">*</span></label>
                <input id="reg-fullname" name="fullName" type="text" class="form-control" placeholder="e.g. Ananya Kulkarni" required />
              </div>
              <div>
                <label for="reg-email" class="form-label">Email address <span class="text-danger" aria-hidden="true">*</span></label>
                <input id="reg-email" name="email" type="email" class="form-control" placeholder="e.g. ananya.k@campus.edu.sim" required />
              </div>
            </div>

            <!-- Group 2: Academic Information -->
            <div class="dc-form-group-box">
              <div class="dc-form-group-title">
                ${renderIcon('book-open', 14)}
                <span>Academic Information</span>
              </div>
              <div class="mb-3">
                <label for="reg-roll" class="form-label">Roll number <span class="text-danger" aria-hidden="true">*</span></label>
                <input id="reg-roll" name="rollNumber" type="text" class="form-control" placeholder="e.g. CSE-26-0412" required />
              </div>
              <div class="mb-3">
                <label for="reg-dept" class="form-label">Department <span class="text-danger" aria-hidden="true">*</span></label>
                <select id="reg-dept" name="departmentId" class="form-select" required>
                  <option value="">Select department...</option>
                  ${departments.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (${escapeHtml(d.code)})</option>`).join('')}
                </select>
              </div>
              <div class="row g-3">
                <div class="col-sm-7">
                  <label for="reg-course" class="form-label">Course <span class="text-danger" aria-hidden="true">*</span></label>
                  <select id="reg-course" name="courseId" class="form-select" disabled required>
                    <option value="">Select department first...</option>
                  </select>
                </div>
                <div class="col-sm-5">
                  <label for="reg-semester" class="form-label">Semester <span class="text-danger" aria-hidden="true">*</span></label>
                  <select id="reg-semester" name="semester" class="form-select" disabled required>
                    <option value="">Select course...</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Group 3: Account Information -->
            <div class="dc-form-group-box">
              <div class="dc-form-group-title">
                ${renderIcon('shield-check', 14)}
                <span>Account Information</span>
              </div>
              <div class="mb-3">
                <label for="reg-password" class="form-label">Password <span class="text-danger" aria-hidden="true">*</span></label>
                <div class="dc-password-wrap">
                  <input id="reg-password" name="password" type="password" class="form-control" placeholder="Minimum 8 characters" required />
                  <button type="button" class="dc-password-toggle" data-toggle-password="reg-password" aria-label="Show password" aria-pressed="false">
                    ${renderIcon('eye', 17)}
                  </button>
                </div>
                <div class="dc-strength-bar" aria-hidden="true">
                  <div class="dc-strength-fill" id="reg-strength-fill"></div>
                </div>
                <div class="text-caption mt-1" id="reg-strength-label">Provisional demo rule: minimum 8 characters (not stored).</div>
              </div>
              <div>
                <label for="reg-confirm" class="form-label">Confirm password <span class="text-danger" aria-hidden="true">*</span></label>
                <div class="dc-password-wrap">
                  <input id="reg-confirm" name="confirmPassword" type="password" class="form-control" placeholder="Re-enter password" required />
                  <button type="button" class="dc-password-toggle" data-toggle-password="reg-confirm" aria-label="Show confirm password" aria-pressed="false">
                    ${renderIcon('eye', 17)}
                  </button>
                </div>
              </div>
            </div>

            <button type="submit" id="register-submit-btn" class="btn btn-dc-primary w-100 py-2 dc-btn-submit">
              ${renderIcon('user-check', 17)}
              <span>Create account</span>
            </button>
          </form>

          <p class="text-center text-body-sm text-secondary-dc mt-4 mb-0">
            Already have an account?
            <a href="#/${ROUTES.AUTH_LOGIN}" class="fw-semibold text-decoration-none ms-1" style="color:var(--color-primary-text-accessible);">
              Sign in
            </a>
          </p>
        </div>
      </section>
    </main>
  `;

  refreshIcons(appRoot);
  bindEclipseToggles(appRoot);
  bindEclipseToggles(appRoot);
  bindPasswordToggles(appRoot);

  const formEl = appRoot.querySelector('#register-form');
  const alertEl = appRoot.querySelector('#register-alert-region');
  const deptSelect = appRoot.querySelector('#reg-dept');
  const courseSelect = appRoot.querySelector('#reg-course');
  const semSelect = appRoot.querySelector('#reg-semester');
  const passInput = appRoot.querySelector('#reg-password');
  const strengthFill = appRoot.querySelector('#reg-strength-fill');
  const strengthLabel = appRoot.querySelector('#reg-strength-label');
  const submitBtn = appRoot.querySelector('#register-submit-btn');

  // Filter courses when department changes
  deptSelect?.addEventListener('change', () => {
    const deptId = deptSelect.value;
    const filteredCourses = courses.filter((c) => c.departmentId === deptId);

    courseSelect.innerHTML = filteredCourses.length
      ? `<option value="">Select course...</option>${filteredCourses.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.code)} — ${escapeHtml(c.name)}</option>`).join('')}`
      : `<option value="">No courses available</option>`;
    courseSelect.disabled = filteredCourses.length === 0;

    semSelect.innerHTML = `<option value="">Select course...</option>`;
    semSelect.disabled = true;
  });

  // Filter semesters when course changes
  courseSelect?.addEventListener('change', () => {
    const course = courses.find((c) => c.id === courseSelect.value);
    if (!course) {
      semSelect.innerHTML = `<option value="">Select course...</option>`;
      semSelect.disabled = true;
      return;
    }
    const opts = Array.from({ length: course.totalSemesters }, (_, i) => i + 1);
    semSelect.innerHTML = `<option value="">Select semester...</option>` +
      opts.map((s) => `<option value="${s}">Semester ${s}</option>`).join('');
    semSelect.disabled = false;
  });

  // Password strength meter
  passInput?.addEventListener('input', () => {
    const info = computePasswordStrength(passInput.value);
    if (strengthFill) {
      strengthFill.style.width = `${info.pct}%`;
      strengthFill.style.backgroundColor = info.color;
    }
    if (strengthLabel) {
      strengthLabel.textContent = `Password strength: ${info.label}`;
    }
  });

  formEl?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const values = Object.fromEntries(new FormData(formEl).entries());
    const validation = validateFields(values, {
      fullName: [validators.required('Full name'), validators.minLength(2, 'Full name')],
      email: [validators.required('Email address'), validators.email],
      rollNumber: [validators.required('Roll number'), validators.minLength(4, 'Roll number')],
      departmentId: [validators.required('Department')],
      courseId: [validators.required('Course')],
      semester: [validators.required('Semester')],
      password: [validators.required('Password'), validators.minLength(8, 'Password')],
      confirmPassword: [
        validators.required('Confirm password'),
        (val, all) => (val === all.password ? null : 'Passwords do not match.')
      ]
    });

    applyFormErrors(formEl, validation.errors);
    if (!validation.isValid) {
      if (alertEl) alertEl.innerHTML = '';
      return;
    }

    isSubmitting = true;
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="dc-inline-spinner" aria-hidden="true"></span><span>Creating provisional account...</span>`;
    if (alertEl) alertEl.innerHTML = '';

    const res = await authService.demoRegister({
      fullName: values.fullName,
      email: values.email,
      rollNumber: values.rollNumber,
      departmentId: values.departmentId,
      courseId: values.courseId,
      semester: values.semester,
      password: values.password
    });

    if (!res.ok) {
      isSubmitting = false;
      submitBtn.disabled = false;
      submitBtn.innerHTML = `${renderIcon('user-check', 17)}<span>Create account</span>`;
      refreshIcons(submitBtn);

      if (alertEl) {
        alertEl.innerHTML = `
          <div class="dc-auth-alert tone-error anim-page-enter" role="alert">
            ${renderIcon('alert-circle', 18)}
            <div>${escapeHtml(res.error)}</div>
          </div>
        `;
        refreshIcons(alertEl);
      }
      return;
    }

    const container = appRoot.querySelector('#register-container');
    if (container) {
      container.innerHTML = `
        <div class="text-center py-4 anim-page-enter" role="status">
          ${renderSuccessCheckSvg()}
          <h2 class="text-page-title mb-2">Provisional Account Created</h2>
          <p class="text-secondary-dc mb-3">
            <strong>${escapeHtml(res.data.student.name)}</strong> (${escapeHtml(res.data.student.rollNumber)}) has been added to the simulated campus dataset.
          </p>
          <div class="dc-auth-alert tone-info text-start mb-4">
            ${renderIcon('info', 18)}
            <div>
              <strong>Simulated Registration:</strong> Your entered password was <em>not</em> persisted in browser storage. You can preview this provisional student on the login page using the <strong>"Use Provisional"</strong> autofill button and demo password <code>${escapeHtml(DEMO_PASSWORD)}</code>.
            </div>
          </div>
          <div class="d-grid gap-2">
            <button type="button" class="btn btn-dc-primary" id="reg-go-login-btn">
              ${renderIcon('log-in', 16)}
              <span>Continue to Sign In</span>
            </button>
          </div>
        </div>
      `;
      refreshIcons(container);
      container.querySelector('#reg-go-login-btn')?.addEventListener('click', () => {
        onNavigate(ROUTES.AUTH_LOGIN);
      });
    }
    toast.success('Registration Simulated', 'Provisional student profile created.');
  });
}

/* ==========================================================================
   3. FORGOT PASSWORD PAGE (#/auth/forgot-password)
   ========================================================================== */
export function renderForgotPasswordView({ onNavigate }) {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  let isSubmitting = false;

  appRoot.innerHTML = `
    <main id="main-content" class="dc-recovery-shell anim-page-enter" tabindex="-1">
      <div class="d-flex align-items-center justify-content-between w-100 mb-4" style="max-width:450px;">
        <div class="d-flex align-items-center gap-2">
          <span class="dc-brand-logo" style="width:40px;height:40px;">${renderIcon('graduation-cap', 20)}</span>
          <div>
            <div class="font-heading fw-bold" style="font-size:1.0625rem;line-height:1.1;">${escapeHtml(APP_META.name)}</div>
            <div class="text-caption">${escapeHtml(APP_META.subtitle)}</div>
          </div>
        </div>
        ${renderEclipseToggle({ id: 'forgot-eclipse-toggle' })}
      </div>

      <section class="dc-recovery-card" id="recovery-card" aria-label="Password recovery">
        <div class="text-center mb-4">
          <div class="dc-state-icon mx-auto mb-3">${renderIcon('mail-question', 24)}</div>
          <h1 class="text-section-title mb-2" style="font-size:1.5rem;">Forgot your password?</h1>
          <p class="text-secondary-dc mb-0">
            Enter your institutional email address to simulate a password recovery request.
          </p>
        </div>

        <form id="forgot-form" novalidate>
          <div class="mb-3">
            <label for="forgot-email" class="form-label">Email address <span class="text-danger" aria-hidden="true">*</span></label>
            <input
              id="forgot-email"
              name="email"
              type="email"
              class="form-control"
              placeholder="e.g. student@smartcampus.demo"
              autocomplete="email"
              required
            />
          </div>

          <button type="submit" id="forgot-submit-btn" class="btn btn-dc-primary w-100 py-2 dc-btn-submit mb-3">
            ${renderIcon('send', 16)}
            <span>Submit recovery request</span>
          </button>
        </form>

        <div class="text-center">
          <a href="#/${ROUTES.AUTH_LOGIN}" class="text-body-sm fw-medium text-decoration-none d-inline-flex align-items-center gap-1" style="color:var(--color-primary-text-accessible);">
            ${renderIcon('arrow-left', 14)}
            <span>Back to login</span>
          </a>
        </div>
      </section>
    </main>
  `;

  refreshIcons(appRoot);
  bindEclipseToggles(appRoot);

  const formEl = appRoot.querySelector('#forgot-form');
  const submitBtn = appRoot.querySelector('#forgot-submit-btn');
  const cardEl = appRoot.querySelector('#recovery-card');

  formEl?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const values = Object.fromEntries(new FormData(formEl).entries());
    const validation = validateFields(values, {
      email: [validators.required('Email address'), validators.email]
    });

    applyFormErrors(formEl, validation.errors);
    if (!validation.isValid) return;

    isSubmitting = true;
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="dc-inline-spinner" aria-hidden="true"></span><span>Simulating request...</span>`;

    await authService.demoPasswordRecovery(values.email);

    if (cardEl) {
      cardEl.innerHTML = `
        <div class="text-center anim-page-enter" role="status">
          ${renderSuccessCheckSvg()}
          <h1 class="text-section-title mb-2" style="font-size:1.375rem;">Check Your Email</h1>
          <p class="text-secondary-dc mb-3">
            If an account matches <strong>${escapeHtml(values.email)}</strong>, a password reset link has been sent.
          </p>
          <div class="dc-auth-alert tone-info text-start mb-4">
            ${renderIcon('info', 18)}
            <div>
              The reset link is valid for <strong>30 minutes</strong> and can only be used once.
            </div>
          </div>
          <button type="button" class="btn btn-dc-primary w-100" id="forgot-return-btn">
            ${renderIcon('arrow-left', 16)}
            <span>Return to login</span>
          </button>
        </div>
      `;
      refreshIcons(cardEl);
      cardEl.querySelector('#forgot-return-btn')?.addEventListener('click', () => {
        onNavigate(ROUTES.AUTH_LOGIN);
      });
    }
  });
}

export function renderResetPasswordView({ token = '', onNavigate }) {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  appRoot.innerHTML = `
    <main id="main-content" class="dc-auth-layout dc-auth-centered">
      <div class="dc-auth-card anim-page-enter" style="max-width:460px;">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <a href="#/${ROUTES.AUTH_LOGIN}" class="dc-inline-link">
            ${renderIcon('arrow-left', 16)}
            <span>Back to login</span>
          </a>
          ${renderEclipseToggle({ id: 'reset-eclipse-toggle' })}
        </div>

        <h1 class="text-section-title mb-2" style="font-size:1.5rem;">Set a new password</h1>
        <p class="text-secondary-dc mb-4">Enter your new password below (minimum 8 characters).</p>

        <div id="reset-alert-slot" role="alert" aria-live="polite"></div>

        <form id="reset-form" novalidate>
          ${FormField({
            id: 'reset-password',
            name: 'password',
            type: 'password',
            label: 'New password',
            placeholder: 'Minimum 8 characters',
            required: true
          })}
          ${FormField({
            id: 'reset-confirm',
            name: 'confirmPassword',
            type: 'password',
            label: 'Confirm new password',
            placeholder: 'Re-enter new password',
            required: true
          })}
          <button type="submit" id="reset-submit-btn" class="btn btn-dc-primary w-100 py-2 dc-btn-submit mt-2">
            <span>Reset Password</span>
          </button>
        </form>
      </div>
    </main>
  `;

  refreshIcons(appRoot);
  bindEclipseToggle(appRoot, 'reset-eclipse-toggle');

  const formEl = appRoot.querySelector('#reset-form');
  const alertSlot = appRoot.querySelector('#reset-alert-slot');
  const submitBtn = appRoot.querySelector('#reset-submit-btn');

  formEl?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(formEl).entries());
    const validation = validateFields(values, {
      password: [validators.required('New password'), validators.minLength(8, 'New password')],
      confirmPassword: [validators.required('Confirm password')]
    });
    if (values.password !== values.confirmPassword) {
      validation.errors.confirmPassword = 'Passwords do not match.';
      validation.isValid = false;
    }
    applyFormErrors(formEl, validation.errors);
    if (!validation.isValid) return;

    if (!token) {
      if (alertSlot) alertSlot.innerHTML = `<div class="dc-auth-alert tone-error mb-3">${escapeHtml('Missing or invalid reset token.')}</div>`;
      return;
    }

    submitBtn.disabled = true;
    const res = await authService.resetPassword(token, values.password);
    submitBtn.disabled = false;

    if (!res.ok) {
      if (alertSlot) alertSlot.innerHTML = `<div class="dc-auth-alert tone-error mb-3">${escapeHtml(res.error || 'Reset failed.')}</div>`;
      return;
    }

    toast.success('Password Reset', 'Your password has been updated. Please sign in.');
    onNavigate(ROUTES.AUTH_LOGIN);
  });
}
