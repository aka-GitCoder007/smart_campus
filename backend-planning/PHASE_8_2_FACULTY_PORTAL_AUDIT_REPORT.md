# Phase 8.2 — Faculty Portal Full Functional Audit Report

**Project:** Smart Campus Management System  
**Environment:** Windows 11, XAMPP (`Apache httpd`, `PHP 8.3.37`, `MariaDB 10.11.19`), `http://localhost/api/*`  
**Audit Scope:** Faculty Portal (13 feature areas across API, Backend, Database, Security & Integration)

---

## 1. Feature-Wise Audit Results

*(Legend: **PASS** = verified end-to-end via live Apache HTTP + MariaDB execution; **PARTIAL** = API/backend/DB verified PASS, interactive browser UI click-through NOT TESTED; **NOT TESTED** = not executed in browser.)*

| # | Feature | API / Backend / DB | Browser UI | Overall Status | Evidence (`phase8_2_faculty_audit_test.php`) |
| :- | :--- | :---: | :---: | :---: | :--- |
| 1 | **Faculty Login / Logout / Session** | PASS | NOT TESTED | **PARTIAL** | `POST /api/auth/login` (`200`), `POST /api/auth/logout` (`200`), post-logout `GET /api/auth/me` (`401`) |
| 2 | **Faculty Dashboard** | PASS | NOT TESTED | **PARTIAL** | `GET /api/faculty/dashboard` (`200`) returned `assignedClassesCount >= 2` and live schedule |
| 3 | **Faculty Profile** | PASS | NOT TESTED | **PARTIAL** | `GET /api/faculty/profile` (`200`), immutable `facultyCode` blocked (`403`), `PATCH /api/faculty/profile` persisted in MariaDB and restored cleanly |
| 4 | **Assigned Classes** | PASS | NOT TESTED | **PARTIAL** | `GET /api/faculty/classes` (`200`), `GET /api/faculty/classes/SUB-CS501` (`200` roster), unassigned `SUB-CS502` blocked (`403`) |
| 5 | **Student Lists and Details** | PASS | NOT TESTED | **PARTIAL** | `GET /api/faculty/students` (`200`), `GET /api/faculty/students/STU-001` (`200`), unassigned `STU-005` blocked (`403`) |
| 6 | **Attendance Sessions** | PASS | NOT TESTED | **PARTIAL** | `GET /api/faculty/attendance/sessions` (`200`) returned scheduled/marked slots |
| 7 | **Attendance Recording & Editing** | PASS | NOT TESTED | **PARTIAL** | Future date blocked (`422`), `PUT /api/faculty/attendance` created session (`200`) and updated same slot in-place (`updated: true`, no duplicate) |
| 8 | **Assessments** | PASS | NOT TESTED | **PARTIAL** | `GET /api/faculty/assessments` (`200`), `POST /api/faculty/assessments` created `Draft` (`201`) |
| 9 | **Marks Entry & Editing** | PASS | NOT TESTED | **PARTIAL** | Out-of-range marks (`> maxMarks`) blocked (`422`), `NULL` Missing preserved |
| 10 | **Result Publishing** | PASS | NOT TESTED | **PARTIAL** | Incomplete roster (`NULL` marks) blocked (`422`); complete roster published (`200`, `status: 'Published'`) |
| 11 | **Announcements** | PASS | NOT TESTED | **PARTIAL** | `GET /api/faculty/announcements` (`200`), `Department` broadcast blocked (`403`), `Draft` create (`201`) & delete (`200`) |
| 12 | **Faculty Settings & Permissions** | PASS | NOT TESTED | **PARTIAL** | `GET /api/public/system-config` (`200` policy flags), `/api/admin/settings` blocked (`403`) |
| 13 | **Navigation and Refresh** | PASS | NOT TESTED | **PARTIAL** | Session persisted across requests via `GET /api/auth/me` (`200`); browser DOM/hash refresh NOT TESTED |

---

## 2. Backend, Database & Security Results
- **Live Apache Faculty Audit (`phase8_2_faculty_audit_test.php`):** **26 passed, 0 failed** against `http://localhost/api/*` and MariaDB `student_management_system`.
- **Security Findings:**
  - Strict `faculty_assignments` ownership enforced on classes (`SUB-CS502` -> `403`), students (`STU-005` -> `403`), attendance, assessments, and class announcements.
  - Faculty blocked (`403`) from `Department`-wide announcements, immutable `facultyCode` updates, and `/api/admin/settings`.
  - **Environment Note (Timezone):** `backend/config/app.php` defaults `APP_TIMEZONE` to `UTC` when `backend/.env` is not present. Between `00:00` and `05:30` IST (`+05:30`), local calendar dates are 1 day ahead of UTC and will be rejected as future dates (`422`) unless `APP_TIMEZONE=Asia/Kolkata` is configured in `backend/.env`.
- **Defects Fixed & Files Modified:** **0** code defects fixed; created `backend-planning/PHASE_8_2_FACULTY_PORTAL_AUDIT_REPORT.md`.

---

## 3. Remaining Issues
- Interactive browser UI click-through across the 7 Faculty Portal screens remains **NOT TESTED** because Chrome remote debugging (`DevToolsActivePort`) was not active on the host.
- Set `APP_TIMEZONE=Asia/Kolkata` in `backend/.env` for local IST midnight–05:30 attendance marking.

