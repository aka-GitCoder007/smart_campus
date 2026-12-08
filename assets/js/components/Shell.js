import { APP_META, ROLES, ROLE_LABELS } from '../config/constants.js';
import { ROLE_NAVIGATION, getRouteMeta } from '../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../utils/dom.js';
import { getInitials, formatDate } from '../utils/formatters.js';
import { openDrawer } from './Drawer.js';
import { renderEclipseToggle, bindEclipseToggles, syncEclipseToggles } from './CampusEclipseToggle.js';

/**
 * Reusable Global Application Shell
 * Provides Sidebar, Top Navbar, Breadcrumbs, Contextual Search,
 * Notification Dropdown, Profile Dropdown, Mobile Drawer & Student Bottom Nav.
 */
export function renderNavItemsHtml(role, activeRoute, badges = {}) {
  const sections = ROLE_NAVIGATION[role] || [];
  return sections.map((section) => `
    <div class="dc-nav-section-title">${escapeHtml(section.section)}</div>
    ${section.items.map((item) => {
      const isActive = item.route === activeRoute;
      const badgeVal = item.badgeKey ? badges[item.badgeKey] : 0;
      return `
        <a
          href="#/${escapeHtml(item.route)}"
          class="dc-nav-item ${isActive ? 'is-active' : ''}"
          title="${escapeHtml(item.label)}"
          aria-current="${isActive ? 'page' : 'false'}"
        >
          <span class="dc-nav-icon">${renderIcon(item.icon, 19)}</span>
          <span class="dc-nav-label">${escapeHtml(item.label)}</span>
          ${badgeVal > 0 ? `<span class="dc-nav-badge">${badgeVal}</span>` : ''}
        </a>
      `;
    }).join('')}
  `).join('');
}

