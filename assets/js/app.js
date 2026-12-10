import { ROLES } from './config/constants.js';
import { ROUTES, ROLE_NAVIGATION, getDefaultRouteForRole, getRouteMeta } from './config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from './utils/dom.js';
import { storageService } from './services/storageService.js';
import { appEvents, APP_EVENTS } from './services/eventBus.js';
import { themeService } from './services/themeService.js';
import { authService } from './services/authService.js';
import { studentService } from './services/studentService.js';
import { facultyService } from './services/facultyService.js';
import { departmentService } from './services/departmentService.js';
import { academicService } from './services/academicService.js';
import { announcementService } from './services/announcementService.js';
import { ticketService } from './services/ticketService.js';
import { campusService } from './services/campusService.js';
import { settingsService } from './services/settingsService.js';
import { renderShell } from './components/Shell.js';
import { destroyAllCharts } from './components/ChartWrapper.js';
import { openConfirmDialog, openModal } from './components/Modal.js';
import { toast } from './components/Toast.js';
import { syncChatbot } from './components/ChatbotWidget.js';
import {
  renderLoginView,
  renderRegisterView,
  renderForgotPasswordView,
  renderResetPasswordView
} from './views/AuthViews.js';
import { renderStudentDashboardView } from './views/student/StudentDashboardView.js';
import { renderStudentProfileView } from './views/student/StudentProfileView.js';
import { renderStudentAcademicsView } from './views/student/StudentAcademicsView.js';
import { renderStudentAttendanceView } from './views/student/StudentAttendanceView.js';
import { renderStudentAnnouncementsView } from './views/student/StudentAnnouncementsView.js';
import { renderStudentSupportView } from './views/student/StudentSupportView.js';
import { renderStudentCampusInfoView } from './views/student/StudentCampusInfoView.js';
import { renderStudentSettingsView, applyAccessibilityPreferences } from './views/student/StudentSettingsView.js';
import { renderFacultyDashboardView } from './views/faculty/FacultyDashboardView.js';
import { renderFacultyProfileView } from './views/faculty/FacultyProfileView.js';
import { renderFacultyClassesView } from './views/faculty/FacultyClassesView.js';
import { renderFacultyStudentsView } from './views/faculty/FacultyStudentsView.js';
import { renderFacultyAttendanceView } from './views/faculty/FacultyAttendanceView.js';
import { renderFacultyMarksView } from './views/faculty/FacultyMarksView.js';
import { renderFacultyAnnouncementsView } from './views/faculty/FacultyAnnouncementsView.js';
import { renderAdminDashboardView } from './views/admin/AdminDashboardView.js';
import { renderAdminStudentsView } from './views/admin/AdminStudentsView.js';
import { renderAdminFacultyView } from './views/admin/AdminFacultyView.js';
import { renderAdminDepartmentsView } from './views/admin/AdminDepartmentsView.js';
import { renderAdminAcademicsView } from './views/admin/AdminAcademicsView.js';
import { renderAdminAttendanceView } from './views/admin/AdminAttendanceView.js';
import { renderAdminAnnouncementsView } from './views/admin/AdminAnnouncementsView.js';
import { renderAdminTicketsView } from './views/admin/AdminTicketsView.js';
import { renderAdminCampusInfoView } from './views/admin/AdminCampusInfoView.js';
import { renderAdminSettingsView } from './views/admin/AdminSettingsView.js';

/**
 * Smart Campus Application Bootstrap, Router & Frontend Demo Route Guards
 *
 * SECURITY NOTE FOR BACKEND HANDOVER:
 * All route guards below are frontend UI simulation ONLY.
 * Real authentication, session verification, and role-based access control
 * must be independently enforced by the PHP backend on every request.
 */
const appState = {
  currentUser: null,
  sidebarCollapsed: storageService.getUiPrefs().sidebarCollapsed || false
};

const AUTH_ROUTES = new Set([
  ROUTES.AUTH_LOGIN,
  ROUTES.AUTH_REGISTER,
  ROUTES.AUTH_FORGOT
]);

function parseHashRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { route: null, queryParams: {} };
  const [pathPart, queryPart] = raw.split('?');
  const queryParams = Object.fromEntries(new URLSearchParams(queryPart || '').entries());
  return { route: pathPart || null, queryParams };
}

function navigateTo(route, { replace = false } = {}) {
  const targetHash = `#/${route}`;
  if (replace) {
    window.history.replaceState(null, '', targetHash);
  } else {
    window.location.hash = targetHash;
  }
}

export function resolveGuardedRoute(requestedRoute, user) {
  if (!user) {
    if (requestedRoute && AUTH_ROUTES.has(requestedRoute)) {
      return { route: requestedRoute, redirected: false, reason: null };
    }
    return {
      route: ROUTES.AUTH_LOGIN,
      redirected: Boolean(requestedRoute),
      reason: requestedRoute ? 'unauthenticated' : null
    };
  }

  if (!requestedRoute || AUTH_ROUTES.has(requestedRoute)) {
    return {
      route: getDefaultRouteForRole(user.role),
      redirected: true,
      reason: null
    };
  }

  const routeMeta = getRouteMeta(requestedRoute);
  if (!routeMeta || routeMeta.role !== user.role) {
    return {
      route: getDefaultRouteForRole(user.role),
      redirected: true,
      reason: 'unauthorized_role'
    };
  }

  return { route: requestedRoute, redirected: false, reason: null };
}

