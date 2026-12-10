# API Endpoint Inventory — Smart Campus PHP REST Backend

**Base URL:** `/api` (Apache mod_rewrite -> `api/index.php`)  
**Content-Type:** `application/json; charset=utf-8`  
**Credentials:** `credentials: 'include'` (PHP `PHPSESSID` `HttpOnly` cookie)  
**CSRF Header:** `X-CSRF-Token` required on all `POST`, `PUT`, `PATCH`, `DELETE` requests (except `POST /api/auth/login` if bootstrapped before session, or bootstrapped via `GET /api/auth/csrf`).

---

## 1. Standard Response Envelopes

**Success (`200` / `201`):**
```json
{
  "ok": true,
  "status": 200,
  "data": {},
  "timestamp": "2026-12-09T12:30:00Z"
}
```

**Error (`400`–`500`):**
```json
{
  "ok": false,
  "status": 422,
  "error": "Human-readable error message",
  "code": "VALIDATION_ERROR",
  "fields": {
    "email": "Optional per-field error message"
  }
}
```

---

## 2. Public & Authentication Endpoints (8 Endpoints)

| # | Method | Path | Auth / Role | Maps To JS Service Method | Request / Query | Response `data` |
| :- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `GET` | `/api/auth/csrf` | Public | *(New — apiClient bootstrap)* | — | `{ csrfToken }` |
| 2 | `POST` | `/api/auth/login` | Public | `authService.demoLogin` | `{ identifier, password, role, rememberMe }` | `{ user, session }` |
| 3 | `POST` | `/api/auth/register` | Public (if `allowStudentSelfRegistration`) | `authService.demoRegister` | `{ fullName, email, rollNumber, departmentId, courseId, semester, password }` | `{ student }` (`201`) |
| 4 | `POST` | `/api/auth/forgot-password` | Public | `authService.demoPasswordRecovery` | `{ email }` | `{ message }` |
| 5 | `POST` | `/api/auth/reset-password` | Public *(New)* | *(Completes forgot-password)* | `{ token, password }` | `{ reset: true }` |
| 6 | `GET` | `/api/auth/session` | Authenticated | `authService.getCurrentUser` | — | `{ authenticated, user }` (or `null` / `401`) |
| 7 | `POST` | `/api/auth/logout` | Authenticated | `authService.logout` | — | `{ loggedOut: true }` |
| 8 | `POST` | `/api/auth/change-password` | Authenticated *(New)* | *(StudentSettingsView form)* | `{ currentPassword, newPassword }` | `{ updated: true }` |

### Public Bootstrap Endpoints (For Login & Registration Views) (3 Endpoints)
| # | Method | Path | Auth / Role | Maps To JS Service Method | Response `data` |
| :- | :--- | :--- | :--- | :--- | :--- |
| 9 | `GET` | `/api/public/config` | Public | `settingsService.getSystemConfig` (on login/register) | `{ allowStudentSelfRegistration, institutionName, academicTerm }` |
| 10 | `GET` | `/api/public/departments` | Public | `departmentService.getAll` (on register) | Active `departments[]` (`id`, `code`, `name`) |
| 11 | `GET` | `/api/public/courses` | Public | `academicService.getCourses` (on register) | Active `courses[]` (`id`, `code`, `name`, `departmentId`, `totalSemesters`) |

---

## 3. Shared Authenticated Endpoints (7 Endpoints)

