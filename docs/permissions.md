# Role Permissions & Access Control Matrix — Smart Campus

> **CRITICAL DISCLAIMER:**  
> All route guards in [`assets/js/app.js`](../assets/js/app.js) (`resolveGuardedRoute`) and service checks in `assets/js/services/*.js` are **frontend demonstration rules ONLY**. Browser-side storage and JavaScript can be inspected and modified by users; real authentication and RBAC **must** be enforced by the PHP/MySQL backend on every HTTP endpoint using authoritative server-side `$_SESSION` values.

---

## 1. Portal & Feature Permission Matrix

| Functional Domain | Student Role | Faculty Role | Administrator Role | Backend Enforcement Rules |
| :--- | :--- | :--- | :--- | :--- |
| **Own Profile** | View all; edit personal fields (`name`, `email`, `phone`, `dateOfBirth`, `address`, `emergencyContact`) | View all; edit personal/office fields (`name`, `email`, `phone`, `officeRoom`, `officeHours`, `specialization`) | View & edit Admin profile (`name`, `email`) | Derive user ID from `$_SESSION`; reject mutations to `rollNumber`, `facultyCode`, `departmentId`, `courseId`, `semester`, or `status` (`403`) |
| **Student Directory** | Own profile only (no access to peers) | View students **enrolled in faculty's assigned classes only** (`getAssignedStudents`) | Full create, edit, filter, detail view, approve, deactivate, archive | Query scoped by `faculty_assignments` join for Faculty; deny peer access for Students |
| **Faculty Management** | View assigned subject instructor name/contact only | Own profile only | Full create, edit, status change, assign/unassign classes | Only `admin` can create faculty or modify `faculty_assignments` (`403` for Faculty self-assignment) |
| **Academic Structure (Depts/Courses/Subjects/Classes)** | Read own enrolled subjects & course metadata | Read assigned subjects & schedules | Full CRUD + dependency-safe archival; enrollment & timetable management | Block Faculty/Student access (`403`); enforce `409 Conflict` when archiving parent with active children |
| **Attendance** | Read-only own attendance logs & percentage | Mark & edit sessions for **assigned subjects only** (`date <= TODAY`, subject to `allowFacultyAttendanceEdit`) | View institutional analytics, missing slots, audited record corrections (requires `allowAdminAttendanceCorrection` + reason) | Verify ownership against `faculty_assignments` and reject future dates (`422`) |
| **Assessments & Marks** | Read-only **Published** marks for own enrollments (`Draft` hidden) | Create assessments (`allowFacultyCreateAssessment`), enter draft marks for **enrolled students only**, publish when complete (`allowFacultyPublishResults`) | View institutional Draft/Published assessment overview | Never expose `published = false` marks to `/api/student/marks`; block publish if any enrolled student is missing |
| **Announcements** | Read **Published** targeted notices (`Everyone`, `Students`, matching `Department`/`Course`/`Class`); update own `readByUserIds` | Read `Everyone`/`Faculty` notices; draft/publish only to `Faculty` or **own assigned `Class` subjects** (no dept/course broadcast) | Full CRUD, target any audience (`Everyone`–`Class`), publish, archive | Enforce author audience whitelist server-side; filter `Draft`/`Archived` away from recipient feeds |
| **Support Tickets** | Create tickets (`Open`); read **own** tickets & reply to own threads; cannot change status | No access (`#/admin/tickets` & `#/student/support` blocked) | View all tickets with dept filters, reply (with 5s dedup), change status (`allowTicketReopen` enforced) | Enforce `ticket.student_id === sessionStudentId` (`403`); disallow non-admin status transitions |
| **Campus Information** | Read **Published** resources & events only (`Draft`/`Archived` hidden) | View published announcements/events | Full CRUD & `Draft`/`Published`/`Archived` publishing controls | Only serve `Published` catalog entries to directory endpoints |
| **Institution Settings & Accounts** | UI/accessibility preferences only (`userPreferences`) | UI/accessibility preferences only (`userPreferences`) | Modify `systemConfig`, institution info, account statuses (sole-admin deactivation blocked), reset demo dataset | Lock all `/api/admin/*` settings & account status routes to `role === 'admin'`; enforce sole-admin guard |

---

## 2. Provisional Institutional Policies (`systemConfig`)
These configurable toggles in `#/admin/settings` actively govern cross-role behavior:
1. `lowAttendanceThreshold` (`number`, default `75`): Controls Student warning tone, Faculty low-attendance badge, and Admin dashboard threshold bars.
2. `allowAdminAttendanceCorrection` (`boolean`, default `true`): Enables/disables Admin session record override with mandatory reason.
3. `allowStudentSelfRegistration` (`boolean`, default `true`): Controls `#/auth/register` form availability.
4. `requireStudentApproval` (`boolean`, default `false`): Marks newly registered students `Pending Approval` (blocking login until Admin approves to `Active`) vs immediate `Provisional` login.
5. `allowFacultyCreateAssessment` & `allowFacultyPublishResults` (`boolean`, default `true`): Controls Faculty gradebook creation and Student marks visibility publication.
6. `allowFacultyAnnouncementPublish` & `allowFacultyCampusWideAnnouncements` (`boolean`): Controls Faculty notice publishing privileges.
7. `allowTicketReopen` (`boolean`, default `true`): Controls whether `Resolved`/`Closed` tickets can reopen to `Open`/`In Progress`.
