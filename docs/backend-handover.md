# Backend Developer Handover Guide — Smart Campus

**Target Stack:** PHP 8+ REST Backend + MySQL 8+ Relational Database  
**Frontend Status:** Complete 28-Screen Modular Vanilla ES6+ Prototype (Simulated Persistence)

---

### SECTION A — Project Overview
Smart Campus is a unified educational SaaS frontend covering **Authentication**, **Student Portal**, **Faculty Portal**, and **Admin Command Centre** workflows with shared reactive data state and responsive Light/Dark (**Campus Eclipse**) theming. All data persistence, session simulation, and notifications currently run locally inside the browser via a replaceable asynchronous service layer.

### SECTION B — Frontend Completion Status
- **3 Authentication Pages:** Login, Provisional Student Registration, Password Recovery Simulation.
- **8 Student Portal Pages:** Dashboard, My Profile, Academics, Attendance, Announcements, Student Support, Campus Information, Settings.
- **7 Faculty Portal Pages:** Dashboard, My Profile, My Classes, Student Directory, Mark Attendance, Manage Marks, Announcements.
- **10 Admin Command Centre Pages:** Dashboard, Students, Faculty, Departments & Courses, Academics & Timetable, Attendance Monitoring, Announcements, Support Tickets, Campus Information, Settings.

### SECTION C — Existing Architecture
```text
UI Components (Shell, Cards, DataTable, Modal, Drawer, ChartWrapper)
       │
Page Controllers (assets/js/views/{AuthViews, student/*, faculty/*, admin/*})
       │
Service Layer (12 Promise-based ES6 modules + validationService + eventBus)
       │
Mock Data Adapter (apiClient.simulateRequest + storageService + mockData.js)
```
During backend integration, UI Components and Page Controllers **do not require architectural rewrites**—only the adapter internals inside `assets/js/services/*.js` swap from mock storage calls to `fetch('/api/...')`.

### SECTION D — How the Mock Service Layer Works
Every service method wraps business logic in `simulateRequest(handler)` inside [`apiClient.js`](../assets/js/services/apiClient.js) and returns a uniform Promise resolving to:
- Success: `{ ok: true, status: 200, data, timestamp }`
- Error: `{ ok: false, status: <400..500>, error: "<message>", code: "<CODE>" }`

View controllers expect `res.ok` and render toast notifications or field errors automatically from `res.error`.

### SECTION E — Service Methods Requiring API Integration
All 11 domain services (`authService`, `studentService`, `facultyService`, `adminService`, `departmentService`, `academicService`, `attendanceService`, `announcementService`, `ticketService`, `campusService`, `settingsService`) must replace `simulateRequest(...)` calls reading/writing `storageService` with HTTP calls documented in [api-contract.md](./api-contract.md) (Section 8). Only `themeService.js` (`smart_campus_theme`) remains client-local.

### SECTION F — Proposed API Endpoints
See the consolidated endpoint reference in [api-contract.md](./api-contract.md) covering `/api/auth/*`, `/api/student/*`, `/api/faculty/*`, `/api/announcements*`, `/api/campus/*`, and `/api/admin/*`. *(Note: [BACKEND_API_CONTRACT.md](./BACKEND_API_CONTRACT.md) mirrors earlier phase revisions; `docs/api-contract.md` is the consolidated master specification.)*

### SECTION G — Expected Request & Response Formats
Use `Content-Type: application/json`, cookie credentials (`credentials: 'include'`), CSRF header (`X-CSRF-Token`), and the `{ ok, status, data, error, code }` envelopes specified in [api-contract.md](./api-contract.md). Never coerce missing marks (`null`) to `0`.

### SECTION H — Entity Relationships
See [data-model.md](./data-model.md) for the complete 22-entity ERD (`Departments -> Courses -> Subjects -> Classes`, `Enrollments`, `FacultyAssignments`, `Timetables`, `Attendance -> Records/Corrections`, `Assessments -> Marks`, `Announcements -> Reads`, `SupportTickets -> Replies`).

### SECTION I — Authentication Integration Requirements
1. Remove client-side `DEMO_PASSWORD` and demo-autofill helpers before production deployment.
2. Hash all passwords server-side with `password_hash($pwd, PASSWORD_ARGON2ID)` / `PASSWORD_BCRYPT` and verify with `password_verify()`.
3. Call `session_regenerate_id(true)` on login; store PHP sessions in `HttpOnly`, `Secure` (HTTPS), `SameSite=Lax` cookies.
4. Implement single-use hashed password reset tokens (`POST /api/auth/forgot-password`) without leaking email existence.
5. Respect `Inactive`, `Archived`, and `Pending Approval` user/profile status checks on both login (`POST /api/auth/login`) and active session checks (`GET /api/auth/session`).

### SECTION J — Role-Based Authorization Requirements
See the full permission matrix in [permissions.md](./permissions.md). Enforce `$_SESSION['role']` checks and record ownership on the server (`student_id` from session, `faculty_id` checked against `faculty_assignments`, `role === 'admin'` for administrative mutations, and sole-admin lock on admin deactivation).

### SECTION K — Data Validation & Integrity Requirements
Enforce SQL `FOREIGN KEY`, `UNIQUE` constraints (`users.email`, `students.roll_number`, `faculty.faculty_code`, `departments.code`, `courses.code`, `enrollments(student_id, subject_id)`, `marks(assessment_id, student_id)`, `attendance_sessions(subject_id, date, session_slot)`), prepared PDO/mysqli statements, HTML escaping on output, CSRF tokens, rate limiting, and `BEGIN ... COMMIT` transactions for multi-table writes (attendance corrections, registration provisioning, timetable saves, marks publication).

### SECTION L — Recommended Backend Integration Sequence
1. **Database schema and relationships** (MySQL tables, FKs, unique indexes)
2. **Authentication and sessions** (`login`, `register`, `session`, `logout`, `forgot-password`)
3. **User management** (`students`, `faculty`, account statuses, profile edits)
4. **Academic structure** (`departments`, `courses`, `subjects`, archival guards)
5. **Faculty assignments and enrollments** (`faculty_assignments`, `enrollments`, `classes`)
6. **Timetable** (3-way overlap checks without mutating past attendance)
7. **Attendance** (faculty marking, duplicate prevention, audited admin overrides)
8. **Assessments and marks** (draft saving, full-roster validation on publish)
9. **Announcements** (audience scoping, draft filtering, per-user read tracking)
10. **Support tickets** (ownership checks, replies, status transitions, `allowTicketReopen`)
11. **Campus information** (published resources and date-validated events)
12. **Institution settings** (`systemConfig` toggles and policies)
13. **Full-system testing** (cross-role end-to-end verification against live PHP + MySQL)

### SECTION M — Known Limitations (Frontend Prototype)
- `localStorage` & `BroadcastChannel` synchronization work only within the same browser/origin.
- Frontend `DEMO_PASSWORD` and route checks are demonstration simulation only and offer zero protection against direct browser manipulation.
- Real PHP + MySQL connectivity, file uploads, and email/SMS delivery are out of scope until backend integration.

### SECTION N — Final Integration Acceptance Tests
After swapping each service module to `fetch('/api/...')`, run cross-role scenarios TEST 01–25 from [testing-report.md](./testing-report.md) against live MySQL transactions: registration -> admin approval -> class assignment -> attendance submission & ratio check -> draft vs published marks visibility -> targeted notices & read isolation -> ticket reply/status cycle -> timetable conflict checks -> deactivated user session rejection.
