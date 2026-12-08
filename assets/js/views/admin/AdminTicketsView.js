import { ROLES, SUPPORT_CATEGORIES, TICKET_STATUS } from '../../config/constants.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate, formatDateTime } from '../../utils/formatters.js';
import { ticketService } from '../../services/ticketService.js';
import { departmentService } from '../../services/departmentService.js';
import { StatCard, BentoCard } from '../../components/Cards.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { Timeline } from '../../components/Timeline.js';
import { createDataTable } from '../../components/DataTable.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderAdminTicketsView({ user, onBadgesRefresh }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const deptRes = await departmentService.getAll();
  const departments = deptRes.ok ? deptRes.data : [];
  let tickets = [];

  async function loadAll() {
    const res = await ticketService.getAll();
    tickets = res.ok ? res.data : [];
    draw();
  }

  async function openHelpdeskWorkspace(ticketId) {
    const res = await ticketService.getDetails(ticketId);
    if (!res.ok) return toast.error('Error', res.error);
    let t = res.data;
    let isSending = false;

    const modal = openModal({
      title: `Helpdesk Workspace — ${t.id}`,
      size: 'lg',
      bodyHtml: `<div id="adm-tkt-ws-body"></div>`,
      footerHtml: `<button type="button" class="btn btn-dc-secondary" data-modal-close>Close</button>`,
      onMount: (modalEl) => {
        function renderWorkspace() {
          const ws = modalEl.querySelector('#adm-tkt-ws-body');
          if (!ws) return;

          const steps = [TICKET_STATUS.OPEN, TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.RESOLVED, TICKET_STATUS.CLOSED];
          const idx = steps.indexOf(t.status);
          const timelineItems = steps.slice(0, Math.max(1, idx + 1)).map((st, i) => ({
            title: st,
            time: i === 0 ? formatDateTime(t.createdAt) : i === idx ? formatDateTime(t.updatedAt) : 'Progressed',
            tone: st === TICKET_STATUS.RESOLVED ? 'success' : st === TICKET_STATUS.IN_PROGRESS ? 'warning' : 'indigo'
          }));

          ws.innerHTML = `
            <div class="row g-4">
              <!-- LEFT COLUMN: Subject, Original Request, Conversation History, Admin Response -->
              <div class="col-lg-7">
                <h3 class="dc-card-title mb-2">${escapeHtml(t.subject)}</h3>
                <div class="p-3 rounded-3 border mb-3" style="border-color:var(--color-border);background:var(--color-surface-subtle);">
                  <div class="text-caption fw-semibold mb-1">Original Student Request</div>
                  <p class="text-body-sm mb-0" style="white-space:pre-line;">${escapeHtml(t.description)}</p>
                </div>

                <h4 class="dc-card-title mb-2">Conversation History (${t.replies.length})</h4>
                <div class="d-flex flex-column gap-2 mb-3" style="max-height:220px;overflow-y:auto;">
                  ${t.replies.length === 0
                    ? `<p class="text-caption mb-0">No replies yet. Enter an administrative response below.</p>`
                    : t.replies.map((r) => `
                      <div class="dc-reply-item is-admin">
                        <div class="d-flex justify-content-between gap-2 mb-1">
                          <strong class="text-body-sm">${escapeHtml(r.authorName)}</strong>
                          <span class="text-caption">${escapeHtml(formatDateTime(r.createdAt))}</span>
                        </div>
                        <p class="text-body-sm mb-0" style="white-space:pre-line;">${escapeHtml(r.message)}</p>
                      </div>
                    `).join('')
                  }
                </div>

                <form id="adm-tkt-reply-form" novalidate>
                  <label for="adm-reply-msg" class="form-label">Administrative Response</label>
                  <textarea id="adm-reply-msg" name="message" rows="3" class="form-control mb-2" placeholder="Write a response visible to the student..." required></textarea>
                  <button type="submit" id="adm-reply-submit" class="btn btn-dc-primary btn-sm">
                    ${renderIcon('send', 14)}
                    <span>Send Response</span>
                  </button>
                </form>
              </div>

              <!-- RIGHT COLUMN: Student Identity, Metadata, Status Controls, Timeline -->
              <div class="col-lg-5">
                <div class="p-3 rounded-3 border mb-3" style="border-color:var(--color-border);background:var(--color-surface-subtle);">
                  <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="fw-bold">${escapeHtml(t.id)}</span>
                    ${StatusBadge({ label: t.status })}
                  </div>
                  <div class="text-body-sm"><strong>Student:</strong> ${escapeHtml(t.studentName)}</div>
                  <div class="text-caption">Roll No: ${escapeHtml(t.rollNumber)} • Dept: ${escapeHtml(t.departmentCode)}</div>
                  <div class="text-caption mt-2"><strong>Category:</strong> ${escapeHtml(t.category)}</div>
                  <div class="text-caption"><strong>Created:</strong> ${escapeHtml(formatDateTime(t.createdAt))}</div>
                  <div class="text-caption"><strong>Updated:</strong> ${escapeHtml(formatDateTime(t.updatedAt))}</div>
                </div>

                <div class="mb-3">
                  <label for="adm-tkt-status-sel" class="form-label">Update Ticket Status</label>
                  <div class="d-flex gap-2">
                    <select id="adm-tkt-status-sel" class="form-select form-select-sm">
                      ${steps.map((st) => `<option value="${escapeHtml(st)}" ${t.status === st ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}
                    </select>
                    <button type="button" class="btn btn-sm btn-dc-secondary flex-shrink-0" id="adm-tkt-status-btn">Apply</button>
                  </div>
                </div>

                <h4 class="dc-card-title mb-2">Status Timeline</h4>
                ${Timeline({ items: timelineItems })}
              </div>
            </div>
          `;

          refreshIcons(ws);

          ws.querySelector('#adm-tkt-reply-form')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (isSending) return;
            const msg = ws.querySelector('#adm-reply-msg')?.value || '';
            if (!msg.trim()) {
              return toast.warning('Message Required', 'Please enter a response before sending.');
            }
            isSending = true;
            const btn = ws.querySelector('#adm-reply-submit');
            if (btn) btn.disabled = true;

            const repRes = await ticketService.addReply(t.id, {
              authorId: user.id,
              authorName: `${user.name} (Admin)`,
              authorRole: ROLES.ADMIN,
              message: msg
            });
            isSending = false;
            if (!repRes.ok) {
              if (btn) btn.disabled = false;
              return toast.error('Reply Failed', repRes.error);
            }
            const refreshed = await ticketService.getDetails(t.id);
            if (refreshed.ok) t = refreshed.data;
            toast.success('Response Sent', 'Student can now view this reply in Student Support.');
            renderWorkspace();
            await loadAll();
          });

          ws.querySelector('#adm-tkt-status-btn')?.addEventListener('click', () => {
            const nextStatus = ws.querySelector('#adm-tkt-status-sel')?.value;
            if (!nextStatus || nextStatus === t.status) return;

            const applyChange = async () => {
              const stRes = await ticketService.updateStatus(t.id, nextStatus, user.name);
              if (!stRes.ok) return toast.error('Status Update Blocked', stRes.error);
              const refreshed = await ticketService.getDetails(t.id);
              if (refreshed.ok) t = refreshed.data;
              toast.success('Ticket Updated', `Status set to ${nextStatus}.`);
              if (typeof onBadgesRefresh === 'function') onBadgesRefresh();
              renderWorkspace();
              await loadAll();
            };

            if (nextStatus === TICKET_STATUS.CLOSED) {
              openConfirmDialog({
                title: `Close Ticket ${t.id}?`,
                message: 'Closing this ticket marks the support conversation complete.',
                confirmLabel: 'Close Ticket',
                tone: 'danger',
                onConfirm: applyChange
              });
            } else {
              applyChange();
            }
          });
        }

        renderWorkspace();
      }
    });
    return modal;
  }

  function draw() {
    const openCnt = tickets.filter((t) => t.status === TICKET_STATUS.OPEN).length;
    const progCnt = tickets.filter((t) => t.status === TICKET_STATUS.IN_PROGRESS).length;
    const resCnt = tickets.filter((t) => t.status === TICKET_STATUS.RESOLVED).length;
    const closedCnt = tickets.filter((t) => t.status === TICKET_STATUS.CLOSED).length;

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div>
          <h1 class="text-page-title mb-1">Support Ticket Management</h1>
          <p class="text-secondary-dc mb-0">Centralized student helpdesk queue synchronized with Student Support.</p>
        </div>

        <section class="dc-bento-grid">
          <div class="dc-span-2">${StatCard({ label: 'Total Tickets', value: tickets.length, icon: 'inbox', tone: 'indigo', animateCount: false })}</div>
          <div class="dc-span-2">${StatCard({ label: 'Open', value: openCnt, icon: 'circle-dot', tone: openCnt > 0 ? 'warning' : 'success', animateCount: false })}</div>
          <div class="dc-span-3">${StatCard({ label: 'In Progress', value: progCnt, icon: 'clock', tone: 'indigo', animateCount: false })}</div>
          <div class="dc-span-3">${StatCard({ label: 'Resolved', value: resCnt, icon: 'check-circle-2', tone: 'success', animateCount: false })}</div>
          <div class="dc-span-2">${StatCard({ label: 'Closed', value: closedCnt, icon: 'archive', tone: 'indigo', animateCount: false })}</div>
        </section>

        ${BentoCard({
          title: 'Ticket Queue',
          subtitle: 'Select Manage on any ticket to open the two-column helpdesk workspace',
          spanClass: 'dc-span-12',
          bodyHtml: `<div id="adm-tickets-table-mount"></div>`
        })}
      </div>
    `;

    refreshIcons(main);

    createDataTable('adm-tickets-table-mount', {
      rows: tickets,
      searchable: true,
      searchPlaceholder: 'Search by ticket ID, student, roll no, or subject...',
      pageSize: 6,
      defaultSortKey: 'updatedAt',
      defaultSortDir: 'desc',
      filters: [
        { key: 'status', label: 'Status', options: [TICKET_STATUS.OPEN, TICKET_STATUS.IN_PROGRESS, TICKET_STATUS.RESOLVED, TICKET_STATUS.CLOSED] },
        { key: 'category', label: 'Category', options: SUPPORT_CATEGORIES },
        { key: 'departmentId', label: 'Department', options: departments.map((d) => ({ value: d.id, label: d.code })) }
      ],
      columns: [
        { key: 'id', label: 'Ticket ID', sortable: true, render: (t) => `<strong>${escapeHtml(t.id)}</strong>` },
        { key: 'studentName', label: 'Student', sortable: true, render: (t) => `<div><div class="fw-semibold">${escapeHtml(t.studentName)}</div><div class="text-caption">${escapeHtml(t.rollNumber)} • ${escapeHtml(t.departmentCode)}</div></div>` },
        { key: 'subject', label: 'Subject', sortable: true },
        { key: 'category', label: 'Category', sortable: true },
        { key: 'createdAt', label: 'Created', sortable: true, render: (t) => escapeHtml(formatDate(t.createdAt)) },
        { key: 'updatedAt', label: 'Updated', sortable: true, render: (t) => escapeHtml(formatDate(t.updatedAt)) },
        { key: 'status', label: 'Status', sortable: true, render: (t) => StatusBadge({ label: t.status }) },
        {
          key: 'actions',
          label: 'Actions',
          render: (t) => `<button type="button" class="btn btn-sm btn-dc-primary" data-adm-tkt="${escapeHtml(t.id)}">Manage</button>`
        }
      ],
      onAfterRender: (mount) => {
        mount.querySelectorAll('[data-adm-tkt]').forEach((b) => {
          b.addEventListener('click', () => openHelpdeskWorkspace(b.dataset.admTkt));
        });
      }
    });
  }

  await loadAll();
}
