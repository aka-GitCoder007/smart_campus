# Phase 4, Batch A Report — Attendance & Assessments/Marks

**Status:** **PASS**  
**Environment:** Windows 11, XAMPP (`PHP 8.3.37`, `MariaDB 10.11.19`), Database `student_management_system`

---

## 1. Implementation Details & Endpoints

### Attendance
- `GET /api/student/attendance` — Student's own chronological attendance records (`subjectId`, `status`, `dateFrom`, `dateTo` filters)
- `GET /api/student/attendance/summary` — Student's overall and subject-wise attendance ratios against `low_attendance_threshold`
- `GET /api/faculty/attendance/sessions` — Scheduled and marked slots for an assigned subject & date
- `GET /api/faculty/attendance` — Enrolled student roster & existing statuses (`null` if unmarked) for `(subjectId, date, sessionSlot)`
- `PUT /api/faculty/attendance` — Transactional upsert of `attendance_sessions` + `attendance_records` (blocks unassigned classes `403`, future dates `422`, unmarked students `422`, non-enrolled students `422`, and disabled edits `403`)
- `GET /api/admin/attendance` — Institutional attendance summary & correction history
- `GET /api/admin/attendance/{sessionId}` — Session details & student records
- `POST /api/admin/attendance/{sessionId}/correct` — Transactional audited correction (`allow_admin_attendance_correction`, `reason >= 5` chars, inserts `attendance_corrections` & `activity_logs`)

### Assessments & Marks
- `GET /api/student/marks` — Student's `published = 1` marks only; preserves `obtainedMarks: null` (Missing) without coercing to `0`
- `GET /api/faculty/assessments` — Assessments owned by faculty with `enrolledCount`, `completedCount`, `missingCount`
- `POST /api/faculty/assessments` — Creates `Draft` assessment (`allow_faculty_create_assessment`, `faculty_assignments` check, `maxMarks > 0`)
- `GET /api/faculty/assessments/{id}/marks` — Enrolled student marks entry table
- `PUT /api/faculty/assessments/{id}/marks` — Transactional draft marks save (`0 <= obtainedMarks <= maxMarks` or `null`)
- `POST /api/faculty/assessments/{id}/publish` — Publishes results (`allow_faculty_publish_results`), blocking with `422` if any enrolled student has `NULL` marks
- `GET /api/admin/assessments`, `POST /api/admin/assessments` — Institutional assessment list & creation

---

## 2. Files Created & Modified
- **Created:**
  - `backend/services/AttendanceService.php`
  - `backend/services/AssessmentService.php`
  - `backend/controllers/AttendanceController.php`
  - `backend/controllers/AssessmentController.php`
  - `backend/tests/phase4_batch_a_test.php`
  - `backend/PHASE_4_BATCH_A_REPORT.md`
- **Modified:**
  - `backend/routes/api.php` (registered Phase 4 Batch A routes)

---

## 3. Database Changes
- None. Reused existing `attendance_sessions`, `attendance_records`, `attendance_corrections`, `assessments`, `marks`, `system_config`, and `activity_logs` tables.

---

## 4. Test Results
- **PHP Syntax (`php -l`):** All new/modified files passed with `No syntax errors detected`.
- **Phase 4 Batch A (`phase4_batch_a_test.php`):** **14 passed, 0 failed** (NULL marks preserved, Draft marks hidden, unassigned class `403`, future date `422`, upsert without duplicate, marks > maxMarks `422`, incomplete publish `422`, complete publish `200`, admin correction validation `422` & audit `200`).
- **Phase 2 Regression (`phase2_test.php`):** **23 passed, 0 failed**.
- **Frontend Protection (`git status --short`):** Only `?? backend-planning/` and `?? backend/`.

---

## 5. Remaining Issues / Deferred to Batch B
- Phase 4 Batch B modules (Announcements, Support Tickets, Campus Resources/Events, User Preferences, Admin Dashboard/Activity/Settings, and Student Self-Registration) are deferred until approval.

