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

$faId = null;
$enrId = null;
$ttId = null;

try {
    Session::resetForTests();
    $login = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'admin@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'admin',
    ], [], '127.0.0.86'));
    $hdr = ['x-csrf-token' => $login['data']['csrfToken']];

    // 1. Faculty assignment: dept mismatch rejected, valid section B assigned & removed
    try {
        $router->dispatch(new Request('POST', '/api/admin/assignments', [], [
            'facultyId' => 'FAC-003', 'subjectId' => 'SUB-CS501', 'section' => 'A',
        ], $hdr));
        check(false, 'Cross-department faculty assignment rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Cross-department faculty assignment returns 422');
    }

    $fa = $router->dispatch(new Request('POST', '/api/admin/assignments', [], [
        'facultyId' => 'FAC-001', 'subjectId' => 'SUB-CS501', 'section' => 'B',
    ], $hdr));
    $faId = $fa['data']['id'] ?? null;
    check($fa['status'] === 201 && $faId !== null, 'POST /api/admin/assignments creates assignment');

    $remFa = $router->dispatch(new Request('DELETE', "/api/admin/assignments/{$faId}", [], [], $hdr));
    check($remFa['status'] === 200, 'DELETE /api/admin/assignments/{id} removes assignment');
    $faId = null;

    // 2. Enrollment: duplicate rejected, valid enrollment added & removed
    try {
        $router->dispatch(new Request('POST', '/api/admin/enrollments', [], [
            'studentId' => 'STU-001', 'subjectId' => 'SUB-CS501',
        ], $hdr));
        check(false, 'Duplicate enrollment rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 409, 'Duplicate enrollment returns 409');
    }

    $enr = $router->dispatch(new Request('POST', '/api/admin/enrollments', [], [
        'studentId' => 'STU-002', 'subjectId' => 'SUB-CS504',
    ], $hdr));
    $enrId = $enr['data']['id'] ?? null;
    check($enr['status'] === 201 && $enrId !== null, 'POST /api/admin/enrollments enrolls student');

    $remEnr = $router->dispatch(new Request('DELETE', "/api/admin/enrollments/{$enrId}", [], [], $hdr));
    check($remEnr['status'] === 200, 'DELETE /api/admin/enrollments/{id} removes enrollment');
    $enrId = null;

    // 3. Timetable: endTime <= startTime rejected, faculty overlap rejected, valid slot created & deleted
    try {
        $router->dispatch(new Request('POST', '/api/admin/timetable', [], [
            'day' => 'Monday', 'startTime' => '15:00', 'endTime' => '14:00',
            'subjectId' => 'SUB-CS501', 'facultyId' => 'FAC-001', 'room' => 'Room Z',
        ], $hdr));
        check(false, 'Invalid time range rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Timetable endTime <= startTime returns 422');
    }

    // Overlaps TT-001 (Monday 09:00-10:00, FAC-001)
    try {
        $router->dispatch(new Request('POST', '/api/admin/timetable', [], [
            'day' => 'Monday', 'startTime' => '09:30', 'endTime' => '10:30',
            'subjectId' => 'SUB-CS503', 'facultyId' => 'FAC-001', 'room' => 'Room Z',
        ], $hdr));
        check(false, 'Faculty timetable overlap rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 409, 'Faculty timetable overlap returns 409');
    }

    $tt = $router->dispatch(new Request('POST', '/api/admin/timetable', [], [
        'day' => 'Saturday', 'startTime' => '15:00', 'endTime' => '16:00',
        'subjectId' => 'SUB-CS501', 'facultyId' => 'FAC-001', 'room' => 'Test Room 99',
    ], $hdr));
    $ttId = $tt['data']['id'] ?? null;
    check($tt['status'] === 201 && $ttId !== null, 'POST /api/admin/timetable creates non-conflicting slot');

    $delTt = $router->dispatch(new Request('DELETE', "/api/admin/timetable/{$ttId}", [], [], $hdr));
    check($delTt['status'] === 200, 'DELETE /api/admin/timetable/{id} removes slot');
    $ttId = null;
} finally {
    if ($faId) $pdo->prepare('DELETE FROM faculty_assignments WHERE id = ?')->execute([$faId]);
    if ($enrId) $pdo->prepare('DELETE FROM enrollments WHERE id = ?')->execute([$enrId]);
    if ($ttId) $pdo->prepare('DELETE FROM timetables WHERE id = ?')->execute([$ttId]);
    $pdo->prepare("DELETE FROM activity_logs WHERE action_type IN ('FACULTY_ASSIGNED','ASSIGNMENT_REMOVED','ENROLLMENT_ADDED','ENROLLMENT_REMOVED','TIMETABLE_UPDATED') AND created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)")->execute();
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
}

echo "\nBATCH C SUMMARY: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);

