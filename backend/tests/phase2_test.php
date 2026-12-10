<?php

declare(strict_types=1);

/**
 * Phase 2 Automated Verification Suite
 * Uses isolated test users and cleans up all test artifacts in finally{}.
 * Never modifies or deletes existing demo accounts.
 */

$backendRoot = dirname(__DIR__);

spl_autoload_register(static function (string $class) use ($backendRoot): void {
    $prefix = 'SmartCampus\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $relative = substr($class, strlen($prefix));
    $parts = explode('\\', $relative);
    if (count($parts) < 2) {
        return;
    }
    $namespaceDir = strtolower(array_shift($parts));
    $file = $backendRoot . DIRECTORY_SEPARATOR . $namespaceDir . DIRECTORY_SEPARATOR . implode(DIRECTORY_SEPARATOR, $parts) . '.php';
    if (is_file($file)) {
        require_once $file;
    }
});

require_once $backendRoot . '/config/app.php';

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\Request;
use SmartCampus\Core\Response;
use SmartCampus\Core\Router;
use SmartCampus\Core\Session;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Middleware\CsrfMiddleware;
use SmartCampus\Middleware\RateLimitMiddleware;
use SmartCampus\Middleware\RoleMiddleware;

$passed = 0;
$failed = 0;

function assertTrue(bool $cond, string $label): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "[PASS] {$label}\n";
    } else {
        $failed++;
        echo "[FAIL] {$label}\n";
    }
}

$pdo = Database::getConnection();
$dbName = (string) $pdo->query('SELECT DATABASE()')->fetchColumn();
assertTrue($dbName === 'student_management_system', "Connected to database 'student_management_system'");

$testStudentId = 'TEST-USR-STU-999';
$testInactiveId = 'TEST-USR-INACT-999';
$testAdminId = 'TEST-USR-ADM-999';
$testStudentEmail = 'phase2.test.student@smartcampus.test';
$testInactiveEmail = 'phase2.test.inactive@smartcampus.test';
$testAdminEmail = 'phase2.test.admin@smartcampus.test';
$testPassword = 'TestPassword123!';
$testHash = password_hash($testPassword, PASSWORD_DEFAULT);

$router = new Router();
$registerRoutes = require $backendRoot . '/routes/api.php';
$registerRoutes($router);
// Register an isolated admin-only test route on the test router instance to verify RoleMiddleware
$router->get('/api/test/admin-only', static fn (Request $r): array => ['status' => 200, 'message' => 'OK', 'data' => ['admin' => true]], [
    [AuthMiddleware::class, 'handle'],
    RoleMiddleware::require(['admin']),
]);

