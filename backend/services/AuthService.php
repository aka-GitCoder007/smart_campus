<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use SmartCampus\Core\Session;
use Throwable;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Middleware\CsrfMiddleware;
use SmartCampus\Middleware\RateLimitMiddleware;

/**
 * Authentication Service
 * Handles credential verification, session lifecycle, and password changes.
 */
final class AuthService
{
    /**
     * @return array{user: array<string, mixed>, csrfToken: string}
     */
    public function login(
        string $identifier,
        string $password,
        string $selectedRole,
        bool $rememberMe,
        string $clientIp
    ): array {
        $cleanIdentifier = trim($identifier);
        $cleanRole = trim(strtolower($selectedRole));

        if ($cleanIdentifier === '' || $password === '' || $cleanRole === '') {
            throw ApiException::badRequest('Identifier, password, and role are required.', 'MISSING_FIELDS');
        }

        if (!in_array($cleanRole, ['student', 'faculty', 'admin'], true)) {
            throw ApiException::validation('Invalid role selected.', ['role' => 'Role must be student, faculty, or admin.']);
        }

        /** @var array<string, mixed> $sec */
        $sec = require dirname(__DIR__) . '/config/security.php';
        $rl = $sec['rate_limit'];
        $rateKey = $clientIp . '|' . strtolower($cleanIdentifier);
        RateLimitMiddleware::check('login', $rateKey, (int) $rl['login_max_attempts'], (int) $rl['window_seconds']);

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            'SELECT id, role, name, email, institutional_id, password_hash, status, avatar_color
             FROM users
             WHERE LOWER(email) = LOWER(:ident_email) OR LOWER(institutional_id) = LOWER(:ident_inst)
             LIMIT 1'
        );
        $stmt->execute([
            ':ident_email' => $cleanIdentifier,
            ':ident_inst' => $cleanIdentifier,
        ]);
        $row = $stmt->fetch();

        if (!$row || !password_verify($password, (string) $row['password_hash'])) {
            throw ApiException::unauthorized('Invalid credentials.', 'INVALID_CREDENTIALS');
        }

        if ($row['role'] !== $cleanRole) {
            throw ApiException::forbidden(
                sprintf('Role mismatch: this account belongs to the %s portal.', strtoupper((string) $row['role'])),
                'ROLE_MISMATCH'
            );
        }

        $user = [
            'id' => $row['id'],
            'role' => $row['role'],
            'name' => $row['name'],
            'email' => $row['email'],
            'institutionalId' => $row['institutional_id'],
            'status' => $row['status'],
            'avatarColor' => $row['avatar_color'],
        ];

        $restriction = AuthMiddleware::checkAccountRestriction($pdo, $user);
        if ($restriction !== null) {
            throw ApiException::forbidden($restriction, 'ACCOUNT_RESTRICTED');
        }

        RateLimitMiddleware::clear('login', $rateKey);

        Session::start($rememberMe);
        Session::regenerate();
        Session::set('user_id', $user['id']);
        Session::set('role', $user['role']);
        Session::set('remember_me', $rememberMe);
        $csrfToken = CsrfMiddleware::rotateToken();

