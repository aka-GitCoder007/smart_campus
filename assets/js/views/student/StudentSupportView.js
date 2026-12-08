import { SUPPORT_CATEGORIES, TICKET_STATUS } from '../../config/constants.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate, formatDateTime } from '../../utils/formatters.js';
import { validators, validateFields } from '../../utils/validators.js';
import { studentService } from '../../services/studentService.js';
import { ticketService } from '../../services/ticketService.js';
import { StatCard, BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, SelectField, TextareaField, applyFormErrors } from '../../components/FormControls.js';
import { Timeline } from '../../components/Timeline.js';
import { createDataTable } from '../../components/DataTable.js';
import { openModal } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

const SUBJECT_MAX = 120;
const DESC_MAX = 1000;

export async function renderStudentSupportView({ user, onBadgesRefresh }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'cards' });

  const profileRes = await studentService.getProfile(user.id);
  if (!profileRes.ok) {
    main.innerHTML = EmptyState({ icon: 'life-buoy', title: 'Support portal unavailable', description: profileRes.error });
    refreshIcons(main);
    return;
  }

  const student = profileRes.data;
  let tickets = [];

  async function loadTickets() {
    const res = await ticketService.getAll({ studentId: student.id });
    tickets = res.ok ? res.data : [];
    draw();
  }

  function openCreateTicketModal() {
    let isSubmitting = false;

    openModal({
      title: 'Create Support Request',
      bodyHtml: `
        <form id="create-ticket-form" novalidate>
          ${SelectField({
            id: 'tkt-category',
            name: 'category',
            label: 'Request Category',
            required: true,
            options: [
              { value: '', label: 'Select a category...' },
              ...SUPPORT_CATEGORIES.map((c) => ({ value: c, label: c }))
            ]
          })}
          ${FormField({
            id: 'tkt-subject',
            name: 'subject',
            label: `Subject (max ${SUBJECT_MAX} chars)`,
            placeholder: 'Brief summary of your request',
            required: true
          })}
          ${TextareaField({
            id: 'tkt-description',
            name: 'description',
            label: `Description (max ${DESC_MAX} chars)`,
            rows: 4,
            placeholder: 'Provide full details so administration can assist you...',
            required: true
          })}
          <div class="d-flex justify-content-between text-caption mb-2">
            <span>Initial status will be set to <strong>Open</strong>.</span>
            <span id="tkt-char-count">0 / ${DESC_MAX}</span>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="create-ticket-form" class="btn btn-dc-primary" id="tkt-submit-btn">
          ${renderIcon('send', 15)}
          <span>Submit Request</span>
        </button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#create-ticket-form');
        const descInput = modalEl.querySelector('#tkt-description');
        const countEl = modalEl.querySelector('#tkt-char-count');
        const submitBtn = modalEl.querySelector('#tkt-submit-btn');

        descInput?.addEventListener('input', () => {
          if (countEl) countEl.textContent = `${descInput.value.length} / ${DESC_MAX}`;
        });

        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (isSubmitting) return;

          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            category: [validators.required('Category')],
            subject: [
              validators.required('Subject'),
              validators.minLength(5, 'Subject'),
              (v) => (String(v).length <= SUBJECT_MAX ? null : `Subject cannot exceed ${SUBJECT_MAX} characters.`)
            ],
            description: [
              validators.required('Description'),
              validators.minLength(10, 'Description'),
              (v) => (String(v).length <= DESC_MAX ? null : `Description cannot exceed ${DESC_MAX} characters.`)
            ]
          });

          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          isSubmitting = true;
          submitBtn.disabled = true;
          submitBtn.innerHTML = `<span class="dc-inline-spinner" aria-hidden="true"></span><span>Submitting...</span>`;

          const res = await ticketService.create({
            studentId: student.id,
            userId: user.id,
            category: values.category,
            subject: values.subject,
            description: values.description
          });

          if (!res.ok) {
            isSubmitting = false;
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit Request';
            toast.error('Submission Failed', res.error || 'Unable to create ticket.');
            return;
          }

          close();
          toast.success('Support Request Created', `Ticket ${res.data.id} has been logged.`);
          if (typeof onBadgesRefresh === 'function') onBadgesRefresh();
          await loadTickets();
        });
      }
    });
  }

  async function openTicketDetailModal(ticketId) {
    const res = await ticketService.getDetails(ticketId, student.id);
    if (!res.ok) {
      toast.error('Unavailable', res.error || 'Could not load ticket details.');
      return;
    }
    const t = res.data;

    const steps = [TICKET_STATUS.OPEN, TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.RESOLVED, TICKET_STATUS.CLOSED];
    const currentStepIdx = steps.indexOf(t.status);
    const timelineItems = steps.slice(0, Math.max(1, currentStepIdx + 1)).map((st, idx) => ({
      title: st,
      time: idx === 0 ? formatDateTime(t.createdAt) : idx === currentStepIdx ? formatDateTime(t.updatedAt) : 'Updated',
      tone: st === TICKET_STATUS.RESOLVED ? 'success' : st === TICKET_STATUS.IN_PROGRESS ? 'warning' : 'indigo'
    }));

    openModal({
      title: `${t.id} — ${t.subject}`,
      size: 'lg',
      bodyHtml: `
        <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
          ${StatusBadge({ label: t.status })}
          ${StatusBadge({ label: t.category, tone: 'indigo', showDot: false })}
          <span class="text-caption ms-auto">Created ${escapeHtml(formatDateTime(t.createdAt))}</span>
        </div>

        <div class="p-3 rounded-3 border mb-4" style="border-color:var(--color-border);background:var(--color-main-bg);">
          <div class="text-caption fw-semibold mb-1">Original Student Request</div>
          <p class="text-body-sm mb-0" style="white-space:pre-line;">${escapeHtml(t.description)}</p>
        </div>

        <div class="row g-4">
          <div class="col-md-7">
            <h3 class="dc-card-title mb-2">Administrative Replies</h3>
            ${t.replies.length === 0
              ? `<p class="text-caption mb-0">No administrative replies posted yet. Replies from the Administration team will appear here.</p>`
              : `<div class="d-flex flex-column gap-2">
                  ${t.replies.map((r) => `
                    <div class="dc-reply-item is-admin">
                      <div class="d-flex justify-content-between gap-2 mb-1">
                        <strong class="text-body-sm">${escapeHtml(r.authorName)}</strong>
                        <span class="text-caption">${escapeHtml(formatDateTime(r.createdAt))}</span>
                      </div>
                      <p class="text-body-sm mb-0">${escapeHtml(r.message)}</p>
                    </div>
                  `).join('')}
                </div>`
            }
          </div>
          <div class="col-md-5">
            <h3 class="dc-card-title mb-2">Status Timeline</h3>
            ${Timeline({ items: timelineItems })}
          </div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close</button>`
    });
  }

  function draw() {
    const openCount = tickets.filter((t) => t.status === TICKET_STATUS.OPEN).length;
    const progressCount = tickets.filter((t) => t.status === TICKET_STATUS.IN_PROGRESS).length;
    const resolvedCount = tickets.filter((t) => t.status === TICKET_STATUS.RESOLVED || t.status === TICKET_STATUS.CLOSED).length;

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Student Support</h1>
            <p class="text-secondary-dc mb-0">Submit and track support requests scoped to your student account.</p>
          </div>
          <button type="button" class="btn btn-dc-primary" id="support-create-btn">
            ${renderIcon('plus', 16)}
            <span>Create New Request</span>
          </button>
        </div>

        <!-- 10.1 Support Overview -->
        <section class="dc-bento-grid" aria-label="Support request summary">
          <div class="dc-span-3">${StatCard({ label: 'Total Requests', value: tickets.length, icon: 'inbox', tone: 'indigo', animateCount: false })}</div>
          <div class="dc-span-3">${StatCard({ label: 'Open Requests', value: openCount, icon: 'circle-dot', tone: 'warning', animateCount: false })}</div>
          <div class="dc-span-3">${StatCard({ label: 'In Progress', value: progressCount, icon: 'clock', tone: 'indigo', animateCount: false })}</div>
          <div class="dc-span-3">${StatCard({ label: 'Resolved / Closed', value: resolvedCount, icon: 'check-circle-2', tone: 'success', animateCount: false })}</div>
        </section>

        <!-- 10.3 My Requests -->
        ${BentoCard({
          title: 'My Support Requests',
          subtitle: 'Click View Details to inspect administrative replies and status timeline',
          spanClass: 'dc-span-12',
          bodyHtml: `<div id="support-table-mount"></div>`
        })}
      </div>
    `;

    refreshIcons(main);
    main.querySelector('#support-create-btn')?.addEventListener('click', openCreateTicketModal);

    createDataTable('support-table-mount', {
      rows: tickets,
      searchable: true,
      searchPlaceholder: 'Search tickets by ID, subject, or category...',
      pageSize: 6,
      emptyIcon: 'life-buoy',
      emptyTitle: "You haven't submitted any requests yet.",
      emptyDescription: 'Click "Create New Request" whenever you need academic, technical, or campus assistance.',
      filters: [
        {
          key: 'status',
          label: 'Status',
          options: [TICKET_STATUS.OPEN, TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.RESOLVED, TICKET_STATUS.CLOSED]
        }
      ],
      columns: [
        { key: 'id', label: 'Ticket ID', sortable: true, render: (t) => `<strong>${escapeHtml(t.id)}</strong>` },
        { key: 'subject', label: 'Subject', sortable: true },
        { key: 'category', label: 'Category', sortable: true },
        { key: 'createdAt', label: 'Created', sortable: true, render: (t) => escapeHtml(formatDate(t.createdAt)) },
        { key: 'updatedAt', label: 'Last Updated', sortable: true, render: (t) => escapeHtml(formatDate(t.updatedAt)) },
        { key: 'status', label: 'Status', sortable: true, render: (t) => StatusBadge({ label: t.status }) },
        {
          key: 'actions',
          label: 'Actions',
          render: (t) => `
            <button type="button" class="btn btn-sm btn-dc-secondary" data-view-ticket="${escapeHtml(t.id)}">
              ${renderIcon('eye', 14)}
              <span>View Details</span>
            </button>
          `
        }
      ],
      onAfterRender: (mount) => {
        mount.querySelectorAll('[data-view-ticket]').forEach((btn) => {
          btn.addEventListener('click', () => openTicketDetailModal(btn.dataset.viewTicket));
        });
      }
    });
  }

  await loadTickets();
}