async function openPortalSearchModal({ query, user, studentId, facultyId }) {
  const q = query.trim().toLowerCase();
  if (!q) return;

  const navItems = (ROLE_NAVIGATION[user.role] || []).flatMap((s) => s.items);
  const matchedPages = navItems.filter((i) => i.label.toLowerCase().includes(q));
  const results = matchedPages.map((p) => ({
    type: 'Page',
    label: p.label,
    sub: 'Portal Navigation',
    route: p.route,
    icon: p.icon
  }));

  if (user.role === ROLES.STUDENT) {
    const [subRes, annRes, tktRes, campusRes] = await Promise.all([
      studentId ? academicService.getSubjects({ studentId }) : Promise.resolve({ ok: false, data: [] }),
      announcementService.getAll({ status: 'Published', audience: 'Students', studentId, search: q }),
      studentId ? ticketService.getAll({ studentId, search: q }) : Promise.resolve({ ok: false, data: [] }),
      campusService.getResources()
    ]);

    results.push(
      ...(subRes.ok ? subRes.data : []).filter((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q))
        .map((s) => ({ type: 'Subject', label: `${s.code} — ${s.name}`, sub: s.facultyName, route: ROUTES.STUDENT_ACADEMICS, icon: 'book-open' })),
      ...(annRes.ok ? annRes.data : []).map((a) => ({ type: 'Notice', label: a.title, sub: a.category, route: ROUTES.STUDENT_ANNOUNCEMENTS, icon: 'megaphone' })),
      ...(tktRes.ok ? tktRes.data : []).map((t) => ({ type: 'Support', label: `${t.id} — ${t.subject}`, sub: t.status, route: ROUTES.STUDENT_SUPPORT, icon: 'life-buoy' })),
      ...(campusRes.ok ? [...(campusRes.data.departments || []), ...(campusRes.data.facilities || [])] : [])
        .filter((r) => (r.name || '').toLowerCase().includes(q))
        .map((c) => ({ type: 'Campus', label: c.name, sub: c.building || c.location || 'Campus Resource', route: ROUTES.STUDENT_CAMPUS_INFO, icon: 'building-2' }))
    );
  } else if (user.role === ROLES.FACULTY && facultyId) {
    const [clsRes, stuRes, annRes] = await Promise.all([
      facultyService.getAssignedClasses(facultyId),
      facultyService.getAssignedStudents(facultyId, { search: q }),
      announcementService.getAll({ audience: 'Faculty', facultyUserId: user.id, search: q })
    ]);
    results.push(
      ...(clsRes.ok ? clsRes.data : []).filter((c) => c.subjectName.toLowerCase().includes(q) || c.subjectCode.toLowerCase().includes(q))
        .map((c) => ({ type: 'Class', label: `${c.subjectCode} — ${c.subjectName}`, sub: `${c.courseCode} Sem ${c.semester}`, route: `${ROUTES.FACULTY_CLASSES}?subjectId=${c.subjectId}`, icon: 'presentation' })),
      ...(stuRes.ok ? stuRes.data : []).map((s) => ({ type: 'Student', label: `${s.name} (${s.rollNumber})`, sub: `${s.courseCode} Sem ${s.semester}`, route: ROUTES.FACULTY_STUDENTS, icon: 'users' })),
      ...(annRes.ok ? annRes.data : []).map((a) => ({ type: 'Notice', label: a.title, sub: `${a.status} • ${a.category}`, route: ROUTES.FACULTY_ANNOUNCEMENTS, icon: 'megaphone' }))
    );
  } else if (user.role === ROLES.ADMIN) {
    const [stuRes, facRes, deptRes, tktRes, annRes] = await Promise.all([
      studentService.getAll({ search: q }),
      facultyService.getAll({ search: q }),
      departmentService.getAll(),
      ticketService.getAll({ search: q }),
      announcementService.getAll({ search: q })
    ]);
    results.push(
      ...(stuRes.ok ? stuRes.data : []).map((s) => ({ type: 'Student', label: `${s.name} (${s.rollNumber})`, sub: `${s.departmentCode} • ${s.status}`, route: ROUTES.ADMIN_STUDENTS, icon: 'graduation-cap' })),
      ...(facRes.ok ? facRes.data : []).map((f) => ({ type: 'Faculty', label: `${f.name} (${f.facultyCode})`, sub: `${f.departmentCode} • ${f.designation}`, route: ROUTES.ADMIN_FACULTY, icon: 'briefcase' })),
      ...(deptRes.ok ? deptRes.data : []).filter((d) => d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q))
        .map((d) => ({ type: 'Department', label: `${d.code} — ${d.name}`, sub: d.headName, route: ROUTES.ADMIN_DEPARTMENTS, icon: 'network' })),
      ...(tktRes.ok ? tktRes.data : []).map((t) => ({ type: 'Ticket', label: `${t.id} — ${t.subject}`, sub: `${t.studentName} • ${t.status}`, route: ROUTES.ADMIN_TICKETS, icon: 'ticket' })),
      ...(annRes.ok ? annRes.data : []).map((a) => ({ type: 'Notice', label: a.title, sub: `${a.status} • ${a.audience}`, route: ROUTES.ADMIN_ANNOUNCEMENTS, icon: 'megaphone' }))
    );
  }

  openModal({
    title: `Search results for "${query}"`,
    bodyHtml: results.length === 0
      ? `<p class="text-secondary-dc mb-0">No matching portal pages or records were found.</p>`
      : `
        <div class="d-flex flex-column gap-2">
          ${results.slice(0, 12).map((item) => `
            <a href="#/${escapeHtml(item.route)}" class="d-flex align-items-center justify-content-between gap-3 p-3 rounded-3 border text-decoration-none text-reset" data-search-jump style="border-color:var(--color-border);">
              <div class="d-flex align-items-center gap-3 min-w-0">
                <span class="dc-stat-icon tone-indigo" style="width:34px;height:34px;">${renderIcon(item.icon, 16)}</span>
                <div class="min-w-0">
                  <div class="fw-semibold text-truncate">${escapeHtml(item.label)}</div>
                  <div class="text-caption">${escapeHtml(item.sub)}</div>
                </div>
              </div>
              <span class="dc-badge dc-badge-indigo">${escapeHtml(item.type)}</span>
            </a>
          `).join('')}
        </div>
      `,
    footerHtml: `<button type="button" class="btn btn-dc-secondary" data-modal-close>Close</button>`,
    onMount: (modalEl, close) => {
      refreshIcons(modalEl);
      modalEl.querySelectorAll('[data-search-jump]').forEach((link) => {
        link.addEventListener('click', close);
      });
    }
  });
}

