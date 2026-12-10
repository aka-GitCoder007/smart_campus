<?php

declare(strict_types=1);

use SmartCampus\Controllers\AcademicOperationsController;
use SmartCampus\Controllers\AcademicStructureController;
use SmartCampus\Controllers\AdminUserController;
use SmartCampus\Controllers\AnnouncementController;
use SmartCampus\Controllers\AssessmentController;
use SmartCampus\Controllers\AttendanceController;
use SmartCampus\Controllers\AuthController;
use SmartCampus\Controllers\CampusController;
use SmartCampus\Controllers\ChatbotController;
use SmartCampus\Controllers\DashboardController;
use SmartCampus\Controllers\FacultyController;
use SmartCampus\Controllers\PublicController;
use SmartCampus\Controllers\SettingsController;
use SmartCampus\Controllers\StudentController;
use SmartCampus\Controllers\TicketController;
use SmartCampus\Core\Router;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Middleware\CsrfMiddleware;
use SmartCampus\Middleware\RoleMiddleware;

/**
 * Phase 2 API Route Registration
 * Base Path: /api
 */
return static function (Router $router): void {
    $auth = new AuthController();
    $public = new PublicController();

    $authOnly = [
        [AuthMiddleware::class, 'handle'],
    ];

    $authWithCsrf = [
        [AuthMiddleware::class, 'handle'],
        [CsrfMiddleware::class, 'handle'],
    ];

    // Public Bootstrap Endpoints (Login & Registration screens)
    $router->get('/api/public/system-config', [$public, 'systemConfig']);
    $router->get('/api/public/config', [$public, 'systemConfig']);
    $router->get('/api/public/departments', [$public, 'departments']);
    $router->get('/api/public/courses', [$public, 'courses']);

    // Authentication & CSRF Endpoints
    $router->get('/api/auth/csrf', [$auth, 'csrf']);
    $router->post('/api/auth/login', [$auth, 'login']);
    $router->post('/api/auth/register', [$auth, 'register']);
    $router->post('/api/auth/forgot-password', [$auth, 'forgotPassword']);
    $router->post('/api/auth/reset-password', [$auth, 'resetPassword']);

    // Authenticated Session Endpoints
    $router->get('/api/auth/me', [$auth, 'me'], $authOnly);
    $router->get('/api/auth/session', [$auth, 'me'], $authOnly);
    $router->post('/api/auth/logout', [$auth, 'logout'], $authWithCsrf);
    $router->post('/api/auth/change-password', [$auth, 'changePassword'], $authWithCsrf);

    // =========================================================================
    // PHASE 3 — BATCH A: Departments, Courses, Subjects (Admin Only)
    // =========================================================================
    $adminRead = [
        [AuthMiddleware::class, 'handle'],
        RoleMiddleware::require(['admin']),
    ];
    $adminWrite = [
        [AuthMiddleware::class, 'handle'],
        RoleMiddleware::require(['admin']),
        [CsrfMiddleware::class, 'handle'],
    ];

    $academicStructure = new AcademicStructureController();
    $router->get('/api/admin/departments', [$academicStructure, 'listDepartments'], $adminRead);
    $router->post('/api/admin/departments', [$academicStructure, 'createDepartment'], $adminWrite);
    $router->patch('/api/admin/departments/{id}', [$academicStructure, 'updateDepartment'], $adminWrite);
    $router->post('/api/admin/departments/{id}/archive', [$academicStructure, 'archiveDepartment'], $adminWrite);

    $router->get('/api/admin/courses', [$academicStructure, 'listCourses'], $adminRead);
    $router->post('/api/admin/courses', [$academicStructure, 'createCourse'], $adminWrite);
    $router->patch('/api/admin/courses/{id}', [$academicStructure, 'updateCourse'], $adminWrite);
    $router->post('/api/admin/courses/{id}/archive', [$academicStructure, 'archiveCourse'], $adminWrite);

    $router->get('/api/admin/subjects', [$academicStructure, 'listSubjects'], $adminRead);
    $router->post('/api/admin/subjects', [$academicStructure, 'createSubject'], $adminWrite);
    $router->patch('/api/admin/subjects/{id}', [$academicStructure, 'updateSubject'], $adminWrite);
    $router->post('/api/admin/subjects/{id}/archive', [$academicStructure, 'archiveSubject'], $adminWrite);

    // =========================================================================
    // PHASE 3 — BATCH B: Classes, Students, Faculty
    // =========================================================================
    $studentCtrl = new StudentController();
    $studentRead = [[AuthMiddleware::class, 'handle'], RoleMiddleware::require(['student'])];
    $studentWrite = [[AuthMiddleware::class, 'handle'], RoleMiddleware::require(['student']), [CsrfMiddleware::class, 'handle']];
    $router->get('/api/student/profile', [$studentCtrl, 'profile'], $studentRead);
    $router->patch('/api/student/profile', [$studentCtrl, 'updateProfile'], $studentWrite);
    $router->post('/api/student/profile/photo', [$studentCtrl, 'uploadPhoto'], $studentWrite);

    $facultyCtrl = new FacultyController();
    $facultyRead = [[AuthMiddleware::class, 'handle'], RoleMiddleware::require(['faculty'])];
    $facultyWrite = [[AuthMiddleware::class, 'handle'], RoleMiddleware::require(['faculty']), [CsrfMiddleware::class, 'handle']];
    $router->get('/api/faculty/profile', [$facultyCtrl, 'profile'], $facultyRead);
    $router->patch('/api/faculty/profile', [$facultyCtrl, 'updateProfile'], $facultyWrite);
    $router->post('/api/faculty/profile/photo', [$facultyCtrl, 'uploadPhoto'], $facultyWrite);

    $adminUsers = new AdminUserController();
    $router->get('/api/admin/classes', [$adminUsers, 'listClasses'], $adminRead);
    $router->post('/api/admin/classes', [$adminUsers, 'createClass'], $adminWrite);

    $router->get('/api/admin/students', [$adminUsers, 'listStudents'], $adminRead);
    $router->post('/api/admin/students', [$adminUsers, 'createStudent'], $adminWrite);
    $router->get('/api/admin/students/{id}', [$adminUsers, 'getStudent'], $adminRead);
    $router->patch('/api/admin/students/{id}', [$adminUsers, 'updateStudent'], $adminWrite);
    $router->patch('/api/admin/students/{id}/status', [$adminUsers, 'setStudentStatus'], $adminWrite);

    $router->get('/api/admin/faculty', [$adminUsers, 'listFaculty'], $adminRead);
    $router->post('/api/admin/faculty', [$adminUsers, 'createFaculty'], $adminWrite);
    $router->get('/api/admin/faculty/{id}', [$adminUsers, 'getFaculty'], $adminRead);
    $router->patch('/api/admin/faculty/{id}', [$adminUsers, 'updateFaculty'], $adminWrite);
    $router->patch('/api/admin/faculty/{id}/status', [$adminUsers, 'setFacultyStatus'], $adminWrite);

    // =========================================================================
    // PHASE 3 — BATCH C: Faculty Assignments, Enrollments, Timetables
    // =========================================================================
    $academicOps = new AcademicOperationsController();
    $router->post('/api/admin/assignments', [$academicOps, 'assignFaculty'], $adminWrite);
    $router->delete('/api/admin/assignments/{id}', [$academicOps, 'removeAssignment'], $adminWrite);

    $router->get('/api/admin/enrollments', [$academicOps, 'listEnrollments'], $adminRead);
    $router->post('/api/admin/enrollments', [$academicOps, 'addEnrollment'], $adminWrite);
    $router->delete('/api/admin/enrollments/{id}', [$academicOps, 'removeEnrollment'], $adminWrite);

    $router->get('/api/admin/timetable', [$academicOps, 'listTimetable'], $adminRead);
    $router->post('/api/admin/timetable', [$academicOps, 'createTimetableSlot'], $adminWrite);
    $router->patch('/api/admin/timetable/{id}', [$academicOps, 'updateTimetableSlot'], $adminWrite);
    $router->delete('/api/admin/timetable/{id}', [$academicOps, 'removeTimetableSlot'], $adminWrite);

    // =========================================================================
    // PHASE 4 — BATCH A: Attendance, Assessments & Marks
    // =========================================================================
    $attCtrl = new AttendanceController();
    $router->get('/api/student/attendance', [$attCtrl, 'studentRecords'], $studentRead);
    $router->get('/api/student/attendance/summary', [$attCtrl, 'studentSummary'], $studentRead);

    $router->get('/api/faculty/attendance/sessions', [$attCtrl, 'facultySessions'], $facultyRead);
    $router->get('/api/faculty/attendance', [$attCtrl, 'facultySessionRecords'], $facultyRead);
    $router->put('/api/faculty/attendance', [$attCtrl, 'facultySaveSession'], $facultyWrite);

    $router->get('/api/admin/attendance', [$attCtrl, 'adminSummary'], $adminRead);
    $router->get('/api/admin/attendance/{sessionId}', [$attCtrl, 'adminSessionDetails'], $adminRead);
    $router->post('/api/admin/attendance/{sessionId}/correct', [$attCtrl, 'adminCorrect'], $adminWrite);

    $asmCtrl = new AssessmentController();
    $router->get('/api/student/marks', [$asmCtrl, 'studentMarks'], $studentRead);

    $router->get('/api/faculty/assessments', [$asmCtrl, 'facultyAssessments'], $facultyRead);
    $router->post('/api/faculty/assessments', [$asmCtrl, 'facultyCreateAssessment'], $facultyWrite);
    $router->get('/api/faculty/assessments/{id}/marks', [$asmCtrl, 'facultyMarksEntry'], $facultyRead);
    $router->put('/api/faculty/assessments/{id}/marks', [$asmCtrl, 'facultySaveMarks'], $facultyWrite);
    $router->post('/api/faculty/assessments/{id}/publish', [$asmCtrl, 'facultyPublish'], $facultyWrite);

    $router->get('/api/admin/assessments', [$asmCtrl, 'adminAssessments'], $adminRead);
    $router->post('/api/admin/assessments', [$asmCtrl, 'adminCreateAssessment'], $adminWrite);

    // =========================================================================
    // PHASE 4 FINAL: Announcements, Tickets, Campus, Settings, Dashboard
    // =========================================================================
    $annCtrl = new AnnouncementController();
    $router->get('/api/announcements', [$annCtrl, 'index'], $authOnly);
    $router->post('/api/announcements/{id}/read', [$annCtrl, 'markAsRead'], $authWithCsrf);

    $router->get('/api/faculty/announcements', [$annCtrl, 'index'], $facultyRead);
    $router->post('/api/faculty/announcements', [$annCtrl, 'create'], $facultyWrite);
    $router->patch('/api/faculty/announcements/{id}', [$annCtrl, 'update'], $facultyWrite);
    $router->post('/api/faculty/announcements/{id}/publish', [$annCtrl, 'publish'], $facultyWrite);
    $router->delete('/api/faculty/announcements/{id}', [$annCtrl, 'deleteFacultyDraft'], $facultyWrite);

    $router->get('/api/admin/announcements', [$annCtrl, 'index'], $adminRead);
    $router->post('/api/admin/announcements', [$annCtrl, 'create'], $adminWrite);
    $router->patch('/api/admin/announcements/{id}', [$annCtrl, 'update'], $adminWrite);
    $router->post('/api/admin/announcements/{id}/publish', [$annCtrl, 'publish'], $adminWrite);
    $router->post('/api/admin/announcements/{id}/archive', [$annCtrl, 'archive'], $adminWrite);

    $tktCtrl = new TicketController();
    $router->get('/api/student/support-tickets', [$tktCtrl, 'index'], $studentRead);
    $router->post('/api/student/support-tickets', [$tktCtrl, 'create'], $studentWrite);
    $router->get('/api/student/support-tickets/{id}', [$tktCtrl, 'show'], $studentRead);
    $router->post('/api/student/support-tickets/{id}/reply', [$tktCtrl, 'reply'], $studentWrite);

    $router->get('/api/admin/support-tickets', [$tktCtrl, 'index'], $adminRead);
    $router->get('/api/admin/support-tickets/{id}', [$tktCtrl, 'show'], $adminRead);
    $router->post('/api/admin/support-tickets/{id}/reply', [$tktCtrl, 'reply'], $adminWrite);
    $router->patch('/api/admin/support-tickets/{id}/status', [$tktCtrl, 'updateStatus'], $adminWrite);

    $campusCtrl = new CampusController();
    $router->get('/api/campus/resources', [$campusCtrl, 'resources'], $authOnly);
    $router->get('/api/campus/events', [$campusCtrl, 'events'], $authOnly);
    $router->get('/api/admin/campus-resources', [$campusCtrl, 'adminResources'], $adminRead);
    $router->post('/api/admin/campus-resources', [$campusCtrl, 'adminCreateResource'], $adminWrite);
    $router->patch('/api/admin/campus-resources/{kind}/{id}', [$campusCtrl, 'adminUpdateResource'], $adminWrite);
    $router->post('/api/admin/events', [$campusCtrl, 'adminCreateEvent'], $adminWrite);
    $router->patch('/api/admin/events/{id}', [$campusCtrl, 'adminUpdateEvent'], $adminWrite);

    $settingsCtrl = new SettingsController();
    $router->get('/api/user/preferences', [$settingsCtrl, 'getPreferences'], $authOnly);
    $router->patch('/api/user/preferences', [$settingsCtrl, 'updatePreferences'], $authWithCsrf);
    $router->post('/api/user/preferences/reset', [$settingsCtrl, 'resetPreferences'], $authWithCsrf);
    $router->get('/api/student/preferences', [$settingsCtrl, 'getPreferences'], $studentRead);
    $router->patch('/api/student/preferences', [$settingsCtrl, 'updatePreferences'], $studentWrite);

    $router->get('/api/admin/settings', [$settingsCtrl, 'getSettings'], $adminRead);
    $router->patch('/api/admin/settings', [$settingsCtrl, 'updateSettings'], $adminWrite);
    $router->patch('/api/admin/profile', [$settingsCtrl, 'updateAdminProfile'], $adminWrite);
    $router->patch('/api/admin/users/{id}/status', [$settingsCtrl, 'setUserStatus'], $adminWrite);

    $dashCtrl = new DashboardController();
    $router->get('/api/admin/dashboard', [$dashCtrl, 'adminDashboard'], $adminRead);
    $router->get('/api/admin/activity', [$dashCtrl, 'adminActivity'], $adminRead);
    $router->get('/api/faculty/dashboard', [$dashCtrl, 'facultyDashboard'], $facultyRead);
    $router->get('/api/faculty/classes', [$dashCtrl, 'facultyClasses'], $facultyRead);
    $router->get('/api/faculty/classes/{subjectId}', [$dashCtrl, 'facultyClassDetails'], $facultyRead);
    $router->get('/api/faculty/students', [$dashCtrl, 'facultyStudents'], $facultyRead);
    $router->get('/api/faculty/students/{studentId}', [$dashCtrl, 'facultyStudentDetails'], $facultyRead);
    $router->get('/api/student/subjects', [$dashCtrl, 'studentSubjects'], $studentRead);
    $router->get('/api/student/timetable', [$dashCtrl, 'studentTimetable'], $studentRead);

    // PHASE 9.2 — Hybrid AI Chatbot
    $chatbotCtrl = new ChatbotController();
    $router->post('/api/chatbot/ask', [$chatbotCtrl, 'ask']);
};

