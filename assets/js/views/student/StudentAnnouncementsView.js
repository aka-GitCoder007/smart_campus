import { ANNOUNCEMENT_CATEGORIES } from '../../config/constants.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate } from '../../utils/formatters.js';
import { studentService } from '../../services/studentService.js';
import { announcementService } from '../../services/announcementService.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { openModal } from '../../components/Modal.js';
import { EmptyState, SkeletonLoader } from '../../components/States.js';

export async function renderStudentAnnouncementsView({ user, onBadgesRefresh }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'table' });

  let selectedCategory = 'All';
  let searchQuery = '';
  let onlyUnread = false;

  // Strictly fetches Published notices targeted to Students, Everyone, or enrolled Classes
  const profRes = await studentService.getProfile(user.id);
  const studentId = profRes.ok ? profRes.data.id : null;
  const res = await announcementService.getAll({ status: 'Published', audience: 'Students', studentId });
  let announcements = res.ok ? res.data : [];

  function draw() {
    let filtered = announcements.filter((a) => {
      if (selectedCategory !== 'All' && a.category !== selectedCategory) return false;
      if (onlyUnread && a.readByUserIds?.includes(user.id)) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q) || a.authorName.toLowerCase().includes(q);
      }
      return true;
    });

    const pinned = filtered.filter((a) => a.isPinned);
    const regular = filtered.filter((a) => !a.isPinned);
    const unreadTotal = announcements.filter((a) => !a.readByUserIds?.includes(user.id)).length;

    const renderCard = (ann) => {
      const isUnread = !ann.readByUserIds?.includes(user.id);
      return `
        <article
          class="dc-card dc-announcement-card ${ann.isPinned ? 'is-pinned' : ''} ${isUnread ? 'is-unread' : ''}"
          tabindex="0"
          role="button"
          data-open-ann="${escapeHtml(ann.id)}"
          aria-label="Open announcement: ${escapeHtml(ann.title)}"
        >
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <div class="d-flex flex-wrap align-items-center gap-2">
              ${ann.isPinned ? `<span class="dc-badge dc-badge-indigo">${renderIcon('pin', 12)}<span>Pinned</span></span>` : ''}
              ${StatusBadge({ label: ann.category, tone: 'indigo', showDot: false })}
              ${StatusBadge({ label: ann.priority })}
            </div>
            <div class="d-flex align-items-center gap-2">
              ${isUnread
                ? `<span class="dc-badge dc-badge-warning">Unread</span>`
                : `<span class="text-caption">Read</span>`
              }
            </div>
          </div>
          <h2 class="dc-card-title mb-1">${escapeHtml(ann.title)}</h2>
          <p class="text-secondary-dc mb-3" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
            ${escapeHtml(ann.content)}
          </p>
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 text-caption border-top pt-2">
            <span>By ${escapeHtml(ann.authorName)} • ${escapeHtml(formatDate(ann.publishedAt))}</span>
            <span class="fw-semibold" style="color:var(--color-primary-text-accessible);">Read notice →</span>
          </div>
        </article>
      `;
    };

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Announcements</h1>
            <p class="text-secondary-dc mb-0">Official notices targeted to students and campus-wide audiences (${unreadTotal} unread).</p>
          </div>
        </div>

        <!-- Filters & Search -->
        <section class="dc-card">
          <div class="dc-tabs-nav mb-3" role="tablist" aria-label="Announcement categories">
            ${['All', ...ANNOUNCEMENT_CATEGORIES].map((cat) => `
              <button
                type="button"
                role="tab"
                aria-selected="${selectedCategory === cat ? 'true' : 'false'}"
                class="dc-tab-btn ${selectedCategory === cat ? 'is-active' : ''}"
                data-ann-cat="${escapeHtml(cat)}"
              >
                ${escapeHtml(cat)}
              </button>
            `).join('')}
          </div>

          <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div class="dc-search-box" style="max-width:400px;">
              <span class="dc-search-icon">${renderIcon('search', 16)}</span>
              <input
                type="search"
                id="ann-search-input"
                class="form-control"
                placeholder="Search notices by title, content, or author..."
                value="${escapeHtml(searchQuery)}"
                aria-label="Search announcements"
              />
            </div>
            <div class="form-check form-switch">
              <input class="form-check-input" type="checkbox" role="switch" id="ann-unread-toggle" ${onlyUnread ? 'checked' : ''} />
              <label class="form-check-label text-body-sm fw-medium" for="ann-unread-toggle">Unread only</label>
            </div>
          </div>
        </section>

        ${filtered.length === 0 ? `
          <div class="dc-card">
            ${EmptyState({
              icon: 'bell-off',
              title: "You're all caught up",
              description: onlyUnread ? 'No unread notices in this category.' : 'No announcements match your search or filter criteria.'
            })}
          </div>
        ` : `
          ${pinned.length > 0 ? `
            <section aria-label="Pinned announcements">
              <h2 class="text-section-title mb-3">Pinned Notices</h2>
              <div class="d-flex flex-column gap-3">${pinned.map(renderCard).join('')}</div>
            </section>
          ` : ''}

          ${regular.length > 0 ? `
            <section aria-label="Announcement feed">
              <h2 class="text-section-title mb-3">${pinned.length > 0 ? 'All Notices' : 'Notice Feed'}</h2>
              <div class="d-flex flex-column gap-3">${regular.map(renderCard).join('')}</div>
            </section>
          ` : ''}
        `}
      </div>
    `;

    refreshIcons(main);

    main.querySelectorAll('[data-ann-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCategory = btn.dataset.annCat;
        draw();
      });
    });

    const searchInput = main.querySelector('#ann-search-input');
    searchInput?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      searchQuery = e.target.value;
      draw();
      const nextInput = main.querySelector('#ann-search-input');
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    main.querySelector('#ann-unread-toggle')?.addEventListener('change', (e) => {
      onlyUnread = e.target.checked;
      draw();
    });

    const openNotice = async (id) => {
      const ann = announcements.find((a) => a.id === id);
      if (!ann) return;

      const wasUnread = !ann.readByUserIds?.includes(user.id);
      if (wasUnread) {
        await announcementService.markAsRead(ann.id, user.id);
        const refreshed = await announcementService.getAll({ status: 'Published', audience: 'Students' });
        if (refreshed.ok) announcements = refreshed.data;
        if (typeof onBadgesRefresh === 'function') onBadgesRefresh();
      }

      openModal({
        title: ann.title,
        size: 'lg',
        bodyHtml: `
          <div class="d-flex flex-wrap gap-2 mb-3">
            ${ann.isPinned ? `<span class="dc-badge dc-badge-indigo">${renderIcon('pin', 12)}<span>Pinned</span></span>` : ''}
            ${StatusBadge({ label: ann.category, tone: 'indigo', showDot: false })}
            ${StatusBadge({ label: ann.priority })}
          </div>
          <p class="text-body-sm mb-4" style="white-space:pre-line;">${escapeHtml(ann.content)}</p>
          <div class="border-top pt-3 text-caption text-secondary-dc">
            Published by <strong>${escapeHtml(ann.authorName)}</strong> on ${escapeHtml(formatDate(ann.publishedAt))} • Audience: ${escapeHtml(ann.audience)}
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Done</button>`,
        onClose: () => {
          if (wasUnread) draw();
        }
      });
    };

    main.querySelectorAll('[data-open-ann]').forEach((card) => {
      card.addEventListener('click', () => openNotice(card.dataset.openAnn));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openNotice(card.dataset.openAnn);
        }
      });
    });
  }

  draw();
}
