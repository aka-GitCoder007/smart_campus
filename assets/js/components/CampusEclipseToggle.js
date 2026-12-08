import { themeService, THEME_MODES } from '../services/themeService.js';
import { escapeHtml, renderIcon, refreshIcons } from '../utils/dom.js';

/**
 * Campus Eclipse Animated Celestial Theme Switch
 * Compact SVG + CSS switch placing Light (sun & clouds) and Dark (moon & stars)
 * in top navbars, mobile headers, and authentication pages.
 */
export function renderEclipseToggle({ id = 'campus-eclipse-toggle', className = '' } = {}) {
  const resolved = themeService.getResolvedTheme();
  const isDark = resolved === THEME_MODES.DARK;

  return `
    <button
      type="button"
      id="${escapeHtml(id)}"
      class="dc-eclipse-toggle ${isDark ? 'is-dark' : ''} ${escapeHtml(className)}"
      role="switch"
      aria-checked="${isDark ? 'true' : 'false'}"
      aria-label="Campus Eclipse theme toggle (${isDark ? 'Campus Midnight Dark' : 'Campus Daylight Light'} active)"
      title="Switch between Campus Daylight and Campus Midnight"
      data-eclipse-toggle
    >
      <!-- Light State Clouds -->
      <svg class="dc-eclipse-clouds" viewBox="0 0 64 32" fill="none" aria-hidden="true">
        <path d="M40 22H52C54.2 22 56 20.3 56 18.2C56 16.3 54.5 14.7 52.6 14.5C52 12 49.8 10.2 47.2 10.2C44.4 10.2 42 12.3 41.6 15C39.8 15.3 38.5 16.8 38.5 18.6C38.5 20.5 39.2 22 40 22Z" fill="rgba(255,255,255,0.9)"/>
        <circle cx="33" cy="24" r="3" fill="rgba(255,255,255,0.65)"/>
      </svg>

      <!-- Dark State Stars -->
      <svg class="dc-eclipse-stars" viewBox="0 0 64 32" fill="none" aria-hidden="true">
        <path class="dc-eclipse-star-1" d="M14 7L15 9.8L17.8 10.8L15 11.8L14 14.6L13 11.8L10.2 10.8L13 9.8L14 7Z" fill="#E0E7FF"/>
        <circle class="dc-eclipse-star-2" cx="24" cy="21" r="1.4" fill="#FDE68A"/>
        <circle cx="9" cy="22" r="1" fill="#C7D2FE"/>
        <circle cx="25" cy="9" r="1" fill="#E0E7FF"/>
      </svg>

      <!-- Sun / Moon Sliding Thumb -->
      <span class="dc-eclipse-thumb" aria-hidden="true">
        <svg class="dc-eclipse-craters" viewBox="0 0 24 24" fill="none">
          <circle cx="9" cy="8" r="2.2" fill="rgba(148,163,184,0.42)"/>
          <circle cx="15.5" cy="14.5" r="2.8" fill="rgba(148,163,184,0.36)"/>
          <circle cx="8" cy="16" r="1.3" fill="rgba(148,163,184,0.34)"/>
        </svg>
      </span>
    </button>
  `;
}

export function syncEclipseToggles(root = document) {
  const isDark = themeService.getResolvedTheme() === THEME_MODES.DARK;
  root.querySelectorAll('[data-eclipse-toggle]').forEach((btn) => {
    btn.classList.toggle('is-dark', isDark);
    btn.setAttribute('aria-checked', isDark ? 'true' : 'false');
    btn.setAttribute(
      'aria-label',
      `Campus Eclipse theme toggle (${isDark ? 'Campus Midnight Dark' : 'Campus Daylight Light'} active)`
    );
  });
}

export function bindEclipseToggles(root = document) {
  root.querySelectorAll('[data-eclipse-toggle]').forEach((btn) => {
    if (btn.dataset.eclipseBound === 'true') return;
    btn.dataset.eclipseBound = 'true';
    btn.addEventListener('click', async () => {
      await themeService.toggle(btn);
      syncEclipseToggles(document);
    });
  });
}

/**
 * Reusable 3-option Theme Mode selector (Light, Dark, System)
 * Used in Student Settings and Faculty Profile preferences.
 */
export function renderThemeModeSelectorHtml(currentPref = themeService.getPreference()) {
  const options = [
    { id: THEME_MODES.LIGHT, label: 'Campus Daylight', desc: 'Light theme', icon: 'sun' },
    { id: THEME_MODES.DARK, label: 'Campus Midnight', desc: 'Dark theme', icon: 'moon' },
    { id: THEME_MODES.SYSTEM, label: 'System Default', desc: 'Follow OS preference', icon: 'monitor' }
  ];

  return `
    <div class="dc-theme-mode-grid" role="radiogroup" aria-label="Theme appearance mode">
      ${options.map((opt) => {
        const active = opt.id === currentPref;
        return `
          <button
            type="button"
            role="radio"
            aria-checked="${active ? 'true' : 'false'}"
            class="dc-theme-mode-card ${active ? 'is-active' : ''}"
            data-theme-mode-option="${escapeHtml(opt.id)}"
          >
            <div class="d-flex align-items-center justify-content-between w-100">
              <span style="color:var(--color-primary-text-accessible);">${renderIcon(opt.icon, 17)}</span>
              ${active ? `<span class="dc-badge dc-badge-indigo">Active</span>` : ''}
            </div>
            <div class="fw-semibold" style="font-size:0.875rem;">${escapeHtml(opt.label)}</div>
            <div class="text-caption">${escapeHtml(opt.desc)}</div>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

export function bindThemeModeSelector(container, onSelected = null) {
  if (!container) return;
  container.querySelectorAll('[data-theme-mode-option]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.themeModeOption;
      await themeService.setPreference(mode, btn);
      syncEclipseToggles(document);
      container.innerHTML = renderThemeModeSelectorHtml(themeService.getPreference());
      refreshIcons(container);
      bindThemeModeSelector(container, onSelected);
      if (typeof onSelected === 'function') onSelected(mode);
    });
  });
}
