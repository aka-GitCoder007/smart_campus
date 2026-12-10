-- ============================================================================
-- Smart Campus Management and Student Support System
-- Idempotent Reference & Demo Seed Data (from assets/js/data/mockData.js & constants.js)
--
-- SAFETY NOTICE:
--   - Uses INSERT IGNORE so re-running this script never duplicates records.
--   - Demo accounts use the documented development password from README.md / docs/demo-guide.md
--     hashed with bcrypt; rotate or remove demo accounts before production deployment.
--   - Keeps this file free of hardcoded `USE <db>;` so it can be imported safely
--     into `student_management_system` or a temporary test database.
-- ============================================================================

SET NAMES utf8mb4;

-- 1. System Configuration (DEFAULT_SYSTEM_CONFIG from constants.js)
INSERT IGNORE INTO system_config (
    id, institution_name, institution_code, institution_email, institution_phone,
    institution_address, academic_term, low_attendance_threshold,
    allow_student_self_registration, require_student_approval,
    allow_faculty_announcement_publish, allow_faculty_campus_wide_announcements,
    allow_faculty_attendance_edit, allow_admin_attendance_correction,
    allow_faculty_create_assessment, allow_faculty_publish_results, allow_ticket_reopen
) VALUES (
    1,
    'Horizon Institute of Technology & Sciences',
    'HITS-SIM',
    'office@campus.edu.sim',
    '+1 (555) 210-4000',
    '100 Innovation Parkway, Horizon Campus',
    'Fall 2026',
    75,
    1, 0, 1, 0, 1, 1, 1, 1, 1
);

-- 2. Users (Documented Demo Accounts only)
INSERT IGNORE INTO users (id, role, name, email, institutional_id, password_hash, status, avatar_color) VALUES
('USR-STU-001', 'student', 'Aarav Mehta', 'student@smartcampus.demo', 'HITS-2024-0101', '$2y$10$4nsLYN93MI747TtTe2F5qOmEpavjt1lYwnXNt7ni1oilUtuj4QJE.', 'Active', '#4F46E5'),
('USR-FAC-001', 'faculty', 'Dr. Kavita Nair', 'faculty@smartcampus.demo', 'FAC-CS-204', '$2y$10$4nsLYN93MI747TtTe2F5qOmEpavjt1lYwnXNt7ni1oilUtuj4QJE.', 'Active', '#7C3AED'),
('USR-ADM-001', 'admin', 'Rohan Deshmukh', 'admin@smartcampus.demo', 'ADM-001', '$2y$10$4nsLYN93MI747TtTe2F5qOmEpavjt1lYwnXNt7ni1oilUtuj4QJE.', 'Active', '#0F172A');

-- 3. User Preferences
INSERT IGNORE INTO user_preferences (user_id, email_notifs, announcement_alerts, attendance_reminders, ticket_updates, event_notifs, large_text, reduced_motion) VALUES
('USR-STU-001', 1, 1, 1, 1, 1, 0, 0),
('USR-FAC-001', 1, 1, 1, 1, 1, 0, 0),
('USR-ADM-001', 1, 1, 1, 1, 1, 0, 0);

-- 4. Departments
INSERT IGNORE INTO departments (id, code, name, head_name, email, phone, building, status) VALUES
('DEPT-CS', 'CSE', 'Computer Science & Engineering', 'Dr. Kavita Nair', 'cse.office@campus.edu.sim', '+1 (555) 210-4100', 'Turing Innovation Block, Floor 3', 'Active'),
('DEPT-EC', 'ECE', 'Electronics & Communication', 'Prof. Vikramaditya Rao', 'ece.office@campus.edu.sim', '+1 (555) 210-4200', 'Maxwell Engineering Wing, Floor 2', 'Active'),
('DEPT-BA', 'BBA', 'School of Business & Management', 'Dr. Elena Rostova', 'bba.office@campus.edu.sim', '+1 (555) 210-4300', 'Founders Pavilion, Floor 1', 'Active'),
('DEPT-ME', 'ME', 'Mechanical & Automation', 'Prof. Siddharth Kulkarni', 'me.office@campus.edu.sim', '+1 (555) 210-4400', 'Workshop Complex, Block B', 'Active');

