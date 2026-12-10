# MySQL 8+ Database Design — Smart Campus

**Engine:** InnoDB  
**Charset / Collation:** `utf8mb4` / `utf8mb4_unicode_ci`  
**Primary Keys:** `VARCHAR(40)` preserving existing frontend ID prefixes (`USR-STU-001`, `STU-001`, `DEPT-CS`, etc.) for seamless zero-breakage migration, or UUID/prefix-IDs generated server-side.  
**Timestamps:** Every table includes `created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP` and `updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` (except append-only audit tables which use `created_at`).

---

## 1. Complete Table Inventory (26 Normalized Tables from 22-Entity Model)

The 22-entity conceptual model in `docs/data-model.md` normalizes cleanly into **26 InnoDB tables** (splitting `campusInfo` into its 5 sub-entities, normalizing multi-valued arrays `attendance.records`, `announcements.targetSubjectIds`, `announcements.readByUserIds`, and `supportTickets.statusHistory`, plus `password_resets` for secure PHP authentication).

### 1.1 Authentication & Security Tables

1. **`users`**
   - `id VARCHAR(40) PK`
   - `role ENUM('student', 'faculty', 'admin') NOT NULL`
   - `name VARCHAR(120) NOT NULL`
   - `email VARCHAR(190) NOT NULL UNIQUE`
   - `institutional_id VARCHAR(60) NOT NULL UNIQUE`
   - `password_hash VARCHAR(255) NOT NULL` *(never returned in API JSON)*
   - `status ENUM('Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived') NOT NULL DEFAULT 'Active'`
   - `avatar_color VARCHAR(20) NULL`
   - `created_at`, `updated_at`
   - *Indexes:* `idx_users_role_status (role, status)`

2. **`password_resets`**
   - `id BIGINT UNSIGNED AUTO_INCREMENT PK`
   - `user_id VARCHAR(40) NOT NULL FK -> users.id ON DELETE CASCADE`
   - `token_hash CHAR(64) NOT NULL UNIQUE` *(SHA-256 of `random_bytes(32)`)*
   - `expires_at DATETIME NOT NULL`
   - `used_at DATETIME NULL`
   - `created_at`

3. **`user_preferences`**
   - `user_id VARCHAR(40) PK FK -> users.id ON DELETE CASCADE`
   - `email_notifs TINYINT(1) NOT NULL DEFAULT 1`
   - `announcement_alerts TINYINT(1) NOT NULL DEFAULT 1`
   - `attendance_reminders TINYINT(1) NOT NULL DEFAULT 1`
   - `ticket_updates TINYINT(1) NOT NULL DEFAULT 1`
   - `event_notifs TINYINT(1) NOT NULL DEFAULT 1`
   - `large_text TINYINT(1) NOT NULL DEFAULT 0`
   - `reduced_motion TINYINT(1) NOT NULL DEFAULT 0`
   - `created_at`, `updated_at`

### 1.2 Academic Structure Tables

4. **`departments`**
   - `id VARCHAR(40) PK`
   - `code VARCHAR(20) NOT NULL UNIQUE` *(uppercase)*
   - `name VARCHAR(150) NOT NULL`
   - `head_name VARCHAR(120) NULL`
   - `email VARCHAR(190) NOT NULL`
   - `phone VARCHAR(30) NOT NULL`
   - `building VARCHAR(150) NOT NULL`
   - `status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active'`
   - `created_at`, `updated_at`

5. **`courses`**
   - `id VARCHAR(40) PK`
   - `code VARCHAR(30) NOT NULL UNIQUE`
   - `name VARCHAR(180) NOT NULL`
   - `department_id VARCHAR(40) NOT NULL FK -> departments.id ON DELETE RESTRICT`
   - `duration_years TINYINT UNSIGNED NOT NULL DEFAULT 4`
   - `total_semesters TINYINT UNSIGNED NOT NULL DEFAULT 8`
   - `status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active'`
   - `created_at`, `updated_at`
   - *Indexes:* `idx_courses_dept (department_id, status)`

