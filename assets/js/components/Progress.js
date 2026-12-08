import { escapeHtml } from '../utils/dom.js';

/**
 * Reusable Progress Bar & SVG Progress Ring Components
 */
export function ProgressBar({ value = 0, max = 100, label = '', tone = 'brand', showPercent = true }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  return `
    <div>
      ${(label || showPercent) ? `
        <div class="d-flex align-items-center justify-content-between mb-1">
          <span class="text-caption fw-medium">${escapeHtml(label)}</span>
          ${showPercent ? `<span class="text-caption fw-semibold" style="color:var(--color-text-primary);">${pct}%</span>` : ''}
        </div>
      ` : ''}
      <div class="dc-progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(label || 'Progress')}">
        <div class="dc-progress-fill ${tone !== 'brand' ? `tone-${escapeHtml(tone)}` : ''}" style="width:${pct}%;"></div>
      </div>
    </div>
  `;
}

export function ProgressRing({
  percentage = 0,
  size = 112,
  strokeWidth = 10,
  color = 'var(--color-primary-indigo)',
  sublabel = 'Overall'
}) {
  const pct = Math.max(0, Math.min(100, Number(percentage) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return `
    <div class="dc-progress-ring-wrap" style="width:${size}px;height:${size}px;" role="img" aria-label="${pct}% ${escapeHtml(sublabel)}">
      <svg class="dc-progress-ring-svg" width="${size}" height="${size}">
        <circle
          class="dc-progress-ring-bg"
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          stroke-width="${strokeWidth}"
        />
        <circle
          class="dc-progress-ring-fg"
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          stroke-width="${strokeWidth}"
          stroke="${color}"
          stroke-dasharray="${circumference}"
          stroke-dashoffset="${offset}"
        />
      </svg>
      <div class="dc-progress-ring-label">
        <span class="font-heading fw-bold" style="font-size:1.25rem;line-height:1.1;color:var(--color-text-primary);">${pct}%</span>
        <span class="text-caption">${escapeHtml(sublabel)}</span>
      </div>
    </div>
  `;
}