try {
    // Seed isolated test users
    $ins = $pdo->prepare(
        'INSERT INTO users (id, role, name, email, institutional_id, password_hash, status)
         VALUES (:id, :role, :name, :email, :inst, :hash, :status)
         ON DUPLICATE KEY UPDATE name = VALUES(name), password_hash = VALUES(password_hash), status = VALUES(status)'
    );
    $ins->execute([':id' => $testStudentId, ':role' => 'student', ':name' => 'Phase2 Test Student', ':email' => $testStudentEmail, ':inst' => 'TEST-STU-999', ':hash' => $testHash, ':status' => 'Active']);
    $ins->execute([':id' => $testInactiveId, ':role' => 'student', ':name' => 'Phase2 Inactive Student', ':email' => $testInactiveEmail, ':inst' => 'TEST-INACT-999', ':hash' => $testHash, ':status' => 'Inactive']);
    $ins->execute([':id' => $testAdminId, ':role' => 'admin', ':name' => 'Phase2 Test Admin', ':email' => $testAdminEmail, ':inst' => 'TEST-ADM-999', ':hash' => $testHash, ':status' => 'Active']);

    // Clear rate-limit buckets for test IPs
    RateLimitMiddleware::clear('login', '127.0.0.99|' . $testStudentEmail);
    RateLimitMiddleware::clear('forgot_password', '127.0.0.99|' . $testStudentEmail);

    // 1. Public bootstrap endpoints
    $cfgRes = $router->dispatch(new Request('GET', '/api/public/system-config'));
    assertTrue($cfgRes['status'] === 200 && isset($cfgRes['data']['allowStudentSelfRegistration']), 'Public system-config endpoint returns 200 and expected keys');

    $deptRes = $router->dispatch(new Request('GET', '/api/public/departments'));
    assertTrue($deptRes['status'] === 200 && is_array($deptRes['data']) && count($deptRes['data']) >= 4, 'Public departments endpoint returns active departments');

    $crsRes = $router->dispatch(new Request('GET', '/api/public/courses'));
    assertTrue($crsRes['status'] === 200 && is_array($crsRes['data']) && count($crsRes['data']) >= 4, 'Public courses endpoint returns active courses');

    // 2. 404 handling
    try {
        $router->dispatch(new Request('GET', '/api/nonexistent/route'));
        assertTrue(false, '404 handling for unknown route');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 404 && $e->getErrorCode() === 'NOT_FOUND', '404 handling throws NOT_FOUND');
    }

    // 3. 405 handling
    try {
        $router->dispatch(new Request('DELETE', '/api/auth/login'));
        assertTrue(false, '405 handling for unsupported method');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 405 && $e->getErrorCode() === 'METHOD_NOT_ALLOWED', '405 handling throws METHOD_NOT_ALLOWED');
    }

    // 4. JSON response structure
    $envelope = Response::buildSuccessPayload($cfgRes['data'], 200, 'OK');
    assertTrue($envelope['ok'] === true && $envelope['status'] === 200 && $envelope['message'] === 'OK' && isset($envelope['data'], $envelope['timestamp']), 'JSON success envelope matches contract');

    // 5. Login with invalid credentials
    Session::resetForTests();
    try {
        $router->dispatch(new Request('POST', '/api/auth/login', [], [
            'identifier' => $testStudentEmail,
            'password' => 'WrongPassword!',
            'role' => 'student',
        ], [], '127.0.0.99'));
        assertTrue(false, 'Login with invalid credentials rejected');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 401 && $e->getErrorCode() === 'INVALID_CREDENTIALS', 'Login with invalid credentials returns 401');
    }

    // 6. Inactive user rejection
    try {
        $router->dispatch(new Request('POST', '/api/auth/login', [], [
            'identifier' => $testInactiveEmail,
            'password' => $testPassword,
            'role' => 'student',
        ], [], '127.0.0.99'));
        assertTrue(false, 'Inactive user login rejected');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 403 && $e->getErrorCode() === 'ACCOUNT_RESTRICTED', 'Inactive user login returns 403 ACCOUNT_RESTRICTED');
    }

    // 7. Login with valid credentials + no session_id exposed
    $loginRes = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => $testStudentEmail,
        'password' => $testPassword,
        'role' => 'student',
    ], [], '127.0.0.99'));
    $csrfToken = (string) ($loginRes['data']['csrfToken'] ?? '');
    assertTrue(
        $loginRes['status'] === 200
        && ($loginRes['data']['user']['id'] ?? '') === $testStudentId
        && !isset($loginRes['data']['sessionId'])
        && strlen($csrfToken) >= 32,
        'Login with valid credentials succeeds, returns user & CSRF token, omits session ID'
    );

    // 8. Session persistence (/api/auth/me)
    $meRes = $router->dispatch(new Request('GET', '/api/auth/me'));
    assertTrue($meRes['status'] === 200 && ($meRes['data']['user']['id'] ?? '') === $testStudentId, 'Session persistence verified via GET /api/auth/me');

    // 9. Role-based access (student blocked from admin route)
    try {
        $router->dispatch(new Request('GET', '/api/test/admin-only'));
        assertTrue(false, 'Role-based access blocks student from admin route');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 403 && $e->getErrorCode() === 'FORBIDDEN', 'Role-based access blocks student with 403 FORBIDDEN');
    }

    // 10. Ownership enforcement check
    try {
        RoleMiddleware::enforceOwnership('STU-001', 'STU-002');
        assertTrue(false, 'Ownership check rejects mismatched owner');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 403, 'Ownership check throws 403 FORBIDDEN');
    }

    // 11. Missing CSRF token
    try {
        $router->dispatch(new Request('POST', '/api/auth/logout', [], []));
        assertTrue(false, 'Missing CSRF token rejected');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 403 && $e->getErrorCode() === 'CSRF_MISSING', 'Missing CSRF token returns 403 CSRF_MISSING');
    }

    // 12. Invalid CSRF token
    try {
        $router->dispatch(new Request('POST', '/api/auth/logout', [], [], ['x-csrf-token' => 'invalid-token']));
        assertTrue(false, 'Invalid CSRF token rejected');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 403 && $e->getErrorCode() === 'CSRF_INVALID', 'Invalid CSRF token returns 403 CSRF_INVALID');
    }

    // 13. Valid CSRF token + Logout
    $logoutRes = $router->dispatch(new Request('POST', '/api/auth/logout', [], [], ['x-csrf-token' => $csrfToken]));
    assertTrue($logoutRes['status'] === 200 && ($logoutRes['data']['loggedOut'] ?? false) === true, 'Valid CSRF token allows POST /api/auth/logout');

    // Verify session destroyed after logout
    try {
        $router->dispatch(new Request('GET', '/api/auth/me'));
        assertTrue(false, 'GET /api/auth/me rejects after logout');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 401 && $e->getErrorCode() === 'UNAUTHENTICATED', 'Session destroyed after logout (401 UNAUTHENTICATED)');
    }

    // 14. Admin role access succeeds for admin user
    $admLogin = $router->dispatch(new Request('POST', '/api/auth/login', [], [
        'identifier' => $testAdminEmail,
        'password' => $testPassword,
        'role' => 'admin',
    ], [], '127.0.0.99'));
    $admRes = $router->dispatch(new Request('GET', '/api/test/admin-only'));
    assertTrue($admRes['status'] === 200 && ($admRes['data']['admin'] ?? false) === true, 'Role-based access allows admin user on admin route');
    Session::resetForTests();
    AuthMiddleware::clearCurrentUser();

    // 15. Password reset token expiration & single-use behavior
    $forgotRes = $router->dispatch(new Request('POST', '/api/auth/forgot-password', [], ['email' => $testStudentEmail], [], '127.0.0.99'));
    assertTrue($forgotRes['status'] === 200 && !isset($forgotRes['data']['token']), 'Forgot-password returns 200 without exposing reset token');

    // Insert deterministic expired token and valid token to test both expiration and single-use
    $expiredRaw = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (:uid, :hash, DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE))')
        ->execute([':uid' => $testStudentId, ':hash' => hash('sha256', $expiredRaw)]);

    try {
        $router->dispatch(new Request('POST', '/api/auth/reset-password', [], ['token' => $expiredRaw, 'password' => 'NewPassword123!']));
        assertTrue(false, 'Expired password reset token rejected');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 422 && $e->getErrorCode() === 'INVALID_OR_EXPIRED_TOKEN', 'Expired password reset token returns 422 INVALID_OR_EXPIRED_TOKEN');
    }

    $validRaw = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (:uid, :hash, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))')
        ->execute([':uid' => $testStudentId, ':hash' => hash('sha256', $validRaw)]);

    $resetOk = $router->dispatch(new Request('POST', '/api/auth/reset-password', [], ['token' => $validRaw, 'password' => 'NewPassword123!']));
    assertTrue($resetOk['status'] === 200 && ($resetOk['data']['reset'] ?? false) === true, 'Valid password reset token updates password');

    // Reusing the same token must fail (single-use)
    try {
        $router->dispatch(new Request('POST', '/api/auth/reset-password', [], ['token' => $validRaw, 'password' => 'AnotherPass123!']));
        assertTrue(false, 'Single-use password reset token cannot be reused');
    } catch (ApiException $e) {
        assertTrue($e->getHttpStatus() === 422 && $e->getErrorCode() === 'INVALID_OR_EXPIRED_TOKEN', 'Single-use password reset token rejected on second use');
    }

    // 16. Database connection failure handling
    try {
        Database::getConnection([
            'host' => '127.0.0.1',
            'port' => 33999,
            'database' => 'nonexistent_db',
            'username' => 'invalid_user',
            'password' => 'invalid_pass',
            'options' => [PDO::ATTR_TIMEOUT => 1, PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION],
        ]);
        assertTrue(false, 'DB connection failure throws safe ApiException');
    } catch (ApiException $e) {
        assertTrue(
            $e->getHttpStatus() === 500
            && $e->getErrorCode() === 'SERVICE_ERROR'
            && !str_contains($e->getMessage(), 'invalid_pass'),
            'DB connection failure returns safe 500 SERVICE_ERROR without leaking credentials'
        );
    }
} finally {
    // Clean up all isolated test data; never touch demo accounts
    $pdo->prepare('DELETE FROM password_resets WHERE user_id IN (?, ?, ?)')->execute([$testStudentId, $testInactiveId, $testAdminId]);
    $pdo->prepare('DELETE FROM users WHERE id IN (?, ?, ?)')->execute([$testStudentId, $testInactiveId, $testAdminId]);
    RateLimitMiddleware::clear('login', '127.0.0.99|' . $testStudentEmail);
    RateLimitMiddleware::clear('forgot_password', '127.0.0.99|' . $testStudentEmail);
    Session::resetForTests();
}

echo "\nSUMMARY: {$passed} passed, {$failed} failed.\n";
exit($failed > 0 ? 1 : 0);

