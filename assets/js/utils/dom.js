/**
 * DOM, Safe Escaping, Lucide Icons, and Focus Trap Utilities
 */

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderIcon(name, size = 18, className = '') {
  return `<i data-lucide="${escapeHtml(name)}" class="dc-lucide ${escapeHtml(className)}" style="width:${size}px;height:${size}px;" aria-hidden="true"></i>`;
}

export function refreshIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons({
      attrs: { 'stroke-width': '1.9' },
      nameAttr: 'data-lucide',
      root
    });
  }
}

export function getFocusableElements(container) {
  if (!container) return [];
  const selectors = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(',');
  return Array.from(container.querySelectorAll(selectors)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

/**
 * Traps keyboard Tab navigation inside an open modal or drawer.
 * Returns a cleanup function.
 */
export function attachFocusTrap(container, onEscape) {
  const previouslyFocused = document.activeElement;
  const focusables = getFocusableElements(container);
  if (focusables.length > 0) {
    focusables[0].focus();
  } else {
    container.setAttribute('tabindex', '-1');
    container.focus();
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape' && typeof onEscape === 'function') {
      e.preventDefault();
      onEscape();
      return;
    }
    if (e.key !== 'Tab') return;

    const currentFocusables = getFocusableElements(container);
    if (currentFocusables.length === 0) return;
    const first = currentFocusables[0];
    const last = currentFocusables[currentFocusables.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener('keydown', handleKeyDown);

  return () => {
    document.removeEventListener('keydown', handleKeyDown);
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      previouslyFocused.focus();
    }
  };
}
