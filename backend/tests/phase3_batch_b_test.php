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

$testStuId = null;
$testFacId = null;
$testClsId = null;

try {
    Session::resetForTests();
    $login = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'admin@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'admin',
    ], [], '127.0.0.87'));
    $hdr = ['x-csrf-token' => $login['data']['csrfToken']];

    // 1. Classes list & duplicate prevention
    $clsList = $router->dispatch(new Request('GET', '/api/admin/classes'));
    check($clsList['status'] === 200 && count($clsList['data']) >= 6, 'GET /api/admin/classes lists seeded classes');

    $newCls = $router->dispatch(new Request('POST', '/api/admin/classes', [], [
        'subjectId' => 'SUB-CS501', 'section' => 'Z', 'academicSession' => 'Test-2026',
    ], $hdr));
    $testClsId = $newCls['data']['id'] ?? null;
    check($newCls['status'] === 201 && $testClsId !== null, 'POST /api/admin/classes creates class');

    try {
        $router->dispatch(new Request('POST', '/api/admin/classes', [], [
            'subjectId' => 'SUB-CS501', 'section' => 'Z', 'academicSession' => 'Test-2026',
        ], $hdr));
        check(false, 'Duplicate class rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 409, 'Duplicate class returns 409');
    }

    // 2. Students CRUD + search + hierarchy validation
    $newStu = $router->dispatch(new Request('POST', '/api/admin/students', [], [
        'name' => 'Test Batch B Student',
        'email' => 'batchb.student@campus.test',
        'rollNumber' => 'TST-B-001',
        'departmentId' => 'DEPT-CS',
        'courseId' => 'CRS-BTCS',
        'semester' => 5,
    ], $hdr));
    $testStuId = $newStu['data']['id'] ?? null;
    check($newStu['status'] === 201 && $testStuId !== null, 'POST /api/admin/students creates student');

    // Hierarchy mismatch (DEPT-EC with CRS-BTCS)
    try {
        $router->dispatch(new Request('POST', '/api/admin/students', [], [
            'name' => 'Bad Hier', 'email' => 'bad.hier@campus.test', 'rollNumber' => 'TST-B-002',
            'departmentId' => 'DEPT-EC', 'courseId' => 'CRS-BTCS', 'semester' => 5,
        ], $hdr));
        check(false, 'Invalid dept->course hierarchy rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Invalid dept->course hierarchy returns 422');
    }

    $stuSearch = $router->dispatch(new Request('GET', '/api/admin/students', ['search' => 'TST-B-001', 'limit' => '10', 'page' => '1']));
    check($stuSearch['status'] === 200 && count($stuSearch['data']) === 1, 'GET /api/admin/students search & pagination works');

    $stuDossier = $router->dispatch(new Request('GET', "/api/admin/students/{$testStuId}"));
    check($stuDossier['status'] === 200 && ($stuDossier['data']['student']['id'] ?? '') === $testStuId, 'GET /api/admin/students/{id} returns full dossier');

    $stuStatus = $router->dispatch(new Request('PATCH', "/api/admin/students/{$testStuId}/status", [], ['status' => 'Archived'], $hdr));
    check($stuStatus['status'] === 200 && $stuStatus['data']['status'] === 'Archived', 'PATCH /api/admin/students/{id}/status archives student');

    // 3. Faculty CRUD
    $newFac = $router->dispatch(new Request('POST', '/api/admin/faculty', [], [
        'name' => 'Dr. Test Batch B',
        'email' => 'batchb.faculty@campus.test',
        'facultyCode' => 'TST-FAC-99',
        'departmentId' => 'DEPT-CS',
        'designation' => 'Lecturer',
    ], $hdr));
    $testFacId = $newFac['data']['id'] ?? null;
    check($newFac['status'] === 201 && $testFacId !== null, 'POST /api/admin/faculty creates faculty');

    // 4. Student self-profile read & immutable field guard
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $stuLogin = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'student@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'student',
    ], [], '127.0.0.87'));
    $stuHdr = ['x-csrf-token' => $stuLogin['data']['csrfToken']];

    $stuProf = $router->dispatch(new Request('GET', '/api/student/profile'));
    check($stuProf['status'] === 200 && ($stuProf['data']['id'] ?? '') === 'STU-001', 'GET /api/student/profile returns signed-in student');

    try {
        $router->dispatch(new Request('PATCH', '/api/student/profile', [], ['rollNumber' => 'HACK-001'], $stuHdr));
        check(false, 'Student immutable rollNumber rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 403, 'Student immutable rollNumber returns 403');
    }

    // 5. Faculty self-profile read
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'faculty@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'faculty',
    ], [], '127.0.0.87'));
    $facProf = $router->dispatch(new Request('GET', '/api/faculty/profile'));
    check($facProf['status'] === 200 && ($facProf['data']['id'] ?? '') === 'FAC-001', 'GET /api/faculty/profile returns signed-in faculty');
} finally {
    if ($testStuId) $pdo->prepare('DELETE FROM students WHERE id = ?')->execute([$testStuId]);
    if ($testFacId) $pdo->prepare('DELETE FROM faculty WHERE id = ?')->execute([$testFacId]);
    if ($testClsId) $pdo->prepare('DELETE FROM classes WHERE id = ?')->execute([$testClsId]);
    $pdo->prepare('DELETE FROM activity_logs WHERE target_entity IN (?, ?, ?)')->execute([$testStuId ?? '', $testFacId ?? '', $testClsId ?? '']);
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
}

echo "\nBATCH B SUMMARY: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);