async function computeShellContext(user) {
  const isStudent = user.role === ROLES.STUDENT;
  const isFaculty = user.role === ROLES.FACULTY;
  const studentProfileRes = isStudent ? await studentService.getProfile(user.id) : null;
  const facultyProfileRes = isFaculty ? await facultyService.getProfile(user.id) : null;
  const studentId = studentProfileRes?.ok ? studentProfileRes.data.id : null;
  const facultyId = facultyProfileRes?.ok ? facultyProfileRes.data.id : null;

  const [annRes, ticketRes] = await Promise.all([
    announcementService.getAll({
      status: 'Published',
      audience: isStudent ? 'Students' : isFaculty ? 'Faculty' : 'All',
      studentId,
      facultyUserId: isFaculty ? user.id : null
    }),
    isStudent ? ticketService.getAll({ studentId }) : ticketService.getAll()
  ]);

  const announcements = annRes.ok ? annRes.data : [];
  const tickets = ticketRes.ok ? ticketRes.data : [];
  const openTickets = tickets.filter((t) => t.status === 'Open' || t.status === 'In Progress');
  const unreadAnnouncements = announcements.filter((a) => !a.readByUserIds?.includes(user.id));

  return {
    studentId,
    facultyId,
    announcements,
    openTickets,
    badges: {
      unreadAnnouncements: unreadAnnouncements.length,
      openTickets: isStudent || user.role === ROLES.ADMIN ? openTickets.length : 0
    }
  };
}

