import { APP_META } from '../config/constants.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

export const THEME_MODES = Object.freeze({
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system'
});

const THEME_STORAGE_KEY = `${APP_META.storagePrefix}theme`;

class ThemeService {
  constructor() {
    this._listeners = new Set();
    this._mediaQuery = null;
    this._isTransitioning = false;
    this._initialized = false;
  }

  init() {
    if (this._initialized) return this.getResolvedTheme();
    this._initialized = true;

    const resolved = this.getResolvedTheme();
    this._applyDomTheme(resolved);

    if (typeof window !== 'undefined' && window.matchMedia) {
      this._mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleMediaChange = () => {
        if (this.getPreference() === THEME_MODES.SYSTEM) {
          const next = this.getResolvedTheme();
          this._applyDomTheme(next);
          this._notify(next);
        }
      };
      if (typeof this._mediaQuery.addEventListener === 'function') {
        this._mediaQuery.addEventListener('change', handleMediaChange);
      }
    }

    // Cross-tab synchronization
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === THEME_STORAGE_KEY) {
          const next = this.getResolvedTheme();
          this._applyDomTheme(next);
          this._notify(next);
        }
      });
    }

    return resolved;
  }

  getPreference() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === THEME_MODES.LIGHT || saved === THEME_MODES.DARK || saved === THEME_MODES.SYSTEM) {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return THEME_MODES.SYSTEM;
  }

  getResolvedTheme(pref = this.getPreference()) {
    if (pref === THEME_MODES.LIGHT || pref === THEME_MODES.DARK) {
      return pref;
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? THEME_MODES.DARK
        : THEME_MODES.LIGHT;
    }
    return THEME_MODES.LIGHT;
  }

  async setPreference(nextPreference, triggerEl = null) {
    const valid = Object.values(THEME_MODES).includes(nextPreference)
      ? nextPreference
      : THEME_MODES.SYSTEM;

    try {
      localStorage.setItem(THEME_STORAGE_KEY, valid);
    } catch {
      // Ignore storage errors
    }

    const prevResolved = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || this.getResolvedTheme();
    const nextResolved = this.getResolvedTheme(valid);

    if (prevResolved === nextResolved) {
      this._applyDomTheme(nextResolved);
      this._notify(nextResolved);
      return nextResolved;
    }

    await this._animateThemeSwitch(nextResolved, triggerEl);
    return nextResolved;
  }

  async toggle(triggerEl = null) {
    const currentResolved = this.getResolvedTheme();
    const nextMode = currentResolved === THEME_MODES.DARK ? THEME_MODES.LIGHT : THEME_MODES.DARK;
    return this.setPreference(nextMode, triggerEl);
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify(resolvedTheme) {
    for (const fn of this._listeners) {
      try {
        fn(resolvedTheme, this.getPreference());
      } catch {
        // Keep other listeners running
      }
    }
    appEvents.emit(APP_EVENTS.THEME_CHANGED, { resolvedTheme, preference: this.getPreference() }, { broadcast: false });
  }

  _applyDomTheme(resolvedTheme) {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    document.documentElement.setAttribute('data-bs-theme', resolvedTheme);
  }

  _isReducedMotion() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return true;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.classList.contains('a11y-reduced-motion');
  }

  async _animateThemeSwitch(nextResolved, triggerEl) {
    if (this._isTransitioning) return;
    this._isTransitioning = true;

    const reducedMotion = this._isReducedMotion();
    const supportsViewTransition = typeof document !== 'undefined' &&
      typeof document.startViewTransition === 'function';

    if (reducedMotion) {
      this._applyDomTheme(nextResolved);
      this._notify(nextResolved);
      this._isTransitioning = false;
      return;
    }

    if (supportsViewTransition) {
      let x = window.innerWidth - 60;
      let y = 36;
      if (triggerEl && typeof triggerEl.getBoundingClientRect === 'function') {
        const rect = triggerEl.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }

      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      try {
        const transition = document.startViewTransition(() => {
          this._applyDomTheme(nextResolved);
          this._notify(nextResolved);
        });

        await transition.ready;

        const anim = document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`
            ]
          },
          {
            duration: 420,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );

        await anim.finished;
      } catch {
        this._applyDomTheme(nextResolved);
        this._notify(nextResolved);
      } finally {
        this._isTransitioning = false;
      }
      return;
    }

    // Progressive enhancement fallback for browsers without View Transitions
    document.documentElement.classList.add('dc-theme-transitioning');
    this._applyDomTheme(nextResolved);
    this._notify(nextResolved);
    setTimeout(() => {
      document.documentElement.classList.remove('dc-theme-transitioning');
      this._isTransitioning = false;
    }, 360);
  }
}

export const themeService = new ThemeService();
