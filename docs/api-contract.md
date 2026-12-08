# Consolidated Frontend-to-PHP API Contract — Smart Campus

**Revision:** Phase 07 Final Handover Specification  
**Scope:** Strictly Frontend Mock Integration Specification for PHP 8+ / MySQL Backend  
**Provisional Status Notice:** All endpoint paths, JSON schemas, and policy toggles documented below represent provisional frontend expectations based on the completed JS service layer and may be adjusted cleanly by the backend engineer as long as the `{ ok, status, data, error, code }` envelope and UI-consumed field names remain consistent.

> **CRITICAL SECURITY NOTICE:**  
> All authentication, `localStorage` (`smart_campus_db_v6`), `sessionStorage`, `DEMO_PASSWORD`, demo route guards, and mock service validations exist **strictly for frontend UI demonstration**. The PHP backend must independently enforce authentication, role authorization, input validation, prepared SQL queries, CSRF verification, and audit trails on every endpoint.

---

## 1. Standard Conventions

### 1.1 Transport Wrapper
- **Frontend Adapter:** [`assets/js/services/apiClient.js`](../assets/js/services/apiClient.js)
- Replace `simulateRequest(...)` inside `assets/js/services/*.js` with `fetch('/api/...', { credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken } })`.
- Do **not** point requests at nonexistent endpoints before PHP endpoints are deployed.

### 1.2 Standard Envelopes
**Success (`200 OK` / `201 Created`):**
```json
{
  "ok": true,
  "status": 200,
  "data": {},
  "timestamp": "2026-12-09T03:00:00Z"
}
```
**Error (`400`–`500`):**
```json
{
  "ok": false,
  "status": 422,
  "error": "Human-readable validation or business error",
  "code": "VALIDATION_ERROR",
  "fields": {
    "email": "Optional per-field message"
  }
}
```

