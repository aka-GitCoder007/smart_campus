import { escapeHtml, renderIcon } from '../utils/dom.js';

/**
 * Reusable Skeleton, Empty, and Error State Components
 */
export function SkeletonLoader({ rows = 4, type = 'table' } = {}) {
  if (type === 'cards') {
    return `
      <div class="dc-bento-grid" aria-busy="true" aria-label="Loading content">
        ${Array.from({ length: rows }).map(() => `
          <div class="dc-card dc-span-3">
            <div class="dc-skeleton mb-3" style="height:14px;width:45%;"></div>
            <div class="dc-skeleton mb-2" style="height:28px;width:65%;"></div>
            <div class="dc-skeleton" style="height:12px;width:80%;"></div>
          </div>
        `).join('')}
      </div>
    `;
  }

  return `
    <div class="dc-card" aria-busy="true" aria-label="Loading data">
      ${Array.from({ length: rows }).map((_, i) => `
        <div class="dc-skeleton ${i < rows - 1 ? 'mb-3' : ''}" style="height:18px;width:${95 - (i % 3) * 12}%;"></div>
      `).join('')}
    </div>
  `;
}

export function EmptyState({
  icon = 'inbox',
  title = 'No records found',
  description = 'Try adjusting your search or filter criteria.',
  actionHtml = ''
} = {}) {
  return `
    <div class="dc-state-box" role="status">
      <div class="dc-state-icon">${renderIcon(icon, 24)}</div>
      <div>
        <h3 class="dc-card-title mb-1">${escapeHtml(title)}</h3>
        <p class="text-secondary-dc mb-0" style="max-width:380px;">${escapeHtml(description)}</p>
      </div>
      ${actionHtml ? `<div class="mt-2">${actionHtml}</div>` : ''}
    </div>
  `;
}

export function ErrorState({
  title = 'Unable to load data',
  description = 'A simulated service error occurred while loading this section.',
  retryId = null,
  retryLabel = 'Try Again'
} = {}) {
  return `
    <div class="dc-state-box" role="alert">
      <div class="dc-state-icon tone-error">${renderIcon('alert-triangle', 24)}</div>
      <div>
        <h3 class="dc-card-title mb-1">${escapeHtml(title)}</h3>
        <p class="text-secondary-dc mb-0" style="max-width:400px;">${escapeHtml(description)}</p>
      </div>
      ${retryId ? `
        <button type="button" class="btn btn-dc-secondary btn-sm mt-2" id="${escapeHtml(retryId)}">
          ${renderIcon('refresh-cw', 15)}
          <span>${escapeHtml(retryLabel)}</span>
        </button>
      ` : ''}
    </div>
  `;
}
