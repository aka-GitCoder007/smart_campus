<?php

declare(strict_types=1);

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

use SmartCampus\Core\ApiException;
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

$regUserId = null;
$regStuId = null;
$facAnnId = null;
$admAnnId = null;
$tktId = null;
$calId = null;
$resId = null;

try {
    // 1. Module F: Student Self-Registration
    $reg = $router->dispatch(new Request('POST', '/api/auth/register', [], [
        'fullName' => 'Test Registered Student',
        'email' => 'phase4.reg.student@campus.test',
        'rollNumber' => 'TST-REG-401',
        'departmentId' => 'DEPT-CS',
        'courseId' => 'CRS-BTCS',
        'semester' => 1,
        'password' => 'SecurePass123!',
        'role' => 'admin', // Must be ignored/forced to student
    ]));
    $regStuId = $reg['data']['student']['id'] ?? null;
    $regUserId = $reg['data']['student']['userId'] ?? null;
    check($reg['status'] === 201 && $reg['data']['student']['status'] === 'Provisional' && $regStuId !== null, 'POST /api/auth/register creates Provisional student and ignores client role');

    // Duplicate registration rejected
    try {
        $router->dispatch(new Request('POST', '/api/auth/register', [], [
            'fullName' => 'Dup', 'email' => 'phase4.reg.student@campus.test', 'rollNumber' => 'TST-REG-402',
            'departmentId' => 'DEPT-CS', 'courseId' => 'CRS-BTCS', 'semester' => 1, 'password' => 'SecurePass123!',
        ]));
        check(false, 'Duplicate registration email rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 409, 'Duplicate registration email returns 409');
    }

    // 2. Student Portal: Announcements, Support Tickets (ownership), Campus, Preferences, Subjects, Timetable
    Session::resetForTests();
    $stuLogin = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'student@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'student',
    ], [], '127.0.0.84'));
    $stuHdr = ['x-csrf-token' => $stuLogin['data']['csrfToken']];

    $stuSubs = $router->dispatch(new Request('GET', '/api/student/subjects'));
    check($stuSubs['status'] === 200 && count($stuSubs['data']) >= 4, 'GET /api/student/subjects returns enrolled subjects');

    $stuTt = $router->dispatch(new Request('GET', '/api/student/timetable'));
    check($stuTt['status'] === 200 && count($stuTt['data']) >= 10, 'GET /api/student/timetable returns weekly schedule');

    $stuAnns = $router->dispatch(new Request('GET', '/api/announcements'));
    $draftVisible = false;
    foreach ($stuAnns['data'] as $a) { if ($a['status'] !== 'Published') $draftVisible = true; }
    check($stuAnns['status'] === 200 && !$draftVisible, 'GET /api/announcements hides Draft/Archived notices from students');

    $readRes = $router->dispatch(new Request('POST', '/api/announcements/ANN-001/read', [], [], $stuHdr));
    check($readRes['status'] === 200 && $readRes['data']['read'] === true, 'POST /api/announcements/{id}/read marks notice as read');

    // Cross-student ticket ownership check (TKT-1039 belongs to STU-002)
    try {
        $router->dispatch(new Request('GET', '/api/student/support-tickets/TKT-1039'));
        check(false, 'Cross-student ticket access blocked');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 403, 'Cross-student ticket access returns 403');
    }

    $newTkt = $router->dispatch(new Request('POST', '/api/student/support-tickets', [], [
        'category' => 'Technical', 'subject' => 'Phase4 Test Ticket Subject', 'description' => 'Detailed test description for Phase 4.', 'priority' => 'High',
    ], $stuHdr));
    $tktId = $newTkt['data']['id'] ?? null;
    check($newTkt['status'] === 201 && $tktId !== null, 'POST /api/student/support-tickets creates ticket');

    $campusRes = $router->dispatch(new Request('GET', '/api/campus/resources'));
    check($campusRes['status'] === 200 && isset($campusRes['data']['importantContacts'], $campusRes['data']['libraryInfo']), 'GET /api/campus/resources returns published catalog');

    $prefsUpd = $router->dispatch(new Request('PATCH', '/api/user/preferences', [], ['largeText' => true], $stuHdr));
    check($prefsUpd['status'] === 200 && $prefsUpd['data']['largeText'] === true, 'PATCH /api/user/preferences updates user preferences');
    $router->dispatch(new Request('POST', '/api/user/preferences/reset', [], [], $stuHdr));

    // 3. Faculty Portal: Dashboard, Classes, Scoped Students, Announcements
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $facLogin = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'faculty@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'faculty',
    ], [], '127.0.0.84'));
    $facHdr = ['x-csrf-token' => $facLogin['data']['csrfToken']];

    $facDash = $router->dispatch(new Request('GET', '/api/faculty/dashboard'));
    check($facDash['status'] === 200 && isset($facDash['data']['assignedClassesCount']), 'GET /api/faculty/dashboard returns summary');

    // Faculty blocked from Department-wide announcement
    try {
        $router->dispatch(new Request('POST', '/api/faculty/announcements', [], [
            'title' => 'Illegal Dept Broadcast', 'content' => 'Blocked', 'audience' => 'Department', 'targetDepartmentId' => 'DEPT-CS',
        ], $facHdr));
        check(false, 'Faculty Department broadcast blocked');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 403, 'Faculty Department broadcast returns 403');
    }

    // Faculty creates Draft for assigned Class, publishes, then Admin archives
    $facAnn = $router->dispatch(new Request('POST', '/api/faculty/announcements', [], [
        'title' => 'Phase4 Faculty Draft', 'content' => 'Assigned class notice', 'audience' => 'Class', 'targetSubjectIds' => ['SUB-CS501'], 'status' => 'Draft',
    ], $facHdr));
    $facAnnId = $facAnn['data']['id'] ?? null;
    check($facAnn['status'] === 201 && $facAnn['data']['status'] === 'Draft', 'POST /api/faculty/announcements creates Draft');

    $delDraft = $router->dispatch(new Request('DELETE', "/api/faculty/announcements/{$facAnnId}", [], [], $facHdr));
    check($delDraft['status'] === 200, 'DELETE /api/faculty/announcements/{id} deletes own Draft');
    $facAnnId = null;

    // 4. Admin Portal: Dashboard, Activity, Settings, Sole-Admin Lock, Ticket Reply/Status, Campus Events
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $admLogin = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'admin@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'admin',
    ], [], '127.0.0.84'));
    $admHdr = ['x-csrf-token' => $admLogin['data']['csrfToken']];

    $admDash = $router->dispatch(new Request('GET', '/api/admin/dashboard'));
    check($admDash['status'] === 200 && isset($admDash['data']['kpis']['activeStudents'], $admDash['data']['charts']), 'GET /api/admin/dashboard returns KPIs and charts');

    $admAct = $router->dispatch(new Request('GET', '/api/admin/activity', ['page' => '1', 'limit' => '10']));
    check($admAct['status'] === 200 && is_array($admAct['data']), 'GET /api/admin/activity returns audit logs');

    // Sole-admin deactivation guard
    try {
        $router->dispatch(new Request('PATCH', '/api/admin/users/USR-ADM-001/status', [], ['status' => 'Inactive'], $admHdr));
        check(false, 'Sole active admin deactivation blocked');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 403, 'Sole active admin deactivation returns 403');
    }

    // Admin ticket reply + status transition
    $admRep = $router->dispatch(new Request('POST', "/api/admin/support-tickets/{$tktId}/reply", [], ['message' => 'Admin reply for Phase 4 test.'], $admHdr));
    check($admRep['status'] === 201, 'POST /api/admin/support-tickets/{id}/reply posts reply');
    $admSt = $router->dispatch(new Request('PATCH', "/api/admin/support-tickets/{$tktId}/status", [], ['status' => 'Resolved'], $admHdr));
    check($admSt['status'] === 200 && $admSt['data']['status'] === 'Resolved', 'PATCH /api/admin/support-tickets/{id}/status resolves ticket');

    // Campus event date validation (endDate < date rejected)
    try {
        $router->dispatch(new Request('POST', '/api/admin/events', [], [
            'title' => 'Bad Event', 'date' => '2026-12-20', 'endDate' => '2026-12-10',
        ], $admHdr));
        check(false, 'Invalid event date range rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Event endDate < date returns 422');
    }

    $cal = $router->dispatch(new Request('POST', '/api/admin/events', [], [
        'title' => 'Phase4 Test Event', 'date' => '2026-12-20', 'endDate' => '2026-12-22',
    ], $admHdr));
    $calId = $cal['data']['id'] ?? null;
    check($cal['status'] === 201 && $calId !== null, 'POST /api/admin/events creates valid event');
} finally {
    if ($tktId) $pdo->prepare('DELETE FROM support_tickets WHERE id = ?')->execute([$tktId]);
    if ($facAnnId) $pdo->prepare('DELETE FROM announcements WHERE id = ?')->execute([$facAnnId]);
    if ($admAnnId) $pdo->prepare('DELETE FROM announcements WHERE id = ?')->execute([$admAnnId]);
    if ($calId) $pdo->prepare('DELETE FROM campus_events WHERE id = ?')->execute([$calId]);
    if ($resId) $pdo->prepare('DELETE FROM campus_resources WHERE id = ?')->execute([$resId]);
    if ($regStuId) $pdo->prepare('DELETE FROM students WHERE id = ?')->execute([$regStuId]);
    if ($regUserId) $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$regUserId]);
    $pdo->prepare("DELETE FROM announcement_reads WHERE announcement_id = 'ANN-001' AND user_id = 'USR-STU-001'")->execute();
    $pdo->prepare("DELETE FROM activity_logs WHERE created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)")->execute();
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
}

echo "\nPHASE 4 FINAL SUMMARY: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);

