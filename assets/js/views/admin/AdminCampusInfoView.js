import { ROUTES } from '../../config/navigation.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { validators, validateFields } from '../../utils/validators.js';
import { campusService } from '../../services/campusService.js';
import { renderTabs } from '../../components/Tabs.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, SelectField, TextareaField, applyFormErrors } from '../../components/FormControls.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderAdminCampusInfoView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  let campusData = {};
  let activeTab = 'resources';

  async function loadAll() {
    const res = await campusService.getAllAdmin();
    campusData = res.ok ? res.data : {};
    draw();
  }

  function openResourceModal(kind = 'facility', existing = null) {
    const isEdit = Boolean(existing);
    const titleVal = existing ? (existing.name || existing.title || '') : '';
    const descVal = existing ? (existing.description || existing.portalNote || '') : '';
    const locVal = existing ? (existing.location || existing.capacity || '') : '';
    const statusVal = kind === 'facility'
      ? (existing?.publishStatus || 'Published')
      : (existing?.status || 'Published');

    openModal({
      title: isEdit ? `Edit Campus Resource` : 'Add Campus Resource',
      bodyHtml: `
        <form id="adm-res-form" novalidate>
          ${SelectField({
            id: 'res-kind',
            name: 'kind',
            label: 'Category',
            value: kind,
            disabled: isEdit,
            options: [
              { value: 'facility', label: 'Campus Facilities' },
              { value: 'contact', label: 'Important Contacts' },
              { value: 'service', label: 'Student Services' },
              { value: 'library', label: 'Library Information' }
            ]
          })}
          ${FormField({ id: 'res-title', name: 'title', label: 'Title', value: titleVal, required: true })}
          ${FormField({ id: 'res-loc', name: 'location', label: 'Location / Capacity', value: locVal, required: true })}
          <div class="row g-3">
            <div class="col-sm-6">${FormField({ id: 'res-hours', name: 'hours', label: 'Hours (if applicable)', value: existing?.hours || '' })}</div>
            <div class="col-sm-6">${FormField({ id: 'res-phone', name: 'phone', label: 'Contact Phone / Email', value: existing?.phone || existing?.email || '' })}</div>
          </div>
          ${TextareaField({ id: 'res-desc', name: 'description', label: 'Description', value: descVal, rows: 3, required: true })}
          ${SelectField({
            id: 'res-status',
            name: 'status',
            label: 'Publication Status',
            value: statusVal,
            options: ['Published', 'Archived']
          })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-ghost me-auto" id="res-preview-btn">Preview</button>
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-res-form" class="btn btn-dc-primary">${isEdit ? 'Save Changes' : 'Save Resource'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-res-form');

        modalEl.querySelector('#res-preview-btn')?.addEventListener('click', () => {
          const values = Object.fromEntries(new FormData(form).entries());
          openModal({
            title: `Preview: ${values.title || 'Resource'}`,
            size: 'sm',
            bodyHtml: `
              <p class="text-body-sm">${escapeHtml(values.description || '')}</p>
              <div class="text-caption">Location: ${escapeHtml(values.location || '—')} • Status: ${escapeHtml(values.status || 'Published')}</div>
            `,
            footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close</button>`
          });
        });

        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const selectedKind = isEdit ? kind : values.kind;
          const validation = validateFields(values, {
            title: [validators.required('Title')],
            location: [validators.required('Location')],
            description: [validators.required('Description')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = await campusService.saveResource(selectedKind, {
            id: existing?.id,
            title: values.title,
            location: values.location,
            hours: values.hours,
            phone: values.phone,
            email: values.phone.includes('@') ? values.phone : existing?.email || '',
            description: values.description,
            status: values.status
          });
          if (!res.ok) return toast.error('Save Failed', res.error);
          close();
          toast.success('Resource Saved', 'Student Campus Information directory updated.');
          await loadAll();
        });
      }
    });
  }

  function openEventModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Calendar Event' : 'Add Academic Calendar Event',
      bodyHtml: `
        <form id="adm-ev-form" novalidate>
          ${FormField({ id: 'ev-title', name: 'title', label: 'Event Title', value: existing?.title || '', required: true })}
          <div class="row g-3">
            <div class="col-sm-6">${SelectField({ id: 'ev-cat', name: 'category', label: 'Event Category', value: existing?.category || 'Academic', options: ['Academic', 'Examination', 'Holiday', 'Campus Events'] })}</div>
            <div class="col-sm-6">${SelectField({ id: 'ev-aud', name: 'targetAudience', label: 'Target Audience', value: existing?.targetAudience || 'Everyone', options: ['Everyone', 'Students', 'Faculty'] })}</div>
          </div>
          <div class="row g-3">
            <div class="col-sm-6">${FormField({ id: 'ev-start', name: 'date', type: 'date', label: 'Start Date', value: existing?.date || '', required: true })}</div>
            <div class="col-sm-6">${FormField({ id: 'ev-end', name: 'endDate', type: 'date', label: 'End Date', value: existing?.endDate || existing?.date || '' })}</div>
          </div>
          ${TextareaField({ id: 'ev-desc', name: 'description', label: 'Description', value: existing?.description || '', rows: 3 })}
          ${SelectField({ id: 'ev-st', name: 'status', label: 'Status', value: existing?.status || 'Published', options: ['Published', 'Archived'] })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-ev-form" class="btn btn-dc-primary">${isEdit ? 'Save Event' : 'Save Event'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-ev-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            title: [validators.required('Event Title')],
            date: [validators.required('Start Date')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = await campusService.saveEvent(isEdit ? { id: existing.id, ...values } : values);
          if (!res.ok) return toast.error('Validation Error', res.error);
          close();
          toast.success('Calendar Updated', 'Academic calendar synced across portals.');
          await loadAll();
        });
      }
    });
  }

  function draw() {
    const items = [
      ...(campusData.importantContacts || []).map((c) => ({ kind: 'contact', raw: c, id: c.id, category: 'Important Contacts', title: c.title, meta: `${c.location} • ${c.phone}`, status: c.status || 'Published' })),
      ...(campusData.libraryInfo ? [{ kind: 'library', raw: campusData.libraryInfo, id: 'LIB', category: 'Library Information', title: campusData.libraryInfo.name, meta: campusData.libraryInfo.hours, status: campusData.libraryInfo.status || 'Published' }] : []),
      ...(campusData.facilities || []).map((f) => ({ kind: 'facility', raw: f, id: f.id, category: 'Campus Facilities', title: f.name, meta: f.location, status: f.publishStatus || 'Published' })),
      ...(campusData.studentServices || []).map((s) => ({ kind: 'service', raw: s, id: s.id, category: 'Student Services', title: s.title, meta: `${s.location} • ${s.hours}`, status: s.status || 'Published' }))
    ];

    const events = campusData.academicCalendar || [];

    const resourcesHtml = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <span class="text-caption">Manage Contacts, Library, Facilities, and Student Services. Manage Departments in <a href="#/${ROUTES.ADMIN_DEPARTMENTS}">Departments</a>.</span>
        <button type="button" class="btn btn-sm btn-dc-primary" id="adm-add-res-btn">${renderIcon('plus', 14)}<span>Add Resource</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Title</th><th>Category</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${items.map((it) => `
              <tr>
                <td class="fw-semibold">${escapeHtml(it.title)}</td>
                <td>${StatusBadge({ label: it.category, tone: 'indigo', showDot: false })}</td>
                <td class="text-caption">${escapeHtml(it.meta)}</td>
                <td>${StatusBadge({ label: it.status })}</td>
                <td>
                  <div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-dc-secondary" data-edit-res="${escapeHtml(it.id)}" data-res-kind="${escapeHtml(it.kind)}">Edit</button>
                    <button type="button" class="btn btn-sm btn-dc-ghost" data-tog-res="${escapeHtml(it.id)}" data-res-kind="${escapeHtml(it.kind)}" data-next-st="${it.status === 'Published' ? 'Archived' : 'Published'}">
                      ${it.status === 'Published' ? 'Archive' : 'Publish'}
                    </button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const calendarHtml = `
      <div class="d-flex justify-content-end mb-3">
        <button type="button" class="btn btn-sm btn-dc-primary" id="adm-add-ev-btn">${renderIcon('plus', 14)}<span>Add Calendar Event</span></button>
      </div>
      ${events.length === 0 ? EmptyState({ icon: 'calendar', title: 'No calendar events', description: 'Add institutional calendar events.' }) : `
        <div class="dc-table-wrap">
          <table class="dc-table">
            <thead><tr><th>Event Title</th><th>Category</th><th>Dates</th><th>Audience</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${events.map((ev) => `
                <tr>
                  <td class="fw-semibold">${escapeHtml(ev.title)}</td>
                  <td>${StatusBadge({ label: ev.category, tone: 'indigo', showDot: false })}</td>
                  <td class="text-nowrap">${escapeHtml(ev.date)}${ev.endDate && ev.endDate !== ev.date ? ` → ${escapeHtml(ev.endDate)}` : ''}</td>
                  <td>${escapeHtml(ev.targetAudience || 'Everyone')}</td>
                  <td>${StatusBadge({ label: ev.status || 'Published' })}</td>
                  <td>
                    <div class="d-flex gap-1">
                      <button type="button" class="btn btn-sm btn-dc-secondary" data-edit-ev="${escapeHtml(ev.id)}">Edit</button>
                      <button type="button" class="btn btn-sm btn-dc-ghost" data-tog-res="${escapeHtml(ev.id)}" data-res-kind="event" data-next-st="${(ev.status || 'Published') === 'Published' ? 'Archived' : 'Published'}">
                        ${(ev.status || 'Published') === 'Published' ? 'Archive' : 'Publish'}
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    `;

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div>
          <h1 class="text-page-title mb-1">Campus Information Management</h1>
          <p class="text-secondary-dc mb-0">Maintain directory resources and academic calendar milestones displayed in Student Campus Info.</p>
        </div>
        <div class="dc-card">
          <div id="adm-campus-tabs-mount"></div>
        </div>
      </div>
    `;

    const wireEvents = () => {
      refreshIcons(main);
      main.querySelector('#adm-add-res-btn')?.addEventListener('click', () => openResourceModal('facility', null));
      main.querySelector('#adm-add-ev-btn')?.addEventListener('click', () => openEventModal(null));

      main.querySelectorAll('[data-edit-res]').forEach((b) => {
        b.addEventListener('click', () => {
          const found = items.find((x) => x.id === b.dataset.editRes && x.kind === b.dataset.resKind);
          if (found) openResourceModal(found.kind, found.raw);
        });
      });

      main.querySelectorAll('[data-edit-ev]').forEach((b) => {
        b.addEventListener('click', () => {
          const ev = events.find((e) => e.id === b.dataset.editEv);
          if (ev) openEventModal(ev);
        });
      });

      main.querySelectorAll('[data-tog-res]').forEach((b) => {
        b.addEventListener('click', () => {
          const next = b.dataset.nextSt;
          openConfirmDialog({
            title: `${next === 'Archived' ? 'Archive' : 'Publish'} Item?`,
            message: next === 'Archived'
              ? 'Archived resources are hidden from Student Campus Information.'
              : 'Published resources appear immediately in Student Campus Information.',
            confirmLabel: next === 'Archived' ? 'Archive' : 'Publish',
            tone: next === 'Archived' ? 'danger' : 'primary',
            onConfirm: async () => {
              await campusService.setResourceStatus(b.dataset.resKind, b.dataset.togRes, next);
              toast.success('Updated', `Status set to ${next}.`);
              await loadAll();
            }
          });
        });
      });
    };

    renderTabs({
      id: 'adm-campus-tabs-mount',
      activeKey: activeTab,
      tabs: [
        { key: 'resources', label: `Campus Resources (${items.length})`, icon: 'building-2', contentHtml: resourcesHtml },
        { key: 'calendar', label: `Academic Calendar (${events.length})`, icon: 'calendar', contentHtml: calendarHtml }
      ],
      onChange: (next) => {
        activeTab = next;
        wireEvents();
      }
    });
    wireEvents();
  }

  await loadAll();
}
