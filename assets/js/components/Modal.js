import { escapeHtml, renderIcon, refreshIcons, attachFocusTrap } from '../utils/dom.js';

/**
 * Reusable Accessible Modal & Confirmation Dialog
 * Manages keyboard focus trapping, Esc closing, and backdrop dismissal.
 */
export function openModal({
  title,
  bodyHtml,
  footerHtml = '',
  size = 'md', // 'sm' | 'md' | 'lg'
  closeOnBackdrop = true,
  onMount = null,
  onClose = null
}) {
  const root = document.getElementById('overlay-root');
  if (!root) return null;

  const backdrop = document.createElement('div');
  backdrop.className = 'dc-overlay-backdrop anim-backdrop-enter';
  backdrop.innerHTML = `
    <div class="dc-modal size-${escapeHtml(size)} anim-modal-enter" role="dialog" aria-modal="true" aria-labelledby="dc-modal-title">
      <div class="dc-modal-header">
        <h2 id="dc-modal-title" class="dc-card-title m-0">${escapeHtml(title)}</h2>
        <button type="button" class="btn btn-sm btn-dc-ghost p-1" data-modal-close aria-label="Close modal">
          ${renderIcon('x', 18)}
        </button>
      </div>
      <div class="dc-modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="dc-modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;

  root.appendChild(backdrop);
  refreshIcons(backdrop);

  const modalEl = backdrop.querySelector('.dc-modal');
  let releaseTrap = null;

  function close() {
    if (releaseTrap) releaseTrap();
    backdrop.remove();
    if (typeof onClose === 'function') onClose();
  }

  releaseTrap = attachFocusTrap(modalEl, close);

  backdrop.querySelectorAll('[data-modal-close]').forEach((btn) => {
    btn.addEventListener('click', close);
  });

  if (closeOnBackdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
  }

  if (typeof onMount === 'function') {
    onMount(modalEl, close);
  }

  return { element: modalEl, close };
}

export function openConfirmDialog({
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary', // 'primary' | 'danger'
  onConfirm = null
}) {
  const btnClass = tone === 'danger' ? 'btn-dc-danger' : 'btn-dc-primary';
  return openModal({
    title,
    size: 'sm',
    bodyHtml: `<p class="mb-0 text-body-sm">${escapeHtml(message)}</p>`,
    footerHtml: `
      <button type="button" class="btn btn-dc-secondary" data-modal-close>${escapeHtml(cancelLabel)}</button>
      <button type="button" class="btn ${btnClass}" id="dc-confirm-accept">${escapeHtml(confirmLabel)}</button>
    `,
    onMount: (modalEl, close) => {
      modalEl.querySelector('#dc-confirm-accept')?.addEventListener('click', async () => {
        if (typeof onConfirm === 'function') {
          await onConfirm();
        }
        close();
      });
    }
  });
}