-- 5. Courses
INSERT IGNORE INTO courses (id, code, name, department_id, duration_years, total_semesters, status) VALUES
('CRS-BTCS', 'B.Tech CSE', 'Bachelor of Technology in Computer Science', 'DEPT-CS', 4, 8, 'Active'),
('CRS-BTEC', 'B.Tech ECE', 'Bachelor of Technology in Electronics', 'DEPT-EC', 4, 8, 'Active'),
('CRS-BBA', 'BBA', 'Bachelor of Business Administration', 'DEPT-BA', 3, 6, 'Active'),
('CRS-BTME', 'B.Tech ME', 'Bachelor of Technology in Mechanical Engineering', 'DEPT-ME', 4, 8, 'Active');

-- 6. Subjects
INSERT IGNORE INTO subjects (id, code, name, course_id, department_id, semester, credits, subject_type, status, max_internal_marks, max_final_marks, overview) VALUES
('SUB-CS501', 'CS-501', 'Database Management Systems', 'CRS-BTCS', 'DEPT-CS', 5, 4, 'Core', 'Active', 30, 70, 'Relational modeling, normalization, SQL query optimization, transactions, concurrency control, and distributed indexing.'),
('SUB-CS502', 'CS-502', 'Computer Networks', 'CRS-BTCS', 'DEPT-CS', 5, 4, 'Core', 'Active', 30, 70, 'Layered network architectures, TCP/IP congestion control, routing protocols, DNS, and socket-level transport reliability.'),
('SUB-CS503', 'CS-503', 'Software Engineering & Agile Systems', 'CRS-BTCS', 'DEPT-CS', 5, 3, 'Core', 'Active', 30, 70, 'Requirements engineering, modular software architecture, iterative sprints, automated testing, and maintainability practices.'),
('SUB-CS504', 'CS-504', 'Operating Systems Architecture', 'CRS-BTCS', 'DEPT-CS', 5, 4, 'Core', 'Active', 30, 70, 'Process scheduling, deadlocks, virtual memory paging, file system design, and kernel synchronization primitives.'),
('SUB-EC301', 'EC-301', 'Digital Signal Processing', 'CRS-BTEC', 'DEPT-EC', 3, 4, 'Core', 'Active', 30, 70, NULL),
('SUB-BA301', 'BA-301', 'Organizational Behavior & Leadership', 'CRS-BBA', 'DEPT-BA', 3, 3, 'Core', 'Active', 30, 70, NULL);

-- 7. Classes
INSERT IGNORE INTO classes (id, code, course_id, semester, section, subject_id, academic_session, status) VALUES
('CLS-001', 'CSE-S5-A-501', 'CRS-BTCS', 5, 'A', 'SUB-CS501', 'Fall 2026', 'Active'),
('CLS-002', 'CSE-S5-A-502', 'CRS-BTCS', 5, 'A', 'SUB-CS502', 'Fall 2026', 'Active'),
('CLS-003', 'CSE-S5-A-503', 'CRS-BTCS', 5, 'A', 'SUB-CS503', 'Fall 2026', 'Active'),
('CLS-004', 'CSE-S5-A-504', 'CRS-BTCS', 5, 'A', 'SUB-CS504', 'Fall 2026', 'Active'),
('CLS-005', 'ECE-S3-A-301', 'CRS-BTEC', 3, 'A', 'SUB-EC301', 'Fall 2026', 'Active'),
('CLS-006', 'BBA-S3-A-301', 'CRS-BBA', 3, 'A', 'SUB-BA301', 'Fall 2026', 'Active');