async function renderCurrentView() {
  destroyAllCharts();

  const userRes = await authService.getCurrentUser();
  const user = userRes.ok ? userRes.data : null;
  appState.currentUser = user;
  syncChatbot(user);

  const recoveryNotice = storageService.consumeRecoveryNotice();
  if (recoveryNotice) {
    toast.warning('Demo Data Recovered', recoveryNotice);
  }

  const sessionNotice = authService.consumeSessionNotice();
  if (sessionNotice) {
    toast.warning('Session Ended', sessionNotice);
  }

  const { route: requestedRoute, queryParams } = parseHashRoute();
  const guardResult = resolveGuardedRoute(requestedRoute, user);

  if (guardResult.redirected) {
    navigateTo(guardResult.route, { replace: true });
    if (guardResult.reason === 'unauthenticated') {
      toast.warning('Sign In Required', 'Please sign in with a demo account to access campus portals.');
    } else if (guardResult.reason === 'unauthorized_role') {
      toast.error('Access Restricted', `Your ${user.role.toUpperCase()} demo session cannot access that portal route.`);
    }
  }

  const activeRoute = guardResult.route;

  if (activeRoute === ROUTES.AUTH_LOGIN) {
    applyAccessibilityPreferences({});
    await renderLoginView({
      onLoginSuccess: (loggedInUser) => {
        appState.currentUser = loggedInUser;
        navigateTo(getDefaultRouteForRole(loggedInUser.role));
      },
      onNavigate: (route) => navigateTo(route)
    });
    return;
  }

  if (activeRoute === ROUTES.AUTH_REGISTER) {
    await renderRegisterView({ onNavigate: (route) => navigateTo(route) });
    return;
  }

  if (activeRoute === ROUTES.AUTH_FORGOT) {
    renderForgotPasswordView({ onNavigate: (route) => navigateTo(route) });
    return;
  }

  if (activeRoute === ROUTES.AUTH_RESET) {
    renderResetPasswordView({
      token: queryParams.token || '',
      onNavigate: (route) => navigateTo(route)
    });
    return;
  }

  const prefsRes = await settingsService.getPreferences(user.id);
  if (prefsRes.ok) {
    applyAccessibilityPreferences(prefsRes.data);
  }

  const shellCtx = await computeShellContext(user);

  const refreshShellBadges = async () => {
    const nextCtx = await computeShellContext(user);
    const annHref = `#/${user.role}/announcements`;
    const unreadBadge = document.querySelector(`.dc-nav-item[href="${annHref}"] .dc-nav-badge`);
    if (unreadBadge) {
      if (nextCtx.badges.unreadAnnouncements > 0) {
        unreadBadge.textContent = String(nextCtx.badges.unreadAnnouncements);
      } else {
        unreadBadge.remove();
      }
    }
    const notifDot = document.querySelector('.dc-notif-dot');
    if (notifDot && nextCtx.badges.unreadAnnouncements === 0) {
      notifDot.remove();
    }
    const stuTktBadge = document.querySelector('.dc-nav-item[href="#/student/support"] .dc-nav-badge');
    if (stuTktBadge) stuTktBadge.textContent = String(nextCtx.badges.openTickets);

    const admTktBadge = document.querySelector('.dc-nav-item[href="#/admin/tickets"] .dc-nav-badge');
    if (admTktBadge) admTktBadge.textContent = String(nextCtx.badges.openTickets);
  };

  renderShell({
    user,
    activeRoute,
    collapsed: appState.sidebarCollapsed,
    badges: shellCtx.badges,
    notifications: shellCtx.announcements,
    contentHtml: '',
    onToggleCollapse: () => {
      appState.sidebarCollapsed = !appState.sidebarCollapsed;
      storageService.setUiPrefs({ sidebarCollapsed: appState.sidebarCollapsed });
      renderCurrentView();
    },
    onLogout: async () => {
      await authService.logout();
      appState.currentUser = null;
      applyAccessibilityPreferences({});
      toast.info('Signed Out', 'Demo session cleared. Returned to login.');
      navigateTo(ROUTES.AUTH_LOGIN);
    },
    onResetDemo: () => {
      openConfirmDialog({
        title: 'Reset Demo Data?',
        message: 'This restores all fictional campus records in localStorage back to their initial state.',
        confirmLabel: 'Reset Data',
        tone: 'danger',
        onConfirm: async () => {
          await settingsService.resetDemoData();
          await authService.demoLogin(user.role);
          toast.success('Demo Data Reset', 'All mock records have been restored.');
          renderCurrentView();
        }
      });
    },
    onSearchSubmit: (query) => {
      openPortalSearchModal({ query, user, studentId: shellCtx.studentId, facultyId: shellCtx.facultyId });
    }
  });

  // Mount Student Portal (Phase 03)
  if (user.role === ROLES.STUDENT) {
    switch (activeRoute) {
      case ROUTES.STUDENT_DASHBOARD:
        await renderStudentDashboardView({ user, onBadgesRefresh: refreshShellBadges });
        break;
      case ROUTES.STUDENT_PROFILE:
        await renderStudentProfileView({ user, onProfileUpdated: renderCurrentView });
        break;
      case ROUTES.STUDENT_ACADEMICS:
        await renderStudentAcademicsView({ user });
        break;
      case ROUTES.STUDENT_ATTENDANCE:
        await renderStudentAttendanceView({ user });
        break;
      case ROUTES.STUDENT_ANNOUNCEMENTS:
        await renderStudentAnnouncementsView({ user, onBadgesRefresh: refreshShellBadges });
        break;
      case ROUTES.STUDENT_SUPPORT:
        await renderStudentSupportView({ user, onBadgesRefresh: refreshShellBadges });
        break;
      case ROUTES.STUDENT_CAMPUS_INFO:
        await renderStudentCampusInfoView({ user });
        break;
      case ROUTES.STUDENT_SETTINGS:
        await renderStudentSettingsView({ user });
        break;
      default:
        await renderStudentDashboardView({ user, onBadgesRefresh: refreshShellBadges });
    }
    return;
  }

  // Mount Faculty Portal (Phase 04)
  if (user.role === ROLES.FACULTY) {
    switch (activeRoute) {
      case ROUTES.FACULTY_DASHBOARD:
        await renderFacultyDashboardView({ user, onNavigate: navigateTo });
        break;
      case ROUTES.FACULTY_PROFILE:
        await renderFacultyProfileView({ user, onProfileUpdated: renderCurrentView });
        break;
      case ROUTES.FACULTY_CLASSES:
        await renderFacultyClassesView({ user, queryParams, onNavigate: navigateTo });
        break;
      case ROUTES.FACULTY_STUDENTS:
        await renderFacultyStudentsView({ user, queryParams });
        break;
      case ROUTES.FACULTY_ATTENDANCE:
        await renderFacultyAttendanceView({ user, queryParams });
        break;
      case ROUTES.FACULTY_MARKS:
        await renderFacultyMarksView({ user, queryParams });
        break;
      case ROUTES.FACULTY_ANNOUNCEMENTS:
        await renderFacultyAnnouncementsView({ user, onBadgesRefresh: refreshShellBadges });
        break;
      default:
        await renderFacultyDashboardView({ user, onNavigate: navigateTo });
    }
    return;
  }

  // Mount Admin Command Centre (Phase 05)
  if (user.role === ROLES.ADMIN) {
    switch (activeRoute) {
      case ROUTES.ADMIN_DASHBOARD:
        await renderAdminDashboardView({ user, onNavigate: navigateTo });
        break;
      case ROUTES.ADMIN_STUDENTS:
        await renderAdminStudentsView({ user, queryParams });
        break;
      case ROUTES.ADMIN_FACULTY:
        await renderAdminFacultyView({ user, queryParams });
        break;
      case ROUTES.ADMIN_DEPARTMENTS:
        await renderAdminDepartmentsView({ user, queryParams });
        break;
      case ROUTES.ADMIN_ACADEMICS:
        await renderAdminAcademicsView({ user });
        break;
      case ROUTES.ADMIN_ATTENDANCE:
        await renderAdminAttendanceView({ user });
        break;
      case ROUTES.ADMIN_ANNOUNCEMENTS:
        await renderAdminAnnouncementsView({ user, queryParams });
        break;
      case ROUTES.ADMIN_TICKETS:
        await renderAdminTicketsView({ user, onBadgesRefresh: refreshShellBadges });
        break;
      case ROUTES.ADMIN_CAMPUS_INFO:
        await renderAdminCampusInfoView({ user });
        break;
      case ROUTES.ADMIN_SETTINGS:
        await renderAdminSettingsView({ user, onProfileUpdated: renderCurrentView });
        break;
      default:
        await renderAdminDashboardView({ user, onNavigate: navigateTo });
    }
  }
}

