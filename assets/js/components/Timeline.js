import { escapeHtml, renderIcon } from '../utils/dom.js';
import { StatusBadge } from './StatusBadge.js';

/**
 * Reusable Timeline & Calendar Event List Components
 */
export function Timeline({ items = [] }) {
  if (!items.length) {
    return `<p class="text-secondary-dc mb-0">No timeline entries scheduled.</p>`;
  }

  return `
    <div class="dc-timeline">
      ${items.map((item) => `
        <div class="dc-timeline-item">
          <span class="dc-timeline-dot ${item.tone ? `tone-${escapeHtml(item.tone)}` : ''}" aria-hidden="true"></span>
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <span class="fw-semibold" style="color:var(--color-text-primary);">${escapeHtml(item.title)}</span>
            ${item.time ? `<span class="text-caption fw-medium">${escapeHtml(item.time)}</span>` : ''}
          </div>
          ${item.subtitle ? `<div class="text-caption">${escapeHtml(item.subtitle)}</div>` : ''}
          ${item.meta ? `<div class="text-caption text-muted mt-1">${escapeHtml(item.meta)}</div>` : ''}
        </div>
      `).join('')}
    </div>
  `;
}

export function CalendarEventList({ events = [] }) {
  if (!events.length) {
    return `<p class="text-secondary-dc mb-0">No upcoming calendar events.</p>`;
  }

  return `
    <div class="d-flex flex-column gap-3">
      ${events.map((ev) => {
        const d = new Date(ev.date);
        const month = Number.isNaN(d.getTime()) ? 'DATE' : d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
        const day = Number.isNaN(d.getTime()) ? '--' : String(d.getDate()).padStart(2, '0');
        return `
          <div class="d-flex align-items-center gap-3 p-2 rounded-3 border" style="border-color:var(--color-border);">
            <div class="d-flex flex-column align-items-center justify-content-center rounded-3 flex-shrink-0"
                 style="width:48px;height:48px;background:var(--color-soft-lavender-50);color:var(--color-primary-text-accessible);">
              <span style="font-size:0.625rem;font-weight:700;letter-spacing:0.05em;">${escapeHtml(month)}</span>
              <span class="font-heading fw-bold" style="font-size:1rem;line-height:1;">${escapeHtml(day)}</span>
            </div>
            <div class="flex-grow-1 min-w-0">
              <div class="fw-semibold text-truncate" style="color:var(--color-text-primary);">${escapeHtml(ev.title)}</div>
              <div class="d-flex align-items-center gap-2 mt-1">
                ${renderIcon('calendar', 12)}
                <span class="text-caption">${escapeHtml(ev.date)}</span>
              </div>
            </div>
            ${ev.category ? StatusBadge({ label: ev.category, tone: 'indigo', showDot: false }) : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;
}
