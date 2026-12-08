import { escapeHtml, renderIcon, refreshIcons } from '../utils/dom.js';

/**
 * Reusable Accessible Tabs Component
 */
export function renderTabs({ id, tabs = [], activeKey, onChange = null }) {
  const container = document.getElementById(id);
  if (!container) return;

  const currentKey = activeKey || tabs[0]?.key;

  container.innerHTML = `
    <div class="dc-tabs-nav" role="tablist">
      ${tabs.map((tab) => {
        const isActive = tab.key === currentKey;
        return `
          <button
            type="button"
            class="dc-tab-btn ${isActive ? 'is-active' : ''}"
            role="tab"
            aria-selected="${isActive ? 'true' : 'false'}"
            data-tab-key="${escapeHtml(tab.key)}"
          >
            ${tab.icon ? renderIcon(tab.icon, 16) : ''}
            <span>${escapeHtml(tab.label)}</span>
          </button>
        `;
      }).join('')}
    </div>
    <div class="dc-tab-panel" role="tabpanel">
      ${tabs.find((t) => t.key === currentKey)?.contentHtml || ''}
    </div>
  `;

  refreshIcons(container);

  container.querySelectorAll('[data-tab-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextKey = btn.dataset.tabKey;
      renderTabs({ id, tabs, activeKey: nextKey, onChange });
      if (typeof onChange === 'function') onChange(nextKey);
    });
  });
}
