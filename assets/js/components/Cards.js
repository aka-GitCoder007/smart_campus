import { escapeHtml, renderIcon } from '../utils/dom.js';

/**
 * Reusable Card Components: StatCard, BentoCard
 */
export function StatCard({
  label,
  value,
  suffix = '',
  decimals = 0,
  icon = 'activity',
  tone = 'indigo',
  trend = '',
  interactive = true,
  animateCount = true
}) {
  const numericVal = Number(value);
  const canAnimate = animateCount && !Number.isNaN(numericVal);

  return `
    <article class="dc-card dc-stat-card ${interactive ? 'dc-card-interactive' : ''}">
      <div class="dc-stat-top">
        <span class="dc-stat-label">${escapeHtml(label)}</span>
        <span class="dc-stat-icon tone-${escapeHtml(tone)}">${renderIcon(icon, 20)}</span>
      </div>
      <div class="dc-stat-value"
        ${canAnimate ? `data-count-target="${numericVal}" data-count-suffix="${escapeHtml(suffix)}" data-count-decimals="${decimals}"` : ''}>
        ${escapeHtml(canAnimate ? `${numericVal.toFixed(decimals)}${suffix}` : `${value}${suffix}`)}
      </div>
      ${trend ? `<div class="dc-stat-trend text-secondary-dc">${escapeHtml(trend)}</div>` : ''}
    </article>
  `;
}

export function BentoCard({
  title,
  subtitle = '',
  headerActionHtml = '',
  bodyHtml = '',
  spanClass = 'dc-span-6',
  interactive = false,
  className = ''
}) {
  return `
    <section class="dc-card ${spanClass} ${interactive ? 'dc-card-interactive' : ''} ${escapeHtml(className)}">
      ${title ? `
        <div class="dc-card-header">
          <div>
            <h2 class="dc-card-title">${escapeHtml(title)}</h2>
            ${subtitle ? `<p class="dc-card-subtitle">${escapeHtml(subtitle)}</p>` : ''}
          </div>
          ${headerActionHtml ? `<div>${headerActionHtml}</div>` : ''}
        </div>
      ` : ''}
      <div>${bodyHtml}</div>
    </section>
  `;
}