6. **`subjects`**
   - `id VARCHAR(40) PK`
   - `code VARCHAR(30) NOT NULL`
   - `name VARCHAR(180) NOT NULL`
   - `course_id VARCHAR(40) NOT NULL FK -> courses.id ON DELETE RESTRICT`
   - `department_id VARCHAR(40) NOT NULL FK -> departments.id ON DELETE RESTRICT`
   - `semester TINYINT UNSIGNED NOT NULL`
   - `credits TINYINT UNSIGNED NOT NULL DEFAULT 3`
   - `subject_type ENUM('Core', 'Lab', 'Elective') NOT NULL DEFAULT 'Core'`
   - `status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active'`
   - `max_internal_marks SMALLINT UNSIGNED NOT NULL DEFAULT 30`
   - `max_final_marks SMALLINT UNSIGNED NOT NULL DEFAULT 70`
   - `overview TEXT NULL`
   - `created_at`, `updated_at`
   - *Constraints:* `UNIQUE uq_subjects_course_code (course_id, code)`
   - *Indexes:* `idx_subjects_course_sem (course_id, semester, status)`

7. **`classes`**
   - `id VARCHAR(40) PK`
   - `code VARCHAR(60) NOT NULL UNIQUE`
   - `course_id VARCHAR(40) NOT NULL FK -> courses.id ON DELETE RESTRICT`
   - `semester TINYINT UNSIGNED NOT NULL`
   - `section VARCHAR(10) NOT NULL DEFAULT 'A'`
   - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE RESTRICT`
   - `academic_session VARCHAR(60) NOT NULL`
   - `status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active'`
   - `created_at`, `updated_at`
   - *Constraints:* `UNIQUE uq_classes_cohort (course_id, semester, section, subject_id, academic_session)`

### 1.3 People, Assignments & Enrollments

8. **`students`**
   - `id VARCHAR(40) PK`
   - `user_id VARCHAR(40) NULL UNIQUE FK -> users.id ON DELETE SET NULL`
   - `name VARCHAR(120) NOT NULL`
   - `email VARCHAR(190) NOT NULL UNIQUE`
   - `roll_number VARCHAR(50) NOT NULL UNIQUE`
   - `registration_number VARCHAR(60) NULL UNIQUE`
   - `academic_session VARCHAR(60) NOT NULL`
   - `department_id VARCHAR(40) NOT NULL FK -> departments.id ON DELETE RESTRICT`
   - `course_id VARCHAR(40) NOT NULL FK -> courses.id ON DELETE RESTRICT`
   - `semester TINYINT UNSIGNED NOT NULL`
   - `section VARCHAR(10) NOT NULL DEFAULT 'A'`
   - `date_of_birth DATE NULL`
   - `phone VARCHAR(30) NULL`
   - `address VARCHAR(255) NULL`
   - `emergency_contact VARCHAR(150) NULL`
   - `status ENUM('Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived') NOT NULL DEFAULT 'Active'`
   - `enrolled_at DATE NOT NULL`
   - `created_at`, `updated_at`
   - *Indexes:* `idx_students_dept_course_sem (department_id, course_id, semester, status)`

9. **`faculty`**
   - `id VARCHAR(40) PK`
   - `user_id VARCHAR(40) NULL UNIQUE FK -> users.id ON DELETE SET NULL`
   - `faculty_code VARCHAR(50) NOT NULL UNIQUE`
   - `name VARCHAR(120) NOT NULL`
   - `email VARCHAR(190) NOT NULL UNIQUE`
   - `department_id VARCHAR(40) NOT NULL FK -> departments.id ON DELETE RESTRICT`
   - `designation VARCHAR(120) NOT NULL`
   - `phone VARCHAR(30) NULL`
   - `office_room VARCHAR(100) NULL`
   - `office_hours VARCHAR(120) NULL`
   - `specialization VARCHAR(200) NULL`
   - `status ENUM('Active', 'Inactive', 'Archived') NOT NULL DEFAULT 'Active'`
   - `created_at`, `updated_at`
   - *Indexes:* `idx_faculty_dept_status (department_id, status)`

