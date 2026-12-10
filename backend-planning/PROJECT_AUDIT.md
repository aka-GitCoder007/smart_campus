# Phase 0 — Project Audit: Smart Campus Management & Student Support System

**Audit Date:** 2026-12-09  
**Target Stack:** PHP 8+ (PDO, Native Sessions, Apache/XAMPP) + MySQL 8+ (InnoDB)  
**Frontend Stack:** Vanilla ES6+ JavaScript Modules, Bootstrap 5.3.3, Lucide Icons 0.468.0, Chart.js 4.4.7  
**Repository:** `https://github.com/subhranil1234/student-management-system-`

---

## 1. Executive Summary

The repository contains a complete, 28-screen frontend prototype for a multi-portal **Smart Campus Management and Student Support System** covering:
- **Authentication Workspace (3 screens):** Login (`#/auth/login`), Provisional Student Registration (`#/auth/register`), Password Recovery (`#/auth/forgot-password`).
- **Student Portal (8 screens):** Overview, My Profile, Academics, Attendance, Announcements, Student Support, Campus Information, Settings.
- **Faculty Portal (7 screens):** Overview, My Profile, My Classes, Students, Attendance, Marks and Results, Announcements.
- **Admin Command Centre (10 screens):** Dashboard, Students, Faculty, Departments, Academics, Attendance, Announcements, Support Tickets, Campus Information, Settings.

All data currently lives in `localStorage` (`smart_campus_db_v6`) seeded by `assets/js/data/mockData.js` and accessed through 11 Promise-based domain services plus `themeService.js`, `storageService.js`, `validationService.js`, `apiClient.js`, and `eventBus.js`.

---

## 2. Files & Modules Inspected

| Category | Count | Key Files Inspected |
| :--- | :---: | :--- |
| **Root & Config** | 3 | `index.html`, `README.md`, `.vscode/launch.json` |
| **Documentation** | 8 | `docs/api-contract.md`, `docs/BACKEND_API_CONTRACT.md`, `docs/data-model.md`, `docs/permissions.md`, `docs/backend-handover.md`, `docs/frontend-guide.md`, `docs/testing-report.md`, `docs/demo-guide.md` |
| **JS Config & Entry** | 3 | `assets/js/app.js`, `assets/js/config/constants.js`, `assets/js/config/navigation.js` |
| **JS Data & Utils** | 4 | `assets/js/data/mockData.js`, `assets/js/utils/dom.js`, `assets/js/utils/formatters.js`, `assets/js/utils/validators.js` |
| **JS Services** | 16 | `apiClient.js`, `storageService.js`, `validationService.js`, `eventBus.js`, `themeService.js`, `authService.js`, `studentService.js`, `facultyService.js`, `adminService.js`, `departmentService.js`, `academicService.js`, `attendanceService.js`, `announcementService.js`, `ticketService.js`, `campusService.js`, `settingsService.js` |
| **JS Views** | 26 | `AuthViews.js`, 8 Student views, 7 Faculty views, 10 Admin views (scanned all service calls & inspected `AuthViews.js`, `StudentSettingsView.js`) |

*(Total repository files inventoried: 84 files across `docs/`, `assets/css/`, `assets/js/`, and root; 60+ core documentation, service, config, data, util, and view files directly audited.)*

---

## 3. Domain Services & Mock-Data Dependencies

Every domain service wraps synchronous `storageService.getDatabase()` / `saveDatabase()` operations inside `apiClient.simulateRequest(...)`:

1. **`authService.js`**: `getDemoAccounts`, `demoLogin`, `demoRegister` (alias `registerProvisionalStudent`), `demoPasswordRecovery` (alias `simulatePasswordReset`), `getSession`, `consumeSessionNotice`, `isAuthenticated`, `getCurrentUser`, `setAccountStatus`, `logout`.
   - *Mock dependency:* Hardcoded `DEMO_PASSWORD = 'CampusDemo123!'`, `sessionStorage`/`localStorage` key `smart_campus_demo_session`.