-- 8. Students
INSERT IGNORE INTO students (id, user_id, name, email, roll_number, registration_number, academic_session, department_id, course_id, semester, section, date_of_birth, phone, address, emergency_contact, status, enrolled_at) VALUES
('STU-001', 'USR-STU-001', 'Aarav Mehta', 'student@smartcampus.demo', 'CSE-24-0101', 'REG-2024-88101', '2026–2027 (Fall)', 'DEPT-CS', 'CRS-BTCS', 5, 'A', '2005-04-16', '+1 (555) 301-1101', '42 Maple Residence Hall, North Campus', 'Neha Mehta (+1 555-301-9901)', 'Active', '2024-08-12'),
('STU-002', NULL, 'Diya Sharma', 'diya.sharma@campus.edu.sim', 'CSE-24-0102', NULL, 'Fall 2026', 'DEPT-CS', 'CRS-BTCS', 5, 'A', NULL, '+1 (555) 301-1102', '18 Cedar Court, West Campus', 'Rajesh Sharma (+1 555-301-9902)', 'Active', '2024-08-12'),
('STU-003', NULL, 'Liam O’Connor', 'liam.oconnor@campus.edu.sim', 'CSE-24-0103', NULL, 'Fall 2026', 'DEPT-CS', 'CRS-BTCS', 5, 'A', NULL, '+1 (555) 301-1103', '77 Oakwood Lane, South Block', 'Claire O’Connor (+1 555-301-9903)', 'Active', '2024-08-12'),
('STU-004', NULL, 'Maya Lin', 'maya.lin@campus.edu.sim', 'CSE-24-0104', NULL, 'Fall 2026', 'DEPT-CS', 'CRS-BTCS', 5, 'A', NULL, '+1 (555) 301-1104', '12 Pinecrest Hostel, Room 204', 'Wei Lin (+1 555-301-9904)', 'Active', '2024-08-12'),
('STU-005', NULL, 'Kabir Verma', 'kabir.verma@campus.edu.sim', 'ECE-25-0201', NULL, 'Fall 2026', 'DEPT-EC', 'CRS-BTEC', 3, 'A', NULL, '+1 (555) 301-1201', '05 Birch Avenue, East Campus', 'Anil Verma (+1 555-301-9921)', 'Active', '2025-08-10'),
('STU-006', NULL, 'Sophia Alvarez', 'sophia.alvarez@campus.edu.sim', 'BBA-25-0301', NULL, 'Fall 2026', 'DEPT-BA', 'CRS-BBA', 3, 'A', NULL, '+1 (555) 301-1301', '29 Horizon Suites, Apt 3B', 'Carlos Alvarez (+1 555-301-9931)', 'Active', '2025-08-11'),
('STU-007', NULL, 'Ethan Brooks', 'ethan.brooks@campus.edu.sim', 'CSE-24-0105', NULL, 'Fall 2026', 'DEPT-CS', 'CRS-BTCS', 5, 'A', NULL, '+1 (555) 301-1105', '91 Elm Street, North Campus', 'Laura Brooks (+1 555-301-9905)', 'Inactive', '2024-08-12');

-- 9. Faculty
INSERT IGNORE INTO faculty (id, user_id, faculty_code, name, email, department_id, designation, phone, office_room, office_hours, specialization, status) VALUES
('FAC-001', 'USR-FAC-001', 'FAC-CS-204', 'Dr. Kavita Nair', 'faculty@smartcampus.demo', 'DEPT-CS', 'Associate Professor', '+1 (555) 410-2001', 'Turing Block, Room 312', 'Mon & Wed, 3:00 PM – 4:30 PM', 'Distributed Databases & Software Architecture', 'Active'),
('FAC-002', NULL, 'FAC-CS-209', 'Prof. Marcus Vance', 'marcus.vance@campus.edu.sim', 'DEPT-CS', 'Assistant Professor', '+1 (555) 410-2002', 'Turing Block, Room 318', NULL, NULL, 'Active'),
('FAC-003', NULL, 'FAC-EC-112', 'Prof. Vikramaditya Rao', 'vikram.rao@campus.edu.sim', 'DEPT-EC', 'Professor & HoD', '+1 (555) 410-2003', 'Maxwell Wing, Room 201', NULL, NULL, 'Active'),
('FAC-004', NULL, 'FAC-BA-105', 'Dr. Elena Rostova', 'elena.rostova@campus.edu.sim', 'DEPT-BA', 'Professor & Dean', '+1 (555) 410-2004', 'Founders Pavilion, Room 104', NULL, NULL, 'Active');

