<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Faculty Management & Profile Service
 */
final class FacultyService
{
    private const VALID_STATUSES = ['Active', 'Inactive', 'Archived'];

    /**
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listAll(array $filters = []): array
    {
        $pdo = Database::getConnection();
        $sql = "SELECT f.id, f.user_id AS userId, f.faculty_code AS facultyCode, f.name, f.email,
                       f.department_id AS departmentId, d.name AS departmentName, d.code AS departmentCode,
                       f.designation, f.phone, f.office_room AS officeRoom, f.office_hours AS officeHours,
                       f.specialization, f.status, f.profile_photo AS profilePhoto,
                       (SELECT COUNT(*) FROM faculty_assignments fa WHERE fa.faculty_id = f.id) AS assignedCount
                FROM faculty f
                INNER JOIN departments d ON d.id = f.department_id
                WHERE 1=1";
        $params = [];

        if (!empty($filters['departmentId']) && $filters['departmentId'] !== 'ALL') {
            $sql .= ' AND f.department_id = :deptId';
            $params[':deptId'] = $filters['departmentId'];
        }
        if (!empty($filters['status']) && $filters['status'] !== 'ALL') {
            $sql .= ' AND f.status = :status';
            $params[':status'] = $filters['status'];
        }
        if (!empty($filters['search'])) {
            $sql .= ' AND (LOWER(f.name) LIKE :q1 OR LOWER(f.faculty_code) LIKE :q2 OR LOWER(f.email) LIKE :q3 OR LOWER(f.designation) LIKE :q4)';
            $q = '%' . strtolower(trim((string) $filters['search'])) . '%';
            $params[':q1'] = $q;
            $params[':q2'] = $q;
            $params[':q3'] = $q;
            $params[':q4'] = $q;
        }

        $sql .= ' ORDER BY f.name ASC';
        if (!empty($filters['limit'])) {
            $limit = max(1, min(100, (int) $filters['limit']));
            $page = max(1, (int) ($filters['page'] ?? 1));
            $sql .= sprintf(' LIMIT %d OFFSET %d', $limit, ($page - 1) * $limit);
        }

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $assignRows = $pdo->query(
            'SELECT fa.faculty_id, sub.code AS subjectCode, fa.section
             FROM faculty_assignments fa
             INNER JOIN subjects sub ON sub.id = fa.subject_id
             ORDER BY sub.code ASC, fa.section ASC'
        )->fetchAll();
        $labelsByFaculty = [];
        foreach ($assignRows as $ar) {
            $labelsByFaculty[$ar['faculty_id']][] = $ar['subjectCode'] . ' (' . $ar['section'] . ')';
        }

        return array_map(static function (array $r) use ($labelsByFaculty): array {
            $r['assignedCount'] = (int) $r['assignedCount'];
            $r['assignedLabels'] = $labelsByFaculty[$r['id']] ?? [];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @return array<string, mixed>
     */
    public function getProfile(string $facultyIdOrUserId, bool $byUserId = false): array
    {
        $pdo = Database::getConnection();
        $col = $byUserId ? 'f.user_id' : 'f.id';
        $stmt = $pdo->prepare(
            "SELECT f.id, f.user_id AS userId, f.faculty_code AS facultyCode, f.name, f.email,
                    f.department_id AS departmentId, d.name AS departmentName, d.code AS departmentCode,
                    f.designation, f.phone, f.office_room AS officeRoom, f.office_hours AS officeHours,
                    f.specialization, f.status, f.profile_photo AS profilePhoto
             FROM faculty f
             INNER JOIN departments d ON d.id = f.department_id
             WHERE {$col} = :val
             LIMIT 1"
        );
        $stmt->execute([':val' => $facultyIdOrUserId]);
        $faculty = $stmt->fetch();
        if (!$faculty) {
            throw ApiException::notFound('Faculty profile not found.');
        }

        $faStmt = $pdo->prepare(
            'SELECT fa.id, fa.faculty_id AS facultyId, fa.subject_id AS subjectId, fa.course_id AS courseId,
                    fa.semester, fa.section, sub.code AS subjectCode, sub.name AS subjectName, c.code AS courseCode
             FROM faculty_assignments fa
             INNER JOIN subjects sub ON sub.id = fa.subject_id
             INNER JOIN courses c ON c.id = fa.course_id
             WHERE fa.faculty_id = :fid'
        );
        $faStmt->execute([':fid' => $faculty['id']]);
        $assignments = array_map(static function (array $a): array {
            $a['semester'] = (int) $a['semester'];
            return $a;
        }, $faStmt->fetchAll());

        $ttStmt = $pdo->prepare(
            'SELECT t.id, t.day, t.start_time AS startTime, t.end_time AS endTime, t.subject_id AS subjectId,
                    sub.code AS subjectCode, sub.name AS subjectName, t.room, t.course_id AS courseId, t.semester
             FROM timetables t
             INNER JOIN subjects sub ON sub.id = t.subject_id
             WHERE t.faculty_id = :fid'
        );
        $ttStmt->execute([':fid' => $faculty['id']]);

        $faculty['assignments'] = $assignments;
        $faculty['schedule'] = $ttStmt->fetchAll();
        return $faculty;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function updateOwnProfile(string $userId, array $payload): array
    {
        $immutable = ['facultyCode', 'designation', 'departmentId', 'assignments', 'status'];
        foreach ($immutable as $field) {
            if (array_key_exists($field, $payload)) {
                throw ApiException::forbidden(sprintf('Field "%s" cannot be modified by faculty.', $field));
            }
        }

        $pdo = Database::getConnection();
        $faculty = $this->getProfile($userId, true);

        $email = array_key_exists('email', $payload) ? trim((string) $payload['email']) : $faculty['email'];
        if ($email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw ApiException::validation('Valid email is required.', ['email' => 'Invalid email format.']);
        }
        $this->ensureUniqueIdentity($pdo, $email, $faculty['facultyCode'], $faculty['id'], $userId);

        $name = array_key_exists('name', $payload) ? trim((string) $payload['name']) : $faculty['name'];
        $phone = array_key_exists('phone', $payload) ? trim((string) $payload['phone']) : ($faculty['phone'] ?? '');
        $officeRoom = array_key_exists('officeRoom', $payload) ? trim((string) $payload['officeRoom']) : ($faculty['officeRoom'] ?? '');
        $officeHours = array_key_exists('officeHours', $payload) ? trim((string) $payload['officeHours']) : ($faculty['officeHours'] ?? '');
        $spec = array_key_exists('specialization', $payload) ? trim((string) $payload['specialization']) : ($faculty['specialization'] ?? '');

        if ($name === '') {
            throw ApiException::validation('Name cannot be empty.');
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE faculty SET name = :name, email = :email, phone = :phone, office_room = :room, office_hours = :hours, specialization = :spec WHERE id = :id'
            )->execute([
                ':name' => $name,
                ':email' => $email,
                ':phone' => $phone !== '' ? $phone : null,
                ':room' => $officeRoom !== '' ? $officeRoom : null,
                ':hours' => $officeHours !== '' ? $officeHours : null,
                ':spec' => $spec !== '' ? $spec : null,
                ':id' => $faculty['id'],
            ]);
            $pdo->prepare('UPDATE users SET name = :name, email = :email WHERE id = :uid')
                ->execute([':name' => $name, ':email' => $email, ':uid' => $userId]);
            AuditLogService::log($pdo, $userId, $name, 'faculty', 'PROFILE_UPDATED', $faculty['id'], "Updated faculty profile ({$faculty['facultyCode']})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getProfile($userId, true);
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function create(array $payload, array $actor): array
    {
        $name = trim((string) ($payload['name'] ?? ''));
        $email = trim((string) ($payload['email'] ?? ''));
        $facultyCode = trim((string) ($payload['facultyCode'] ?? ''));
        $departmentId = trim((string) ($payload['departmentId'] ?? ''));
        $designation = trim((string) ($payload['designation'] ?? ''));
        $status = (string) ($payload['status'] ?? 'Active');

        if ($facultyCode === '') {
            $facultyCode = 'FAC-' . random_int(100, 999);
        }
        if ($name === '' || $email === '' || $departmentId === '' || $designation === '') {
            throw ApiException::validation('name, email, departmentId, and designation are required.');
        }
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw ApiException::validation('Invalid email address.');
        }
        if (!in_array($status, self::VALID_STATUSES, true)) {
            throw ApiException::validation('Invalid faculty status.');
        }

        $pdo = Database::getConnection();
        $dept = $pdo->prepare("SELECT id FROM departments WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $dept->execute([':id' => $departmentId]);
        if (!$dept->fetch()) {
            throw ApiException::validation('Valid active department is required.', ['departmentId' => 'Invalid department.'], 'INVALID_RELATIONSHIP');
        }

        $this->ensureUniqueIdentity($pdo, $email, $facultyCode, null, null);

        $id = IdGenerator::generate('FAC');
        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'INSERT INTO faculty (id, user_id, faculty_code, name, email, department_id, designation, phone, office_room, status)
                 VALUES (:id, NULL, :code, :name, :email, :dept, :desig, :phone, :room, :status)'
            )->execute([
                ':id' => $id,
                ':code' => $facultyCode,
                ':name' => $name,
                ':email' => $email,
                ':dept' => $departmentId,
                ':desig' => $designation,
                ':phone' => trim((string) ($payload['phone'] ?? '')) ?: null,
                ':room' => trim((string) ($payload['officeRoom'] ?? '')) ?: null,
                ':status' => $status,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'FACULTY_CREATED', $id, "Added faculty {$name} ({$facultyCode})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getProfile($id);
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function update(string $facultyId, array $payload, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->getProfile($facultyId);

        $name = array_key_exists('name', $payload) ? trim((string) $payload['name']) : $existing['name'];
        $email = array_key_exists('email', $payload) ? trim((string) $payload['email']) : $existing['email'];
        $facultyCode = array_key_exists('facultyCode', $payload) ? trim((string) $payload['facultyCode']) : $existing['facultyCode'];
        $departmentId = array_key_exists('departmentId', $payload) ? trim((string) $payload['departmentId']) : $existing['departmentId'];
        $designation = array_key_exists('designation', $payload) ? trim((string) $payload['designation']) : $existing['designation'];
        $status = array_key_exists('status', $payload) ? (string) $payload['status'] : $existing['status'];

        if (!in_array($status, self::VALID_STATUSES, true)) {
            throw ApiException::validation('Invalid faculty status.');
        }
        $this->ensureUniqueIdentity($pdo, $email, $facultyCode, $facultyId, $existing['userId']);

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE faculty SET faculty_code = :code, name = :name, email = :email, department_id = :dept, designation = :desig, phone = :phone, office_room = :room, status = :status WHERE id = :id'
            )->execute([
                ':code' => $facultyCode,
                ':name' => $name,
                ':email' => $email,
                ':dept' => $departmentId,
                ':desig' => $designation,
                ':phone' => array_key_exists('phone', $payload) ? (trim((string) $payload['phone']) ?: null) : $existing['phone'],
                ':room' => array_key_exists('officeRoom', $payload) ? (trim((string) $payload['officeRoom']) ?: null) : $existing['officeRoom'],
                ':status' => $status,
                ':id' => $facultyId,
            ]);

            if (!empty($existing['userId'])) {
                $pdo->prepare('UPDATE users SET name = :name, email = :email, institutional_id = :inst, status = :status WHERE id = :uid')
                    ->execute([
                        ':name' => $name,
                        ':email' => $email,
                        ':inst' => $facultyCode,
                        ':status' => $status,
                        ':uid' => $existing['userId'],
                    ]);
            }

            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'FACULTY_UPDATED', $facultyId, "Updated faculty {$name}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getProfile($facultyId);
    }

    /**
     * @return array<string, mixed>
     */
    public function setStatus(string $facultyId, string $nextStatus, array $actor): array
    {
        if (!in_array($nextStatus, self::VALID_STATUSES, true)) {
            throw ApiException::validation('Invalid faculty status.');
        }

        $pdo = Database::getConnection();
        $existing = $this->getProfile($facultyId);

        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE faculty SET status = :status WHERE id = :id')
                ->execute([':status' => $nextStatus, ':id' => $facultyId]);

            if (!empty($existing['userId'])) {
                $pdo->prepare('UPDATE users SET status = :status WHERE id = :uid')
                    ->execute([':status' => $nextStatus, ':uid' => $existing['userId']]);
            }

            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ACCOUNT_STATUS_CHANGED', $facultyId, "Changed faculty {$existing['name']} status to {$nextStatus}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getProfile($facultyId);
    }

    private function ensureUniqueIdentity(PDO $pdo, string $email, string $facultyCode, ?string $excludeFacultyId, ?string $excludeUserId): void
    {
        $fEmail = $pdo->prepare('SELECT id FROM faculty WHERE LOWER(email) = LOWER(:email) AND (:ex IS NULL OR id <> :ex2) LIMIT 1');
        $fEmail->execute([':email' => $email, ':ex' => $excludeFacultyId, ':ex2' => $excludeFacultyId]);
        $uEmail = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(:email) AND (:ex IS NULL OR id <> :ex2) LIMIT 1');
        $uEmail->execute([':email' => $email, ':ex' => $excludeUserId, ':ex2' => $excludeUserId]);

        if ($fEmail->fetch() || $uEmail->fetch()) {
            throw ApiException::conflict('Email address already exists in campus records.', 'DUPLICATE_EMAIL');
        }

        $fCode = $pdo->prepare('SELECT id FROM faculty WHERE LOWER(faculty_code) = LOWER(:code) AND (:ex IS NULL OR id <> :ex2) LIMIT 1');
        $fCode->execute([':code' => $facultyCode, ':ex' => $excludeFacultyId, ':ex2' => $excludeFacultyId]);
        if ($fCode->fetch()) {
            throw ApiException::conflict('Faculty code already exists in campus records.');
        }
    }
}

