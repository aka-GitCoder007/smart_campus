import { escapeHtml } from '../utils/dom.js';

/**
 * Reusable Status Badge Component
 * Maps domain statuses to accessible semantic variants.
 */
const STATUS_TONE_MAP = {
  active: 'success',
  present: 'success',
  published: 'success',
  resolved: 'success',
  completed: 'success',
  submitted: 'success',
  open: 'indigo',
  ongoing: 'indigo',
  core: 'indigo',
  upcoming: 'info',
  'in progress': 'warning',
  provisional: 'warning',
  'pending approval': 'warning',
  important: 'warning',
  missing: 'warning',
  draft: 'warning',
  lab: 'info',
  elective: 'neutral',
  absent: 'error',
  inactive: 'error',
  high: 'error',
  urgent: 'error',
  closed: 'neutral',
  archived: 'neutral',
  normal: 'info',
  low: 'neutral'
};

export function StatusBadge({ label, tone = null, showDot = true }) {
  const key = String(label || '').toLowerCase();
  const resolvedTone = tone || STATUS_TONE_MAP[key] || 'neutral';
  return `
    <span class="dc-badge dc-badge-${escapeHtml(resolvedTone)}">
      ${showDot ? '<span class="dc-badge-dot" aria-hidden="true"></span>' : ''}
      <span>${escapeHtml(label)}</span>
    </span>
  `;
}
