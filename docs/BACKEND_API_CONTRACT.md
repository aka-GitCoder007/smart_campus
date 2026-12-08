# Backend Handover & API Contract — Smart Campus

**Scope:** Frontend-to-PHP/MySQL Integration Specification  
**Current Revision:** Phase 06 — Consolidated Cross-Role Contract (Auth, Student, Faculty & Admin)

> **CRITICAL SECURITY & SCOPE NOTICE:**  
> All authentication, `localStorage` (`sc_db_v6`), `sessionStorage`, password checks, mock activity logs, same-origin `BroadcastChannel` tab synchronization, and frontend route/service checks are **UI demonstration simulation ONLY**. The PHP/MySQL backend must independently enforce authentication, server-side authorization, CSRF validation, relational constraints, password hashing (`password_hash`/`password_verify`), and immutable audit logging on every endpoint.

---

## 1. Frontend Service Integration Point

- **Primary File:** [`assets/js/services/authService.js`](../assets/js/services/authService.js)
- **Transport Helper:** [`assets/js/services/apiClient.js`](../assets/js/services/apiClient.js)

When connecting to the PHP backend:
1. Replace `simulateRequest(...)` calls inside `authService` with `fetch('/api/auth/...', { credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken } })`.
2. Remove `DEMO_PASSWORD` and client-side demo credential autofill for production builds.
3. Rely on `GET /api/auth/session` (backed by PHP `$_SESSION`) rather than reading `sessionStorage`/`localStorage` for identity.

---

## 2. Standard Response & Error Envelopes

### HTTP Status Code Conventions

| Status | Meaning | Typical Trigger |
| :--- | :--- | :--- |
| `200 OK` / `201 Created` | Success | Valid read or state mutation completed |
| `400 Bad Request` | Invalid request | Missing required parameters or malformed JSON |
| `401 Unauthorized` | Unauthenticated | Missing, expired, or invalid PHP `$_SESSION` |
| `403 Forbidden` | Insufficient permissions | Role mismatch, `Inactive`/`Archived` account, or unauthorized student/faculty record access |
| `404 Not Found` | Record not found | Target entity ID does not exist |
| `409 Conflict` | Conflict / Duplicate | Duplicate email, roll number, faculty code, course/subject code, timetable conflict, active child dependencies on archive, or duplicate rapid submission |
| `422 Unprocessable Entity` | Validation / Relationship error | Invalid `department -> course -> semester`, out-of-range marks, missing marks on publish, future attendance date, invalid event date range, or empty correction reason |
| `500 Internal Server Error` | Server error | Unexpected SQL or server runtime failure |

### Success Envelope
```json
{
  "ok": true,
  "data": {},
  "timestamp": "2026-12-09T03:00:00Z"
}
```

### Error Envelope
```json
{
  "ok": false,
  "error": "Human-readable error message",
  "code": "ERROR_CODE",
  "fields": {
    "email": "Optional per-field validation message"
  }
}
```

---

## 3. Proposed Authentication Endpoints

### 3.1 `POST /api/auth/login`
Authenticates an existing user and establishes a server-side PHP session.

- **Request Headers:** `Content-Type: application/json`, `X-CSRF-Token: <token>`
- **Request Payload:**
  ```json
  {
    "identifier": "student@smartcampus.demo",
    "password": "plaintext-over-https-only",
    "role": "student",
    "rememberMe": false
  }
  ```
- **Validation & Security Expectations:**
  - `identifier` (email or institutional ID) and `password` must be non-empty.
  - `role` must be one of `student | faculty | admin`.
  - Verify password against stored hash using PHP `password_verify()`.
  - **Role Verification:** Confirm the user's authoritative database role matches the requested `role`. Reject mismatches with HTTP `403` (`ROLE_MISMATCH`) — never trust client-selected roles.
  - Reject `Inactive` accounts with HTTP `403` (`ACCOUNT_INACTIVE`).
  - Regenerate PHP session ID (`session_regenerate_id(true)`) upon successful login to prevent session fixation.
  - Rate-limit failed attempts per IP/identifier.
- **Success Response (`200 OK`):**
  ```json
  {
    "ok": true,
    "data": {
      "user": {
        "id": "USR-STU-001",
        "name": "Aarav Mehta",
        "email": "student@smartcampus.demo",
        "institutionalId": "HITS-2024-0101",
        "role": "student",
        "status": "Active"
      }
    }
  }
  ```
  *(Never return password hashes or sensitive secrets in the response.)*

