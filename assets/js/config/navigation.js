import { ROLES } from './constants.js';

/**
 * Complete 28-screen route map & role-specific navigation definitions.
 * Frontend role restrictions are for UI demonstration only; real authorization
 * will be enforced independently by the PHP backend.
 */
export const ROUTES = Object.freeze({
  // Phase 02: Authentication (3 screens)
  AUTH_LOGIN: 'auth/login',
  AUTH_REGISTER: 'auth/register',
  AUTH_FORGOT: 'auth/forgot-password',
  AUTH_RESET: 'auth/reset-password',

  // Phase 03: Student Portal (8 screens)
  STUDENT_DASHBOARD: 'student/dashboard',
  STUDENT_PROFILE: 'student/profile',
  STUDENT_ACADEMICS: 'student/academics',
  STUDENT_ATTENDANCE: 'student/attendance',
  STUDENT_ANNOUNCEMENTS: 'student/announcements',
  STUDENT_SUPPORT: 'student/support',
  STUDENT_CAMPUS_INFO: 'student/campus-info',
  STUDENT_SETTINGS: 'student/settings',

  // Phase 04: Faculty Portal (7 screens)
  FACULTY_DASHBOARD: 'faculty/dashboard',
  FACULTY_PROFILE: 'faculty/profile',
  FACULTY_CLASSES: 'faculty/classes',
  FACULTY_STUDENTS: 'faculty/students',
  FACULTY_ATTENDANCE: 'faculty/attendance',
  FACULTY_MARKS: 'faculty/marks',
  FACULTY_ANNOUNCEMENTS: 'faculty/announcements',

  // Phase 05: Admin Portal (10 screens)
  ADMIN_DASHBOARD: 'admin/dashboard',
  ADMIN_STUDENTS: 'admin/students',
  ADMIN_FACULTY: 'admin/faculty',
  ADMIN_DEPARTMENTS: 'admin/departments',
  ADMIN_ACADEMICS: 'admin/academics',
  ADMIN_ATTENDANCE: 'admin/attendance',
  ADMIN_ANNOUNCEMENTS: 'admin/announcements',
  ADMIN_TICKETS: 'admin/tickets',
  ADMIN_CAMPUS_INFO: 'admin/campus-info',
  ADMIN_SETTINGS: 'admin/settings'
});