| # | Method | Path | Auth / Role | Maps To JS Service Method | Request / Query | Response `data` |
| :- | :--- | :--- | :--- | :--- | :--- | :--- |
| 12 | `GET` | `/api/announcements` | Student / Faculty / Admin | `announcementService.getAll` | `?category=&search=&status=` | Filtered `announcements[]` with `readByUserIds` / `isRead` |
| 13 | `POST` | `/api/announcements/{id}/read` | Student / Faculty / Admin | `announcementService.markAsRead` | — | Updated announcement / `{ id, read: true }` |
| 14 | `GET` | `/api/campus/resources` | Authenticated | `campusService.getCampusInfo` / `getResources` | — | `{ importantContacts, academicCalendar, libraryInfo, facilities, studentServices, departments }` (`Published` only) |
| 15 | `GET` | `/api/campus/events` | Authenticated | `campusService.getEvents` | — | Published `academicCalendar[]` sorted by `date ASC` |
| 16 | `GET` | `/api/user/preferences` | Authenticated | `settingsService.getPreferences` | — | `{ emailNotifs, announcementAlerts, attendanceReminders, ticketUpdates, eventNotifs, largeText, reducedMotion }` |
| 17 | `PATCH` | `/api/user/preferences` | Authenticated | `settingsService.savePreferences` | Partial preferences object | Updated preferences object |
| 18 | `POST` | `/api/user/preferences/reset` | Authenticated | `settingsService.resetPreferences` | — | Default preferences object |

*(Note: `/api/student/preferences` may be aliased to `/api/user/preferences` for backward contract compatibility.)*

---

## 4. Student Portal Endpoints (11 Endpoints)

*Guard: `$_SESSION['role'] === 'student'`; `studentId` derived strictly from `$_SESSION['user_id']`.*

| # | Method | Path | Maps To JS Service Method | Request / Query | Response `data` |
| :- | :--- | :--- | :--- | :--- | :--- |
| 19 | `GET` | `/api/student/profile` | `studentService.getProfile` | — | Joined student + dept + course |
| 20 | `PATCH` | `/api/student/profile` | `studentService.updateProfile` | `{ name, email, phone, dateOfBirth, address, emergencyContact }` | Updated student profile |
| 21 | `GET` | `/api/student/subjects` | `academicService.getSubjects` | — | Enrolled `subjects[]` with `facultyId`, `facultyName`, `courseCode` |
| 22 | `GET` | `/api/student/marks` | `academicService.getMarks` | `?semester=&assessmentName=` | Published marks (`obtainedMarks: null` if missing) |
| 23 | `GET` | `/api/student/timetable` | `academicService.getTimetable` | `?day=` | Mon–Sat slots for student's `courseId` & `semester` |
| 24 | `GET` | `/api/student/attendance` | `attendanceService.getStudentRecords` | `?subjectId=&dateFrom=&dateTo=&status=` | Chronological session records |
| 25 | `GET` | `/api/student/attendance/summary` | `attendanceService.getStudentSummary` | `?subjectId=&dateFrom=&dateTo=` | `{ threshold, totalConducted, totalAttended, totalMissed, overallPercentage, isBelowThreshold, bySubject[] }` |
| 26 | `GET` | `/api/student/support-tickets` | `ticketService.getAll` | `?status=&search=` | Student's own `supportTickets[]` with `replies[]` |
| 27 | `POST` | `/api/student/support-tickets` | `ticketService.create` | `{ category, subject, description, priority }` | Created ticket (`201`) |
| 28 | `GET` | `/api/student/support-tickets/{id}` | `ticketService.getDetails` | — | Ticket + `replies[]` + `statusHistory[]` (`403` if not owner) |
| 29 | `POST` | `/api/student/support-tickets/{id}/reply` | `ticketService.addReply` | `{ message }` | Created reply (`201`, `403` if not owner, `409` 5s dedup) |

---

## 5. Faculty Portal Endpoints (17 Endpoints)

*Guard: `$_SESSION['role'] === 'faculty'`; `facultyId` derived from `$_SESSION['user_id']`; ownership checked against `faculty_assignments`.*