-- 10. Enrollments
INSERT IGNORE INTO enrollments (id, student_id, subject_id, semester) VALUES
('ENR-001', 'STU-001', 'SUB-CS501', 5),
('ENR-002', 'STU-001', 'SUB-CS502', 5),
('ENR-003', 'STU-001', 'SUB-CS503', 5),
('ENR-004', 'STU-001', 'SUB-CS504', 5),
('ENR-005', 'STU-002', 'SUB-CS501', 5),
('ENR-006', 'STU-002', 'SUB-CS502', 5),
('ENR-007', 'STU-002', 'SUB-CS503', 5),
('ENR-008', 'STU-003', 'SUB-CS501', 5),
('ENR-009', 'STU-003', 'SUB-CS503', 5),
('ENR-010', 'STU-004', 'SUB-CS501', 5),
('ENR-011', 'STU-004', 'SUB-CS502', 5),
('ENR-012', 'STU-005', 'SUB-EC301', 3),
('ENR-013', 'STU-006', 'SUB-BA301', 3);

-- 11. Faculty Assignments
INSERT IGNORE INTO faculty_assignments (id, faculty_id, subject_id, course_id, semester, section) VALUES
('FA-001', 'FAC-001', 'SUB-CS501', 'CRS-BTCS', 5, 'A'),
('FA-002', 'FAC-001', 'SUB-CS503', 'CRS-BTCS', 5, 'A'),
('FA-003', 'FAC-002', 'SUB-CS502', 'CRS-BTCS', 5, 'A'),
('FA-004', 'FAC-002', 'SUB-CS504', 'CRS-BTCS', 5, 'A'),
('FA-005', 'FAC-003', 'SUB-EC301', 'CRS-BTEC', 3, 'A'),
('FA-006', 'FAC-004', 'SUB-BA301', 'CRS-BBA', 3, 'A');

-- 12. Timetables
INSERT IGNORE INTO timetables (id, day, start_time, end_time, subject_id, faculty_id, room, course_id, semester) VALUES
('TT-001', 'Monday', '09:00:00', '10:00:00', 'SUB-CS501', 'FAC-001', 'Turing 302', 'CRS-BTCS', 5),
('TT-002', 'Monday', '11:30:00', '12:30:00', 'SUB-CS504', 'FAC-002', 'Turing 301', 'CRS-BTCS', 5),
('TT-003', 'Tuesday', '10:15:00', '11:15:00', 'SUB-CS502', 'FAC-002', 'Turing 304', 'CRS-BTCS', 5),
('TT-004', 'Tuesday', '14:00:00', '15:00:00', 'SUB-CS503', 'FAC-001', 'Lab C-2', 'CRS-BTCS', 5),
('TT-005', 'Wednesday', '09:00:00', '10:00:00', 'SUB-CS501', 'FAC-001', 'Turing 302', 'CRS-BTCS', 5),
('TT-006', 'Wednesday', '10:15:00', '11:15:00', 'SUB-CS502', 'FAC-002', 'Turing 304', 'CRS-BTCS', 5),
('TT-007', 'Wednesday', '11:30:00', '12:30:00', 'SUB-CS503', 'FAC-001', 'Lab C-2', 'CRS-BTCS', 5),
('TT-008', 'Wednesday', '14:00:00', '15:00:00', 'SUB-CS504', 'FAC-002', 'Turing 301', 'CRS-BTCS', 5),
('TT-009', 'Thursday', '09:00:00', '10:00:00', 'SUB-CS503', 'FAC-001', 'Turing 302', 'CRS-BTCS', 5),
('TT-010', 'Thursday', '11:30:00', '12:30:00', 'SUB-CS504', 'FAC-002', 'Lab OS-1', 'CRS-BTCS', 5),
('TT-011', 'Friday', '10:15:00', '11:15:00', 'SUB-CS501', 'FAC-001', 'Lab DB-1', 'CRS-BTCS', 5),
('TT-012', 'Friday', '13:30:00', '14:30:00', 'SUB-CS502', 'FAC-002', 'Turing 304', 'CRS-BTCS', 5),
('TT-013', 'Saturday', '10:00:00', '11:30:00', 'SUB-CS503', 'FAC-001', 'Innovation Hall', 'CRS-BTCS', 5);