export const ROLE_NAVIGATION = Object.freeze({
  [ROLES.STUDENT]: [
    {
      section: 'Overview',
      items: [
        { route: ROUTES.STUDENT_DASHBOARD, label: 'Overview', mobileLabel: 'Home', icon: 'layout-dashboard', phase: 'Phase 03', mobilePrimary: true },
        { route: ROUTES.STUDENT_ACADEMICS, label: 'Academics', mobileLabel: 'Academics', icon: 'book-open', phase: 'Phase 03', mobilePrimary: true },
        { route: ROUTES.STUDENT_ATTENDANCE, label: 'Attendance', mobileLabel: 'Attendance', icon: 'calendar-check', phase: 'Phase 03', mobilePrimary: true }
      ]
    },
    {
      section: 'Campus & Support',
      items: [
        { route: ROUTES.STUDENT_ANNOUNCEMENTS, label: 'Announcements', mobileLabel: 'Notices', icon: 'megaphone', phase: 'Phase 03', badgeKey: 'unreadAnnouncements', mobilePrimary: true },
        { route: ROUTES.STUDENT_SUPPORT, label: 'Student Support', icon: 'life-buoy', phase: 'Phase 03', badgeKey: 'openTickets' },
        { route: ROUTES.STUDENT_CAMPUS_INFO, label: 'Campus Information', icon: 'building-2', phase: 'Phase 03' }
      ]
    },
    {
      section: 'Account',
      items: [
        { route: ROUTES.STUDENT_PROFILE, label: 'My Profile', icon: 'user-circle', phase: 'Phase 03' },
        { route: ROUTES.STUDENT_SETTINGS, label: 'Settings', icon: 'settings', phase: 'Phase 03' }
      ]
    }
  ],

  [ROLES.FACULTY]: [
    {
      section: 'Teaching Workspace',
      items: [
        { route: ROUTES.FACULTY_DASHBOARD, label: 'Overview', icon: 'layout-dashboard', phase: 'Phase 04' },
        { route: ROUTES.FACULTY_CLASSES, label: 'My Classes', icon: 'presentation', phase: 'Phase 04' },
        { route: ROUTES.FACULTY_STUDENTS, label: 'Students', icon: 'users', phase: 'Phase 04' }
      ]
    },
    {
      section: 'Daily Operations',
      items: [
        { route: ROUTES.FACULTY_ATTENDANCE, label: 'Attendance', icon: 'clipboard-check', phase: 'Phase 04' },
        { route: ROUTES.FACULTY_MARKS, label: 'Marks and Results', icon: 'award', phase: 'Phase 04' },
        { route: ROUTES.FACULTY_ANNOUNCEMENTS, label: 'Announcements', icon: 'megaphone', phase: 'Phase 04', badgeKey: 'unreadAnnouncements' }
      ]
    },
    {
      section: 'Account',
      items: [
        { route: ROUTES.FACULTY_PROFILE, label: 'My Profile', icon: 'user-circle', phase: 'Phase 04' }
      ]
    }
  ],

  [ROLES.ADMIN]: [
    {
      section: 'Overview',
      items: [
        { route: ROUTES.ADMIN_DASHBOARD, label: 'Dashboard', icon: 'layout-dashboard', phase: 'Phase 05' }
      ]
    },
    {
      section: 'User Management',
      items: [
        { route: ROUTES.ADMIN_STUDENTS, label: 'Students', icon: 'graduation-cap', phase: 'Phase 05' },
        { route: ROUTES.ADMIN_FACULTY, label: 'Faculty', icon: 'briefcase', phase: 'Phase 05' }
      ]
    },
    {
      section: 'Academic Management',
      items: [
        { route: ROUTES.ADMIN_DEPARTMENTS, label: 'Departments', icon: 'network', phase: 'Phase 05' },
        { route: ROUTES.ADMIN_ACADEMICS, label: 'Academics', icon: 'book-marked', phase: 'Phase 05' },
        { route: ROUTES.ADMIN_ATTENDANCE, label: 'Attendance', icon: 'bar-chart-3', phase: 'Phase 05' }
      ]
    },
    {
      section: 'Campus Operations',
      items: [
        { route: ROUTES.ADMIN_ANNOUNCEMENTS, label: 'Announcements', icon: 'megaphone', phase: 'Phase 05' },
        { route: ROUTES.ADMIN_TICKETS, label: 'Support Tickets', icon: 'ticket', phase: 'Phase 05', badgeKey: 'openTickets' },
        { route: ROUTES.ADMIN_CAMPUS_INFO, label: 'Campus Information', icon: 'map-pin', phase: 'Phase 05' }
      ]
    },
    {
      section: 'System',
      items: [
        { route: ROUTES.ADMIN_SETTINGS, label: 'Settings', icon: 'sliders-horizontal', phase: 'Phase 05' }
      ]
    }
  ]
});

/**
 * Flatten route metadata for breadcrumbs and route lookup.
 */
export function getRouteMeta(route) {
  for (const [role, sections] of Object.entries(ROLE_NAVIGATION)) {
    for (const section of sections) {
      for (const item of section.items) {
        if (item.route === route) {
          return { ...item, role, section: section.section };
        }
      }
    }
  }
  return null;
}

export function getDefaultRouteForRole(role) {
  const sections = ROLE_NAVIGATION[role];
  if (sections && sections[0]?.items[0]) {
    return sections[0].items[0].route;
  }
  return ROUTES.STUDENT_DASHBOARD;
}
