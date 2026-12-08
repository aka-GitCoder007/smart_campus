import { ROLES } from '../config/constants.js';
import { simulateRequest, generateId, guardDuplicateSubmission } from './apiClient.js';
import { storageService } from './storageService.js';
import { validationService } from './validationService.js';
import { appEvents, APP_EVENTS } from './eventBus.js';

let pendingSessionNotice = null;

function isAccountRestricted(db, user) {
  if (!user) return 'Demo account was removed or reset.';
  if (user.status === 'Inactive' || user.status === 'Archived' || user.status === 'Pending Approval') {
    return `Your demo account is ${user.status.toLowerCase()} and cannot stay signed in.`;
  }
  if (user.role === ROLES.STUDENT) {
    const stu = db.students.find((s) => s.userId === user.id);
    if (stu && (stu.status === 'Inactive' || stu.status === 'Archived' || stu.status === 'Pending Approval')) {
      return `Student account is ${stu.status.toLowerCase()} and cannot stay signed in.`;
    }
  } else if (user.role === ROLES.FACULTY) {
    const fac = db.faculty.find((f) => f.userId === user.id);
    if (fac && (fac.status === 'Inactive' || fac.status === 'Archived')) {
      return `Faculty account is ${fac.status.toLowerCase()} and cannot stay signed in.`;
    }
  }
  return null;
}

/**
 * Fictional demo password used strictly for frontend UI simulation.
 * Never persisted in localStorage/sessionStorage or logged to console.
 */
export const DEMO_PASSWORD = 'CampusDemo123!';

/**
 * Simulated Authentication Service
 * FUTURE INTEGRATION POINT: Replace with PHP session-based authentication
 * (/api/auth/login, /api/auth/register, /api/auth/forgot-password,
 *  /api/auth/session, /api/auth/logout).
 * Frontend checks are simulation only and are NOT security boundaries.
 */