-- 13. Attendance Sessions & Records
INSERT IGNORE INTO attendance_sessions (id, subject_id, session_date, session_slot, marked_by_faculty_id) VALUES
('ATT-001', 'SUB-CS501', '2026-12-02', '09:00 - 10:00', 'FAC-001'),
('ATT-002', 'SUB-CS501', '2026-12-04', '09:00 - 10:00', 'FAC-001'),
('ATT-003', 'SUB-CS502', '2026-12-03', '10:15 - 11:15', 'FAC-002'),
('ATT-004', 'SUB-CS503', '2026-12-05', '11:30 - 12:30', 'FAC-001'),
('ATT-005', 'SUB-CS504', '2026-12-06', '14:00 - 15:00', 'FAC-002');

INSERT IGNORE INTO attendance_records (session_id, student_id, status) VALUES
('ATT-001', 'STU-001', 'Present'),
('ATT-001', 'STU-002', 'Present'),
('ATT-001', 'STU-003', 'Absent'),
('ATT-001', 'STU-004', 'Present'),
('ATT-002', 'STU-001', 'Present'),
('ATT-002', 'STU-002', 'Present'),
('ATT-002', 'STU-003', 'Present'),
('ATT-002', 'STU-004', 'Present'),
('ATT-003', 'STU-001', 'Absent'),
('ATT-003', 'STU-002', 'Present'),
('ATT-003', 'STU-004', 'Present'),
('ATT-004', 'STU-001', 'Present'),
('ATT-004', 'STU-002', 'Present'),
('ATT-004', 'STU-003', 'Present'),
('ATT-005', 'STU-001', 'Present');

-- 14. Assessments & Marks (including NULL obtained_marks for MRK-009)
INSERT IGNORE INTO assessments (id, subject_id, faculty_id, semester, title, category, max_marks, status, published_at) VALUES
('ASM-001', 'SUB-CS501', 'FAC-001', 5, 'Mid-Term Internal', 'Internal examination', 30.00, 'Published', '2026-11-18 10:00:00'),
('ASM-002', 'SUB-CS501', 'FAC-001', 5, 'Lab Evaluation 1', 'Practical', 20.00, 'Published', '2026-11-25 14:00:00'),
('ASM-003', 'SUB-CS503', 'FAC-001', 5, 'Mid-Term Internal', 'Internal examination', 30.00, 'Published', '2026-11-20 11:00:00'),
('ASM-004', 'SUB-CS503', 'FAC-001', 5, 'Agile Sprint Assignment', 'Assignment', 25.00, 'Draft', NULL),
('ASM-005', 'SUB-CS502', 'FAC-002', 5, 'Mid-Term Internal', 'Internal examination', 30.00, 'Published', '2026-11-19 09:00:00'),
('ASM-006', 'SUB-CS502', 'FAC-002', 5, 'Lab Evaluation 1', 'Practical', 20.00, 'Published', '2026-11-25 14:00:00'),
('ASM-007', 'SUB-CS504', 'FAC-002', 5, 'Mid-Term Internal', 'Internal examination', 30.00, 'Published', '2026-11-21 10:00:00');

