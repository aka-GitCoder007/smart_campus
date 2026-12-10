# Role & Permission Audit — Smart Campus

---

## 1. Authoritative Session & Role Enforcement

Frontend route guards (`resolveGuardedRoute` in `assets/js/app.js`) and service-level checks (`actorRole` parameters) are **UI simulation only**. In PHP, every protected endpoint must:
1. Verify `$_SESSION['user_id']` and `$_SESSION['role']` exist.
2. Re-validate live `users.status` (and linked `students.status` / `faculty.status`) against MySQL on every request (or session check), returning `401`/`403` and destroying the session if `Inactive`, `Archived`, or `Pending Approval`.
3. Never accept `studentId`, `facultyId`, `userId`, or `actorRole` from request bodies/query params for authorization—always derive them from `$_SESSION`.

---

## 2. Role-Based Access Control Matrix

| Domain / Resource | Student (`student`) | Faculty (`faculty`) | Administrator (`admin`) | Server-Side Row-Level / Policy Guard |
| :--- | :--- | :--- | :--- | :--- |
| **Auth / Bootstrap** | Login, Register (if enabled), Forgot/Reset Password, Change Password | Login, Forgot/Reset Password, Change Password | Login, Forgot/Reset Password, Change Password | `allowStudentSelfRegistration` checked on `/api/auth/register`; `role` forced to `'student'` |
| **Own Profile** | Read all; update `name`, `email`, `phone`, `dateOfBirth`, `address`, `emergencyContact` | Read all; update `name`, `email`, `phone`, `officeRoom`, `officeHours`, `specialization` | Read & update `name`, `email` | Reject immutable fields (`rollNumber`, `facultyCode`, `departmentId`, `courseId`, `semester`, `status`) with `403` |
| **Students Directory** | Denied (`403`) | Read students enrolled in faculty's `faculty_assignments` only | Full CRUD, dossier, status changes, archival | Faculty queries `INNER JOIN enrollments` + `faculty_assignments WHERE faculty_id = ?` |
| **Faculty Directory** | View assigned instructor name/contact only | Own profile only | Full CRUD, status changes, class assignments | Only `admin` may call `/api/admin/faculty*` or `/api/admin/assignments*` |
| **Academic Structure** | Read own enrolled subjects & timetable | Read assigned subjects & own timetable | Full CRUD + archival (`departments`, `courses`, `subjects`, `classes`, `enrollments`, `timetable`) | `409 Conflict` on archive if active child records exist |
| **Attendance** | Read-only own attendance & summary | Read/submit/edit for assigned subjects (`date <= TODAY`) | Institutional summary, session details, audited corrections | Check `faculty_assignments`; block future dates (`422`); check `allowFacultyAttendanceEdit` / `allowAdminAttendanceCorrection` |
| **Assessments & Marks** | Read-only `published = 1` marks for own enrollments | Create assessments (`allowFacultyCreateAssessment`), save draft marks for enrolled students, publish (`allowFacultyPublishResults`) | View all assessments; create assessments | Never return `published = 0` to students; block publish (`422`) if any enrolled student has `obtained_marks IS NULL` |
| **Announcements** | Read `Published` notices matching `Everyone`, `Students`, own `Department`/`Course`/`Class`; mark read | Read `Everyone`/`Faculty`/own `Department`/own authored; create/edit/publish/delete own `Draft` to `Faculty` or assigned `Class` | Full CRUD, target any audience, pin/unpin, publish, archive | Faculty blocked (`403`) from `Department`/`Course`, or `Everyone` unless `allowFacultyCampusWideAnnouncements = true`, and from unassigned `targetSubjectIds` |
| **Support Tickets** | Create (`Open`), read own tickets, reply to own tickets | Denied (`403`) | Read all (dept filter), reply (5s dedup), change status | Student ownership `ticket.student_id === sessionStudentId` (`403`); status changes `admin`-only; enforce `allowTicketReopen` |
| **Campus Info** | Read `Published` resources & events | Read `Published` resources & events | Full CRUD & `Draft`/`Published`/`Archived` transitions | Public/directory endpoints filter `status = 'Published'` (`publish_status = 'Published'` for facilities) |
| **System Settings & Users** | Own `user_preferences` only | Own `user_preferences` only | `system_config` + `users/{id}/status` | Sole-admin lock (`403`): cannot set last active `admin` to `Inactive`/`Archived`/`Pending Approval` |

---

## 3. Institutional Policy Flags (`system_config`)

All 9 boolean flags + `lowAttendanceThreshold` in `DEFAULT_SYSTEM_CONFIG` (`assets/js/config/constants.js`) must be enforced server-side in PHP:
1. `low_attendance_threshold` (`75`)
2. `allow_student_self_registration` (`true`)
3. `require_student_approval` (`false` -> `Provisional` vs `true` -> `Pending Approval`)
4. `allow_faculty_announcement_publish` (`true`)
5. `allow_faculty_campus_wide_announcements` (`false`)
6. `allow_faculty_attendance_edit` (`true`)
7. `allow_admin_attendance_correction` (`true`)
8. `allow_faculty_create_assessment` (`true`)
9. `allow_faculty_publish_results` (`true`)
10. `allow_ticket_reopen` (`true`)

