import { escapeHtml, renderIcon, refreshIcons, attachFocusTrap } from '../utils/dom.js';

/**
 * Reusable Slide-Over Drawer Component
 * Supports right-side detail panels and left-side mobile navigation.
 */
export function openDrawer({
  title,
  bodyHtml,
  footerHtml = '',
  position = 'right', // 'left' | 'right'
  theme = 'light',    // 'light' | 'dark'
  onMount = null,
  onClose = null
}) {
  const root = document.getElementById('overlay-root');
  if (!root) return null;

  const backdrop = document.createElement('div');
  backdrop.className = `dc-drawer-backdrop pos-${escapeHtml(position)} anim-backdrop-enter`;
  backdrop.innerHTML = `
    <aside class="dc-drawer theme-${escapeHtml(theme)} anim-drawer-${escapeHtml(position)}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="dc-modal-header" style="${theme === 'dark' ? 'border-color:rgba(255,255,255,0.08);' : ''}">
        <h2 class="dc-card-title m-0" style="${theme === 'dark' ? 'color:#FFFFFF;' : ''}">${escapeHtml(title)}</h2>
        <button type="button" class="btn btn-sm btn-dc-ghost p-1" data-drawer-close aria-label="Close drawer" style="${theme === 'dark' ? 'color:#CBD5E1;' : ''}">
          ${renderIcon('x', 18)}
        </button>
      </div>
      <div class="dc-modal-body" style="${theme === 'dark' ? 'padding:12px;' : ''}">${bodyHtml}</div>
      ${footerHtml ? `<div class="dc-modal-footer">${footerHtml}</div>` : ''}
    </aside>
  `;

  root.appendChild(backdrop);
  refreshIcons(backdrop);

  const drawerEl = backdrop.querySelector('.dc-drawer');
  let releaseTrap = null;

  function close() {
    if (releaseTrap) releaseTrap();
    backdrop.remove();
    if (typeof onClose === 'function') onClose();
  }

  releaseTrap = attachFocusTrap(drawerEl, close);

  backdrop.querySelectorAll('[data-drawer-close]').forEach((btn) => {
    btn.addEventListener('click', close);
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  if (typeof onMount === 'function') {
    onMount(drawerEl, close);
  }

  return { element: drawerEl, close };
}