INSERT IGNORE INTO marks (id, assessment_id, student_id, subject_id, semester, assessment_name, max_marks, obtained_marks, published) VALUES
('MRK-001', 'ASM-001', 'STU-001', 'SUB-CS501', 5, 'Mid-Term Internal', 30.00, 27.00, 1),
('MRK-002', 'ASM-001', 'STU-002', 'SUB-CS501', 5, 'Mid-Term Internal', 30.00, 28.00, 1),
('MRK-003', 'ASM-001', 'STU-003', 'SUB-CS501', 5, 'Mid-Term Internal', 30.00, 22.00, 1),
('MRK-004', 'ASM-001', 'STU-004', 'SUB-CS501', 5, 'Mid-Term Internal', 30.00, 26.00, 1),
('MRK-005', 'ASM-005', 'STU-001', 'SUB-CS502', 5, 'Mid-Term Internal', 30.00, 24.00, 1),
('MRK-006', 'ASM-003', 'STU-001', 'SUB-CS503', 5, 'Mid-Term Internal', 30.00, 29.00, 1),
('MRK-007', 'ASM-007', 'STU-001', 'SUB-CS504', 5, 'Mid-Term Internal', 30.00, 25.00, 1),
('MRK-008', 'ASM-002', 'STU-001', 'SUB-CS501', 5, 'Lab Evaluation 1', 20.00, 18.00, 1),
('MRK-009', 'ASM-006', 'STU-001', 'SUB-CS502', 5, 'Lab Evaluation 1', 20.00, NULL, 1),
('MRK-010', 'ASM-004', 'STU-001', 'SUB-CS503', 5, 'Agile Sprint Assignment', 25.00, 23.00, 0),
('MRK-011', 'ASM-004', 'STU-002', 'SUB-CS503', 5, 'Agile Sprint Assignment', 25.00, 24.00, 0);

-- 15. Announcements, Target Subjects & Reads
INSERT IGNORE INTO announcements (id, title, content, category, priority, audience, target_department_id, target_course_id, status, is_pinned, published_at, author_id, author_name) VALUES
('ANN-001', 'Fall 2026 End-Semester Examination Schedule Released', 'The tentative examination timetable for Fall 2026 undergraduate programs is now available. Students are advised to verify their enrolled subject codes and report discrepancies via Student Support before December 18.', 'Examination', 'Urgent', 'Everyone', NULL, NULL, 'Published', 1, '2026-12-08 09:30:00', NULL, 'Office of Academic Affairs'),
('ANN-002', 'Database Systems Lab Project Evaluation Rubric', 'CS-501 project demonstrations will be evaluated during regular lab hours next week. Please ensure your ER diagram and normalization report are uploaded before the session.', 'Academic', 'Important', 'Class', NULL, NULL, 'Published', 0, '2026-12-07 14:15:00', 'USR-FAC-001', 'Dr. Kavita Nair'),
('ANN-003', 'Annual Tech Symposium: Innovation Showcase Call for Demos', 'Student teams and faculty mentors are invited to register prototypes for the Winter Innovation Expo at the Main Auditorium.', 'Campus Events', 'Normal', 'Everyone', NULL, NULL, 'Published', 0, '2026-12-06 11:00:00', NULL, 'Campus Student Council'),
('ANN-004', 'Faculty Gradebook Submission Deadline Reminder', 'All internal assessment marks must be finalized in the Faculty Portal by December 20 for administrative verification.', 'General', 'Important', 'Faculty', NULL, NULL, 'Published', 1, '2026-12-05 10:00:00', NULL, 'Administration Command Centre'),
('ANN-005', 'Draft: Spring 2027 Elective Pre-Registration Policy', 'Internal administrative draft — not yet published.', 'Academic', 'Normal', 'Students', NULL, NULL, 'Draft', 0, '2026-12-08 16:00:00', NULL, 'Office of Academic Affairs'),
('ANN-006', 'CS-503 Sprint Review Demo Guidelines', 'Draft checklist for Semester 5 Software Engineering teams ahead of Saturday demonstration.', 'Assignment', 'Normal', 'Class', NULL, NULL, 'Draft', 0, NULL, 'USR-FAC-001', 'Dr. Kavita Nair');

