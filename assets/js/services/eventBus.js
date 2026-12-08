import { APP_META } from '../config/constants.js';

/**
 * Lightweight Vanilla JS Shared State Event Bus + Cross-Tab Synchronizer
 *
 * SCOPE NOTE:
 * Synchronization operates strictly within the same browser and same origin
 * via BroadcastChannel (with localStorage `storage` event fallback).
 * Real cross-device / multi-user synchronization requires a backend API.
 */
const CHANNEL_NAME = `${APP_META.storagePrefix}sync_channel`;
const SYNC_PING_KEY = `${APP_META.storagePrefix}sync_ping`;
const TAB_ID = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const APP_EVENTS = {
  STUDENT_CREATED: 'student:created',
  STUDENT_UPDATED: 'student:updated',
  FACULTY_UPDATED: 'faculty:updated',
  ASSIGNMENT_UPDATED: 'assignment:updated',
  ENROLLMENT_UPDATED: 'enrollment:updated',
  TIMETABLE_UPDATED: 'timetable:updated',
  ATTENDANCE_UPDATED: 'attendance:updated',
  MARKS_PUBLISHED: 'marks:published',
  ANNOUNCEMENT_PUBLISHED: 'announcement:published',
  ANNOUNCEMENT_READ: 'announcement:read',
  TICKET_CREATED: 'ticket:created',
  TICKET_REPLIED: 'ticket:replied',
  TICKET_STATUS_CHANGED: 'ticket:statusChanged',
  RESOURCE_PUBLISHED: 'resource:published',
  SETTINGS_UPDATED: 'settings:updated',
  THEME_CHANGED: 'theme:changed',
  SESSION_CHANGED: 'session:changed',
  DEMO_RESET: 'demo:reset'
};

class AppEventBus {
  constructor() {
    this._listeners = new Map();
    this._anyListeners = new Set();
    this._channel = null;
    this._lastSeq = '';
    this._initTransport();
  }

  _initTransport() {
    if (typeof window === 'undefined') return;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this._channel = new BroadcastChannel(CHANNEL_NAME);
        this._channel.onmessage = (event) => {
          this._handleIncoming(event?.data);
        };
      } catch {
        this._channel = null;
      }
    }

    // Fallback (and companion for browsers with restricted BroadcastChannel)
    window.addEventListener('storage', (event) => {
      if (event.key !== SYNC_PING_KEY || !event.newValue) return;
      try {
        const packet = JSON.parse(event.newValue);
        this._handleIncoming(packet);
      } catch {
        // Ignore malformed storage ping
      }
    });
  }

  _handleIncoming(packet) {
    if (!packet || packet.originTabId === TAB_ID) return;
    if (!packet.eventName || packet.seq === this._lastSeq) return;
    this._lastSeq = packet.seq;
    this._dispatchLocal(packet.eventName, {
      ...(packet.detail || {}),
      source: 'remote',
      originTabId: packet.originTabId
    });
  }

  _dispatchLocal(eventName, payload) {
    const set = this._listeners.get(eventName);
    if (set) {
      for (const fn of set) {
        try {
          fn(payload);
        } catch {
          // Keep subscriber errors isolated
        }
      }
    }
    for (const fn of this._anyListeners) {
      try {
        fn(eventName, payload);
      } catch {
        // Keep wildcard subscriber errors isolated
      }
    }
  }

  on(eventName, handler) {
    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(handler);
    return () => this._listeners.get(eventName)?.delete(handler);
  }

  onAny(handler) {
    this._anyListeners.add(handler);
    return () => this._anyListeners.delete(handler);
  }

  emit(eventName, detail = {}, { broadcast = true } = {}) {
    const localPayload = {
      ...(detail || {}),
      source: 'local',
      originTabId: TAB_ID
    };
    this._dispatchLocal(eventName, localPayload);

    if (!broadcast || typeof window === 'undefined') return;

    const packet = {
      seq: `${TAB_ID}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      originTabId: TAB_ID,
      eventName,
      detail
    };

    if (this._channel) {
      try {
        this._channel.postMessage(packet);
        return;
      } catch {
        // Fall through to localStorage ping
      }
    }

    try {
      localStorage.setItem(SYNC_PING_KEY, JSON.stringify(packet));
    } catch {
      // Ignore storage quota / privacy-mode failures
    }
  }
}

export const appEvents = new AppEventBus();
