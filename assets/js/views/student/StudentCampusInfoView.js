import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { campusService } from '../../services/campusService.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { CalendarEventList } from '../../components/Timeline.js';
import { openModal } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';

const CAMPUS_CATEGORIES = [
  'All',
  'Departments',
  'Important Contacts',
  'Academic Calendar',
  'Library',
  'Facilities',
  'Student Services'
];

export async function renderStudentCampusInfoView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const [infoRes, eventsRes] = await Promise.all([
    campusService.getResources(),
    campusService.getEvents()
  ]);

  if (!infoRes.ok) {
    main.innerHTML = EmptyState({ icon: 'building-2', title: 'Campus directory unavailable', description: infoRes.error });
    refreshIcons(main);
    return;
  }

  const info = infoRes.data;
  const events = eventsRes.ok ? eventsRes.data : [];

  // Normalize all 6 directory sections into searchable cards
  const resourceCards = [
    ...(info.departments || []).map((d) => ({
      id: d.id,
      section: 'Departments',
      icon: 'network',
      title: `${d.name} (${d.code})`,
      summary: `Head: ${d.headName} • ${d.building}`,
      details: [
        ['Department Code', d.code],
        ['Head of Department', d.headName],
        ['Location', d.building],
        ['Email', d.email],
        ['Phone', d.phone]
      ]
    })),
    ...(info.importantContacts || []).map((c) => ({
      id: c.id,
      section: 'Important Contacts',
      icon: 'phone-call',
      title: c.title,
      summary: `${c.hours} • ${c.location}`,
      details: [
        ['Office', c.title],
        ['Location', c.location],
        ['Operating Hours', c.hours],
        ['Email', c.email],
        ['Phone', c.phone]
      ]
    })),
    ...(info.libraryInfo ? [{
      id: 'LIB-CENTRAL',
      section: 'Library',
      icon: 'library',
      title: info.libraryInfo.name,
      summary: info.libraryInfo.hours,
      details: [
        ['Library Name', info.libraryInfo.name],
        ['Hours', info.libraryInfo.hours],
        ['Capacity', info.libraryInfo.capacity],
        ['Access Note', info.libraryInfo.portalNote]
      ]
    }] : []),
    ...(info.facilities || []).map((f) => ({
      id: f.id,
      section: 'Facilities',
      icon: 'building-2',
      title: f.name,
      summary: `${f.location} • ${f.description}`,
      status: f.status,
      details: [
        ['Facility', f.name],
        ['Location', f.location],
        ['Availability', f.status],
        ['Overview', f.description]
      ]
    })),
    ...(info.studentServices || []).map((s) => ({
      id: s.id,
      section: 'Student Services',
      icon: 'heart-handshake',
      title: s.title,
      summary: `${s.location} • ${s.description}`,
      details: [
        ['Service', s.title],
        ['Location', s.location],
        ['Hours', s.hours],
        ['Overview', s.description]
      ]
    }))
  ];

  let activeCategory = 'All';
  let searchQuery = '';

  function draw() {
    const q = searchQuery.toLowerCase();
    const filteredCards = resourceCards.filter((item) => {
      if (activeCategory !== 'All' && activeCategory !== 'Academic Calendar' && item.section !== activeCategory) {
        return false;
      }
      if (activeCategory === 'Academic Calendar') return false;
      if (q) {
        return item.title.toLowerCase().includes(q) || item.summary.toLowerCase().includes(q) || item.section.toLowerCase().includes(q);
      }
      return true;
    });

    const filteredEvents = events.filter((ev) => {
      if (activeCategory !== 'All' && activeCategory !== 'Academic Calendar') return false;
      if (q) return ev.title.toLowerCase().includes(q) || ev.category.toLowerCase().includes(q);
      return true;
    });

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Campus Information</h1>
            <p class="text-secondary-dc mb-0">Fictional institutional directory for departments, contacts, calendar, library, facilities, and student services.</p>
          </div>
          ${StatusBadge({ label: 'Information Directory', tone: 'indigo', showDot: false })}
        </div>

        <!-- Search & Category Filter -->
        <section class="dc-card">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
            <div class="dc-search-box" style="max-width:420px;">
              <span class="dc-search-icon">${renderIcon('search', 16)}</span>
              <input
                type="search"
                id="campus-search-input"
                class="form-control"
                placeholder="Search departments, contacts, facilities, services..."
                value="${escapeHtml(searchQuery)}"
                aria-label="Search campus information"
              />
            </div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            ${CAMPUS_CATEGORIES.map((cat) => `
              <button
                type="button"
                class="btn btn-sm ${activeCategory === cat ? 'btn-dc-primary' : 'btn-dc-secondary'}"
                data-campus-cat="${escapeHtml(cat)}"
              >
                ${escapeHtml(cat)}
              </button>
            `).join('')}
          </div>
        </section>

        <!-- Resource Cards Grid -->
        ${filteredCards.length > 0 ? `
          <section class="dc-bento-grid" aria-label="Campus resource cards">
            ${filteredCards.map((item) => `
              <article class="dc-card dc-span-4 dc-card-interactive d-flex flex-column justify-content-between">
                <div>
                  <div class="d-flex align-items-center justify-content-between gap-2 mb-3">
                    <span class="dc-stat-icon tone-indigo">${renderIcon(item.icon, 19)}</span>
                    ${item.status ? StatusBadge({ label: item.status }) : StatusBadge({ label: item.section, tone: 'neutral', showDot: false })}
                  </div>
                  <h2 class="dc-card-title mb-1">${escapeHtml(item.title)}</h2>
                  <p class="text-secondary-dc mb-3">${escapeHtml(item.summary)}</p>
                </div>
                <div class="pt-2 border-top d-flex justify-content-end">
                  <button type="button" class="btn btn-sm btn-dc-secondary" data-campus-detail="${escapeHtml(item.id)}">
                    ${renderIcon('info', 14)}
                    <span>View Details</span>
                  </button>
                </div>
              </article>
            `).join('')}
          </section>
        ` : ''}

        <!-- Academic Calendar Section -->
        ${(activeCategory === 'All' || activeCategory === 'Academic Calendar') ? `
          <section class="dc-card" aria-label="Academic calendar">
            <div class="dc-card-header">
              <div>
                <h2 class="dc-card-title">Academic Calendar</h2>
                <p class="dc-card-subtitle">Upcoming fictional institutional dates</p>
              </div>
              ${StatusBadge({ label: `${filteredEvents.length} Events`, tone: 'indigo', showDot: false })}
            </div>
            ${filteredEvents.length === 0
              ? EmptyState({ icon: 'calendar', title: 'No matching calendar events', description: 'Try clearing your search query.' })
              : CalendarEventList({ events: filteredEvents })
            }
          </section>
        ` : ''}

        ${filteredCards.length === 0 && filteredEvents.length === 0 ? `
          <div class="dc-card">
            ${EmptyState({ icon: 'search-x', title: 'No matching campus resources', description: 'Try a different keyword or select All categories.' })}
          </div>
        ` : ''}
      </div>
    `;

    refreshIcons(main);

    const searchInput = main.querySelector('#campus-search-input');
    searchInput?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      searchQuery = e.target.value;
      draw();
      const next = main.querySelector('#campus-search-input');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });

    main.querySelectorAll('[data-campus-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCategory = btn.dataset.campusCat;
        draw();
      });
    });

    main.querySelectorAll('[data-campus-detail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = resourceCards.find((r) => r.id === btn.dataset.campusDetail);
        if (!item) return;
        openModal({
          title: item.title,
          bodyHtml: `
            <div class="mb-3">${StatusBadge({ label: item.section, tone: 'indigo', showDot: false })}</div>
            <dl class="row mb-0">
              ${item.details.map(([label, val]) => `
                <dt class="col-sm-4 text-caption fw-semibold py-2 border-bottom">${escapeHtml(label)}</dt>
                <dd class="col-sm-8 text-body-sm py-2 border-bottom mb-0">${escapeHtml(val)}</dd>
              `).join('')}
            </dl>
          `,
          footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close</button>`
        });
      });
    });
  }

  draw();
}
