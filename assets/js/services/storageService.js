import { APP_META } from '../config/constants.js';
import { createInitialMockData } from '../data/mockData.js';

export const CURRENT_SCHEMA_VERSION = 6;
export const DATA_KEY = `${APP_META.storagePrefix}db_v6`;
const LEGACY_DATA_KEY_V5 = `${APP_META.storagePrefix}db_v5`;
export const SESSION_KEY = `${APP_META.storagePrefix}demo_session`;
export const UI_PREF_KEY = `${APP_META.storagePrefix}ui_prefs`;

const REQUIRED_ARRAY_KEYS = [
  'users',
  'departments',
  'courses',
  'subjects',
  'classes',
  'students',
  'faculty',
  'facultyAssignments',
  'enrollments',
  'timetables',
  'attendance',
  'marks',
  'assessments',
  'announcements',
  'supportTickets',
  'supportReplies',
  'activityLogs'
];

function isValidDatabaseShape(candidate) {
  if (!candidate || typeof candidate !== 'object') return false;
  if (!candidate.systemConfig || typeof candidate.systemConfig !== 'object') return false;
  if (!candidate.campusInfo || typeof candidate.campusInfo !== 'object') return false;
  return REQUIRED_ARRAY_KEYS.every((key) => Array.isArray(candidate[key]));
}

/**
 * Safely upgrades prior schema versions without discarding user-created fictional records.
 */
function migrateDatabase(candidate) {
  const baseline = createInitialMockData();
  const migrated = {
    ...baseline,
    ...candidate,
    meta: {
      ...(candidate.meta || {}),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      migratedFrom: candidate?.meta?.schemaVersion || 'unknown'
    },
    systemConfig: {
      ...baseline.systemConfig,
      ...(candidate.systemConfig || {})
    },
    campusInfo: {
      ...baseline.campusInfo,
      ...(candidate.campusInfo || {})
    },
    attendanceCorrections: Array.isArray(candidate.attendanceCorrections)
      ? candidate.attendanceCorrections
      : []
  };

  for (const key of REQUIRED_ARRAY_KEYS) {
    migrated[key] = Array.isArray(candidate[key]) ? candidate[key] : baseline[key];
  }

  // Ensure every ticket carries statusHistory and updatedAt
  migrated.supportTickets = migrated.supportTickets.map((t) => ({
    ...t,
    statusHistory: Array.isArray(t.statusHistory) && t.statusHistory.length > 0
      ? t.statusHistory
      : [{ status: t.status, changedBy: t.studentId || 'System', role: 'system', timestamp: t.createdAt || new Date().toISOString() }]
  }));

  // Ensure users/students/faculty retain defaults
  migrated.users = migrated.users.map((u) => ({ status: 'Active', ...u }));
  migrated.students = migrated.students.map((s) => ({ section: 'A', status: 'Active', ...s }));
  migrated.faculty = migrated.faculty.map((f) => ({ status: 'Active', ...f }));

  return migrated;
}

/**
 * Browser storage wrapper for canonical fictional demo data, non-sensitive demo session
 * metadata, and UI preferences ONLY.
 * Never stores entered passwords or production credentials.
 */
class StorageService {
  constructor() {
    this._memoryFallback = null;
    this._lastRecoveryNotice = null;
    this._lastStorageError = null;
  }

  consumeRecoveryNotice() {
    const msg = this._lastRecoveryNotice;
    this._lastRecoveryNotice = null;
    return msg;
  }

  getLastError() {
    return this._lastStorageError;
  }

  getDatabase() {
    // 1. Attempt primary v6 storage key
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!isValidDatabaseShape(parsed)) {
          throw new Error('Incompatible or corrupted mock dataset structure.');
        }
        if ((parsed?.meta?.schemaVersion || 0) < CURRENT_SCHEMA_VERSION) {
          const upgraded = migrateDatabase(parsed);
          this.saveDatabase(upgraded);
          return upgraded;
        }
        return parsed;
      }
    } catch {
      this._lastRecoveryNotice = 'Detected corrupted local demo dataset; restored canonical demo records safely.';
      if (this._memoryFallback && isValidDatabaseShape(this._memoryFallback)) {
        return this._memoryFallback;
      }
    }

    // 2. Non-destructive migration from Phase 05 v5 key if present
    try {
      const legacyRaw = localStorage.getItem(LEGACY_DATA_KEY_V5);
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (isValidDatabaseShape(legacyParsed)) {
          const upgraded = migrateDatabase(legacyParsed);
          this.saveDatabase(upgraded);
          return upgraded;
        }
      }
    } catch {
      // Ignore corrupt legacy store
    }

    // 3. Seed canonical initial dataset
    const initial = createInitialMockData();
    this.saveDatabase(initial);
    return initial;
  }

  saveDatabase(db) {
    this._memoryFallback = db;
    this._lastStorageError = null;
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(db));
      return true;
    } catch (err) {
      this._lastStorageError = err?.message || 'Browser storage write failed; active changes kept in memory.';
      return false;
    }
  }

  resetDemoData() {
    const fresh = createInitialMockData();
    fresh.meta.lastResetAt = new Date().toISOString();
    this.saveDatabase(fresh);
    return fresh;
  }

  /**
   * Checks sessionStorage first (default session), then localStorage ("Remember me").
   */
  getDemoSession() {
    try {
      const sessionRaw = sessionStorage.getItem(SESSION_KEY);
      if (sessionRaw) return JSON.parse(sessionRaw);
    } catch {
      // Ignore sessionStorage access issues
    }
    try {
      const localRaw = localStorage.getItem(SESSION_KEY);
      if (localRaw) return JSON.parse(localRaw);
    } catch {
      // Ignore localStorage access issues
    }
    return null;
  }

  /**
   * Persists non-sensitive fictional demo session metadata.
   * Uses sessionStorage by default; uses localStorage when rememberMe is true.
   */
  setDemoSession(sessionObj, rememberMe = false) {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);

      if (!sessionObj) return;

      const safePayload = JSON.stringify({
        userId: sessionObj.userId,
        name: sessionObj.name,
        role: sessionObj.role,
        institutionalId: sessionObj.institutionalId,
        createdAt: sessionObj.createdAt,
        rememberMe: Boolean(rememberMe)
      });

      if (rememberMe) {
        localStorage.setItem(SESSION_KEY, safePayload);
      } else {
        sessionStorage.setItem(SESSION_KEY, safePayload);
      }
    } catch {
      // Ignore storage errors
    }
  }

  getUiPrefs() {
    try {
      const raw = localStorage.getItem(UI_PREF_KEY);
      return raw ? JSON.parse(raw) : { sidebarCollapsed: false };
    } catch {
      return { sidebarCollapsed: false };
    }
  }

  setUiPrefs(prefs) {
    try {
      const current = this.getUiPrefs();
      localStorage.setItem(UI_PREF_KEY, JSON.stringify({ ...current, ...prefs }));
    } catch {
      // Ignore storage errors
    }
  }
}

export const storageService = new StorageService();
