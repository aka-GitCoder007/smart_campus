/**
 * Application Constants & Feature Configuration
 * Smart Campus Management and Student Support System
 */

export const APP_META = Object.freeze({
  name: 'Smart Campus',
  subtitle: 'Digital Campus',
  productTagline: 'Your campus. Connected.',
  version: '1.0.0',
  storagePrefix: 'smart_campus_'
});

export const ROLES = Object.freeze({
  STUDENT: 'student',
  FACULTY: 'faculty',
  ADMIN: 'admin'
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.STUDENT]: 'Student Portal',
  [ROLES.FACULTY]: 'Faculty Portal',
  [ROLES.ADMIN]: 'Admin Command Centre'
});

export const TICKET_STATUS = Object.freeze({
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed'
});

export const ANNOUNCEMENT_CATEGORIES = Object.freeze([
  'Academic',
  'Examination',
  'Campus Events',
  'General'
]);

export const SUPPORT_CATEGORIES = Object.freeze([
  'Academic',
  'Attendance',
  'Technical',
  'Administrative',
  'Campus Facilities',
  'Other'
]);

export const AUDIENCE_OPTIONS = Object.freeze([
  'Students',
  'Faculty',
  'Everyone'
]);

export const ASSESSMENT_CATEGORIES = Object.freeze([
  'Internal examination',
  'Assignment',
  'Practical',
  'Semester examination'
]);

export const FACULTY_ANNOUNCEMENT_CATEGORIES = Object.freeze([
  'Academic',
  'Examination',
  'Assignment',
  'General'
]);

export const DEFAULT_SYSTEM_CONFIG = Object.freeze({
  institutionName: 'Horizon Institute of Technology & Sciences',
  institutionCode: 'HITS-SIM',
  institutionEmail: 'office@campus.edu.sim',
  institutionPhone: '+1 (555) 210-4000',
  institutionAddress: '100 Innovation Parkway, Horizon Campus',
  academicTerm: 'Fall 2026',
  lowAttendanceThreshold: 75,
  allowStudentSelfRegistration: true, // Provisional & configurable
  requireStudentApproval: false, // Configurable pending approval flow
  allowFacultyAnnouncementPublish: true, // Faculty can publish to assigned classes
  allowFacultyCampusWideAnnouncements: false, // Campus-wide notices restricted by default
  allowFacultyAttendanceEdit: true, // Provisional attendance edit policy pending client confirmation
  allowAdminAttendanceCorrection: true, // Provisional admin correction capability
  allowFacultyCreateAssessment: true,
  allowFacultyPublishResults: true,
  allowTicketReopen: true
});