### 1.3 HTTP Status Codes
| Code | Error Code | Usage |
| :--- | :--- | :--- |
| `400` | `INVALID_REQUEST`, `MISSING_FIELDS` | Malformed JSON body or missing required query/body fields |
| `401` | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` | Missing/expired PHP `$_SESSION` or wrong email/password |
| `403` | `FORBIDDEN`, `ROLE_MISMATCH`, `ACCOUNT_RESTRICTED` | Insufficient role, `Inactive`/`Archived`/`Pending Approval` account, sole-admin lock, cross-student access, or policy restriction |
| `404` | `NOT_FOUND` | Requested entity ID does not exist |
| `409` | `CONFLICT`, `DUPLICATE_EMAIL`, `DUPLICATE_ROLL`, `DUPLICATE_SUBMISSION` | Duplicate identity/code, timetable clash, active child dependency blocking archive, or duplicate rapid mutation |
| `422` | `VALIDATION_ERROR`, `INVALID_RELATIONSHIP` | Invalid `departmentId -> courseId -> semester`, out-of-range marks, missing marks on publish, future attendance date, `endDate < date`, empty correction reason |
| `500` | `SERVICE_ERROR` | Unhandled server/MySQL error |

---

## 2. Authentication Endpoints (`authService.js`)

| Method | Path | Purpose | Role | Mock Service Method | Related Entities |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Verify credentials, check `Active`/`Provisional` status, issue PHP session | Public | `authService.demoLogin` | `users`, `students`, `faculty` |
| `POST` | `/api/auth/register` | Create `Provisional` or `Pending Approval` student when `allowStudentSelfRegistration = true` | Public | `authService.demoRegister` | `users`, `students`, `departments`, `courses` |
| `POST` | `/api/auth/forgot-password` | Generate hashed single-use reset token without leaking email existence | Public | `authService.demoPasswordRecovery` | `users` |
| `GET` | `/api/auth/session` | Return active authenticated user hydrated from `$_SESSION` and live DB status | Authenticated | `authService.getCurrentUser` | `users`, `students`, `faculty` |
| `POST` | `/api/auth/logout` | Destroy server session and expire cookies | Authenticated | `authService.logout` | `users` |

#### Key Login Example (`POST /api/auth/login`)
- **Request:** `{ "identifier": "student@smartcampus.demo", "password": "plaintext-over-https", "role": "student", "rememberMe": false }`
- **Response (`200`):** `{ "ok": true, "data": { "user": { "id": "USR-STU-001", "role": "student", "name": "Aarav Mehta", "email": "student@smartcampus.demo", "institutionalId": "HITS-2024-0101", "status": "Active" } } }`
- **Validation & Errors:** `400` missing fields, `401` invalid password (`password_verify()`), `403` role mismatch or restricted status.

#### Key Registration Example (`POST /api/auth/register`)
- **Request:** `{ "fullName": "Ananya Kulkarni", "email": "ananya@campus.edu.sim", "rollNumber": "CSE-26-0412", "departmentId": "DEPT-CS", "courseId": "CRS-BTCS", "semester": 1, "password": "Password123!" }`
- **Response (`201`):** `{ "ok": true, "data": { "student": { "id": "STU-008", "name": "Ananya Kulkarni", "rollNumber": "CSE-26-0412", "departmentId": "DEPT-CS", "courseId": "CRS-BTCS", "semester": 1, "status": "Provisional" } } }`
- **Validation & Errors:** `403` registration disabled, `409` duplicate email/roll, `422` invalid dept/course/semester. Force `role = 'student'` server-side and hash password with `password_hash()`.

---

## 3. Student Portal Endpoints

> **Server Guard:** All `/api/student/*` routes require `$_SESSION['role'] === 'student'` and derive `studentId` strictly from `$_SESSION['user_id']`.

| Method | Path | Purpose | Role | Mock Service Method | Entities |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/student/profile` | Fetch joined student profile, dept, and course | Student | `studentService.getProfile` | `students`, `departments`, `courses` |
| `PATCH` | `/api/student/profile` | Update permitted contact fields (`name`, `email`, `phone`, `dateOfBirth`, `address`, `emergencyContact`) | Student | `studentService.updateProfile` | `students`, `users` |
| `GET` | `/api/student/subjects` | List enrolled subjects joined with assigned faculty | Student | `academicService.getSubjects` | `enrollments`, `subjects`, `facultyAssignments`, `faculty` |
| `GET` | `/api/student/marks?semester=&assessmentName=` | List **only** `published = true` assessment marks (`obtainedMarks: null` if missing) | Student | `academicService.getMarks` | `marks`, `assessments`, `subjects` |
| `GET` | `/api/student/timetable?day=` | Weekly Mon–Sat class slots matching student's course & semester | Student | `academicService.getTimetable` | `timetables`, `subjects`, `faculty` |
| `GET` | `/api/student/attendance?subjectId=&dateFrom=&dateTo=&status=` | Chronological session records for signed-in student | Student | `attendanceService.getStudentRecords` | `attendance`, `subjects`, `faculty` |
| `GET` | `/api/student/attendance/summary?subjectId=` | Aggregated `totalAttended / totalConducted * 100` vs `lowAttendanceThreshold` | Student | `attendanceService.getStudentSummary` | `attendance`, `systemConfig` |
| `GET` | `/api/announcements?category=&search=` | Published announcements filtered to recipient scope + `readByUserIds` | Student / Faculty | `announcementService.getAll` | `announcements`, `enrollments`, `students` |
| `POST` | `/api/announcements/{id}/read` | Idempotently mark notice as read for authenticated user | Student / Faculty | `announcementService.markAsRead` | `announcements` |
| `GET` | `/api/student/support-tickets?status=&search=` | List student's own support requests | Student | `ticketService.getAll` | `supportTickets` |
| `POST` | `/api/student/support-tickets` | Create new ticket (`category`, `subject`, `description`, `priority`) with initial `Open` status & history | Student | `ticketService.create` | `supportTickets`, `activityLogs` |
| `GET` | `/api/student/support-tickets/{id}` | Ticket detail + `replies[]` + `statusHistory[]` (owner only; `403` otherwise) | Student | `ticketService.getDetails` | `supportTickets`, `supportReplies` |
| `GET` | `/api/campus/resources` | Published institutional contacts, library info, facilities, and student services | Authenticated | `campusService.getCampusInfo` | `campusInfo`, `departments` |
| `GET` | `/api/campus/events` | Published academic calendar events sorted chronologically | Authenticated | `campusService.getEvents` | `campusInfo.academicCalendar` |
| `GET` / `PATCH` | `/api/student/preferences` | Read/save non-sensitive UI & accessibility preferences (`largeText`, `reducedMotion`, notifications) | Authenticated | `settingsService.getPreferences` / `updateUserPreferences` | `userPreferences` |

#### Key Student Support Create Example (`POST /api/student/support-tickets`)
- **Request:** `{ "category": "Technical", "subject": "LMS SSO timeout", "description": "Fails after redirect on mobile browser.", "priority": "High" }`
- **Response (`201`):** `{ "ok": true, "data": { "id": "TKT-1045", "studentId": "STU-001", "category": "Technical", "subject": "LMS SSO timeout", "status": "Open", "priority": "High", "createdAt": "2026-12-09T04:00:00Z", "statusHistory": [{ "status": "Open", "changedBy": "Aarav Mehta", "role": "student" }] } }`
- **Validation:** `subject` (5–120 chars), `description` (10–1000 chars); force `studentId` from session. Errors: `422` validation, `409` duplicate rapid submission.

---

## 4. Faculty Portal Endpoints

> **Server Guard:** Require `$_SESSION['role'] === 'faculty'` and verify `facultyId` owns target `(subjectId)` inside `facultyAssignments` (`403 Forbidden` otherwise).

| Method | Path | Purpose | Role | Mock Service Method | Entities |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/faculty/profile` | Joined faculty profile, dept, assigned classes & weekly timetable | Faculty | `facultyService.getProfile` | `faculty`, `departments`, `facultyAssignments` |
| `PATCH` | `/api/faculty/profile` | Update permitted contact fields (`name`, `email`, `phone`, `officeRoom`, `officeHours`, `specialization`) | Faculty | `facultyService.updateProfile` | `faculty`, `users` |
| `GET` | `/api/faculty/dashboard` | Live counts (`assignedClassesCount`, `assignedStudentsCount`, `pendingAttendanceCount`, `draftAssessmentsCount`) | Faculty | `facultyService.getDashboardSummary` | `facultyAssignments`, `enrollments`, `attendance`, `assessments` |
| `GET` | `/api/faculty/classes` / `/api/faculty/classes/{subjectId}` | Assigned courses/sections with attendance overview & timetable | Faculty | `facultyService.getAssignedClasses` / `getClassDetails` | `facultyAssignments`, `subjects`, `timetables` |
| `GET` | `/api/faculty/students?subjectId=&search=` | Scoped enrolled students across faculty's assigned classes | Faculty | `facultyService.getAssignedStudents` / `getStudentScopedDetails` | `enrollments`, `students`, `attendance`, `marks` |
| `GET` | `/api/faculty/attendance?subjectId=&date=&sessionSlot=` | Load enrolled student roster & existing statuses (`null` if unmarked) | Faculty | `attendanceService.getClassSessions` / `getSessionRecords` | `attendance`, `enrollments`, `students` |
| `PUT` | `/api/faculty/attendance` | Submit or edit session attendance records (`Present`/`Absent` only; reject future dates) | Faculty | `attendanceService.saveSessionRecords` | `attendance`, `systemConfig`, `activityLogs` |
| `GET` | `/api/faculty/assessments?subjectId=` | List assessments created for assigned subjects | Faculty | `academicService.getAssessments` | `assessments`, `marks` |
| `POST` | `/api/faculty/assessments` | Create assessment in `Draft` status (requires `allowFacultyCreateAssessment`) | Faculty | `academicService.createAssessment` | `assessments`, `facultyAssignments` |
| `GET` | `/api/faculty/assessments/{id}/marks` | Load enrolled student marks entry table | Faculty | `academicService.getAssessmentMarksEntry` | `assessments`, `enrollments`, `marks` |
| `PUT` | `/api/faculty/assessments/{id}/marks` | Save draft marks (`0 <= obtainedMarks <= maxMarks` or `null` Missing) | Faculty | `academicService.saveMarksDraft` | `marks`, `enrollments` |
| `POST` | `/api/faculty/assessments/{id}/publish` | Publish marks cleanly to students once no enrolled student has `null` | Faculty | `academicService.publishResults` | `assessments`, `marks`, `activityLogs` |
| `POST` / `PATCH` / `POST /publish` | `/api/faculty/announcements*` | Draft/publish notices scoped strictly to `Faculty` or assigned `Class` (`targetSubjectIds`) | Faculty | `announcementService.create` / `publish` | `announcements`, `facultyAssignments` |

#### Key Attendance Submit Example (`PUT /api/faculty/attendance`)
- **Request:** `{ "subjectId": "SUB-CS501", "date": "2026-12-08", "sessionSlot": "09:00 - 10:00", "records": [{ "studentId": "STU-001", "status": "Present" }, { "studentId": "STU-002", "status": "Absent" }] }`
- **Response (`200`):** `{ "ok": true, "data": { "session": { "id": "ATT-201", "subjectId": "SUB-CS501", "date": "2026-12-08", "sessionSlot": "09:00 - 10:00", "records": [...] }, "updated": false } }`
- **Validation:** `403` unassigned class or `allowFacultyAttendanceEdit = false` on update, `422` future date or unmarked student (`status NOT IN ('Present','Absent')`), `409` duplicate rapid submit.

---

## 5. Administrator Command Centre Endpoints

> **Server Guard:** Require `$_SESSION['role'] === 'admin'`, validate `X-CSRF-Token`, execute relational mutations inside MySQL transactions, and record immutable audit entries.

| Method | Path | Purpose | Mock Service Method | Entities |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard?departmentId=&dateFrom=&dateTo=` | Active KPIs, `threshold`, department enrollment/attendance series, ticket distribution, pending counts | `adminService.getDashboardSummary` | `students`, `faculty`, `departments`, `courses`, `attendance`, `supportTickets` |
| `GET` | `/api/admin/activity` | Institutional demonstration/audit log timeline | `adminService.getActivity` | `activityLogs` |
| `GET`/`POST`/`GET {id}`/`PATCH {id}`/`PATCH {id}/status` | `/api/admin/students*` | Student CRUD, full academic dossier drawer, `Active`/`Inactive`/`Archived`/`Pending Approval` status sync | `studentService.*` | `students`, `users`, `enrollments`, `attendance`, `marks`, `supportTickets` |
| `GET`/`POST`/`PATCH {id}`/`PATCH {id}/status` | `/api/admin/faculty*` | Faculty CRUD & account status management | `facultyService.getAll`/`create`/`update`/`setStatus` | `faculty`, `users` |
| `POST`/`DELETE` | `/api/admin/assignments*` | Assign faculty to subject/section (dept match + conflict check) & non-destructive removal | `facultyService.assignClass`/`removeAssignment` | `facultyAssignments`, `timetables` |
| `GET`/`POST`/`PATCH`/`POST /archive` | `/api/admin/departments*`, `/courses*`, `/subjects*` | Academic hierarchy CRUD with `409` archival block when active child entities exist | `departmentService.*` | `departments`, `courses`, `subjects` |
| `GET`/`POST` | `/api/admin/classes`, `/api/admin/enrollments*` | Cohort creation and unique `(studentId, subjectId)` enrollment control | `academicService.*Classes` / `*Enrollment*` | `classes`, `enrollments` |
| `GET`/`POST`/`PATCH`/`DELETE` | `/api/admin/timetable*` | Schedule management rejecting time/faculty/room/cohort conflicts without mutating historical attendance | `academicService.getTimetable`/`saveTimetableSlot`/`removeTimetableSlot` | `timetables`, `subjects`, `faculty` |
| `GET` | `/api/admin/assessments` | Overview of Draft and Published assessments across all faculty | `academicService.getAssessments` | `assessments`, `subjects`, `faculty` |
| `GET`/`POST /correct` | `/api/admin/attendance*` | Institutional summary, missing today slots, audited correction requiring `reason` (>= 5 chars) | `attendanceService.getInstitutionSummary`/`getSessionDetails`/`adminCorrectRecord` | `attendance`, `attendanceCorrections` |
| `GET`/`POST`/`PATCH`/`POST /publish`/`/archive` | `/api/admin/announcements*` | Campus-wide & targeted (`Department`, `Course`, `Class`, `Students`, `Faculty`) broadcast control | `announcementService.*` | `announcements` |
| `GET`/`GET {id}`/`POST /reply`/`PATCH /status` | `/api/admin/support-tickets*` | Department-filtered ticket queue, replies (5s dedup), `statusHistory`, `allowTicketReopen` check | `ticketService.*` | `supportTickets`, `supportReplies` |
| `GET`/`POST`/`PATCH` | `/api/admin/campus-resources`, `/api/admin/events` | Contacts, library, facilities, student services, calendar CRUD (`Draft`/`Published`/`Archived`, `endDate >= date`) | `campusService.*` | `campusInfo` |
| `GET`/`PATCH` | `/api/admin/settings`, `/api/admin/profile`, `/api/admin/users/{id}/status` | Institutional identity, provisional policy flags, sole-admin lock (`authService.setAccountStatus`) | `settingsService.*`, `authService.setAccountStatus` | `systemConfig`, `users` |

#### Key Admin Student Create Example (`POST /api/admin/students`)
- **Request:** `{ "name": "Priya Nair", "email": "priya@campus.edu.sim", "rollNumber": "CSE-24-0199", "departmentId": "DEPT-CS", "courseId": "CRS-BTCS", "semester": 5, "section": "A" }`
- **Response (`201`):** `{ "ok": true, "data": { "id": "STU-009", "name": "Priya Nair", "rollNumber": "CSE-24-0199", "status": "Active", "enrolledAt": "2026-12-09" } }`
- **Validation:** `409` duplicate email/roll, `422` invalid `departmentId -> courseId -> semester`.