export const authService = {
  async getDemoAccounts() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      return db.users.filter((u) => Boolean(u.demoLabel) || u.status === 'Provisional');
    }, { delayMs: 40 });
  },

  /**
   * Simulates role-verified login against centralized mockData.
   * Accepts either `{ identifier, password, role, rememberMe }` or a role string for quick preview.
   */
  async demoLogin(input) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();

      // Support legacy Phase 01 role-only call if invoked directly
      if (typeof input === 'string') {
        const user = db.users.find((u) => u.role === input && u.status === 'Active');
        if (!user) {
          throw new Error(`No active demo account found for role "${input}".`);
        }
        const session = this._buildSession(user, false);
        storageService.setDemoSession(session, false);
        return { user, session };
      }

      const identifier = String(input?.identifier || '').trim().toLowerCase();
      const password = String(input?.password || '');
      const selectedRole = input?.role;
      const rememberMe = Boolean(input?.rememberMe);

      if (!identifier || !password) {
        const err = new Error('Please enter both your email/institutional ID and password.');
        err.code = 'MISSING_FIELDS';
        throw err;
      }

      const user = db.users.find(
        (u) =>
          u.email.toLowerCase() === identifier ||
          u.institutionalId.toLowerCase() === identifier
      );

      if (!user) {
        const err = new Error('Invalid demo credentials. Use one of the labelled demo accounts or register a student account.');
        err.code = 'INVALID_CREDENTIALS';
        throw err;
      }

      if (user.role !== selectedRole) {
        const err = new Error(`Role mismatch: this account belongs to the ${user.role.toUpperCase()} portal, not ${String(selectedRole).toUpperCase()}.`);
        err.code = 'ROLE_MISMATCH';
        throw err;
      }

      // Provisional demo students or standard demo accounts use the shared demo password in simulation
      if (password !== DEMO_PASSWORD) {
        const err = new Error('Invalid demo credentials. Check your password or use the demo autofill option.');
        err.code = 'INVALID_CREDENTIALS';
        throw err;
      }

      if (user.status === 'Inactive' || user.status === 'Archived' || user.status === 'Pending Approval') {
        const err = new Error(`This demo account is ${user.status.toLowerCase()} and cannot start a session.`);
        err.code = 'ACCOUNT_RESTRICTED';
        throw err;
      }

      // Also verify linked student/faculty record status if applicable
      if (user.role === ROLES.STUDENT) {
        const stu = db.students.find((s) => s.userId === user.id);
        if (stu && (stu.status === 'Inactive' || stu.status === 'Archived' || stu.status === 'Pending Approval')) {
          const err = new Error(`Student account is ${stu.status.toLowerCase()} and cannot sign in.`);
          err.code = 'ACCOUNT_RESTRICTED';
          throw err;
        }
      } else if (user.role === ROLES.FACULTY) {
        const fac = db.faculty.find((f) => f.userId === user.id);
        if (fac && (fac.status === 'Inactive' || fac.status === 'Archived')) {
          const err = new Error(`Faculty account is ${fac.status.toLowerCase()} and cannot sign in.`);
          err.code = 'ACCOUNT_RESTRICTED';
          throw err;
        }
      }

      const session = this._buildSession(user, rememberMe);
      storageService.setDemoSession(session, rememberMe);
      appEvents.emit(APP_EVENTS.SESSION_CHANGED, { userId: user.id, role: user.role, action: 'login' });
      return { user, session };
    }, { delayMs: 220 });
  },

  /**
   * Simulates provisional student self-registration.
   * Does NOT persist the submitted password anywhere in browser storage.
   */
  async demoRegister(payload) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      if (!db.systemConfig.allowStudentSelfRegistration) {
        throw new Error('Provisional student self-registration is currently disabled by administrator configuration.');
      }

      const fullName = String(payload.fullName || '').trim();
      const email = String(payload.email || '').trim();
      const rollNumber = String(payload.rollNumber || '').trim();
      const departmentId = payload.departmentId;
      const courseId = payload.courseId;
      const semester = Number(payload.semester);

      guardDuplicateSubmission(`register:${email.toLowerCase()}:${rollNumber.toLowerCase()}`);

      // Validate academic hierarchy relationships cleanly via shared validator
      const { course } = validationService.validateAcademicHierarchy(db, { departmentId, courseId, semester });
      validationService.ensureUniqueStudentIdentity(db, { email, rollNumber });

      const userId = generateId('USR-STU');
      const studentId = generateId('STU');
      const initialStatus = db.systemConfig.requireStudentApproval ? 'Pending Approval' : 'Provisional';

      db.users.push({
        id: userId,
        role: ROLES.STUDENT,
        name: payload.fullName.trim(),
        email,
        institutionalId: rollNumber,
        status: initialStatus,
        avatarColor: '#4F46E5',
        demoLabel: `Provisional Student — ${fullName} (${course.code} Sem ${semester})`
      });

      const newStudent = {
        id: studentId,
        userId,
        name: fullName,
        email,
        rollNumber,
        registrationNumber: `REG-2026-${Math.floor(10000 + Math.random() * 90000)}`,
        academicSession: db.systemConfig.academicTerm || 'Fall 2026',
        departmentId,
        courseId,
        semester,
        section: 'A',
        phone: '',
        address: '',
        emergencyContact: '',
        status: initialStatus,
        enrolledAt: new Date().toISOString().slice(0, 10)
      };

      db.students.push(newStudent);
      validationService.appendActivityLog(db, {
        actorId: userId,
        actor: fullName,
        actorRole: ROLES.STUDENT,
        actionType: 'STUDENT_REGISTERED',
        targetEntity: studentId,
        action: `Provisional student registration (${rollNumber})`,
        summary: `${fullName} registered as ${initialStatus}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.STUDENT_CREATED, { studentId, userId, status: initialStatus });

      return {
        student: newStudent,
        simulatedNotice: 'Simulated registration complete. Submitted password was not stored.'
      };
    }, { delayMs: 240 });
  },

  // Backward-compatible alias from Phase 01
  async registerProvisionalStudent(payload) {
    return this.demoRegister(payload);
  },

  /**
   * Simulates password recovery without revealing account existence or sending email.
   */
  async demoPasswordRecovery(email) {
    return simulateRequest(() => {
      const cleanEmail = String(email || '').trim();
      if (!cleanEmail) {
        throw new Error('Please enter your email address.');
      }
      return {
        simulated: true,
        message: 'If this were a live server, recovery instructions would be processed. No real recovery email was sent in this frontend demo.'
      };
    }, { delayMs: 220 });
  },

  async simulatePasswordReset(email) {
    return this.demoPasswordRecovery(email);
  },

  getSession() {
    return storageService.getDemoSession();
  },

  consumeSessionNotice() {
    const msg = pendingSessionNotice;
    pendingSessionNotice = null;
    return msg;
  },

  isAuthenticated() {
    const session = storageService.getDemoSession();
    if (!session) return false;
    const db = storageService.getDatabase();
    const user = db.users.find((u) => u.id === session.userId && u.role === session.role);
    return Boolean(user && !isAccountRestricted(db, user));
  },

  async getCurrentUser() {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const session = storageService.getDemoSession();
      if (!session) return null;
      const user = db.users.find((u) => u.id === session.userId && u.role === session.role) || null;
      const restriction = user ? isAccountRestricted(db, user) : 'Active demo session is no longer valid.';
      if (restriction) {
        pendingSessionNotice = restriction;
        storageService.setDemoSession(null);
        return null;
      }
      return user;
    }, { delayMs: 25 });
  },

  async setAccountStatus(userId, nextStatus) {
    return simulateRequest(() => {
      const db = storageService.getDatabase();
      const user = db.users.find((u) => u.id === userId);
      if (!user) throw new Error('User account not found.');
      validationService.ensureAtLeastOneActiveAdmin(db, userId, nextStatus);
      user.status = nextStatus;
      validationService.appendActivityLog(db, {
        actorId: 'ADMIN',
        actor: 'Administrator',
        actorRole: ROLES.ADMIN,
        actionType: 'ACCOUNT_STATUS_CHANGED',
        targetEntity: userId,
        action: `Updated account status for ${user.name} to ${nextStatus}`,
        summary: `${user.role} account status -> ${nextStatus}`
      });
      storageService.saveDatabase(db);
      appEvents.emit(APP_EVENTS.SETTINGS_UPDATED, { userId, nextStatus });
      return user;
    });
  },

  async logout() {
    return simulateRequest(() => {
      const prev = storageService.getDemoSession();
      storageService.setDemoSession(null);
      appEvents.emit(APP_EVENTS.SESSION_CHANGED, { userId: prev?.userId || null, role: prev?.role || null, action: 'logout' });
      return { loggedOut: true };
    }, { delayMs: 80 });
  },

  _buildSession(user, rememberMe) {
    return {
      userId: user.id,
      name: user.name,
      role: user.role,
      institutionalId: user.institutionalId,
      createdAt: new Date().toISOString(),
      rememberMe: Boolean(rememberMe)
    };
  }
};