export function renderShell({
  user,
  activeRoute,
  collapsed = false,
  badges = {},
  notifications = [],
  contentHtml = '',
  onToggleCollapse,
  onLogout,
  onResetDemo,
  onSearchSubmit
}) {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const isStudent = user.role === ROLES.STUDENT;
  const routeMeta = getRouteMeta(activeRoute);
  const roleLabel = ROLE_LABELS[user.role] || 'Portal';
  const unreadNotifs = notifications.filter((n) => !n.readByUserIds?.includes(user.id));

  const studentNavItems = (ROLE_NAVIGATION[ROLES.STUDENT] || []).flatMap((s) => s.items);
  const mobilePrimaryItems = studentNavItems.filter((i) => i.mobilePrimary).slice(0, 4);
  const mobileMoreRoutes = new Set(studentNavItems.filter((i) => !i.mobilePrimary).map((i) => i.route));

  appRoot.innerHTML = `
    <div class="dc-shell ${collapsed ? 'is-collapsed' : ''} ${isStudent ? 'has-mobile-bottom-nav' : ''}">
      <!-- Persistent Dark Slate Sidebar -->
      <aside class="dc-sidebar" aria-label="Primary sidebar navigation">
        <div class="dc-sidebar-brand">
          <a href="#/${escapeHtml(activeRoute)}" class="dc-brand-mark">
            <span class="dc-brand-logo">${renderIcon('graduation-cap', 20)}</span>
            <span class="dc-brand-text">
              <span class="dc-brand-title">${escapeHtml(APP_META.name)}</span>
              <span class="dc-brand-sub">${escapeHtml(APP_META.subtitle)}</span>
            </span>
          </a>
        </div>

        <div class="dc-sidebar-role-strip">
          <span class="dc-sidebar-role-pill">
            ${renderIcon('shield-check', 12)}
            <span>${escapeHtml(roleLabel)}</span>
          </span>
        </div>

        <nav class="dc-sidebar-nav" aria-label="${escapeHtml(roleLabel)} menu">
          ${renderNavItemsHtml(user.role, activeRoute, badges)}
        </nav>

        <div class="dc-sidebar-footer">
          <button type="button" class="dc-nav-item dc-nav-item-danger" id="shell-logout-btn">
            <span class="dc-nav-icon">${renderIcon('log-out', 19)}</span>
            <span class="dc-nav-label">Logout</span>
          </button>
        </div>
      </aside>

      <!-- Main Workspace -->
      <div class="dc-main-wrapper">
        <header class="dc-topbar">
          <div class="dc-topbar-left">
            <!-- Desktop Collapse Button -->
            <button
              type="button"
              class="dc-sidebar-toggle-btn d-none d-md-inline-flex"
              id="shell-collapse-btn"
              aria-label="${collapsed ? 'Expand sidebar' : 'Collapse sidebar'}"
              title="${collapsed ? 'Expand sidebar' : 'Collapse sidebar'}"
            >
              ${renderIcon(collapsed ? 'panel-left-open' : 'panel-left-close', 18)}
            </button>

            <!-- Mobile Drawer Trigger -->
            <button
              type="button"
              class="dc-sidebar-toggle-btn d-inline-flex d-md-none"
              id="shell-mobile-menu-btn"
              aria-label="Open navigation menu"
            >
              ${renderIcon('menu', 18)}
            </button>

            <!-- Breadcrumbs -->
            <nav class="dc-breadcrumbs" aria-label="Breadcrumb">
              <a href="#/${escapeHtml(ROLE_NAVIGATION[user.role][0].items[0].route)}" class="dc-breadcrumb-link">
                ${escapeHtml(roleLabel)}
              </a>
              <span aria-hidden="true">/</span>
              <span class="dc-breadcrumb-current">
                ${escapeHtml(routeMeta?.label || 'Phase 01 Foundation')}
              </span>
            </nav>
          </div>

          <div class="dc-topbar-right">
            <!-- Contextual Search -->
            <form class="dc-topbar-search" id="shell-search-form" role="search">
              <span class="dc-topbar-search-icon">${renderIcon('search', 15)}</span>
              <input
                type="search"
                id="shell-search-input"
                class="dc-topbar-search-input"
                placeholder="Quick jump or search..."
                aria-label="Contextual search"
              />
            </form>

            <!-- Discreet Demo Environment Badge -->
            <span class="dc-badge dc-badge-indigo d-none d-lg-inline-flex" title="Frontend demo session — real authorization will be enforced by PHP backend">
              ${renderIcon('flask-conical', 13)}
              <span>Demo: ${escapeHtml(user.role.toUpperCase())}</span>
            </span>

            <!-- Campus Eclipse Global Theme Toggle (Desktop & Mobile Topbar) -->
            ${renderEclipseToggle({ id: 'shell-eclipse-toggle' })}

            <!-- Notifications Dropdown -->
            <div class="dropdown">
              <button
                type="button"
                class="dc-icon-btn"
                data-bs-toggle="dropdown"
                aria-expanded="false"
                aria-label="Notifications (${unreadNotifs.length} unread)"
              >
                ${renderIcon('bell', 18)}
                ${unreadNotifs.length > 0 ? '<span class="dc-notif-dot" aria-hidden="true"></span>' : ''}
              </button>
              <div class="dropdown-menu dropdown-menu-end dc-notif-dropdown">
                <div class="dc-notif-header">
                  <span class="fw-semibold" style="font-size:0.875rem;">Notifications</span>
                  <span class="dc-badge dc-badge-indigo">${unreadNotifs.length} unread</span>
                </div>
                <div class="dc-notif-list">
                  ${notifications.length === 0 ? `
                    <div class="p-4 text-center text-caption">You're all caught up.</div>
                  ` : notifications.slice(0, 4).map((n) => {
                    const isUnread = !n.readByUserIds?.includes(user.id);
                    const notifTargetRoute = `${user.role}/announcements`;
                    return `
                      <a href="#/${escapeHtml(notifTargetRoute)}" class="dc-notif-item ${isUnread ? 'is-unread' : ''}">
                        <span class="mt-1 flex-shrink-0" style="color:var(--color-primary-indigo);">
                          ${renderIcon('megaphone', 15)}
                        </span>
                        <div class="min-w-0">
                          <div class="fw-medium text-truncate" style="font-size:0.8125rem;">${escapeHtml(n.title)}</div>
                          <div class="text-caption">${escapeHtml(n.category)} • ${escapeHtml(formatDate(n.publishedAt))}</div>
                        </div>
                      </a>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>

            <!-- User Profile Dropdown -->
            <div class="dropdown">
              <button
                type="button"
                class="dc-profile-trigger"
                data-bs-toggle="dropdown"
                aria-expanded="false"
                aria-label="User profile menu"
              >
                <span class="dc-avatar">${escapeHtml(getInitials(user.name))}</span>
                <span class="dc-profile-meta">
                  <span class="dc-profile-name">${escapeHtml(user.name)}</span>
                  <span class="dc-profile-role">${escapeHtml(user.institutionalId)}</span>
                </span>
                ${renderIcon('chevron-down', 14)}
              </button>
              <ul class="dropdown-menu dropdown-menu-end">
                <li class="px-3 py-2 border-bottom mb-1">
                  <div class="fw-semibold" style="font-size:0.875rem;">${escapeHtml(user.name)}</div>
                  <div class="text-caption">${escapeHtml(user.email)}</div>
                </li>
                <li>
                  <button type="button" class="dropdown-item" id="shell-reset-demo-btn">
                    ${renderIcon('rotate-ccw', 15)}
                    <span>Reset Demo Data</span>
                  </button>
                </li>
                <li><hr class="dropdown-divider" /></li>
                <li>
                  <button type="button" class="dropdown-item text-danger" id="shell-topbar-logout-btn">
                    ${renderIcon('log-out', 15)}
                    <span>Logout</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </header>

        <main id="main-content" class="dc-main-content" tabindex="-1">
          ${contentHtml}
        </main>
      </div>

      <!-- Student Mobile Bottom Navigation (<768px) -->
      ${isStudent ? `
        <nav class="dc-mobile-bottom-nav" aria-label="Student mobile navigation">
          ${mobilePrimaryItems.map((item) => {
            const isActive = item.route === activeRoute;
            return `
              <a href="#/${escapeHtml(item.route)}" class="dc-bottom-nav-item ${isActive ? 'is-active' : ''}" aria-current="${isActive ? 'page' : 'false'}">
                ${renderIcon(item.icon, 19)}
                <span>${escapeHtml(item.mobileLabel || item.label.split(' ')[0])}</span>
              </a>
            `;
          }).join('')}
          <button type="button" class="dc-bottom-nav-item ${mobileMoreRoutes.has(activeRoute) ? 'is-active' : ''}" id="student-mobile-more-btn">
            ${renderIcon('grid', 19)}
            <span>More</span>
          </button>
        </nav>
      ` : ''}
    </div>
  `;

  refreshIcons(appRoot);
  bindEclipseToggles(appRoot);
  syncEclipseToggles(appRoot);

  // Wire Shell Events
  appRoot.querySelector('#shell-collapse-btn')?.addEventListener('click', onToggleCollapse);

  const openMobileNavDrawer = () => {
    const drawerNavHtml = isStudent
      ? studentNavItems
          .filter((i) => !i.mobilePrimary)
          .map((item) => {
            const isActive = item.route === activeRoute;
            const badgeVal = item.badgeKey ? badges[item.badgeKey] : 0;
            return `
              <a href="#/${escapeHtml(item.route)}" class="dc-nav-item ${isActive ? 'is-active' : ''}" aria-current="${isActive ? 'page' : 'false'}">
                <span class="dc-nav-icon">${renderIcon(item.icon, 19)}</span>
                <span class="dc-nav-label">${escapeHtml(item.label)}</span>
                ${badgeVal > 0 ? `<span class="dc-nav-badge">${badgeVal}</span>` : ''}
              </a>
            `;
          }).join('')
      : renderNavItemsHtml(user.role, activeRoute, badges);

    openDrawer({
      title: isStudent ? 'More Menu' : `${APP_META.name} • ${roleLabel}`,
      position: 'left',
      theme: 'dark',
      bodyHtml: `
        <div class="dc-sidebar-role-strip px-1 pt-0 pb-2">
          <span class="dc-sidebar-role-pill">
            ${renderIcon('shield-check', 12)}
            <span>${escapeHtml(roleLabel)}</span>
          </span>
        </div>
        <nav class="d-flex flex-column gap-1" aria-label="Mobile navigation drawer">
          ${drawerNavHtml}
          <hr style="border-color:rgba(255,255,255,0.1);margin:8px 0;" />
          <div class="d-flex align-items-center justify-content-between px-3 py-2">
            <span class="text-caption" style="color:#CBD5E1;">Theme Mode</span>
            ${renderEclipseToggle({ id: 'drawer-eclipse-toggle' })}
          </div>
          <button type="button" class="dc-nav-item dc-nav-item-danger" id="drawer-logout-btn">
            <span class="dc-nav-icon">${renderIcon('log-out', 19)}</span>
            <span class="dc-nav-label">Logout</span>
          </button>
        </nav>
      `,
      onMount: (drawerEl, close) => {
        bindEclipseToggles(drawerEl);
        drawerEl.querySelectorAll('a.dc-nav-item').forEach((link) => {
          link.addEventListener('click', close);
        });
        drawerEl.querySelector('#drawer-logout-btn')?.addEventListener('click', () => {
          close();
          onLogout();
        });
      }
    });
  };

  appRoot.querySelector('#shell-mobile-menu-btn')?.addEventListener('click', openMobileNavDrawer);
  appRoot.querySelector('#student-mobile-more-btn')?.addEventListener('click', openMobileNavDrawer);

  appRoot.querySelector('#shell-logout-btn')?.addEventListener('click', onLogout);
  appRoot.querySelector('#shell-topbar-logout-btn')?.addEventListener('click', onLogout);
  appRoot.querySelector('#shell-reset-demo-btn')?.addEventListener('click', onResetDemo);

  appRoot.querySelector('#shell-search-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = appRoot.querySelector('#shell-search-input')?.value?.trim() || '';
    if (typeof onSearchSubmit === 'function') onSearchSubmit(val);
  });
}