2. **`studentService.js`**: `getAll`, `getProfile`, `getFullDetails`, `updateProfile`, `create`, `update`, `setStatus`, `archive`, `toggleStatus`.
3. **`facultyService.js`**: `getAll`, `getProfile`, `updateProfile`, `getAssignedClasses`, `getClassDetails`, `getAssignedStudents`, `getStudentScopedDetails`, `getDashboardSummary`, `create`, `update`, `assignClass`, `removeAssignment`, `setStatus`, `archive`, `toggleStatus`.
4. **`adminService.js`**: `getDashboardSummary`, `getActivity`.
5. **`departmentService.js`**: `getAll`, `save`, `archive`, `saveCourse`, `archiveCourse`, `saveSubject`, `archiveSubject`.
6. **`academicService.js`**: `getCourses`, `getSubjects`, `getTimetable`, `getMarks`, `getAssessments`, `createAssessment`, `getAssessmentMarksEntry`, `saveMarksDraft`, `publishResults`, `saveMarks` (legacy), `getClasses`, `createClass`, `getEnrollments`, `addEnrollment`, `removeEnrollment`, `saveTimetableSlot`, `removeTimetableSlot`.
7. **`attendanceService.js`**: `getRecords`, `getStudentRecords`, `getStudentSummary`, `getSummary`, `getClassSessions`, `getSessionRecords`, `saveSessionRecords`, `saveRecords` (legacy), `getInstitutionSummary`, `getSessionDetails`, `adminCorrectRecord`, `correctRecord` (legacy).
8. **`announcementService.js`**: `getAll`, `create`, `createDraft`, `updateDraft`, `publish`, `archive`, `update`, `remove`, `markAsRead`.
9. **`ticketService.js`**: `getAll`, `getDetails`, `create`, `addReply` (alias `reply`), `updateStatus`.
10. **`campusService.js`**: `getCampusInfo` (alias `getResources`), `getEvents`, `getAllAdmin`, `saveResource`, `setResourceStatus`, `saveEvent`, `addFacility`.
11. **`settingsService.js`**: `getSystemConfig`, `updateSystemConfig`, `getUserPreferences` (alias `getPreferences`), `updateUserPreferences` (alias `savePreferences`), `resetPreferences`, `resetDemoData`, `updateAdminProfile`.
12. **`themeService.js`** *(UI-only)*: Remains client-local (`localStorage['smart_campus_theme']`).

---

## 4. Document Discrepancies & Source-Code Gaps Identified

Careful cross-referencing between `docs/api-contract.md`, `docs/BACKEND_API_CONTRACT.md`, `docs/data-model.md`, `docs/permissions.md`, and the actual JS source code revealed the following discrepancies that must be resolved cleanly without breaking the frontend:

### 4.1 API & Envelope Discrepancies
1. **Response Envelope `status` Key:** `docs/api-contract.md` and `apiClient.js` include `"status": 200` / `"status": 422` in the JSON body; `docs/BACKEND_API_CONTRACT.md` omits `"status"` from its JSON examples. **Resolution:** Always include `"status"` in the JSON envelope to match `apiClient.js` and `docs/api-contract.md`.
2. **API Base Prefix:** `apiClient.js` line 5 comment mentions `/api/v1/...`, whereas `docs/api-contract.md` and `docs/BACKEND_API_CONTRACT.md` use `/api/...`. **Resolution:** Standardize on `/api/...` (and optionally alias `/api/v1/...` in Apache/PHP router if needed).
3. **Unauthenticated Registration Bootstrap:** `AuthViews.js` (`renderLoginView` and `renderRegisterView`) calls `settingsService.getSystemConfig()`, `departmentService.getAll()`, and `academicService.getCourses()` **before** the user is authenticated. In `docs/api-contract.md`, those map to `/api/admin/*` endpoints. **Resolution:** Add public read-only endpoints `GET /api/public/config`, `GET /api/public/departments`, and `GET /api/public/courses` (returning only active, non-sensitive metadata).
4. **Registration Password Omission in `AuthViews.js`:** In `AuthViews.js` lines 653–660, `authService.demoRegister(...)` is called **without** `password: values.password` because the demo intentionally avoids storing passwords. During Phase 7/integration, `AuthViews.js` must pass `password` to `POST /api/auth/register`.
5. **Missing Endpoints in `docs/api-contract.md`:**
   - `GET /api/auth/csrf`: Mentioned in `BACKEND_API_CONTRACT.md` §4, absent from `api-contract.md`.
   - `POST /api/auth/change-password`: `StudentSettingsView.js` (lines 78–92, 202–219) has a Change Password form currently simulated in UI.
   - `POST /api/auth/reset-password`: Needed to complete the `forgot-password` token flow.
   - `POST /api/admin/assessments`: `AdminAcademicsView.js` line 278 calls `academicService.createAssessment(...)`, whereas `api-contract.md` only lists `GET /api/admin/assessments`.
   - `DELETE /api/faculty/announcements/{id}`: `FacultyAnnouncementsView.js` line 291 calls `announcementService.remove(...)` on drafts.
   - `POST /api/student/support-tickets/{id}/reply`: `permissions.md` states students can reply to their own threads, and `ticketService.addReply` supports `authorRole === 'student'`, though `api-contract.md` omitted the student reply route.
   - `GET/PATCH /api/user/preferences` & `POST /api/user/preferences/reset`: `AdminSettingsView.js` and `StudentSettingsView.js` both call `getPreferences`, `savePreferences`, and `resetPreferences`, whereas `api-contract.md` only listed `/api/student/preferences`.