10. **`faculty_assignments`**
    - `id VARCHAR(40) PK`
    - `faculty_id VARCHAR(40) NOT NULL FK -> faculty.id ON DELETE RESTRICT`
    - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE RESTRICT`
    - `course_id VARCHAR(40) NOT NULL FK -> courses.id ON DELETE RESTRICT`
    - `semester TINYINT UNSIGNED NOT NULL`
    - `section VARCHAR(10) NOT NULL DEFAULT 'A'`
    - `created_at`, `updated_at`
    - *Constraints:* `UNIQUE uq_fa_fac_sub_sec (faculty_id, subject_id, section)`

11. **`enrollments`**
    - `id VARCHAR(40) PK`
    - `student_id VARCHAR(40) NOT NULL FK -> students.id ON DELETE RESTRICT`
    - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE RESTRICT`
    - `semester TINYINT UNSIGNED NOT NULL`
    - `created_at`, `updated_at`
    - *Constraints:* `UNIQUE uq_enrollment_stu_sub (student_id, subject_id)`

12. **`timetables`**
    - `id VARCHAR(40) PK`
    - `day ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday') NOT NULL`
    - `start_time TIME NOT NULL`
    - `end_time TIME NOT NULL`
    - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE RESTRICT`
    - `faculty_id VARCHAR(40) NOT NULL FK -> faculty.id ON DELETE RESTRICT`
    - `room VARCHAR(80) NOT NULL`
    - `course_id VARCHAR(40) NOT NULL FK -> courses.id ON DELETE RESTRICT`
    - `semester TINYINT UNSIGNED NOT NULL`
    - `created_at`, `updated_at`
    - *Indexes:* `idx_tt_day_faculty (day, faculty_id)`, `idx_tt_day_cohort (day, course_id, semester)`
    - *Check:* `CHECK (end_time > start_time)`

### 1.4 Attendance & Audit Tables

13. **`attendance_sessions`** *(maps to `attendance`)*
    - `id VARCHAR(40) PK`
    - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE RESTRICT`
    - `session_date DATE NOT NULL`
    - `session_slot VARCHAR(30) NOT NULL` *(e.g. `'09:00 - 10:00'`)*
    - `marked_by_faculty_id VARCHAR(40) NOT NULL FK -> faculty.id ON DELETE RESTRICT`
    - `created_at`, `updated_at`
    - *Constraints:* `UNIQUE uq_att_sub_date_slot (subject_id, session_date, session_slot)`

14. **`attendance_records`** *(normalized from `attendance.records[]`)*
    - `id BIGINT UNSIGNED AUTO_INCREMENT PK`
    - `session_id VARCHAR(40) NOT NULL FK -> attendance_sessions.id ON DELETE CASCADE`
    - `student_id VARCHAR(40) NOT NULL FK -> students.id ON DELETE RESTRICT`
    - `status ENUM('Present', 'Absent') NOT NULL`
    - `created_at`, `updated_at`
    - *Constraints:* `UNIQUE uq_att_rec_sess_stu (session_id, student_id)`
    - *Indexes:* `idx_att_rec_student (student_id, status)`

15. **`attendance_corrections`**
    - `id VARCHAR(40) PK`
    - `session_id VARCHAR(40) NOT NULL FK -> attendance_sessions.id ON DELETE RESTRICT`
    - `student_id VARCHAR(40) NOT NULL FK -> students.id ON DELETE RESTRICT`
    - `previous_status ENUM('Present', 'Absent') NOT NULL`
    - `new_status ENUM('Present', 'Absent') NOT NULL`
    - `reason VARCHAR(500) NOT NULL`
    - `actor_user_id VARCHAR(40) NULL FK -> users.id ON DELETE SET NULL`
    - `actor_name VARCHAR(120) NOT NULL`
    - `created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`

