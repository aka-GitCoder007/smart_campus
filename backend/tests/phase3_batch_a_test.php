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

$createdDeptId = null;
$createdCourseId = null;
$createdSubjectId = null;

try {
    // Log in as seeded admin (read-only on USR-ADM-001)
    Session::resetForTests();
    $login = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'admin@smartcampus.demo',
        'password' => 'CampusDemo123!',
        'role' => 'admin',
    ], [], '127.0.0.88'));
    $csrf = $login['data']['csrfToken'];
    $hdr = ['x-csrf-token' => $csrf];

    // 1. List & create department
    $depts = $router->dispatch(new Request('GET', '/api/admin/departments'));
    check($depts['status'] === 200 && count($depts['data']) >= 4, 'GET /api/admin/departments lists seeded departments');

    $newDept = $router->dispatch(new Request('POST', '/api/admin/departments', [], [
        'code' => 'TSTA',
        'name' => 'Test Batch A Dept',
        'email' => 'tsta@campus.test',
        'phone' => '555-0100',
        'building' => 'Test Hall',
    ], $hdr));
    $createdDeptId = $newDept['data']['id'] ?? null;
    check($newDept['status'] === 201 && $createdDeptId !== null, 'POST /api/admin/departments creates department');

    // Duplicate department code rejected
    try {
        $router->dispatch(new Request('POST', '/api/admin/departments', [], [
            'code' => 'TSTA', 'name' => 'Dup', 'email' => 'a@b.c', 'phone' => '123', 'building' => 'B',
        ], $hdr));
        check(false, 'Duplicate department code rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 409, 'Duplicate department code returns 409');
    }

    // 2. Create course under new department
    $newCourse = $router->dispatch(new Request('POST', '/api/admin/courses', [], [
        'code' => 'T-CRS-A',
        'name' => 'Test Course A',
        'departmentId' => $createdDeptId,
        'durationYears' => 4,
        'totalSemesters' => 8,
    ], $hdr));
    $createdCourseId = $newCourse['data']['id'] ?? null;
    check($newCourse['status'] === 201 && $createdCourseId !== null, 'POST /api/admin/courses creates course');

    // Archiving department with active course must fail (409)
    try {
        $router->dispatch(new Request('POST', "/api/admin/departments/{$createdDeptId}/archive", [], [], $hdr));
        check(false, 'Archive department with active course blocked');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 409, 'Archive department with active course returns 409');
    }

    // 3. Create subject under new course (and reject invalid semester)
    try {
        $router->dispatch(new Request('POST', '/api/admin/subjects', [], [
            'code' => 'TS-999', 'name' => 'Bad Sem', 'courseId' => $createdCourseId, 'semester' => 99,
        ], $hdr));
        check(false, 'Invalid semester rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Invalid subject semester returns 422');
    }

    $newSub = $router->dispatch(new Request('POST', '/api/admin/subjects', [], [
        'code' => 'TS-101', 'name' => 'Test Subject A', 'courseId' => $createdCourseId, 'semester' => 1, 'credits' => 4,
    ], $hdr));
    $createdSubjectId = $newSub['data']['id'] ?? null;
    check($newSub['status'] === 201 && $createdSubjectId !== null, 'POST /api/admin/subjects creates subject');

    // Archiving course with active subject must fail (409)
    try {
        $router->dispatch(new Request('POST', "/api/admin/courses/{$createdCourseId}/archive", [], [], $hdr));
        check(false, 'Archive course with active subject blocked');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 409, 'Archive course with active subject returns 409');
    }

    // Archive subject -> course -> department in valid order
    $archSub = $router->dispatch(new Request('POST', "/api/admin/subjects/{$createdSubjectId}/archive", [], [], $hdr));
    $archCrs = $router->dispatch(new Request('POST', "/api/admin/courses/{$createdCourseId}/archive", [], [], $hdr));
    $archDep = $router->dispatch(new Request('POST', "/api/admin/departments/{$createdDeptId}/archive", [], [], $hdr));
    check(
        $archSub['data']['status'] === 'Archived'
        && $archCrs['data']['status'] === 'Archived'
        && $archDep['data']['status'] === 'Archived',
        'Dependency-safe archival succeeds in child-to-parent order'
    );

    // Non-admin blocked
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'student@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'student',
    ], [], '127.0.0.88'));
    try {
        $router->dispatch(new Request('GET', '/api/admin/departments'));
        check(false, 'Student blocked from admin departments');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 403, 'Student blocked from /api/admin/departments with 403');
    }
} finally {
    if ($createdSubjectId) $pdo->prepare('DELETE FROM subjects WHERE id = ?')->execute([$createdSubjectId]);
    if ($createdCourseId) $pdo->prepare('DELETE FROM courses WHERE id = ?')->execute([$createdCourseId]);
    if ($createdDeptId) $pdo->prepare('DELETE FROM departments WHERE id = ?')->execute([$createdDeptId]);
    $pdo->prepare('DELETE FROM activity_logs WHERE target_entity IN (?, ?, ?)')->execute([$createdDeptId ?? '', $createdCourseId ?? '', $createdSubjectId ?? '']);
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
}

echo "\nBATCH A SUMMARY: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);

