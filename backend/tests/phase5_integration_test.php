<?php

declare(strict_types=1);

/**
 * Phase 5 Cross-Module End-to-End Integration Test
 * Exercises Student Registration -> Admin Approval & Enrollment -> Faculty Attendance,
 * Marks & Class Announcement -> Student Visibility & Ticket -> Admin Correction & Resolution.
 */

$backendRoot = dirname(__DIR__);
spl_autoload_register(static function (string $class) use ($backendRoot): void {
    $prefix = 'SmartCampus\\';
    if (!str_starts_with($class, $prefix)) return;
    $parts = explode('\\', substr($class, strlen($prefix)));
    if (count($parts) < 2) return;
    $dir = strtolower(array_shift($parts));
    $file = $backendRoot . DIRECTORY_SEPARATOR . $dir . DIRECTORY_SEPARATOR . implode(DIRECTORY_SEPARATOR, $parts) . '.php';
    if (is_file($file)) require_once $file;
});
require_once $backendRoot . '/config/app.php';

use SmartCampus\Core\Database;
use SmartCampus\Core\Request;
use SmartCampus\Core\Router;
use SmartCampus\Core\Session;
use SmartCampus\Middleware\AuthMiddleware;

$passed = 0;
$failed = 0;
function check(bool $cond, string $label): void {
    global $passed, $failed;
    if ($cond) { $passed++; echo "[PASS] {$label}\n"; }
    else { $failed++; echo "[FAIL] {$label}\n"; }
}

$pdo = Database::getConnection();
$router = new Router();
(require $backendRoot . '/routes/api.php')($router);

$stuId = null;
$userId = null;
$enrId = null;
$sessId = null;
$asmId = null;
$annId = null;
$tktId = null;