| # | Method | Path | Maps To JS Service Method | Request / Query | Response `data` |
| :- | :--- | :--- | :--- | :--- | :--- |
| 30 | `GET` | `/api/faculty/profile` | `facultyService.getProfile` | — | Faculty + dept + `assignments[]` + `schedule[]` |
| 31 | `PATCH` | `/api/faculty/profile` | `facultyService.updateProfile` | `{ name, email, phone, officeRoom, officeHours, specialization }` | Updated faculty profile |
| 32 | `GET` | `/api/faculty/dashboard` | `facultyService.getDashboardSummary` | — | Counts, `todaysSchedule`, `pendingAttendance`, `draftAssessments`, `classAttendanceOverview`, `recentActivity` |
| 33 | `GET` | `/api/faculty/classes` | `facultyService.getAssignedClasses` | — | Assigned classes with `enrolledCount`, `averageAttendance`, `weeklySchedule` |
| 34 | `GET` | `/api/faculty/classes/{subjectId}` | `facultyService.getClassDetails` | — | `{ assignment, subject, course, enrolledStudents, timetable, recentSessions, assessments }` |
| 35 | `GET` | `/api/faculty/students` | `facultyService.getAssignedStudents` | `?subjectId=&courseId=&semester=&search=` | Scoped enrolled students with attendance % |
| 36 | `GET` | `/api/faculty/students/{studentId}` | `facultyService.getStudentScopedDetails` | — | `{ academicIdentity, subjectStats, publishedMarks }` (`403` if not in assigned class) |
| 37 | `GET` | `/api/faculty/attendance/sessions` | `attendanceService.getClassSessions` | `?subjectId=&date=` | `[{ sessionSlot, isScheduled, alreadyMarked }]` |
| 38 | `GET` | `/api/faculty/attendance` | `attendanceService.getSessionRecords` | `?subjectId=&date=&sessionSlot=` | `{ existingSession, canEditExisting, students[] }` |
| 39 | `PUT` | `/api/faculty/attendance` | `attendanceService.saveSessionRecords` | `{ subjectId, date, sessionSlot, records: [{ studentId, status }] }` | `{ session, updated }` |
| 40 | `GET` | `/api/faculty/assessments` | `academicService.getAssessments` | `?subjectId=&status=` | Assessments with `enrolledCount`, `completedCount`, `missingCount` |
| 41 | `POST` | `/api/faculty/assessments` | `academicService.createAssessment` | `{ subjectId, title, category, maxMarks }` | Created `Draft` assessment (`201`) |
| 42 | `GET` | `/api/faculty/assessments/{id}/marks` | `academicService.getAssessmentMarksEntry` | — | `{ assessment, subject, rows[] }` |
| 43 | `PUT` | `/api/faculty/assessments/{id}/marks` | `academicService.saveMarksDraft` | `{ entries: [{ studentId, obtainedMarks }] }` | `{ savedCount }` |
| 44 | `POST` | `/api/faculty/assessments/{id}/publish` | `academicService.publishResults` | — | Published assessment (`422` if any enrolled student has `null` marks) |
| 45 | `POST` | `/api/faculty/announcements` | `announcementService.create` / `createDraft` | `{ title, content, category, priority, audience, targetSubjectIds, status }` | Created notice (`201`) |
| 46 | `PATCH` | `/api/faculty/announcements/{id}` | `announcementService.updateDraft` | Partial draft fields | Updated draft |
| 47 | `POST` | `/api/faculty/announcements/{id}/publish` | `announcementService.publish` | — | Published notice |
| 48 | `DELETE` | `/api/faculty/announcements/{id}` | `announcementService.remove` | — | `{ deletedId }` (author's own Draft only) |

---

## 6. Administrator Command Centre Endpoints (39 Endpoints)

*Guard: `$_SESSION['role'] === 'admin'`; CSRF required on all mutations; transactional DB writes + `activity_logs`.*

### 6.1 Dashboard, Activity & Settings
| # | Method | Path | Maps To JS Service Method | Request / Query |
| :- | :--- | :--- | :--- | :--- |
| 49 | `GET` | `/api/admin/dashboard` | `adminService.getDashboardSummary` | `?departmentId=&dateFrom=&dateTo=` |
| 50 | `GET` | `/api/admin/activity` | `adminService.getActivity` | `?page=&limit=` |
| 51 | `GET` | `/api/admin/settings` | `settingsService.getSystemConfig` | — |
| 52 | `PATCH` | `/api/admin/settings` | `settingsService.updateSystemConfig` | Partial `systemConfig` fields |
| 53 | `PATCH` | `/api/admin/profile` | `settingsService.updateAdminProfile` | `{ name, email }` |
| 54 | `PATCH` | `/api/admin/users/{id}/status` | `authService.setAccountStatus` | `{ status }` (sole-admin lock) |

### 6.2 Student & Faculty Management
| # | Method | Path | Maps To JS Service Method | Request / Query |
| :- | :--- | :--- | :--- | :--- |
| 55 | `GET` | `/api/admin/students` | `studentService.getAll` | `?departmentId=&courseId=&semester=&status=&search=` |
| 56 | `POST` | `/api/admin/students` | `studentService.create` | `{ name, email, rollNumber, departmentId, courseId, semester, section, ... }` |
| 57 | `GET` | `/api/admin/students/{id}` | `studentService.getFullDetails` | Full student dossier |
| 58 | `PATCH` | `/api/admin/students/{id}` | `studentService.update` | Student fields |
| 59 | `PATCH` | `/api/admin/students/{id}/status` | `studentService.setStatus` / `archive` | `{ status }` |
| 60 | `GET` | `/api/admin/faculty` | `facultyService.getAll` | `?departmentId=&status=&search=` |
| 61 | `POST` | `/api/admin/faculty` | `facultyService.create` | `{ name, email, facultyCode, departmentId, designation, phone, officeRoom, status }` |
| 62 | `GET` | `/api/admin/faculty/{id}` | `facultyService.getProfile` | Joined faculty + assignments + schedule |
| 63 | `PATCH` | `/api/admin/faculty/{id}` | `facultyService.update` | Faculty fields |
| 64 | `PATCH` | `/api/admin/faculty/{id}/status` | `facultyService.setStatus` / `archive` | `{ status }` |
| 65 | `POST` | `/api/admin/assignments` | `facultyService.assignClass` | `{ facultyId, subjectId, section }` |
| 66 | `DELETE` | `/api/admin/assignments/{id}` | `facultyService.removeAssignment` | — |

### 6.3 Academic Structure & Scheduling
| # | Method | Path | Maps To JS Service Method | Request / Query |
| :- | :--- | :--- | :--- | :--- |
| 67 | `GET` | `/api/admin/departments` | `departmentService.getAll` | — |
| 68 | `POST` | `/api/admin/departments` | `departmentService.save` (create) | `{ code, name, headName, email, phone, building }` |
| 69 | `PATCH` | `/api/admin/departments/{id}` | `departmentService.save` (update) | Partial department fields |
| 70 | `POST` | `/api/admin/departments/{id}/archive` | `departmentService.archive` | `409` if active children exist |
| 71 | `GET` | `/api/admin/courses` | `academicService.getCourses` | — |
| 72 | `POST` | `/api/admin/courses` | `departmentService.saveCourse` (create) | `{ code, name, departmentId, durationYears, totalSemesters }` |
| 73 | `PATCH` | `/api/admin/courses/{id}` | `departmentService.saveCourse` (update) | Partial course fields |
| 74 | `POST` | `/api/admin/courses/{id}/archive` | `departmentService.archiveCourse` | `409` if active subjects/students exist |
| 75 | `GET` | `/api/admin/subjects` | `academicService.getSubjects` | `?courseId=&semester=` |
| 76 | `POST` | `/api/admin/subjects` | `departmentService.saveSubject` (create) | `{ code, name, courseId, semester, credits, subjectType, overview }` |
| 77 | `PATCH` | `/api/admin/subjects/{id}` | `departmentService.saveSubject` (update) | Partial subject fields |
| 78 | `POST` | `/api/admin/subjects/{id}/archive` | `departmentService.archiveSubject` | `409` if active enrollments/assignments exist |
| 79 | `GET` | `/api/admin/classes` | `academicService.getClasses` | — |
| 80 | `POST` | `/api/admin/classes` | `academicService.createClass` | `{ subjectId, section, academicSession }` |
| 81 | `GET` | `/api/admin/enrollments` | `academicService.getEnrollments` | — |
| 82 | `POST` | `/api/admin/enrollments` | `academicService.addEnrollment` | `{ studentId, subjectId }` |
| 83 | `DELETE` | `/api/admin/enrollments/{id}` | `academicService.removeEnrollment` | — |
| 84 | `GET` | `/api/admin/timetable` | `academicService.getTimetable` | `?courseId=&semester=&facultyId=&day=` |
| 85 | `POST` | `/api/admin/timetable` | `academicService.saveTimetableSlot` (create) | `{ day, startTime, endTime, subjectId, facultyId, room }` |
| 86 | `PATCH` | `/api/admin/timetable/{id}` | `academicService.saveTimetableSlot` (update) | Partial slot fields |
| 87 | `DELETE` | `/api/admin/timetable/{id}` | `academicService.removeTimetableSlot` | — |
| 88 | `GET` | `/api/admin/assessments` | `academicService.getAssessments` | `?subjectId=&status=` |
| 89 | `POST` | `/api/admin/assessments` | `academicService.createAssessment` | `{ subjectId, facultyId, title, category, maxMarks }` |

### 6.4 Attendance, Announcements, Support & Campus Info
| # | Method | Path | Maps To JS Service Method | Request / Query |
| :- | :--- | :--- | :--- | :--- |
| 90 | `GET` | `/api/admin/attendance` | `attendanceService.getInstitutionSummary` | `?departmentId=&subjectId=&dateFrom=&dateTo=` |
| 91 | `GET` | `/api/admin/attendance/{sessionId}` | `attendanceService.getSessionDetails` | — |
| 92 | `POST` | `/api/admin/attendance/{sessionId}/correct` | `attendanceService.adminCorrectRecord` | `{ studentId, newStatus, reason }` |
| 93 | `GET` | `/api/admin/announcements` | `announcementService.getAll` | `?status=&category=&search=` |
| 94 | `POST` | `/api/admin/announcements` | `announcementService.create` / `createDraft` | `{ title, content, category, priority, audience, targetDepartmentId, targetCourseId, targetSubjectIds, isPinned, status }` |
| 95 | `PATCH` | `/api/admin/announcements/{id}` | `announcementService.update` | Partial announcement (e.g., `isPinned`, content) |
| 96 | `POST` | `/api/admin/announcements/{id}/publish` | `announcementService.publish` | — |
| 97 | `POST` | `/api/admin/announcements/{id}/archive` | `announcementService.archive` | — |
| 98 | `GET` | `/api/admin/support-tickets` | `ticketService.getAll` | `?status=&category=&departmentId=&search=` |
| 99 | `GET` | `/api/admin/support-tickets/{id}` | `ticketService.getDetails` | — |
| 100 | `POST` | `/api/admin/support-tickets/{id}/reply` | `ticketService.addReply` | `{ message }` |
| 101 | `PATCH` | `/api/admin/support-tickets/{id}/status` | `ticketService.updateStatus` | `{ status }` |
| 102 | `GET` | `/api/admin/campus-resources` | `campusService.getAllAdmin` | — |
| 103 | `POST` | `/api/admin/campus-resources` | `campusService.saveResource` (create) | `{ kind, title, email, phone, hours, location, description, facilityAvailability, status }` |
| 104 | `PATCH` | `/api/admin/campus-resources/{kind}/{id}` | `campusService.saveResource` / `setResourceStatus` | Partial resource or `{ status }` |
| 105 | `POST` | `/api/admin/events` | `campusService.saveEvent` (create) | `{ title, category, date, endDate, description, targetAudience, status }` |
| 106 | `PATCH` | `/api/admin/events/{id}` | `campusService.saveEvent` / `setResourceStatus` | Partial event fields |

**Total Endpoints Identified:** **106** REST endpoints (including 8 auth, 3 public bootstrap, 7 shared, 11 student, 19 faculty, and 58 admin endpoints).