### 1.5 Assessments & Marks Tables

16. **`assessments`**
    - `id VARCHAR(40) PK`
    - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE RESTRICT`
    - `faculty_id VARCHAR(40) NOT NULL FK -> faculty.id ON DELETE RESTRICT`
    - `semester TINYINT UNSIGNED NOT NULL`
    - `title VARCHAR(150) NOT NULL`
    - `category VARCHAR(50) NOT NULL` *(validated against `ASSESSMENT_CATEGORIES`)*
    - `max_marks DECIMAL(6,2) NOT NULL`
    - `status ENUM('Draft', 'Published') NOT NULL DEFAULT 'Draft'`
    - `published_at DATETIME NULL`
    - `created_at`, `updated_at`
    - *Check:* `CHECK (max_marks > 0)`

17. **`marks`**
    - `id VARCHAR(40) PK`
    - `assessment_id VARCHAR(40) NOT NULL FK -> assessments.id ON DELETE CASCADE`
    - `student_id VARCHAR(40) NOT NULL FK -> students.id ON DELETE RESTRICT`
    - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE RESTRICT`
    - `semester TINYINT UNSIGNED NOT NULL`
    - `assessment_name VARCHAR(150) NOT NULL`
    - `max_marks DECIMAL(6,2) NOT NULL`
    - `obtained_marks DECIMAL(6,2) NULL` *(`NULL` = Missing, distinct from `0`)*
    - `published TINYINT(1) NOT NULL DEFAULT 0`
    - `created_at`, `updated_at`
    - *Constraints:* `UNIQUE uq_marks_asm_stu (assessment_id, student_id)`

### 1.6 Announcements & Support Tickets

18. **`announcements`**
    - `id VARCHAR(40) PK`
    - `title VARCHAR(200) NOT NULL`
    - `content TEXT NOT NULL`
    - `category VARCHAR(60) NOT NULL`
    - `priority ENUM('Normal', 'Important', 'Urgent') NOT NULL DEFAULT 'Normal'`
    - `audience ENUM('Everyone', 'Students', 'Faculty', 'Department', 'Course', 'Class') NOT NULL`
    - `target_department_id VARCHAR(40) NULL FK -> departments.id ON DELETE SET NULL`
    - `target_course_id VARCHAR(40) NULL FK -> courses.id ON DELETE SET NULL`
    - `status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Draft'`
    - `is_pinned TINYINT(1) NOT NULL DEFAULT 0`
    - `published_at DATETIME NULL`
    - `author_id VARCHAR(40) NULL FK -> users.id ON DELETE SET NULL`
    - `author_name VARCHAR(120) NOT NULL`
    - `created_at`, `updated_at`
    - *Indexes:* `idx_ann_status_aud_pin (status, audience, is_pinned, published_at)`

19. **`announcement_target_subjects`** *(normalized from `announcements.targetSubjectIds[]`)*
    - `announcement_id VARCHAR(40) NOT NULL FK -> announcements.id ON DELETE CASCADE`
    - `subject_id VARCHAR(40) NOT NULL FK -> subjects.id ON DELETE CASCADE`
    - `PRIMARY KEY (announcement_id, subject_id)`

20. **`announcement_reads`** *(normalized from `announcements.readByUserIds[]`)*
    - `announcement_id VARCHAR(40) NOT NULL FK -> announcements.id ON DELETE CASCADE`
    - `user_id VARCHAR(40) NOT NULL FK -> users.id ON DELETE CASCADE`
    - `read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`
    - `PRIMARY KEY (announcement_id, user_id)`

