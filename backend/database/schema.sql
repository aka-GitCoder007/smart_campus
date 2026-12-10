-- ============================================================================
-- Smart Campus Management and Student Support System
-- MariaDB 10.11+ / MySQL 8+ Relational Database Schema
-- Engine: InnoDB | Charset: utf8mb4 | Collation: utf8mb4_unicode_ci
--
-- Target Database Name: student_management_system
-- Note: Keep this file free of hardcoded `USE <db>;` so it can be imported
--       safely into `student_management_system` or a temporary test database.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Authentication, Preferences & Security
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(40) NOT NULL,
    role ENUM('student', 'faculty', 'admin') NOT NULL,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NOT NULL,
    institutional_id VARCHAR(60) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    status ENUM('Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived') NOT NULL DEFAULT 'Active',
    avatar_color VARCHAR(20) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email),
    UNIQUE KEY uq_users_institutional_id (institutional_id),
    KEY idx_users_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id VARCHAR(40) NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_password_resets_token_hash (token_hash),
    KEY idx_password_resets_user (user_id),
    CONSTRAINT fk_password_resets_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id VARCHAR(40) NOT NULL,
    email_notifs TINYINT(1) NOT NULL DEFAULT 1,
    announcement_alerts TINYINT(1) NOT NULL DEFAULT 1,
    attendance_reminders TINYINT(1) NOT NULL DEFAULT 1,
    ticket_updates TINYINT(1) NOT NULL DEFAULT 1,
    event_notifs TINYINT(1) NOT NULL DEFAULT 1,
    large_text TINYINT(1) NOT NULL DEFAULT 0,
    reduced_motion TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_user_preferences_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Academic Structure
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS departments (
    id VARCHAR(40) NOT NULL,
    code VARCHAR(20) NOT NULL,
    name VARCHAR(150) NOT NULL,
    head_name VARCHAR(120) NULL,
    email VARCHAR(190) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    building VARCHAR(150) NOT NULL,
    status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_departments_code (code),
    KEY idx_departments_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses (
    id VARCHAR(40) NOT NULL,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(180) NOT NULL,
    department_id VARCHAR(40) NOT NULL,
    duration_years TINYINT UNSIGNED NOT NULL DEFAULT 4,
    total_semesters TINYINT UNSIGNED NOT NULL DEFAULT 8,
    status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_courses_code (code),
    KEY idx_courses_dept (department_id, status),
    CONSTRAINT fk_courses_department
        FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subjects (
    id VARCHAR(40) NOT NULL,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(180) NOT NULL,
    course_id VARCHAR(40) NOT NULL,
    department_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    credits TINYINT UNSIGNED NOT NULL DEFAULT 3,
    subject_type ENUM('Core', 'Lab', 'Elective') NOT NULL DEFAULT 'Core',
    status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active',
    max_internal_marks SMALLINT UNSIGNED NOT NULL DEFAULT 30,
    max_final_marks SMALLINT UNSIGNED NOT NULL DEFAULT 70,
    overview TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_subjects_course_code (course_id, code),
    KEY idx_subjects_course_sem (course_id, semester, status),
    KEY idx_subjects_department (department_id),
    CONSTRAINT fk_subjects_course
        FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE RESTRICT,
    CONSTRAINT fk_subjects_department
        FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS classes (
    id VARCHAR(40) NOT NULL,
    code VARCHAR(60) NOT NULL,
    course_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    section VARCHAR(10) NOT NULL DEFAULT 'A',
    subject_id VARCHAR(40) NOT NULL,
    academic_session VARCHAR(60) NOT NULL,
    status ENUM('Active', 'Archived') NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_classes_code (code),
    UNIQUE KEY uq_classes_cohort (course_id, semester, section, subject_id, academic_session),
    KEY idx_classes_subject (subject_id),
    CONSTRAINT fk_classes_course
        FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE RESTRICT,
    CONSTRAINT fk_classes_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. People, Assignments, Enrollments & Timetables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS students (
    id VARCHAR(40) NOT NULL,
    user_id VARCHAR(40) NULL,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NOT NULL,
    roll_number VARCHAR(50) NOT NULL,
    registration_number VARCHAR(60) NULL,
    academic_session VARCHAR(60) NOT NULL,
    department_id VARCHAR(40) NOT NULL,
    course_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    section VARCHAR(10) NOT NULL DEFAULT 'A',
    date_of_birth DATE NULL,
    phone VARCHAR(30) NULL,
    address VARCHAR(255) NULL,
    emergency_contact VARCHAR(150) NULL,
    status ENUM('Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived') NOT NULL DEFAULT 'Active',
    enrolled_at DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_students_user_id (user_id),
    UNIQUE KEY uq_students_email (email),
    UNIQUE KEY uq_students_roll_number (roll_number),
    UNIQUE KEY uq_students_registration_number (registration_number),
    KEY idx_students_dept_course_sem (department_id, course_id, semester, status),
    KEY idx_students_course (course_id),
    CONSTRAINT fk_students_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_students_department
        FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE RESTRICT,
    CONSTRAINT fk_students_course
        FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faculty (
    id VARCHAR(40) NOT NULL,
    user_id VARCHAR(40) NULL,
    faculty_code VARCHAR(50) NOT NULL,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(190) NOT NULL,
    department_id VARCHAR(40) NOT NULL,
    designation VARCHAR(120) NOT NULL,
    phone VARCHAR(30) NULL,
    office_room VARCHAR(100) NULL,
    office_hours VARCHAR(120) NULL,
    specialization VARCHAR(200) NULL,
    status ENUM('Active', 'Inactive', 'Archived') NOT NULL DEFAULT 'Active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_faculty_user_id (user_id),
    UNIQUE KEY uq_faculty_code (faculty_code),
    UNIQUE KEY uq_faculty_email (email),
    KEY idx_faculty_dept_status (department_id, status),
    CONSTRAINT fk_faculty_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_faculty_department
        FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS faculty_assignments (
    id VARCHAR(40) NOT NULL,
    faculty_id VARCHAR(40) NOT NULL,
    subject_id VARCHAR(40) NOT NULL,
    course_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    section VARCHAR(10) NOT NULL DEFAULT 'A',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_fa_fac_sub_sec (faculty_id, subject_id, section),
    KEY idx_fa_subject (subject_id),
    KEY idx_fa_course (course_id),
    CONSTRAINT fk_fa_faculty
        FOREIGN KEY (faculty_id) REFERENCES faculty (id) ON DELETE RESTRICT,
    CONSTRAINT fk_fa_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
    CONSTRAINT fk_fa_course
        FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrollments (
    id VARCHAR(40) NOT NULL,
    student_id VARCHAR(40) NOT NULL,
    subject_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_enrollment_stu_sub (student_id, subject_id),
    KEY idx_enrollment_subject (subject_id),
    CONSTRAINT fk_enrollments_student
        FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT,
    CONSTRAINT fk_enrollments_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS timetables (
    id VARCHAR(40) NOT NULL,
    day ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday') NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    subject_id VARCHAR(40) NOT NULL,
    faculty_id VARCHAR(40) NOT NULL,
    room VARCHAR(80) NOT NULL,
    course_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_tt_day_faculty (day, faculty_id),
    KEY idx_tt_day_cohort (day, course_id, semester),
    KEY idx_tt_subject (subject_id),
    CONSTRAINT fk_timetables_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
    CONSTRAINT fk_timetables_faculty
        FOREIGN KEY (faculty_id) REFERENCES faculty (id) ON DELETE RESTRICT,
    CONSTRAINT fk_timetables_course
        FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE RESTRICT,
    CONSTRAINT chk_timetables_time_range CHECK (end_time > start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Attendance & Correction Audit
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS attendance_sessions (
    id VARCHAR(40) NOT NULL,
    subject_id VARCHAR(40) NOT NULL,
    session_date DATE NOT NULL,
    session_slot VARCHAR(30) NOT NULL,
    marked_by_faculty_id VARCHAR(40) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_att_sub_date_slot (subject_id, session_date, session_slot),
    KEY idx_att_sess_faculty (marked_by_faculty_id),
    CONSTRAINT fk_att_sess_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
    CONSTRAINT fk_att_sess_faculty
        FOREIGN KEY (marked_by_faculty_id) REFERENCES faculty (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_records (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    session_id VARCHAR(40) NOT NULL,
    student_id VARCHAR(40) NOT NULL,
    status ENUM('Present', 'Absent') NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_att_rec_sess_stu (session_id, student_id),
    KEY idx_att_rec_student (student_id, status),
    CONSTRAINT fk_att_rec_session
        FOREIGN KEY (session_id) REFERENCES attendance_sessions (id) ON DELETE CASCADE,
    CONSTRAINT fk_att_rec_student
        FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_corrections (
    id VARCHAR(40) NOT NULL,
    session_id VARCHAR(40) NOT NULL,
    student_id VARCHAR(40) NOT NULL,
    previous_status ENUM('Present', 'Absent') NOT NULL,
    new_status ENUM('Present', 'Absent') NOT NULL,
    reason VARCHAR(500) NOT NULL,
    actor_user_id VARCHAR(40) NULL,
    actor_name VARCHAR(120) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_att_corr_session (session_id),
    KEY idx_att_corr_student (student_id),
    CONSTRAINT fk_att_corr_session
        FOREIGN KEY (session_id) REFERENCES attendance_sessions (id) ON DELETE RESTRICT,
    CONSTRAINT fk_att_corr_student
        FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT,
    CONSTRAINT fk_att_corr_actor
        FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Assessments & Marks
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS assessments (
    id VARCHAR(40) NOT NULL,
    subject_id VARCHAR(40) NOT NULL,
    faculty_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    title VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL,
    max_marks DECIMAL(6,2) NOT NULL,
    status ENUM('Draft', 'Published') NOT NULL DEFAULT 'Draft',
    published_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_assessments_sub_status (subject_id, status),
    KEY idx_assessments_faculty (faculty_id),
    CONSTRAINT fk_assessments_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT,
    CONSTRAINT fk_assessments_faculty
        FOREIGN KEY (faculty_id) REFERENCES faculty (id) ON DELETE RESTRICT,
    CONSTRAINT chk_assessments_max_marks CHECK (max_marks > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS marks (
    id VARCHAR(40) NOT NULL,
    assessment_id VARCHAR(40) NOT NULL,
    student_id VARCHAR(40) NOT NULL,
    subject_id VARCHAR(40) NOT NULL,
    semester TINYINT UNSIGNED NOT NULL,
    assessment_name VARCHAR(150) NOT NULL,
    max_marks DECIMAL(6,2) NOT NULL,
    obtained_marks DECIMAL(6,2) NULL COMMENT 'NULL represents Missing, distinct from 0',
    published TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_marks_asm_stu (assessment_id, student_id),
    KEY idx_marks_student_pub (student_id, published),
    KEY idx_marks_subject (subject_id),
    CONSTRAINT fk_marks_assessment
        FOREIGN KEY (assessment_id) REFERENCES assessments (id) ON DELETE CASCADE,
    CONSTRAINT fk_marks_student
        FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT,
    CONSTRAINT fk_marks_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Announcements & Support Tickets
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS announcements (
    id VARCHAR(40) NOT NULL,
    title VARCHAR(200) NOT NULL,
    content TEXT NOT NULL,
    category VARCHAR(60) NOT NULL,
    priority ENUM('Normal', 'Important', 'Urgent') NOT NULL DEFAULT 'Normal',
    audience ENUM('Everyone', 'Students', 'Faculty', 'Department', 'Course', 'Class') NOT NULL,
    target_department_id VARCHAR(40) NULL,
    target_course_id VARCHAR(40) NULL,
    status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Draft',
    is_pinned TINYINT(1) NOT NULL DEFAULT 0,
    published_at DATETIME NULL,
    author_id VARCHAR(40) NULL,
    author_name VARCHAR(120) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_ann_status_aud_pin (status, audience, is_pinned, published_at),
    KEY idx_ann_target_dept (target_department_id),
    KEY idx_ann_target_course (target_course_id),
    KEY idx_ann_author (author_id),
    CONSTRAINT fk_ann_target_department
        FOREIGN KEY (target_department_id) REFERENCES departments (id) ON DELETE SET NULL,
    CONSTRAINT fk_ann_target_course
        FOREIGN KEY (target_course_id) REFERENCES courses (id) ON DELETE SET NULL,
    CONSTRAINT fk_ann_author
        FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcement_target_subjects (
    announcement_id VARCHAR(40) NOT NULL,
    subject_id VARCHAR(40) NOT NULL,
    PRIMARY KEY (announcement_id, subject_id),
    KEY idx_ats_subject (subject_id),
    CONSTRAINT fk_ats_announcement
        FOREIGN KEY (announcement_id) REFERENCES announcements (id) ON DELETE CASCADE,
    CONSTRAINT fk_ats_subject
        FOREIGN KEY (subject_id) REFERENCES subjects (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS announcement_reads (
    announcement_id VARCHAR(40) NOT NULL,
    user_id VARCHAR(40) NOT NULL,
    read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (announcement_id, user_id),
    KEY idx_ar_user (user_id),
    CONSTRAINT fk_ar_announcement
        FOREIGN KEY (announcement_id) REFERENCES announcements (id) ON DELETE CASCADE,
    CONSTRAINT fk_ar_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_tickets (
    id VARCHAR(40) NOT NULL,
    student_id VARCHAR(40) NOT NULL,
    user_id VARCHAR(40) NULL,
    category VARCHAR(60) NOT NULL,
    subject VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    status ENUM('Open', 'In Progress', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open',
    priority ENUM('Low', 'Normal', 'High') NOT NULL DEFAULT 'Normal',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_tkt_stu_status (student_id, status),
    KEY idx_tkt_user (user_id),
    CONSTRAINT fk_tickets_student
        FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT,
    CONSTRAINT fk_tickets_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_ticket_status_history (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    ticket_id VARCHAR(40) NOT NULL,
    status ENUM('Open', 'In Progress', 'Resolved', 'Closed') NOT NULL,
    changed_by VARCHAR(120) NOT NULL,
    role VARCHAR(30) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_tsh_ticket (ticket_id),
    CONSTRAINT fk_tsh_ticket
        FOREIGN KEY (ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_replies (
    id VARCHAR(40) NOT NULL,
    ticket_id VARCHAR(40) NOT NULL,
    author_id VARCHAR(40) NULL,
    author_name VARCHAR(120) NOT NULL,
    author_role ENUM('student', 'faculty', 'admin') NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_sr_ticket (ticket_id),
    KEY idx_sr_author (author_id),
    CONSTRAINT fk_sr_ticket
        FOREIGN KEY (ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE,
    CONSTRAINT fk_sr_author
        FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Campus Information, System Config & Activity Audit Log
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS campus_resources (
    id VARCHAR(40) NOT NULL,
    kind ENUM('contact', 'library', 'facility', 'service') NOT NULL,
    title VARCHAR(180) NOT NULL,
    email VARCHAR(190) NULL,
    phone VARCHAR(30) NULL,
    hours VARCHAR(150) NULL,
    location VARCHAR(180) NULL,
    description TEXT NULL,
    availability_status ENUM('Open', 'Closed', 'Maintenance') NULL,
    publish_status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Published',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_campus_res_kind_pub (kind, publish_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS campus_events (
    id VARCHAR(40) NOT NULL,
    title VARCHAR(180) NOT NULL,
    category VARCHAR(60) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    description TEXT NULL,
    target_audience VARCHAR(40) NOT NULL DEFAULT 'Everyone',
    status ENUM('Draft', 'Published', 'Archived') NOT NULL DEFAULT 'Published',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_campus_events_date_status (status, start_date),
    CONSTRAINT chk_campus_events_dates CHECK (end_date >= start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_config (
    id TINYINT UNSIGNED NOT NULL DEFAULT 1,
    institution_name VARCHAR(180) NOT NULL,
    institution_code VARCHAR(40) NOT NULL,
    institution_email VARCHAR(190) NOT NULL,
    institution_phone VARCHAR(30) NOT NULL,
    institution_address VARCHAR(255) NOT NULL,
    academic_term VARCHAR(60) NOT NULL,
    low_attendance_threshold TINYINT UNSIGNED NOT NULL DEFAULT 75,
    allow_student_self_registration TINYINT(1) NOT NULL DEFAULT 1,
    require_student_approval TINYINT(1) NOT NULL DEFAULT 0,
    allow_faculty_announcement_publish TINYINT(1) NOT NULL DEFAULT 1,
    allow_faculty_campus_wide_announcements TINYINT(1) NOT NULL DEFAULT 0,
    allow_faculty_attendance_edit TINYINT(1) NOT NULL DEFAULT 1,
    allow_admin_attendance_correction TINYINT(1) NOT NULL DEFAULT 1,
    allow_faculty_create_assessment TINYINT(1) NOT NULL DEFAULT 1,
    allow_faculty_publish_results TINYINT(1) NOT NULL DEFAULT 1,
    allow_ticket_reopen TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activity_logs (
    id VARCHAR(40) NOT NULL,
    actor_id VARCHAR(40) NOT NULL,
    actor VARCHAR(120) NOT NULL,
    actor_role VARCHAR(30) NOT NULL,
    action_type VARCHAR(60) NOT NULL,
    target_entity VARCHAR(60) NOT NULL,
    action VARCHAR(255) NOT NULL,
    summary VARCHAR(255) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_activity_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

