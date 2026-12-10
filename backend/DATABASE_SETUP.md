# Database Setup — MariaDB 10.11 (`student_management_system`)

## 1. Database Naming Decision
The Phase 0 planning documents (`backend-planning/MYSQL_DATABASE_DESIGN.md`) did not prescribe a schema name. Following Phase 1 guidelines, the database name is standardized as **`student_management_system`**.

## 2. Create Database
Start **MySQL/MariaDB** in XAMPP Control Panel, then run:
```powershell
C:\xampp\mysql\bin\mysql.exe -u root -e "CREATE DATABASE IF NOT EXISTS student_management_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

## 3. Import Schema (27 Normalized InnoDB Tables)
```powershell
cmd /c "C:\xampp\mysql\bin\mysql.exe -u root student_management_system < E:\SMART CAMPUS\student-management-system-\backend\database\schema.sql"
```
Or import `backend/database/schema.sql` inside **phpMyAdmin** (`http://localhost/phpmyadmin`) after selecting `student_management_system`.

## 4. Import Reference & Demo Seed Data (Idempotent)
`backend/database/seed.sql` uses `INSERT IGNORE` so it can be re-run safely without duplicating rows:
```powershell
cmd /c "C:\xampp\mysql\bin\mysql.exe -u root student_management_system < E:\SMART CAMPUS\student-management-system-\backend\database\seed.sql"
```

## 5. Table Count Note (26 Numbered Sections -> 27 SQL Tables)
`backend-planning/MYSQL_DATABASE_DESIGN.md` grouped `system_config` and `activity_logs` under numbered item 26, resulting in **27** physical InnoDB tables:
`users`, `password_resets`, `user_preferences`, `departments`, `courses`, `subjects`, `classes`, `students`, `faculty`, `faculty_assignments`, `enrollments`, `timetables`, `attendance_sessions`, `attendance_records`, `attendance_corrections`, `assessments`, `marks`, `announcements`, `announcement_target_subjects`, `announcement_reads`, `support_tickets`, `support_ticket_status_history`, `support_replies`, `campus_resources`, `campus_events`, `system_config`, `activity_logs`.