INSERT IGNORE INTO announcement_target_subjects (announcement_id, subject_id) VALUES
('ANN-002', 'SUB-CS501'),
('ANN-006', 'SUB-CS503');

INSERT IGNORE INTO announcement_reads (announcement_id, user_id) VALUES
('ANN-002', 'USR-STU-001');

-- 16. Support Tickets, Status History & Replies
INSERT IGNORE INTO support_tickets (id, student_id, user_id, category, subject, description, status, priority, created_at, updated_at) VALUES
('TKT-1042', 'STU-001', 'USR-STU-001', 'Administrative', 'Request for Bonafide Enrollment Certificate', 'Need an official enrollment verification letter for my summer internship application.', 'In Progress', 'Normal', '2026-12-05 10:20:00', '2026-12-07 15:10:00'),
('TKT-1039', 'STU-002', NULL, 'Technical', 'Campus Wi-Fi Certificate Renewal on Linux Laptop', 'Unable to authenticate with EduNet secure profile after OS update.', 'Open', 'High', '2026-12-08 08:45:00', '2026-12-08 08:45:00'),
('TKT-1031', 'STU-001', 'USR-STU-001', 'Academic', 'Extended Loan Request for Reference Textbook', 'Requesting a 7-day extension for Distributed Systems text due to mid-term project.', 'Resolved', 'Low', '2026-11-28 13:00:00', '2026-11-29 16:30:00');

INSERT IGNORE INTO support_ticket_status_history (id, ticket_id, status, changed_by, role, created_at) VALUES
(1, 'TKT-1042', 'Open', 'Aarav Mehta', 'student', '2026-12-05 10:20:00'),
(2, 'TKT-1042', 'In Progress', 'Rohan Deshmukh', 'admin', '2026-12-07 15:10:00'),
(3, 'TKT-1039', 'Open', 'Diya Sharma', 'student', '2026-12-08 08:45:00'),
(4, 'TKT-1031', 'Open', 'Aarav Mehta', 'student', '2026-11-28 13:00:00'),
(5, 'TKT-1031', 'Resolved', 'Central Library Desk', 'admin', '2026-11-29 16:30:00');

INSERT IGNORE INTO support_replies (id, ticket_id, author_id, author_name, author_role, message, created_at) VALUES
('RPL-001', 'TKT-1042', 'USR-ADM-001', 'Rohan Deshmukh (Admin)', 'admin', 'Your enrollment record has been verified. The signed digital letter is being prepared by the Registrar desk.', '2026-12-07 15:10:00'),
('RPL-002', 'TKT-1031', NULL, 'Central Library Desk', 'admin', 'Loan extended through December 6. Please return or renew at the digital kiosk.', '2026-11-29 16:30:00');

