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

$createdSessId = null;
$createdAsmId = null;

try {
    // 1. Student Attendance & Marks (verify NULL marks preserved & draft marks hidden)
    Session::resetForTests();
    $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'student@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'student',
    ], [], '127.0.0.85'));

    $stuAtt = $router->dispatch(new Request('GET', '/api/student/attendance'));
    check($stuAtt['status'] === 200 && count($stuAtt['data']) >= 5, 'GET /api/student/attendance returns student records');

    $stuSum = $router->dispatch(new Request('GET', '/api/student/attendance/summary'));
    check($stuSum['status'] === 200 && isset($stuSum['data']['overallPercentage'], $stuSum['data']['bySubject']), 'GET /api/student/attendance/summary computes ratios');

    $stuMarks = $router->dispatch(new Request('GET', '/api/student/marks'));
    $mrk009 = null;
    $draftFound = false;
    foreach ($stuMarks['data'] as $m) {
        if ($m['id'] === 'MRK-009') $mrk009 = $m;
        if ($m['assessmentId'] === 'ASM-004') $draftFound = true;
    }
    check($mrk009 !== null && $mrk009['obtainedMarks'] === null, 'GET /api/student/marks preserves NULL obtainedMarks (not 0)');
    check(!$draftFound, 'GET /api/student/marks hides unpublished Draft assessment marks');

    // 2. Faculty Attendance & Assessments
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $facLogin = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'faculty@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'faculty',
    ], [], '127.0.0.85'));
    $facHdr = ['x-csrf-token' => $facLogin['data']['csrfToken']];

    // Unassigned subject blocked (FAC-001 does not teach SUB-CS502)
    try {
        $router->dispatch(new Request('GET', '/api/faculty/attendance', ['subjectId' => 'SUB-CS502', 'date' => '2026-12-08', 'sessionSlot' => '09:00 - 10:00']));
        check(false, 'Unassigned subject attendance blocked');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 403, 'Unassigned subject attendance returns 403');
    }

    // Future attendance date rejected
    try {
        $router->dispatch(new Request('PUT', '/api/faculty/attendance', [], [
            'subjectId' => 'SUB-CS501',
            'date' => '2099-12-31',
            'sessionSlot' => '09:00 - 10:00',
            'records' => [['studentId' => 'STU-001', 'status' => 'Present']],
        ], $facHdr));
        check(false, 'Future attendance date rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Future attendance date returns 422');
    }

    // Valid attendance save + idempotent in-place update
    $saveAtt = $router->dispatch(new Request('PUT', '/api/faculty/attendance', [], [
        'subjectId' => 'SUB-CS501',
        'date' => '2026-12-09',
        'sessionSlot' => '16:00 - 17:00',
        'records' => [
            ['studentId' => 'STU-001', 'status' => 'Present'],
            ['studentId' => 'STU-002', 'status' => 'Absent'],
        ],
    ], $facHdr));
    $createdSessId = $saveAtt['data']['session']['id'] ?? null;
    check($saveAtt['status'] === 200 && $saveAtt['data']['updated'] === false && $createdSessId !== null, 'PUT /api/faculty/attendance creates session');

    $updAtt = $router->dispatch(new Request('PUT', '/api/faculty/attendance', [], [
        'subjectId' => 'SUB-CS501',
        'date' => '2026-12-09',
        'sessionSlot' => '16:00 - 17:00',
        'records' => [
            ['studentId' => 'STU-001', 'status' => 'Present'],
            ['studentId' => 'STU-002', 'status' => 'Present'],
        ],
    ], $facHdr));
    check($updAtt['status'] === 200 && $updAtt['data']['updated'] === true && $updAtt['data']['session']['id'] === $createdSessId, 'PUT /api/faculty/attendance updates same slot without duplicate');

    // Create assessment, validate out-of-range marks, block incomplete publish, then complete & publish
    $asm = $router->dispatch(new Request('POST', '/api/faculty/assessments', [], [
        'subjectId' => 'SUB-CS501', 'title' => 'Phase4 Quiz', 'category' => 'Assignment', 'maxMarks' => 20,
    ], $facHdr));
    $createdAsmId = $asm['data']['id'] ?? null;
    check($asm['status'] === 201 && $createdAsmId !== null, 'POST /api/faculty/assessments creates Draft assessment');

    try {
        $router->dispatch(new Request('PUT', "/api/faculty/assessments/{$createdAsmId}/marks", [], [
            'entries' => [['studentId' => 'STU-001', 'obtainedMarks' => 25]],
        ], $facHdr));
        check(false, 'Marks > maxMarks rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Marks > maxMarks returns 422');
    }

    // Save partial marks (NULL for STU-002) -> publish must block with 422
    $router->dispatch(new Request('PUT', "/api/faculty/assessments/{$createdAsmId}/marks", [], [
        'entries' => [
            ['studentId' => 'STU-001', 'obtainedMarks' => 18],
            ['studentId' => 'STU-002', 'obtainedMarks' => null],
        ],
    ], $facHdr));

    try {
        $router->dispatch(new Request('POST', "/api/faculty/assessments/{$createdAsmId}/publish", [], [], $facHdr));
        check(false, 'Incomplete marks block publish');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Publishing with missing/NULL marks returns 422');
    }

    // Fill all enrolled students (STU-001..STU-004 for SUB-CS501) and publish
    $router->dispatch(new Request('PUT', "/api/faculty/assessments/{$createdAsmId}/marks", [], [
        'entries' => [
            ['studentId' => 'STU-001', 'obtainedMarks' => 18],
            ['studentId' => 'STU-002', 'obtainedMarks' => 19],
            ['studentId' => 'STU-003', 'obtainedMarks' => 0],
            ['studentId' => 'STU-004', 'obtainedMarks' => 17],
        ],
    ], $facHdr));
    $pub = $router->dispatch(new Request('POST', "/api/faculty/assessments/{$createdAsmId}/publish", [], [], $facHdr));
    check($pub['status'] === 200 && $pub['data']['status'] === 'Published', 'POST /api/faculty/assessments/{id}/publish publishes complete marks');

    // 3. Admin Attendance Correction & Audit
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
    $admLogin = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => 'admin@smartcampus.demo', 'password' => 'CampusDemo123!', 'role' => 'admin',
    ], [], '127.0.0.85'));
    $admHdr = ['x-csrf-token' => $admLogin['data']['csrfToken']];

    try {
        $router->dispatch(new Request('POST', "/api/admin/attendance/{$createdSessId}/correct", [], [
            'studentId' => 'STU-002', 'newStatus' => 'Absent', 'reason' => 'No',
        ], $admHdr));
        check(false, 'Short correction reason rejected');
    } catch (ApiException $e) {
        check($e->getHttpStatus() === 422, 'Admin correction reason < 5 chars returns 422');
    }

    $corr = $router->dispatch(new Request('POST', "/api/admin/attendance/{$createdSessId}/correct", [], [
        'studentId' => 'STU-002', 'newStatus' => 'Absent', 'reason' => 'Verified biometric log mismatch',
    ], $admHdr));
    check($corr['status'] === 200 && $corr['data']['previousStatus'] === 'Present' && $corr['data']['newStatus'] === 'Absent', 'POST /api/admin/attendance/{sessionId}/correct records audited correction');
} finally {
    if ($createdSessId) {
        $pdo->prepare('DELETE FROM attendance_corrections WHERE session_id = ?')->execute([$createdSessId]);
        $pdo->prepare('DELETE FROM attendance_sessions WHERE id = ?')->execute([$createdSessId]);
    }
    if ($createdAsmId) {
        $pdo->prepare('DELETE FROM assessments WHERE id = ?')->execute([$createdAsmId]);
    }
    $pdo->prepare("DELETE FROM activity_logs WHERE target_entity IN (?, ?) OR (action_type IN ('ATTENDANCE_SUBMITTED','ATTENDANCE_UPDATED','ATTENDANCE_CORRECTED','MARKS_DRAFT_SAVED','MARKS_PUBLISHED') AND created_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE))")
        ->execute([$createdSessId ?? '', $createdAsmId ?? '']);
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();
}

echo "\nPHASE 4 BATCH A SUMMARY: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);

