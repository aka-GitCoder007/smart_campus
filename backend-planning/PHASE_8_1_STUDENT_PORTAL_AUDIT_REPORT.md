# Phase 8.1 — Student Portal Full Functional Audit Report

**Project:** Smart Campus Management System  
**Environment:** Windows 11, XAMPP (`Apache httpd`, `PHP 8.3.37`, `MariaDB 10.11.19`), `http://localhost/api/*`  
**Audit Scope:** Student Portal (13 feature areas across API, Backend, Database, Security & Frontend Integration)

---

## 1. Feature-Wise Audit Results

*(Legend: **PASS** = verified end-to-end via live Apache HTTP + MariaDB execution; **PARTIAL** = API/backend/DB verified PASS, interactive browser UI click-through NOT TESTED; **NOT TESTED** = not executed in browser.)*

| # | Feature | API / Backend / DB | Browser UI | Overall Status | Evidence (`phase8_1_student_audit_test.php`) |
| :- | :--- | :---: | :---: | :---: | :--- |
| 1 | **Login / Logout / Session** | PASS | NOT TESTED | **PARTIAL** | `POST /api/auth/login` (`200`), `POST /api/auth/logout` (`200`), post-logout `GET /api/auth/me` (`401`) |
| 2 | **Dashboard** | PASS | NOT TESTED | **PARTIAL** | All 8 underlying Student dashboard endpoints (`profile`, `subjects`, `attendance/summary`, `attendance`, `announcements`, `support-tickets`, `timetable`, `campus/events`) returned `200 OK` |
| 3 | **Student Profile** | PASS | NOT TESTED | **PARTIAL** | `GET /api/student/profile` (`200`), immutable `rollNumber` blocked (`403`), `PATCH /api/student/profile` persisted in MariaDB across reload (`200`), restored cleanly |
| 4 | **Subjects** | PASS | NOT TESTED | **PARTIAL** | `GET /api/student/subjects` (`200`) returned 4 enrolled subjects joined with `facultyName` |
| 5 | **Timetable** | PASS | NOT TESTED | **PARTIAL** | `GET /api/student/timetable` (`200`) returned 13 Mon–Sat slots for `CRS-BTCS` Sem 5 |
| 6 | **Attendance** | PASS | NOT TESTED | **PARTIAL** | `GET /api/student/attendance` (`200`) & `GET /api/student/attendance/summary` (`200`) returned records and valid ratios |
| 7 | **Marks and Results** | PASS | NOT TESTED | **PARTIAL** | `GET /api/student/marks` (`200`) preserved `MRK-009` `obtainedMarks: null` (Missing) and excluded unpublished Draft `ASM-004` |
| 8 | **Announcements** | PASS | NOT TESTED | **PARTIAL** | `GET /api/announcements` (`200`) returned only `Published` targeted notices; `POST /api/announcements/ANN-001/read` persisted in `readByUserIds` |
| 9 | **Support Tickets** | PASS | NOT TESTED | **PARTIAL** | `GET /api/student/support-tickets` (`200`), IDOR block on `TKT-1039` (`403`), validation (`422`), `POST` create (`201`), `POST` reply (`201`) persisted |
| 10 | **Campus Resources / Events** | PASS | NOT TESTED | **PARTIAL** | `GET /api/campus/resources` (`200`) & `GET /api/campus/events` (`200`) returned published contacts, library, facilities, services, and events |
| 11 | **Preferences / Settings** | PASS | NOT TESTED | **PARTIAL** | `PATCH /api/user/preferences` (`200`) persisted `largeText: true`, verified via `GET /api/user/preferences`, reset cleanly |
| 12 | **Password Change** | PASS | NOT TESTED | **PARTIAL** | Wrong `currentPassword` rejected (`401`); valid `POST /api/auth/change-password` (`200`) updated hash, reverted cleanly |
| 13 | **Navigation & Page Refresh** | PASS | NOT TESTED | **PARTIAL** | Session persistence verified via `GET /api/auth/me` (`200`) across requests; browser hash routing & DOM refresh NOT TESTED |

---

## 2. Frontend / Backend / Database & Security Results
- **Live Apache Student Audit (`phase8_1_student_audit_test.php`):** **23 passed, 0 failed** against `http://localhost/api/*` and MariaDB `student_management_system`.
- **Security Findings:**
  - **IDOR Protection:** Student `STU-001` blocked (`403`) from `STU-002` ticket `TKT-1039`; immutable `rollNumber` mutation blocked (`403`).
  - **Draft Privacy & NULL Semantics:** Draft assessment marks (`ASM-004`) hidden; `MRK-009` `obtainedMarks` preserved as `null`.
  - **CSRF & Auth:** All mutating requests required valid `X-CSRF-Token`; wrong current password rejected (`401`); logout invalidated session (`401`).
- **Confirmed Defects & Fixes:** **0** backend/API defects found during Phase 8.1 testing.
- **Files Modified:** None (only `backend-planning/PHASE_8_1_STUDENT_PORTAL_AUDIT_REPORT.md` created).

---

## 3. Regression Results & Remaining Issues
- **All 23/23** live Apache Student Portal checks passed; demo student `STU-001` profile, password, preferences, and read states were restored cleanly.
- **Remaining Issue:** Interactive browser DOM/UI click-through across the 8 Student Portal screens remains **NOT TESTED** because Chrome remote debugging (`DevToolsActivePort`) was not active in this environment.