if (typeof window !== 'undefined') {
  themeService.init();
  window.addEventListener('hashchange', renderCurrentView);
  window.addEventListener('DOMContentLoaded', renderCurrentView);

  // Same-origin multi-tab & intra-tab synchronization (never re-renders on theme changes)
  let syncRefreshTimer = null;
  appEvents.onAny((eventName, payload) => {
    if (eventName === APP_EVENTS.THEME_CHANGED) return;

    if (payload?.source === 'remote') {
      if (eventName === APP_EVENTS.SESSION_CHANGED || eventName === APP_EVENTS.DEMO_RESET) {
        renderCurrentView();
        return;
      }
      clearTimeout(syncRefreshTimer);
      syncRefreshTimer = setTimeout(() => {
        renderCurrentView();
      }, 150);
      return;
    }

    // Refresh sidebar badges cleanly when announcements/tickets change in the current tab
    if (
      eventName === APP_EVENTS.ANNOUNCEMENT_PUBLISHED ||
      eventName === APP_EVENTS.ANNOUNCEMENT_READ ||
      eventName === APP_EVENTS.TICKET_CREATED ||
      eventName === APP_EVENTS.TICKET_STATUS_CHANGED
    ) {
      if (!appState.currentUser) return;
      const role = appState.currentUser.role;
      computeShellContext(appState.currentUser).then((ctx) => {
        const annBadge = document.querySelector(`.dc-nav-item[href="#/${role}/announcements"] .dc-nav-badge`);
        if (annBadge) annBadge.textContent = String(ctx.badges.unreadAnnouncements);
        const stuTkt = document.querySelector('.dc-nav-item[href="#/student/support"] .dc-nav-badge');
        if (stuTkt) stuTkt.textContent = String(ctx.badges.openTickets);
        const admTkt = document.querySelector('.dc-nav-item[href="#/admin/tickets"] .dc-nav-badge');
        if (admTkt) admTkt.textContent = String(ctx.badges.openTickets);
      }).catch(() => { });
    }
  });
}