---

### 3.2 `POST /api/auth/register`
Creates a **provisional** student account (configurable via `allowStudentSelfRegistration`). Faculty and Administrator self-registration must **not** be exposed publicly.

- **Request Headers:** `Content-Type: application/json`, `X-CSRF-Token: <token>`
- **Request Payload:**
  ```json
  {
    "fullName": "Ananya Kulkarni",
    "email": "ananya.k@campus.edu.sim",
    "rollNumber": "CSE-26-0412",
    "departmentId": "DEPT-CS",
    "courseId": "CRS-BTCS",
    "semester": 1,
    "password": "UserChosenPassword123!"
  }
  ```
- **Validation & Security Expectations:**
  - Reject with `403` if institution setting `allow_student_self_registration` is disabled.
  - Validate required fields, email format, uniqueness of `email` and `rollNumber` (`409 Conflict` if duplicate).
  - Verify `courseId` belongs to `departmentId` and `1 <= semester <= course.totalSemesters`.
  - Enforce server-side password complexity (minimum 8 characters) and hash with `password_hash($password, PASSWORD_ARGON2ID)` (or `PASSWORD_BCRYPT`).
  - Force `role = 'student'` and `status = 'Provisional'` server-side; ignore any client-supplied role/status fields.
- **Success Response (`201 Created`):**
  ```json
  {
    "ok": true,
    "data": {
      "student": {
        "id": "STU-008",
        "name": "Ananya Kulkarni",
        "email": "ananya.k@campus.edu.sim",
        "rollNumber": "CSE-26-0412",
        "departmentId": "DEPT-CS",
        "courseId": "CRS-BTCS",
        "semester": 1,
        "status": "Provisional"
      }
    }
  }
  ```

---

### 3.3 `POST /api/auth/forgot-password`
Initiates a server-side password recovery workflow.

- **Request Headers:** `Content-Type: application/json`, `X-CSRF-Token: <token>`
- **Request Payload:**
  ```json
  {
    "email": "student@smartcampus.demo"
  }
  ```
- **Validation & Security Expectations:**
  - Validate email syntax (`422 Unprocessable Entity` if malformed).
  - **Account Enumeration Prevention:** Always return the exact same generic `200 OK` response regardless of whether the email exists in MySQL.
  - Generate cryptographically random single-use expiring tokens (`random_bytes(32)`), store only a hash of the token in DB, and dispatch email via server-side mailer.
- **Success Response (`200 OK`):**
  ```json
  {
    "ok": true,
    "data": {
      "message": "If an account matches this email, recovery instructions have been sent."
    }
  }
  ```

---

### 3.4 `GET /api/auth/session`
Checks whether the browser holds a valid active PHP session.

- **Success Response (`200 OK`):**
  ```json
  {
    "ok": true,
    "data": {
      "authenticated": true,
      "user": {
        "id": "USR-STU-001",
        "name": "Aarav Mehta",
        "email": "student@smartcampus.demo",
        "institutionalId": "HITS-2024-0101",
        "role": "student"
      }
    }
  }
  ```
- **Unauthenticated Response (`401 Unauthorized` or `{ "authenticated": false, "user": null }`).**

---

### 3.5 `POST /api/auth/logout`
Destroys the server-side PHP session and expires the session cookie.

- **Request Headers:** `X-CSRF-Token: <token>`
- **Expectations:** Clear `$_SESSION`, expire session cookie (`Set-Cookie` with past expiry), and revoke any persistent remember-me token in DB.
- **Success Response (`200 OK`):**
  ```json
  {
    "ok": true,
    "data": {
      "loggedOut": true
    }
  }
  ```

---

## 4. Session, Cookie & CSRF Guidelines

- **Session Cookies:** Configure `HttpOnly`, `Secure` (over HTTPS), and `SameSite=Lax` (or `Strict`).
- **Remember Me:** If supported, use a rotating selector/validator token stored in a separate `HttpOnly` cookie and hashed in MySQL — never store raw credentials or user IDs in readable client cookies.
- **CSRF Protection:** Provide a CSRF token via `/api/auth/csrf` or meta tag on initial page load and validate `X-CSRF-Token` on all state-changing `POST`/`PUT`/`PATCH`/`DELETE` requests.


---

## 5. Proposed Student Portal Endpoints (Phase 03)