6. **Attendance Endpoint Signature:** `api-contract.md` uses `PUT /api/faculty/attendance` with `{ subjectId, date, sessionSlot, records }`, whereas `BACKEND_API_CONTRACT.md` uses `PUT /api/faculty/attendance/{sessionId}`. Because `FacultyAttendanceView.js` does not always have a `sessionId` for new sessions, `PUT /api/faculty/attendance` (upserting by `(subjectId, date, sessionSlot)`) is the accurate contract.

### 4.2 Data Model & Validation Discrepancies
1. **Assessment Categories:** `data-model.md` lists `'Quiz'|'Internal Exam'|'Lab Evaluation'|'Assignment'`, while `constants.js` (`ASSESSMENT_CATEGORIES`) and `mockData.js` use `'Internal examination'|'Assignment'|'Practical'|'Semester examination'`. **Resolution:** Use `constants.js` values as canonical in MySQL `VARCHAR`/`ENUM` (or `VARCHAR(50)` with validation against `ASSESSMENT_CATEGORIES`).
2. **`students.section`:** `data-model.md` marks `section` as required, `mockData.js` omits `section` on `STU-001`..`STU-007`, and `storageService.js` defaults it to `'A'`. **Resolution:** `section VARCHAR(10) NOT NULL DEFAULT 'A'`.
3. **`campusInfo.facilities` Dual Status:** `mockData.js` facilities have both `status` (`'Open'|'Closed'|'Maintenance'`) and `publishStatus` (`'Published'|'Draft'|'Archived'`), while other campus collections use `status` for publishing. **Resolution:** Preserve both `availability_status` (`status` in JSON) and `publish_status` (`publishStatus` in JSON) in `campus_facilities`.
4. **`studentService.updateProfile` vs `validationService`:** `studentService.updateProfile` allows updating `name`, `email`, `phone`, `dateOfBirth`, `address`, `emergencyContact` and syncs `name`/`email` to `users`.
5. **Admin `studentService.create` User Linking:** In `mockData.js`, `STU-002`..`STU-007` and `FAC-002`..`FAC-004` have `userId: null` (no login account), while `STU-001` and `FAC-001` have `userId` linked. When Admin creates a student or faculty member via `POST /api/admin/students` or `POST /api/admin/faculty`, the backend should support optional account provisioning or `user_id NULL` cleanly.

---

## 5. Existing Frontend Integration Constraints

1. **Zero UI Rewrite:** View files (`assets/js/views/**`) and components (`assets/js/components/**`) consume `{ ok, status, data, error, code }` from `assets/js/services/*.js`. Only the internals of `assets/js/services/*.js` (and `apiClient.js`, plus passing `password` in `AuthViews.js`) should change during integration.
2. **No Build Step:** Vanilla ES6 modules served directly by Apache (`index.html`). No npm, Webpack, or Vite.
3. **Null vs Zero Marks:** `obtainedMarks: null` means *Missing* and must never be coerced to `0` in JSON responses.
4. **Client-Side Local-Only Features to Retire/Adapt:** `storageService` DB seeding, `BroadcastChannel` DB sync pings, `resetDemoData`, and `DEMO_PASSWORD` autofill must be gated or removed for production. `themeService.js` remains client-local.

