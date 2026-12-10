# Entity Relationship Plan — Smart Campus

---

## 1. Entity Relationship Diagram (Normalized MySQL 8+ Schema)

```mermaid
erDiagram
    USERS ||--o| STUDENTS : "user_id (0..1)"
    USERS ||--o| FACULTY : "user_id (0..1)"
    USERS ||--o| USER_PREFERENCES : "user_id (1..1)"
    USERS ||--o{ PASSWORD_RESETS : "requests"
    USERS ||--o{ ANNOUNCEMENTS : "authors"
    USERS ||--o{ ANNOUNCEMENT_READS : "reads"

    DEPARTMENTS ||--o{ COURSES : "offers (RESTRICT)"
    DEPARTMENTS ||--o{ FACULTY : "employs (RESTRICT)"
    DEPARTMENTS ||--o{ STUDENTS : "houses (RESTRICT)"
    DEPARTMENTS ||--o{ SUBJECTS : "owns (RESTRICT)"

    COURSES ||--o{ SUBJECTS : "contains (RESTRICT)"
    COURSES ||--o{ STUDENTS : "enrolls_in (RESTRICT)"
    COURSES ||--o{ CLASSES : "schedules (RESTRICT)"

    SUBJECTS ||--o{ CLASSES : "instantiates"
    SUBJECTS ||--o{ FACULTY_ASSIGNMENTS : "taught_by"
    SUBJECTS ||--o{ ENROLLMENTS : "has"
    SUBJECTS ||--o{ TIMETABLES : "scheduled_at"
    SUBJECTS ||--o{ ATTENDANCE_SESSIONS : "session_for"
    SUBJECTS ||--o{ ASSESSMENTS : "evaluated_by"

    FACULTY ||--o{ FACULTY_ASSIGNMENTS : "assigned"
    FACULTY ||--o{ TIMETABLES : "teaches"
    FACULTY ||--o{ ATTENDANCE_SESSIONS : "marks"
    FACULTY ||--o{ ASSESSMENTS : "creates"

    STUDENTS ||--o{ ENROLLMENTS : "enrolls"
    STUDENTS ||--o{ ATTENDANCE_RECORDS : "recorded_in"
    STUDENTS ||--o{ MARKS : "receives"
    STUDENTS ||--o{ SUPPORT_TICKETS : "opens"

    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : "contains (CASCADE)"
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_CORRECTIONS : "audited_by"

    ASSESSMENTS ||--o{ MARKS : "grades (CASCADE)"

    ANNOUNCEMENTS ||--o{ ANNOUNCEMENT_TARGET_SUBJECTS : "targets (CASCADE)"
    ANNOUNCEMENTS ||--o{ ANNOUNCEMENT_READS : "tracked_by (CASCADE)"

    SUPPORT_TICKETS ||--o{ SUPPORT_REPLIES : "has (CASCADE)"
    SUPPORT_TICKETS ||--o{ SUPPORT_TICKET_STATUS_HISTORY : "transitions (CASCADE)"
```

---

## 2. Key Relationship & Integrity Rules

1. **Academic Hierarchy (`departments` → `courses` → `subjects` → `students`):**
   - `courses.department_id` must reference an active `departments.id`.
   - `subjects.course_id` must belong to `courses.id` and match `subjects.department_id === courses.department_id`.
   - `students.course_id` must belong to `students.department_id`, and `1 <= students.semester <= courses.total_semesters`.
2. **Non-Destructive Archival (`ON DELETE RESTRICT`):**
   - Departments cannot be archived (`409 Conflict`) if any non-archived `courses`, `faculty`, or `students` reference them.
   - Courses cannot be archived (`409 Conflict`) if any non-archived `subjects` or `students` reference them.
   - Subjects cannot be archived (`409 Conflict`) if any `enrollments` or `faculty_assignments` reference them.
   - Students and Faculty are never hard-deleted; their `status` transitions to `'Archived'`, preserving `attendance_records`, `marks`, and `support_tickets`.
3. **Faculty Assignment & Timetable Integrity:**
   - `faculty_assignments`: `faculty.department_id === subject.department_id`; `UNIQUE (faculty_id, subject_id, section)`.
   - Removing a `faculty_assignment` preserves historical `attendance_sessions` and `assessments`.
   - `timetables`: `end_time > start_time`; 3-way overlap prevention on `(day, time_range)` for `faculty_id`, `LOWER(TRIM(room))`, and `(course_id, semester)`.
4. **Transactional Multi-Table Mutations (`BEGIN ... COMMIT`):**
   - **Student Registration:** Insert `users` + insert `students` + insert `user_preferences` + insert `activity_logs`.
   - **Profile / Admin User Update:** Update `students`/`faculty` + sync `name`/`email`/`status` on `users` + insert `activity_logs`.
   - **Attendance Submission:** Upsert `attendance_sessions` + replace/upsert `attendance_records` + insert `activity_logs`.
   - **Admin Attendance Correction:** Update `attendance_records.status` + insert `attendance_corrections` + insert `activity_logs`.
   - **Marks Publication:** Validate all enrolled students have non-`NULL` `obtained_marks` + update `assessments.status = 'Published'` + update `marks.published = 1` + insert `activity_logs`.
   - **Ticket Creation / Status Update:** Insert/update `support_tickets` + append `support_ticket_status_history` + insert `activity_logs`.