> **Authorization Rule:** Every `/api/student/*` endpoint must derive `student_id` from the authenticated PHP `$_SESSION['user_id']` (never trust a client-supplied `studentId` parameter) and enforce `role === 'student'`.

### 5.1 Profile
- **`GET /api/student/profile`**
  - **Response (`200 OK`):** Returns student profile joined with department and course metadata (`id`, `name`, `email`, `rollNumber`, `registrationNumber`, `departmentName`, `courseName`, `semester`, `academicSession`, `phone`, `dateOfBirth`, `address`, `emergencyContact`, `status`).
- **`PATCH /api/student/profile`**
  - **Allowed Request Fields:** `name`, `email`, `phone`, `dateOfBirth`, `address`, `emergencyContact`.
  - **Server Rules:** Ignore or reject attempts to modify `rollNumber`, `registrationNumber`, `departmentId`, `courseId`, `semester`, or `status` (`403 Forbidden`). Validate email uniqueness and phone format.

### 5.2 Academics
- **`GET /api/student/subjects`** — Returns enrolled subjects for the authenticated student along with assigned faculty name and credits.
- **`GET /api/student/marks?semester=5&assessment=All`** — Returns only `published = true` marks for enrolled subjects; ungraded entries return `obtainedMarks: null` (never coerce `null` to `0`).
- **`GET /api/student/timetable`** — Returns weekly schedule slots (`Monday`–`Saturday`) matching the student's `course_id` and `semester`.

### 5.3 Attendance
- **`GET /api/student/attendance?subjectId=&dateFrom=&dateTo=&status=`** — Returns read-only chronological attendance session rows for the authenticated student (`date`, `sessionSlot`, `subjectCode`, `subjectName`, `facultyName`, `status`).
- **`GET /api/student/attendance/summary?subjectId=&dateFrom=&dateTo=`** — Returns `{ threshold, totalConducted, totalAttended, totalMissed, overallPercentage, isBelowThreshold, bySubject[] }`, computing `overallPercentage` strictly as `totalAttended / totalConducted * 100`.

### 5.4 Announcements
- **`GET /api/announcements?category=&search=`** — Filters strictly to `status = 'Published'` and `audience IN ('Everyone', 'Students')`. Includes `isRead` boolean per authenticated user.
- **`POST /api/announcements/{id}/read`** — Requires `X-CSRF-Token`; inserts `(announcement_id, user_id, read_at)` idempotently and returns updated read state.

### 5.5 Student Support Tickets
- **`GET /api/student/support-tickets?status=&search=`** — Returns only tickets owned by the authenticated student.
- **`POST /api/student/support-tickets`** — Requires `X-CSRF-Token`. Validates `category`, `subject` (5–120 chars), `description` (10–1000 chars); forces `student_id` from session and `status = 'Open'`. Returns `201 Created`.
- **`GET /api/student/support-tickets/{id}`** — Verifies `ticket.student_id === sessionStudentId` (`403` otherwise); returns ticket details + chronological `replies[]`.

### 5.6 Campus Information & Preferences
- **`GET /api/campus/resources`** — Returns read-only institutional directory (`departments`, `importantContacts`, `libraryInfo`, `facilities`, `studentServices`).
- **`GET /api/campus/events`** — Returns upcoming `academicCalendar` items ordered by date.
- **`GET /api/student/preferences`** / **`PATCH /api/student/preferences`** — Reads/updates non-sensitive notification (`emailNotifs`, `announcementAlerts`, `attendanceReminders`, `ticketUpdates`, `eventNotifs`) and accessibility (`reducedMotion`, `largeText`) preferences.


---

## 6. Proposed Faculty Portal Endpoints (Phase 04)

> **Authorization Rule:** Every `/api/faculty/*` endpoint must derive `faculty_id` from the authenticated PHP `$_SESSION['user_id']`, verify `role === 'faculty'`, and enforce ownership against `faculty_assignments` (`faculty_id` ↔ `subject_id` / `class_id`) before returning or mutating any record.

### 6.1 Faculty Profile
- **`GET /api/faculty/profile`** — Returns faculty profile joined with department, assigned subjects, and weekly teaching schedule.
- **`PATCH /api/faculty/profile`**
  - **Allowed Fields:** `name`, `email`, `phone`, `officeRoom`, `officeHours`, `specialization`.
  - **Immutable Fields:** `facultyCode`, `designation`, `departmentId`, and `assignments` must be rejected/ignored (`403 Forbidden`).