        return [
            'user' => $user,
            'csrfToken' => $csrfToken,
        ];
    }

    /**
     * @return array{loggedOut: bool}
     */
    public function logout(): array
    {
        AuthMiddleware::clearCurrentUser();
        Session::destroy();
        return ['loggedOut' => true];
    }

    /**
     * @return array{authenticated: bool, user: array<string, mixed>}
     */
    public function getAuthenticatedProfile(): array
    {
        $user = AuthMiddleware::currentUser();
        if ($user === null) {
            throw ApiException::unauthorized('Authentication required.');
        }

        return [
            'authenticated' => true,
            'user' => $user,
        ];
    }

    /**
     * @return array{updated: bool}
     */
    public function changePassword(string $userId, string $currentPassword, string $newPassword): array
    {
        if ($currentPassword === '' || $newPassword === '') {
            throw ApiException::validation('Current password and new password are required.');
        }

        if (strlen($newPassword) < 8) {
            throw ApiException::validation(
                'New password must be at least 8 characters.',
                ['newPassword' => 'Minimum 8 characters required.']
            );
        }

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $userId]);
        $row = $stmt->fetch();

        if (!$row || !password_verify($currentPassword, (string) $row['password_hash'])) {
            throw ApiException::unauthorized('Current password is incorrect.', 'INVALID_CREDENTIALS');
        }

        $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
        $update = $pdo->prepare('UPDATE users SET password_hash = :hash WHERE id = :id');
        $update->execute([
            ':hash' => $newHash,
            ':id' => $userId,
        ]);

        return ['updated' => true];
    }

    /**
     * Public Student Self-Registration (Module F)
     * Enforces allow_student_self_registration & require_student_approval,
     * prevents privilege escalation by forcing role='student' server-side.
     *
     * @param array<string, mixed> $payload
     * @return array{student: array<string, mixed>}
     */
    public function registerStudent(array $payload): array
    {
        $pdo = Database::getConnection();
        $cfg = $pdo->query('SELECT allow_student_self_registration, require_student_approval, academic_term FROM system_config WHERE id = 1')->fetch();

        if (empty($cfg['allow_student_self_registration'])) {
            throw ApiException::forbidden('Provisional student self-registration is currently disabled by administrator configuration.');
        }

        $fullName = trim((string) ($payload['fullName'] ?? ''));
        $email = trim((string) ($payload['email'] ?? ''));
        $rollNumber = trim((string) ($payload['rollNumber'] ?? ''));
        $departmentId = trim((string) ($payload['departmentId'] ?? ''));
        $courseId = trim((string) ($payload['courseId'] ?? ''));
        $semester = (int) ($payload['semester'] ?? 0);
        $password = (string) ($payload['password'] ?? '');

        if ($fullName === '' || $email === '' || $rollNumber === '' || $departmentId === '' || $courseId === '' || $password === '') {
            throw ApiException::validation('fullName, email, rollNumber, departmentId, courseId, semester, and password are required.');
        }
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw ApiException::validation('Invalid email address.', ['email' => 'Invalid email format.']);
        }
        if (strlen($password) < 8) {
            throw ApiException::validation('Password must be at least 8 characters.', ['password' => 'Minimum 8 characters required.']);
        }

        // Validate active department -> course -> semester
        $dept = $pdo->prepare("SELECT id FROM departments WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $dept->execute([':id' => $departmentId]);
        if (!$dept->fetch()) {
            throw ApiException::validation('Selected department was not found or is archived.', ['departmentId' => 'Invalid department.'], 'INVALID_RELATIONSHIP');
        }

        $cStmt = $pdo->prepare("SELECT id, code, total_semesters FROM courses WHERE id = :cid AND department_id = :did AND status <> 'Archived' LIMIT 1");
        $cStmt->execute([':cid' => $courseId, ':did' => $departmentId]);
        $course = $cStmt->fetch();
        if (!$course) {
            throw ApiException::validation('Selected course does not belong to the chosen active department.', ['courseId' => 'Invalid course.'], 'INVALID_RELATIONSHIP');
        }
        if ($semester < 1 || $semester > (int) $course['total_semesters']) {
            throw ApiException::validation(sprintf('Semester must be between 1 and %d for %s.', (int) $course['total_semesters'], $course['code']));
        }

        // Prevent duplicate email or roll number / institutional_id
        $dupEmail = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(:e1) UNION SELECT id FROM students WHERE LOWER(email) = LOWER(:e2) LIMIT 1');
        $dupEmail->execute([':e1' => $email, ':e2' => $email]);
        if ($dupEmail->fetch()) {
            throw ApiException::conflict('Email address already exists in campus records.', 'DUPLICATE_EMAIL');
        }

        $dupRoll = $pdo->prepare('SELECT id FROM students WHERE LOWER(roll_number) = LOWER(:r1) UNION SELECT id FROM users WHERE LOWER(institutional_id) = LOWER(:r2) LIMIT 1');
        $dupRoll->execute([':r1' => $rollNumber, ':r2' => $rollNumber]);
        if ($dupRoll->fetch()) {
            throw ApiException::conflict('Roll number already exists in campus records.', 'DUPLICATE_ROLL');
        }

        $userId = IdGenerator::generate('USR-STU');
        $studentId = IdGenerator::generate('STU');
        $initialStatus = !empty($cfg['require_student_approval']) ? 'Pending Approval' : 'Provisional';
        $passwordHash = password_hash($password, PASSWORD_DEFAULT);
        $regNo = 'REG-' . date('Y') . '-' . random_int(10000, 99999);
        $term = (string) ($cfg['academic_term'] ?? 'Fall 2026');
        $enrolledAt = date('Y-m-d');

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                "INSERT INTO users (id, role, name, email, institutional_id, password_hash, status, avatar_color)
                 VALUES (:id, 'student', :name, :email, :inst, :hash, :status, '#4F46E5')"
            )->execute([
                ':id' => $userId,
                ':name' => $fullName,
                ':email' => $email,
                ':inst' => $rollNumber,
                ':hash' => $passwordHash,
                ':status' => $initialStatus,
            ]);

            $pdo->prepare(
                "INSERT INTO students (id, user_id, name, email, roll_number, registration_number, academic_session, department_id, course_id, semester, section, status, enrolled_at)
                 VALUES (:id, :uid, :name, :email, :roll, :reg, :sess, :dept, :course, :sem, 'A', :status, :enrolled)"
            )->execute([
                ':id' => $studentId,
                ':uid' => $userId,
                ':name' => $fullName,
                ':email' => $email,
                ':roll' => $rollNumber,
                ':reg' => $regNo,
                ':sess' => $term,
                ':dept' => $departmentId,
                ':course' => $courseId,
                ':sem' => $semester,
                ':status' => $initialStatus,
                ':enrolled' => $enrolledAt,
            ]);

            $pdo->prepare('INSERT INTO user_preferences (user_id) VALUES (:uid)')->execute([':uid' => $userId]);
            AuditLogService::log($pdo, $userId, $fullName, 'student', 'STUDENT_REGISTERED', $studentId, "Provisional student registration ({$rollNumber})", "{$fullName} registered as {$initialStatus}");

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'student' => [
                'id' => $studentId,
                'userId' => $userId,
                'name' => $fullName,
                'email' => $email,
                'rollNumber' => $rollNumber,
                'registrationNumber' => $regNo,
                'departmentId' => $departmentId,
                'courseId' => $courseId,
                'semester' => $semester,
                'section' => 'A',
                'status' => $initialStatus,
                'enrolledAt' => $enrolledAt,
            ],
        ];
    }
}

