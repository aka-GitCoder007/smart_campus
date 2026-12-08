/**
 * Formatting & Animation Helper Utilities
 */

export function getInitials(fullName = '') {
  const parts = String(fullName).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDate(isoString, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', options).format(date);
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

export function formatPercentage(part, total, decimals = 1) {
  if (!total || total <= 0) return 0;
  return Number(((part / total) * 100).toFixed(decimals));
}

/**
 * Animates numeric count-up inside elements matching [data-count-target].
 * Respects prefers-reduced-motion.
 */
export function animateCountUps(root = document) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('a11y-reduced-motion');

  const elements = root.querySelectorAll('[data-count-target]');
  elements.forEach((el) => {
    const target = Number(el.dataset.countTarget);
    const suffix = el.dataset.countSuffix || '';
    const decimals = Number(el.dataset.countDecimals || 0);
    if (Number.isNaN(target)) return;

    if (reducedMotion) {
      el.textContent = `${target.toFixed(decimals)}${suffix}`;
      return;
    }

    const duration = 300;
    const startTime = performance.now();

    function frame(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      el.textContent = `${current.toFixed(decimals)}${suffix}`;
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        el.textContent = `${target.toFixed(decimals)}${suffix}`;
      }
    }

    requestAnimationFrame(frame);
  });
}