### 6.2 Assigned Classes & Scoped Students
- **`GET /api/faculty/classes`** — Returns only classes assigned to the authenticated faculty member, including enrolled count, session count, and average attendance.
- **`GET /api/faculty/classes/{id}`** — Verifies class assignment ownership; returns overview, enrolled students, timetable, recent attendance sessions, and assessments.
- **`GET /api/faculty/classes/{id}/students`** — Returns enrolled student roster scoped strictly to that assigned class (`403` if unassigned).
- **`GET /api/faculty/classes/{id}/sessions?date=YYYY-MM-DD`** — Returns valid timetable slots for the date and whether attendance is already recorded.

### 6.3 Attendance Submission & Duplicate Prevention
- **`GET /api/faculty/attendance/{sessionId}`** — Loads existing attendance records for `(subject_id, date, session_slot)` and enrolled students.
- **`PUT /api/faculty/attendance/{sessionId}`**
  - **Validation:**
    - Reject future dates (`date > CURRENT_DATE` → `422 Unprocessable Entity`).
    - Enforce unique constraint `(student_id, class_session_id)` / `(subject_id, date, session_slot)` in MySQL so duplicate sessions are never created.
    - Reject unmarked students (`status NOT IN ('Present', 'Absent')`).
    - Enforce configurable edit policy (`allow_faculty_attendance_edit` setting) before permitting updates to already-submitted sessions.

### 6.4 Assessments & Marks Publication
- **`GET /api/faculty/assessments?subjectId=`** — Lists assessments for faculty's assigned classes with completion counts.
- **`POST /api/faculty/assessments`** — Requires `X-CSRF-Token` and `allow_faculty_create_assessment = true`; validates `maxMarks > 0` and creates assessment in `Draft` status.
- **`PUT /api/faculty/assessments/{id}/marks`** — Saves draft marks (`0 <= obtainedMarks <= maxMarks` or `null` for Missing). Draft marks (`status = 'Draft'` / `published = false`) must **never** be exposed by `/api/student/marks`.
- **`POST /api/faculty/assessments/{id}/publish`** — Requires `X-CSRF-Token` and `allow_faculty_publish_results = true`. Blocks publication (`422`) if any enrolled student has `obtainedMarks === null`. Sets `status = 'Published'`, `published_at = NOW()`, and `published = true` on marks rows.

### 6.5 Faculty Announcements
- **`GET /api/faculty/announcements`** — Returns published faculty-visible notices and private drafts authored by the authenticated faculty member.
- **`POST /api/faculty/announcements`** / **`PATCH /api/faculty/announcements/{id}`** — Creates or updates draft/published notice. **Permission Rule:** Reject `audience = 'Everyone'` unless `allow_faculty_campus_wide_announcements = true`; verify every `targetSubjectId` belongs to `faculty_assignments`.
- **`POST /api/faculty/announcements/{id}/publish`** — Publishes an existing draft and updates student visibility for enrolled students in `targetSubjectIds`.


---

## 7. Proposed Administrator Command Centre Endpoints (Phase 05)

> **Authorization Rule:** Every `/api/admin/*` endpoint must verify `$_SESSION['role'] === 'admin'`, validate `X-CSRF-Token` on all mutating calls, wrap relational writes in MySQL `BEGIN ... COMMIT` transactions, and record immutable audit log entries.

### 7.1 Dashboard & Audit Activity
- **`GET /api/admin/dashboard?departmentId=&dateFrom=&dateTo=`** — Aggregates active student/faculty/department/course KPIs, valid institution attendance ratio (`present / recorded * 100`), enrollment/attendance/ticket chart series, and pending operational counts.
- **`GET /api/admin/activity?page=&limit=`** — Paginated institutional audit log.

### 7.2 Student & Faculty Administration
- **`GET /api/admin/students`**, **`POST /api/admin/students`**, **`GET /api/admin/students/{id}`**, **`PATCH /api/admin/students/{id}`**, **`PATCH /api/admin/students/{id}/status`**
  - **Validation:** Enforce unique `email` and `roll_number`; validate `department_id → course_id → semester` hierarchy; use archival (`status = 'Archived'`) instead of `DELETE` to preserve attendance/marks/tickets; block login for `Inactive`/`Archived`/`Pending Approval` accounts.