-- 17. Campus Resources & Events
INSERT IGNORE INTO campus_resources (id, kind, title, email, phone, hours, location, description, availability_status, publish_status) VALUES
('CNT-01', 'contact', 'Academic Registrar Office', 'registrar@campus.edu.sim', '+1 (555) 210-4001', 'Mon–Fri, 9:00 AM – 5:00 PM', 'Admin Block, Ground Floor', NULL, NULL, 'Published'),
('CNT-02', 'contact', 'Campus Health & Wellness Center', 'wellness@campus.edu.sim', '+1 (555) 210-4911', '24/7 Emergency Desk', 'Medical Wing, East Gate', NULL, NULL, 'Published'),
('CNT-03', 'contact', 'IT Helpdesk & Network Operations', 'ithelp@campus.edu.sim', '+1 (555) 210-4500', 'Mon–Sat, 8:00 AM – 8:00 PM', 'Turing Block, Room 101', NULL, NULL, 'Published'),
('LIB-01', 'library', 'Horizon Central Digital Library', NULL, NULL, 'Mon–Sat: 7:30 AM – 10:00 PM | Sun: 10:00 AM – 6:00 PM', '620 Seating Capacity, 14 Group Study Pods', 'Digital journal access available on campus intranet.', NULL, 'Published'),
('FACIL-01', 'facility', 'High-Performance Computing Lab', NULL, NULL, NULL, 'Turing Block 2F', '64 workstations with Linux/Windows dual-boot and GPU nodes.', 'Open', 'Published'),
('FACIL-02', 'facility', 'Student Innovation & Maker Studio', NULL, NULL, NULL, 'Founders Pavilion B1', '3D printers, IoT prototyping kits, and collaborative whiteboards.', 'Open', 'Published'),
('FACIL-03', 'facility', 'Indoor Sports & Fitness Arena', NULL, NULL, NULL, 'South Recreation Complex', 'Badminton courts, gymnasium, and track.', 'Open', 'Published'),
('SVC-01', 'service', 'Academic Advising & Mentorship', NULL, NULL, 'Mon–Fri, 10:00 AM – 4:00 PM', 'Student Success Suite 102', 'Course planning, faculty mentorship matching, and academic progress guidance.', NULL, 'Published'),
('SVC-02', 'service', 'Career & Internship Readiness Cell', NULL, NULL, 'Mon–Fri, 9:30 AM – 5:00 PM', 'Founders Pavilion 205', 'Resume reviews, mock technical interviews, and employer campus connect schedules.', NULL, 'Published'),
('SVC-03', 'service', 'Campus Counseling & Accessibility', NULL, NULL, 'Mon–Sat, 9:00 AM – 6:00 PM', 'Wellness Wing, Room 14', 'Confidential student wellbeing consultations and learning accommodation coordination.', NULL, 'Published');

INSERT IGNORE INTO campus_events (id, title, category, start_date, end_date, description, target_audience, status) VALUES
('CAL-01', 'Fall 2026 Project Evaluations', 'Academic', '2026-12-14', '2026-12-16', 'Semester project evaluations across engineering labs.', 'Everyone', 'Published'),
('CAL-02', 'End-Semester Theory Examinations Begin', 'Examination', '2026-12-22', '2026-12-30', 'Final semester theory examinations as per published schedule.', 'Everyone', 'Published'),
('CAL-03', 'Winter Recess', 'Holiday', '2027-01-04', '2027-01-12', 'Institutional winter break before Spring session.', 'Everyone', 'Published');

-- 18. Activity Logs
INSERT IGNORE INTO activity_logs (id, actor_id, actor, actor_role, action_type, target_entity, action, summary, created_at) VALUES
('ACT-001', 'USR-FAC-001', 'Dr. Kavita Nair', 'faculty', 'ATTENDANCE_MARKED', 'SUB-CS501', 'Marked attendance for CS-501 (Dec 04)', 'Marked 5 records for CS-501', '2026-12-04 10:05:00'),
('ACT-002', 'USR-STU-001', 'Aarav Mehta', 'student', 'TICKET_CREATED', 'TKT-1042', 'Submitted support ticket TKT-1042', 'Request for Bonafide Enrollment Certificate', '2026-12-05 10:20:00'),
('ACT-003', 'USR-ADM-001', 'Rohan Deshmukh', 'admin', 'ANNOUNCEMENT_PUBLISHED', 'ANN-001', 'Published Fall 2026 Exam Schedule notice', 'Broadcasted to Everyone', '2026-12-08 09:30:00');