21. **`support_tickets`**
    - `id VARCHAR(40) PK`
    - `student_id VARCHAR(40) NOT NULL FK -> students.id ON DELETE RESTRICT`
    - `user_id VARCHAR(40) NULL FK -> users.id ON DELETE SET NULL`
    - `category VARCHAR(60) NOT NULL`
    - `subject VARCHAR(150) NOT NULL`
    - `description TEXT NOT NULL`
    - `status ENUM('Open', 'In Progress', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open'`
    - `priority ENUM('Low', 'Normal', 'High') NOT NULL DEFAULT 'Normal'`
    - `created_at`, `updated_at`
    - *Indexes:* `idx_tkt_stu_status (student_id, status)`

22. **`support_ticket_status_history`** *(normalized from `supportTickets.statusHistory[]`)*
    - `id BIGINT UNSIGNED AUTO_INCREMENT PK`
    - `ticket_id VARCHAR(40) NOT NULL FK -> support_tickets.id ON DELETE CASCADE`
    - `status ENUM('Open', 'In Progress', 'Resolved', 'Closed') NOT NULL`
    - `changed_by VARCHAR(120) NOT NULL`
    - `role VARCHAR(30) NOT NULL`
    - `created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`

23. **`support_replies`**
    - `id VARCHAR(40) PK`
    - `ticket_id VARCHAR(40) NOT NULL FK -> support_tickets.id ON DELETE CASCADE`
    - `author_id VARCHAR(40) NULL FK -> users.id ON DELETE SET NULL`
    - `author_name VARCHAR(120) NOT NULL`
    - `author_role ENUM('student', 'faculty', 'admin') NOT NULL`
    - `message TEXT NOT NULL`
    - `created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`

### 1.7 Campus Information, Config & Audit Log

24. **`campus_resources`** *(unifies `importantContacts`, `libraryInfo`, `facilities`, `studentServices`)*
    - `id VARCHAR(40) PK`
    - `kind ENUM('contact', 'library', 'facility', 'service') NOT NULL`
    - `title VARCHAR(180) NOT NULL` *(maps to `name` for library/facility, `title` for contact/service)*
    - `email VARCHAR(190) NULL`
    - `phone VARCHAR(30) NULL`
    - `hours VARCHAR(150) NULL`
    - `location VARCHAR(180) NULL` *(maps to `capacity` for library)*
    - `description TEXT NULL` *(maps to `portalNote` for library)*
    - `availability_status ENUM('Open', 'Closed', 'Maintenance') NULL` *(for `facility`)*
    - `publish_status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Published'`
    - `created_at`, `updated_at`
    - *Indexes:* `idx_campus_res_kind_pub (kind, publish_status)`

25. **`campus_events`** *(maps to `campusInfo.academicCalendar[]`)*
    - `id VARCHAR(40) PK`
    - `title VARCHAR(180) NOT NULL`
    - `category VARCHAR(60) NOT NULL`
    - `start_date DATE NOT NULL` *(JSON: `date`)*
    - `end_date DATE NOT NULL` *(JSON: `endDate`)*
    - `description TEXT NULL`
    - `target_audience VARCHAR(40) NOT NULL DEFAULT 'Everyone'`
    - `status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Published'`
    - `created_at`, `updated_at`
    - *Check:* `CHECK (end_date >= start_date)`

26. **`system_config`** & **`activity_logs`**
    - `system_config`: Single-row configuration table (`id TINYINT UNSIGNED PK DEFAULT 1`, `institution_name`, `institution_code`, `institution_email`, `institution_phone`, `institution_address`, `academic_term`, `low_attendance_threshold`, 9 boolean policy flags, `updated_at`).
    - `activity_logs`: `id VARCHAR(40) PK`, `actor_id VARCHAR(40)`, `actor VARCHAR(120)`, `actor_role VARCHAR(30)`, `action_type VARCHAR(60)`, `target_entity VARCHAR(60)`, `action VARCHAR(255)`, `summary VARCHAR(255)`, `created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP` (indexed on `created_at DESC`).