- **`GET /api/admin/faculty`**, **`POST /api/admin/faculty`**, **`GET /api/admin/faculty/{id}`**, **`PATCH /api/admin/faculty/{id}`**, **`PATCH /api/admin/faculty/{id}/status`**
  - **Validation:** Unique `email` and `faculty_code`.
- **`POST /api/admin/assignments`**, **`DELETE /api/admin/assignments/{id}`**
  - **Validation:** Verify matching department (`faculty.department_id === subject.department_id`), prevent duplicate `(faculty_id, subject_id, section)`, and check timetable slot overlaps before committing; deleting an assignment must preserve historical attendance & marks.

### 7.3 Academic Structure & Scheduling
- **`GET/POST/PATCH /api/admin/departments`**, **`POST /api/admin/departments/{id}/archive`**
- **`GET/POST/PATCH /api/admin/courses`**, **`POST /api/admin/courses/{id}/archive`**
- **`GET/POST/PATCH /api/admin/subjects`**, **`POST /api/admin/subjects/{id}/archive`**
  - **Integrity Rule:** Reject archival (`409 Conflict`) if active child courses, faculty, students, subjects, enrollments, or assignments exist.
- **`GET/POST /api/admin/classes`** — Enforce unique `(course_id, semester, section, subject_id, academic_session)`.
- **`GET/POST/DELETE /api/admin/enrollments`** — Enforce unique `(student_id, subject_id)`.
- **`GET/POST/PATCH/DELETE /api/admin/timetable`**
  - **Conflict Detection:** Reject `end_time <= start_time` and overlapping `(day, time_range)` conflicts for the same faculty, classroom, or `(course_id, semester)` student cohort.
- **`GET/POST /api/admin/assessments`** — Lists draft/published assessments; prevent silent edits to published marks.

### 7.4 Attendance, Announcements, Support & Campus Operations
- **`GET /api/admin/attendance?departmentId=&subjectId=&dateFrom=&dateTo=`**, **`GET /api/admin/attendance/{sessionId}`**
- **`POST /api/admin/attendance/{sessionId}/correct`** — Requires `allow_admin_attendance_correction = true` and a non-empty `reason`; records `(previous_status, new_status, reason, admin_id, timestamp)` in `attendance_corrections` within a transaction.
- **`GET/POST/PATCH /api/admin/announcements`**, **`POST /api/admin/announcements/{id}/publish`**, **`POST /api/admin/announcements/{id}/archive`**
  - **Audience Validation:** Validate target `Everyone | Students | Faculty | Department | Course | Class` and keep `Draft`/`Archived` notices hidden from recipient portals.
- **`GET /api/admin/support-tickets?status=&category=&departmentId=&search=`**, **`GET /api/admin/support-tickets/{id}`**, **`POST /api/admin/support-tickets/{id}/reply`**, **`PATCH /api/admin/support-tickets/{id}/status`**
  - **Policy Enforcement:** Validate non-empty reply text; enforce `allow_ticket_reopen` when transitioning from `Resolved`/`Closed` back to `Open`/`In Progress`.
- **`GET/POST/PATCH /api/admin/campus-resources`**, **`GET/POST/PATCH /api/admin/events`** — Validate `end_date >= start_date`; serve only `Published` records to student directory endpoints.
- **`GET/PATCH /api/admin/settings`** — Updates institution metadata and provisional workflow flags (`low_attendance_threshold`, `allow_admin_attendance_correction`, `allow_student_self_registration`, `require_student_approval`, `allow_faculty_publish_results`, `allow_ticket_reopen`).

---

## 8. Frontend Mock Service → PHP Endpoint Replacement Matrix

During backend integration, replace the `simulateRequest(...)` blocks inside `assets/js/services/*.js` with authenticated `fetch('/api/...')` calls while preserving each service method's `{ ok, status, data, error, code }` contract. Remove `storageService` mock seeding, `validationService` demonstration activity logs, and `eventBus` local-only DB sync pings (retaining UI-only theme preferences in browser storage).

