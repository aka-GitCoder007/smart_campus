import { escapeHtml, renderIcon, refreshIcons } from '../utils/dom.js';

/**
 * Reusable Toast Notification System
 */
const TONE_ICON = {
  success: 'check-circle-2',
  warning: 'alert-triangle',
  error: 'x-circle',
  info: 'info'
};

export const toast = {
  show({ title, message = '', tone = 'info', duration = 3600 }) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const el = document.createElement('div');
    el.className = `dc-toast tone-${tone} anim-toast-in`;
    el.setAttribute('role', tone === 'error' ? 'alert' : 'status');

    el.innerHTML = `
      <span class="mt-1 flex-shrink-0" style="color: var(--color-${tone === 'info' ? 'primary-indigo' : tone});">
        ${renderIcon(TONE_ICON[tone] || 'info', 18)}
      </span>
      <div class="flex-grow-1 min-w-0">
        <div class="fw-semibold" style="font-size:0.875rem;color:var(--color-text-primary);">${escapeHtml(title)}</div>
        ${message ? `<div class="text-caption mt-1">${escapeHtml(message)}</div>` : ''}
      </div>
      <button type="button" class="btn btn-sm btn-dc-ghost p-1" aria-label="Dismiss notification">
        ${renderIcon('x', 14)}
      </button>
    `;

    const close = () => {
      el.classList.remove('anim-toast-in');
      el.classList.add('anim-toast-out');
      setTimeout(() => el.remove(), 180);
    };

    el.querySelector('button')?.addEventListener('click', close);
    container.appendChild(el);
    refreshIcons(el);

    if (duration > 0) {
      setTimeout(close, duration);
    }
  },

  success(title, message = '') {
    this.show({ title, message, tone: 'success' });
  },

  warning(title, message = '') {
    this.show({ title, message, tone: 'warning' });
  },

  error(title, message = '') {
    this.show({ title, message, tone: 'error', duration: 4800 });
  },

  info(title, message = '') {
    this.show({ title, message, tone: 'info' });
  }
};