try {
    // 1. Public bootstrap
    $cfg = $router->dispatch(new Request('GET', '/api/public/system-config'));
    check($cfg['status'] === 200, 'Bootstrap system-config OK');

    // 2. Student self-registration
    $reg = $router->dispatch(new Request('POST', '/api/auth/register', [], [
        'fullName' => 'Phase5 Integration Student',
        'email' => 'phase5.e2e@campus.test',
        'rollNumber' => 'P5-E2E-001',
        'departmentId' => 'DEPT-CS',
        'courseId' => 'CRS-BTCS',
        'semester' => 5,
        'password' => 'Integration123!',
    ]));
    $stuId = $reg['data']['student']['id'];
    $userId = $reg['data']['student']['userId'];
    check($reg['status'] === 201, 'Student self-registration succeeded');

    // 3. Admin approves student & enrolls in SUB-CS501
    Session::resetForTests();
    $adm = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'admin@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'admin',
    ], [], '127.0.0.83'));
    $admHdr = ['x-csrf-token' => $adm['data']['csrfToken']];

    $app = $router->dispatch(new Request('PATCH', "/api/admin/students/{$stuId}/status", [], ['status' => 'Active'], $admHdr));
    check($app['data']['status'] === 'Active', 'Admin approved student to Active');

    $enr = $router->dispatch(new Request('POST', '/api/admin/enrollments', [], ['studentId' => $stuId, 'subjectId' => 'SUB-CS501'], $admHdr));
    $enrId = $enr['data']['id'];
    check($enr['status'] === 201, 'Admin enrolled student in SUB-CS501');

    // 4. Faculty marks attendance, publishes assessment, and posts class announcement
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $fac = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'faculty@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'faculty',
    ], [], '127.0.0.83'));
    $facHdr = ['x-csrf-token' => $fac['data']['csrfToken']];

    $facAnns = $router->dispatch(new Request('GET', '/api/faculty/announcements'));
    check($facAnns['status'] === 200, 'GET /api/faculty/announcements returns faculty notices');

    $att = $router->dispatch(new Request('PUT', '/api/faculty/attendance', [], [
        'subjectId' => 'SUB-CS501', 'date' => '2026-12-09', 'sessionSlot' => '17:00 - 18:00',
        'records' => [
            ['studentId' => 'STU-001', 'status' => 'Present'],
            ['studentId' => 'STU-002', 'status' => 'Present'],
            ['studentId' => 'STU-003', 'status' => 'Present'],
            ['studentId' => 'STU-004', 'status' => 'Present'],
            ['studentId' => $stuId, 'status' => 'Present'],
        ],
    ], $facHdr));
    $sessId = $att['data']['session']['id'];
    check($att['status'] === 200, 'Faculty marked attendance including newly enrolled student');

    $asm = $router->dispatch(new Request('POST', '/api/faculty/assessments', [], [
        'subjectId' => 'SUB-CS501', 'title' => 'Phase5 E2E Test', 'category' => 'Assignment', 'maxMarks' => 10,
    ], $facHdr));
    $asmId = $asm['data']['id'];
    $router->dispatch(new Request('PUT', "/api/faculty/assessments/{$asmId}/marks", [], [
        'entries' => [
            ['studentId' => 'STU-001', 'obtainedMarks' => 9],
            ['studentId' => 'STU-002', 'obtainedMarks' => 9],
            ['studentId' => 'STU-003', 'obtainedMarks' => 8],
            ['studentId' => 'STU-004', 'obtainedMarks' => 9],
            ['studentId' => $stuId, 'obtainedMarks' => 10],
        ],
    ], $facHdr));
    $pub = $router->dispatch(new Request('POST', "/api/faculty/assessments/{$asmId}/publish", [], [], $facHdr));
    check($pub['status'] === 200 && $pub['data']['status'] === 'Published', 'Faculty published assessment marks');

    $ann = $router->dispatch(new Request('POST', '/api/faculty/announcements', [], [
        'title' => 'Phase5 Class Notice', 'content' => 'E2E test notice', 'audience' => 'Class', 'targetSubjectIds' => ['SUB-CS501'], 'status' => 'Published',
    ], $facHdr));
    $annId = $ann['data']['id'];
    check($ann['status'] === 201, 'Faculty published class announcement');

    // 5. New student logs in and verifies end-to-end visibility + opens ticket
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $stu = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'phase5.e2e@campus.test', 'password' => 'Integration123!', 'role' => 'student',
    ], [], '127.0.0.83'));
    $stuHdr = ['x-csrf-token' => $stu['data']['csrfToken']];

    $sum = $router->dispatch(new Request('GET', '/api/student/attendance/summary'));
    $marks = $router->dispatch(new Request('GET', '/api/student/marks'));
    $anns = $router->dispatch(new Request('GET', '/api/announcements'));
    $foundAnn = false;
    foreach ($anns['data'] as $a) { if ($a['id'] === $annId) $foundAnn = true; }

    check(
        $sum['data']['overallPercentage'] == 100.0
        && count($marks['data']) === 1 && $marks['data'][0]['obtainedMarks'] == 10.0
        && $foundAnn,
        'Student portal reflects live attendance (100%), published marks (10/10), and class announcement'
    );

    $tkt = $router->dispatch(new Request('POST', '/api/student/support-tickets', [], [
        'category' => 'Academic', 'subject' => 'Phase5 E2E Ticket', 'description' => 'End-to-end verification ticket.', 'priority' => 'Normal',
    ], $stuHdr));
    $tktId = $tkt['data']['id'];
    check($tkt['status'] === 201, 'New student created support ticket');

    // 6. Admin corrects attendance & resolves ticket
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'admin@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'admin',
    ], [], '127.0.0.83'));
    $admHdr = ['x-csrf-token' => $_SESSION['csrf_token']];

    $corr = $router->dispatch(new Request('POST', "/api/admin/attendance/{$sessId}/correct", [], [
        'studentId' => $stuId, 'newStatus' => 'Absent', 'reason' => 'E2E audit correction check',
    ], $admHdr));
    $resTkt = $router->dispatch(new Request('PATCH', "/api/admin/support-tickets/{$tktId}/status", [], ['status' => 'Resolved'], $admHdr));
    check($corr['status'] === 200 && $resTkt['data']['status'] === 'Resolved', 'Admin audited attendance correction & resolved ticket');
} finally {
    if ($tktId) $pdo->prepare('DELETE FROM support_tickets WHERE id = ?')->execute([$tktId]);
    if ($annId) $pdo->prepare('DELETE FROM announcements WHERE id = ?')->execute([$annId]);
    if ($asmId) $pdo->prepare('DELETE FROM assessments WHERE id = ?')->execute([$asmId]);
    if ($sessId) {
        $pdo->prepare('DELETE FROM attendance_corrections WHERE session_id = ?')->execute([$sessId]);
        $pdo->prepare('DELETE FROM attendance_sessions WHERE id = ?')->execute([$sessId]);
    }
    if ($enrId) $pdo->prepare('DELETE FROM enrollments WHERE id = ?')->execute([$enrId]);
    if ($stuId) $pdo->prepare('DELETE FROM students WHERE id = ?')->execute([$stuId]);
    if ($userId) $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$userId]);
    $pdo->prepare("DELETE FROM activity_logs WHERE created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)")->execute();
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
}

echo "\nPHASE 5 INTEGRATION SUMMARY: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);