| Frontend Service (`assets/js/services/`) | Service Methods | Target PHP Endpoints | Backend Security & DB Requirements |
| :--- | :--- | :--- | :--- |
| `authService.js` | `demoLogin`, `demoRegister`, `demoPasswordRecovery`, `getCurrentUser`, `setAccountStatus`, `logout` | `/api/auth/login`, `/api/auth/register`, `/api/auth/forgot-password`, `/api/auth/session`, `/api/auth/logout`, `/api/admin/users/{id}/status` | `password_verify()`, `session_regenerate_id(true)`, HTTPS `HttpOnly` cookie, CSRF validation, sole-admin lock, rate limiting |
| `studentService.js` | `getAll`, `getProfile`, `getFullDetails`, `updateProfile`, `create`, `update`, `setStatus`, `archive` | `/api/student/profile`, `/api/admin/students*` | Unique `(email)`, `(roll_number)`, FK `(department_id, course_id)`, non-destructive `status='Archived'` |
| `facultyService.js` | `getAll`, `getProfile`, `updateProfile`, `getAssignedClasses`, `getClassDetails`, `getAssignedStudents`, `getStudentScopedDetails`, `getDashboardSummary`, `create`, `update`, `assignClass`, `removeAssignment`, `setStatus` | `/api/faculty/profile`, `/api/faculty/classes*`, `/api/admin/faculty*`, `/api/admin/assignments*` | Ownership check against `faculty_assignments`, dept match constraint, unique `(faculty_id, subject_id, section)` |
| `adminService.js` | `getDashboardSummary`, `getActivity` | `/api/admin/dashboard`, `/api/admin/activity` | `role === 'admin'`, SQL aggregations (`SUM(status='Present') / COUNT(*)`), immutable `audit_logs` table |
| `departmentService.js` | `getAll`, `save`, `archive`, `saveCourse`, `archiveCourse`, `saveSubject`, `archiveSubject` | `/api/admin/departments*`, `/api/admin/courses*`, `/api/admin/subjects*` | Unique codes, FK dependency checks returning `409 Conflict` on archive if active children exist |
| `academicService.js` | `getCourses`, `getSubjects`, `getTimetable`, `getMarks`, `getAssessments`, `createAssessment`, `saveMarksDraft`, `publishResults`, `getClasses`, `createClass`, `getEnrollments`, `addEnrollment`, `removeEnrollment`, `saveTimetableSlot`, `removeTimetableSlot` | `/api/student/*`, `/api/faculty/assessments*`, `/api/admin/classes`, `/api/admin/enrollments`, `/api/admin/timetable` | Unique `(student_id, subject_id)` enrollment & `(student_id, assessment_id)` marks, draft privacy (`published=1`), 3-way timetable overlap lock inside `BEGIN ... COMMIT` |
| `attendanceService.js` | `getStudentRecords`, `getStudentSummary`, `getClassSessions`, `getSessionRecords`, `saveSessionRecords`, `getInstitutionSummary`, `getSessionDetails`, `adminCorrectRecord` | `/api/student/attendance*`, `/api/faculty/attendance/*`, `/api/admin/attendance*` | Unique `(subject_id, session_date, session_slot)`, future-date block (`422`), transactional `attendance_corrections` audit insert |
| `announcementService.js` | `getAll`, `create`, `publish`, `archive`, `update`, `markAsRead` | `/api/announcements*`, `/api/faculty/announcements*`, `/api/admin/announcements*` | Audience authorization (faculty restricted to assigned classes), `Draft`/`Archived` hidden from recipients, per-user read state table |
| `ticketService.js` | `getAll`, `getDetails`, `create`, `addReply`, `updateStatus` | `/api/student/support-tickets*`, `/api/admin/support-tickets*` | Student row-level ownership (`ticket.student_id === sessionStudentId`), `allow_ticket_reopen` check, HTML sanitization, status transition log |
| `campusService.js` | `getCampusInfo`, `getEvents`, `getAllAdmin`, `saveResource`, `setResourceStatus`, `saveEvent` | `/api/campus/resources`, `/api/campus/events`, `/api/admin/campus-resources`, `/api/admin/events` | Filter `status='Published'` on student directory endpoints, date validation `end_date >= start_date` |
| `settingsService.js` | `getSystemConfig`, `updateSystemConfig`, `getUserPreferences`, `updateUserPreferences`, `resetPreferences`, `updateAdminProfile`, `resetDemoData` | `/api/student/preferences`, `/api/admin/settings` | Admin-only `systemConfig` mutations, email uniqueness on admin profile, remove `resetDemoData` in production |
| `themeService.js` | `init`, `getPreference`, `setPreference`, `toggle` | *(Frontend UI Preference Only — optional `PATCH /api/user/preferences`)* | Persisted client-side for flash-free Campus Eclipse Daylight/Midnight rendering |
