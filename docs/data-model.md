# Frontend Data Model & Entity Specification — Smart Campus

**Schema Version:** `6` (`smart_campus_db_v6` in `localStorage`)  
**Source of Truth (Mock):** [`assets/js/data/mockData.js`](../assets/js/data/mockData.js) & [`assets/js/services/validationService.js`](../assets/js/services/validationService.js)  
**Note:** Constraints below represent proposed MySQL DDL design requirements; no `.sql` files exist in this frontend repository.

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    USERS ||--o| STUDENTS : "links (userId)"
    USERS ||--o| FACULTY : "links (userId)"
    DEPARTMENTS ||--o{ COURSES : "offers"
    DEPARTMENTS ||--o{ FACULTY : "employs"
    DEPARTMENTS ||--o{ STUDENTS : "houses"
    COURSES ||--o{ SUBJECTS : "contains"
    COURSES ||--o{ CLASSES : "schedules"
    SUBJECTS ||--o{ CLASSES : "instantiates"
    FACULTY ||--o{ FACULTY_ASSIGNMENTS : "assigned"
    SUBJECTS ||--o{ FACULTY_ASSIGNMENTS : "taught_by"
    STUDENTS ||--o{ ENROLLMENTS : "enrolls"
    SUBJECTS ||--o{ ENROLLMENTS : "has"
    SUBJECTS ||--o{ TIMETABLES : "slot"
    FACULTY ||--o{ TIMETABLES : "teaches"
    SUBJECTS ||--o{ ATTENDANCE : "session"
    FACULTY ||--o{ ATTENDANCE : "marked_by"
    ATTENDANCE ||--o{ ATTENDANCE_CORRECTIONS : "audits"
    SUBJECTS ||--o{ ASSESSMENTS : "evaluates"
    ASSESSMENTS ||--o{ MARKS : "grades"
    STUDENTS ||--o{ MARKS : "receives"
    STUDENTS ||--o{ SUPPORT_TICKETS : "opens"
    SUPPORT_TICKETS ||--o{ SUPPORT_REPLIES : "contains"
```

---

## 2. Core Entities

### 2.1 `users` (Authentication & Demo Identity)
- **Fields:** `id` (`string`, PK), `role` (`'student'|'faculty'|'admin'`, required), `name` (`string`, required), `email` (`string`, required, unique), `institutionalId` (`string`, required, unique), `status` (`'Active'|'Provisional'|'Pending Approval'|'Inactive'|'Archived'`, required), `avatarColor` (`string`, optional), `demoLabel` (`string`, optional).
- **Proposed SQL Constraints:** `UNIQUE (email)`, `UNIQUE (institutional_id)`. Never return `password_hash` to client responses.

### 2.2 `departments`
- **Fields:** `id` (`string`, PK), `code` (`string`, required, unique uppercase), `name` (`string`, required), `headName` (`string`, optional), `email` (`string`, required), `phone` (`string`, required), `building` (`string`, required), `status` (`'Active'|'Archived'`).
- **Validation:** Archival blocked if active `courses`, `faculty`, or `students` reference `departmentId`.

### 2.3 `courses`
- **Fields:** `id` (`string`, PK), `code` (`string`, required, unique), `name` (`string`, required), `departmentId` (`string`, FK -> `departments.id`, required), `durationYears` (`number`), `totalSemesters` (`number`, >= 1), `status` (`'Active'|'Archived'`).
- **Validation:** Archival blocked if active `subjects` or `students` reference `courseId`.

### 2.4 `subjects`
- **Fields:** `id` (`string`, PK), `code` (`string`, required), `name` (`string`, required), `courseId` (`string`, FK -> `courses.id`, required), `departmentId` (`string`, FK -> `departments.id`, derived/required), `semester` (`number`, `1..course.totalSemesters`), `credits` (`number`), `subjectType` (`'Core'|'Lab'|'Elective'`), `status` (`'Active'|'Archived'`), `maxInternalMarks` (`number`), `maxFinalMarks` (`number`), `overview` (`string`, optional).
- **Proposed SQL Constraints:** `UNIQUE (course_id, code)`. Archival blocked if `enrollments` or `faculty_assignments` depend on it.

### 2.5 `classes`
- **Fields:** `id` (`string`, PK), `code` (`string`, unique), `courseId` (`string`, FK), `semester` (`number`), `section` (`string`, uppercase), `subjectId` (`string`, FK -> `subjects.id`), `academicSession` (`string`), `status` (`'Active'|'Archived'`).
- **Proposed SQL Constraints:** `UNIQUE (course_id, semester, section, subject_id, academic_session)`.

### 2.6 `students`
- **Fields:** `id` (`string`, PK), `userId` (`string|null`, FK -> `users.id`), `name` (`string`, required), `email` (`string`, required, unique), `rollNumber` (`string`, required, unique), `registrationNumber` (`string`, optional), `academicSession` (`string`), `departmentId` (`string`, FK, required), `courseId` (`string`, FK, required), `semester` (`number`, required), `section` (`string`, required), `dateOfBirth` (`string`, optional), `phone` (`string`, optional), `address` (`string`, optional), `emergencyContact` (`string`, optional), `status` (`'Active'|'Provisional'|'Pending Approval'|'Inactive'|'Archived'`), `enrolledAt` (`ISO date`).
- **Validation:** Must satisfy active `departmentId -> courseId -> semester`. Historical records remain intact on `Archived`.

### 2.7 `faculty`
- **Fields:** `id` (`string`, PK), `userId` (`string|null`, FK -> `users.id`), `facultyCode` (`string`, required, unique), `name` (`string`, required), `email` (`string`, required, unique), `departmentId` (`string`, FK, required), `designation` (`string`, required), `phone` (`string`, optional), `officeRoom` (`string`, optional), `officeHours` (`string`, optional), `specialization` (`string`, optional), `status` (`'Active'|'Inactive'|'Archived'`).

### 2.8 `facultyAssignments`
- **Fields:** `id` (`string`, PK), `facultyId` (`string`, FK -> `faculty.id`), `subjectId` (`string`, FK -> `subjects.id`), `courseId` (`string`, FK), `semester` (`number`), `section` (`string`).
- **Constraints & Rules:** `UNIQUE (faculty_id, subject_id, section)`; `faculty.departmentId === subject.departmentId`; no overlapping timetable slots for `facultyId`.

### 2.9 `enrollments`
- **Fields:** `id` (`string`, PK), `studentId` (`string`, FK -> `students.id`), `subjectId` (`string`, FK -> `subjects.id`), `semester` (`number`).
- **Constraints:** `UNIQUE (student_id, subject_id)`.

### 2.10 `timetables`
- **Fields:** `id` (`string`, PK), `day` (`'Monday'..'Saturday'`), `startTime` (`'HH:mm'`), `endTime` (`'HH:mm'`), `subjectId` (`string`, FK), `facultyId` (`string`, FK), `room` (`string`), `courseId` (`string`, FK), `semester` (`number`).
- **Validation:** `endTime > startTime`; no overlapping slot for the same `facultyId`, normalized `room`, or student cohort `(courseId, semester)`.

### 2.11 `attendance` & `attendanceCorrections`
- **Session Fields:** `id` (`string`, PK), `subjectId` (`string`, FK), `date` (`YYYY-MM-DD`), `sessionSlot` (`string`), `markedByFacultyId` (`string`, FK), `records` (`Array<{ studentId: string, status: 'Present'|'Absent' }>`).
- **Correction Audit Fields:** `id` (`string`, PK), `sessionId` (`string`, FK), `studentId` (`string`, FK), `previousStatus` (`string`), `newStatus` (`string`), `reason` (`string`, min 5 chars), `actorName` (`string`), `timestamp` (`ISO datetime`).
- **Constraints:** `UNIQUE (subject_id, session_date, session_slot)` and in relational SQL a child table `attendance_records` with `UNIQUE (session_id, student_id)`.

### 2.12 `assessments` & `marks`
- **Assessment Fields:** `id` (`string`, PK), `subjectId` (`string`, FK), `facultyId` (`string`, FK), `semester` (`number`), `title` (`string`), `category` (`'Quiz'|'Internal Exam'|'Lab Evaluation'|'Assignment'`), `maxMarks` (`number > 0`), `status` (`'Draft'|'Published'`), `publishedAt` (`ISO|null`).
- **Marks Fields:** `id` (`string`, PK), `assessmentId` (`string`, FK), `studentId` (`string`, FK), `subjectId` (`string`, FK), `semester` (`number`), `assessmentName` (`string`), `maxMarks` (`number`), `obtainedMarks` (`number|null`, where `null` = Missing, distinct from `0`), `published` (`boolean`), `updatedAt` (`ISO date`).
- **Constraints:** `UNIQUE (assessment_id, student_id)`. Publishing requires every enrolled student to have non-`null` marks (`0 <= obtainedMarks <= maxMarks`).

### 2.13 `announcements`
- **Fields:** `id` (`string`, PK), `title` (`string`), `content` (`string`), `category` (`string`), `priority` (`'Normal'|'Important'|'Urgent'`), `audience` (`'Everyone'|'Students'|'Faculty'|'Department'|'Course'|'Class'`), `targetDepartmentId` (`string|null`), `targetCourseId` (`string|null`), `targetSubjectIds` (`string[]`), `status` (`'Draft'|'Published'|'Archived'`), `isPinned` (`boolean`), `publishedAt` (`ISO|null`), `authorId` (`string|null`), `authorName` (`string`), `readByUserIds` (`string[]`).
- **Relational Note:** Convert `readByUserIds` to a normalized `announcement_reads (announcement_id, user_id, read_at)` join table in MySQL.

### 2.14 `supportTickets` & `supportReplies`
- **Ticket Fields:** `id` (`string`, PK), `studentId` (`string`, FK), `userId` (`string|null`), `category` (`string`), `subject` (`string`), `description` (`string`), `status` (`'Open'|'In Progress'|'Resolved'|'Closed'`), `priority` (`'Low'|'Normal'|'High'`), `createdAt` (`ISO`), `updatedAt` (`ISO`), `statusHistory` (`Array<{ status, changedBy, role, timestamp }>`).
- **Reply Fields:** `id` (`string`, PK), `ticketId` (`string`, FK), `authorId` (`string|null`), `authorName` (`string`), `authorRole` (`string`), `message` (`string`), `createdAt` (`ISO`).

### 2.15 `campusInfo`, `systemConfig`, `userPreferences`, `activityLogs`
- **`campusInfo`:** `importantContacts[]`, `academicCalendar[]`, `libraryInfo`, `facilities[]`, `studentServices[]` (all carry `Draft`/`Published`/`Archived` visibility status; events validate `endDate >= date`).
- **`systemConfig`:** `institutionName`, `academicTerm`, `institutionEmail`, `institutionPhone`, `institutionAddress`, `lowAttendanceThreshold`, `allowFacultyCreateAssessment`, `allowFacultyPublishResults`, `allowFacultyAttendanceEdit`, `allowFacultyAnnouncementPublish`, `allowFacultyCampusWideAnnouncements`, `allowAdminAttendanceCorrection`, `allowStudentSelfRegistration`, `requireStudentApproval`, `allowTicketReopen`.
- **`userPreferences`:** Keyed by `userId` (`emailNotifs`, `announcementAlerts`, `attendanceReminders`, `ticketUpdates`, `eventNotifs`, `largeText`, `reducedMotion`).
- **`activityLogs`:** `id`, `actorId`, `actor`, `actorRole`, `actionType`, `targetEntity`, `action`, `summary`, `timestamp`.
