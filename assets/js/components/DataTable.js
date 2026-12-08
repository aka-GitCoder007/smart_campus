import { escapeHtml, renderIcon, refreshIcons } from '../utils/dom.js';
import { EmptyState, ErrorState, SkeletonLoader } from './States.js';

/**
 * Reusable DataTable Component
 * Supports search, custom filters, sorting, pagination, and loading/empty/error states.
 */
export function createDataTable(mountId, config) {
  const state = {
    search: '',
    filters: {},
    sortKey: config.defaultSortKey || null,
    sortDir: config.defaultSortDir || 'asc',
    page: 1,
    pageSize: config.pageSize || 5,
    status: config.status || 'ready', // 'loading' | 'ready' | 'error'
    rows: config.rows || []
  };

  function getFilteredRows() {
    let list = [...state.rows];

    if (state.search) {
      const q = state.search.toLowerCase();
      list = list.filter((row) =>
        config.columns.some((col) => {
          const val = col.searchValue ? col.searchValue(row) : row[col.key];
          return String(val ?? '').toLowerCase().includes(q);
        })
      );
    }

    for (const filter of config.filters || []) {
      const activeVal = state.filters[filter.key];
      if (activeVal && activeVal !== 'ALL') {
        list = list.filter((row) => {
          if (typeof filter.predicate === 'function') {
            return filter.predicate(row, activeVal);
          }
          return String(row[filter.key]) === String(activeVal);
        });
      }
    }

    if (state.sortKey) {
      const dir = state.sortDir === 'desc' ? -1 : 1;
      list.sort((a, b) => {
        const av = a[state.sortKey] ?? '';
        const bv = b[state.sortKey] ?? '';
        return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
      });
    }

    return list;
  }

  function render() {
    const mount = document.getElementById(mountId);
    if (!mount) return;

    const filtered = getFilteredRows();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;

    const startIdx = (state.page - 1) * state.pageSize;
    const pagedRows = filtered.slice(startIdx, startIdx + state.pageSize);

    const toolbarHtml = (config.searchable || (config.filters && config.filters.length) || config.toolbarActionHtml) ? `
      <div class="dc-toolbar">
        <div class="dc-toolbar-group">
          ${config.searchable ? `
            <div class="dc-search-box">
              <span class="dc-search-icon">${renderIcon('search', 16)}</span>
              <input
                type="search"
                class="form-control"
                placeholder="${escapeHtml(config.searchPlaceholder || 'Search records...')}"
                value="${escapeHtml(state.search)}"
                data-dt-search
                aria-label="${escapeHtml(config.searchPlaceholder || 'Search table')}"
              />
            </div>
          ` : ''}
          ${(config.filters || []).map((f) => `
            <select class="form-select" style="width:auto;min-width:150px;" data-dt-filter="${escapeHtml(f.key)}" aria-label="${escapeHtml(f.label)}">
              <option value="ALL">${escapeHtml(f.allLabel || `All ${f.label}`)}</option>
              ${f.options.map((opt) => {
                const v = typeof opt === 'object' ? opt.value : opt;
                const l = typeof opt === 'object' ? opt.label : opt;
                return `<option value="${escapeHtml(v)}" ${String(state.filters[f.key]) === String(v) ? 'selected' : ''}>${escapeHtml(l)}</option>`;
              }).join('')}
            </select>
          `).join('')}
        </div>
        ${config.toolbarActionHtml ? `<div>${config.toolbarActionHtml}</div>` : ''}
      </div>
    ` : '';

    let bodyContent = '';
    if (state.status === 'loading') {
      bodyContent = SkeletonLoader({ rows: 4, type: 'table' });
    } else if (state.status === 'error') {
      bodyContent = ErrorState({
        title: config.errorTitle || 'Failed to load table records',
        description: config.errorDescription || 'Please retry loading this dataset.',
        retryId: `${mountId}-retry`
      });
    } else if (pagedRows.length === 0) {
      bodyContent = EmptyState({
        icon: config.emptyIcon || 'search-x',
        title: config.emptyTitle || 'No matching records',
        description: config.emptyDescription || 'Try clearing or modifying your search and filter selections.'
      });
    } else {
      bodyContent = `
        <div class="dc-table-wrap">
          <table class="dc-table">
            <thead>
              <tr>
                ${config.columns.map((col) => `
                  <th scope="col">
                    ${col.sortable ? `
                      <button type="button" class="dc-table-sort-btn" data-dt-sort="${escapeHtml(col.key)}">
                        <span>${escapeHtml(col.label)}</span>
                        ${renderIcon(state.sortKey === col.key ? (state.sortDir === 'asc' ? 'arrow-up' : 'arrow-down') : 'arrow-up-down', 13)}
                      </button>
                    ` : escapeHtml(col.label)}
                  </th>
                `).join('')}
              </tr>
            </thead>
            <tbody>
              ${pagedRows.map((row) => `
                <tr>
                  ${config.columns.map((col) => `
                    <td>${col.render ? col.render(row) : escapeHtml(row[col.key] ?? '—')}</td>
                  `).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="dc-pagination">
          <span class="text-caption">
            Showing <strong>${startIdx + 1}</strong>–<strong>${Math.min(startIdx + state.pageSize, total)}</strong> of <strong>${total}</strong>
          </span>
          <div class="dc-pagination-controls" role="navigation" aria-label="Table pagination">
            <button type="button" class="dc-page-btn" data-dt-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''} aria-label="Previous page">
              ${renderIcon('chevron-left', 14)}
            </button>
            ${Array.from({ length: totalPages }).map((_, idx) => {
              const p = idx + 1;
              return `<button type="button" class="dc-page-btn ${p === state.page ? 'is-active' : ''}" data-dt-page="${p}">${p}</button>`;
            }).join('')}
            <button type="button" class="dc-page-btn" data-dt-page="${state.page + 1}" ${state.page >= totalPages ? 'disabled' : ''} aria-label="Next page">
              ${renderIcon('chevron-right', 14)}
            </button>
          </div>
        </div>
      `;
    }

    mount.innerHTML = `${toolbarHtml}${bodyContent}`;
    refreshIcons(mount);

    const searchInput = mount.querySelector('[data-dt-search]');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const caret = e.target.selectionStart;
        state.search = e.target.value;
        state.page = 1;
        render();
        const nextInput = mount.querySelector('[data-dt-search]');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(caret, caret);
        }
      });
    }

    mount.querySelectorAll('[data-dt-filter]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        state.filters[sel.dataset.dtFilter] = e.target.value;
        state.page = 1;
        render();
      });
    });

    mount.querySelectorAll('[data-dt-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.dtSort;
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortKey = key;
          state.sortDir = 'asc';
        }
        render();
      });
    });

    mount.querySelectorAll('[data-dt-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.dataset.dtPage);
        if (nextPage >= 1 && nextPage <= totalPages) {
          state.page = nextPage;
          render();
        }
      });
    });

    mount.querySelector(`#${CSS.escape(mountId + '-retry')}`)?.addEventListener('click', () => {
      state.status = 'ready';
      render();
      if (typeof config.onRetry === 'function') config.onRetry();
    });

    if (typeof config.onAfterRender === 'function') {
      config.onAfterRender(mount, pagedRows);
    }
  }

  render();

  return {
    setRows(nextRows) {
      state.rows = nextRows;
      state.status = 'ready';
      state.page = 1;
      render();
    },
    setStatus(nextStatus) {
      state.status = nextStatus;
      render();
    },
    refresh: render
  };
}
