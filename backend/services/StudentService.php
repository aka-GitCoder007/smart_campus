<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Student Management & Profile Service
 */
final class StudentService
{
    private const VALID_STATUSES = ['Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived'];

    /**
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listAll(array $filters = []): array
    {
        $pdo = Database::getConnection();
        $sql = "SELECT s.id, s.user_id AS userId, s.name, s.email, s.roll_number AS rollNumber,
                       s.registration_number AS registrationNumber, s.academic_session AS academicSession,
                       s.department_id AS departmentId, d.name AS departmentName, d.code AS departmentCode,
                       s.course_id AS courseId, c.code AS courseCode, c.name AS courseName,
                       s.semester, s.section, s.date_of_birth AS dateOfBirth, s.phone, s.address,
                       s.emergency_contact AS emergencyContact, s.status, s.profile_photo AS profilePhoto, s.enrolled_at AS enrolledAt
                FROM students s
                INNER JOIN departments d ON d.id = s.department_id
                INNER JOIN courses c ON c.id = s.course_id
                WHERE 1=1";
        $params = [];

        if (!empty($filters['departmentId']) && $filters['departmentId'] !== 'ALL') {
            $sql .= ' AND s.department_id = :deptId';
            $params[':deptId'] = $filters['departmentId'];
        }
        if (!empty($filters['courseId']) && $filters['courseId'] !== 'ALL') {
            $sql .= ' AND s.course_id = :courseId';
            $params[':courseId'] = $filters['courseId'];
        }
        if (!empty($filters['semester']) && $filters['semester'] !== 'ALL') {
            $sql .= ' AND s.semester = :sem';
            $params[':sem'] = (int) $filters['semester'];
        }
        if (!empty($filters['status']) && $filters['status'] !== 'ALL') {
            $sql .= ' AND s.status = :status';
            $params[':status'] = $filters['status'];
        }
        if (!empty($filters['search'])) {
            $sql .= ' AND (LOWER(s.name) LIKE :q1 OR LOWER(s.roll_number) LIKE :q2 OR LOWER(s.email) LIKE :q3 OR LOWER(s.id) LIKE :q4)';
            $q = '%' . strtolower(trim((string) $filters['search'])) . '%';
            $params[':q1'] = $q;
            $params[':q2'] = $q;
            $params[':q3'] = $q;
            $params[':q4'] = $q;
        }

        $sql .= ' ORDER BY s.roll_number ASC';

        if (!empty($filters['limit'])) {
            $limit = max(1, min(100, (int) $filters['limit']));
            $page = max(1, (int) ($filters['page'] ?? 1));
            $offset = ($page - 1) * $limit;
            $sql .= sprintf(' LIMIT %d OFFSET %d', $limit, $offset);
        }

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        return array_map(static function (array $r): array {
            $r['semester'] = (int) $r['semester'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @return array<string, mixed>
     */
    public function getProfileByUserId(string $userId): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            "SELECT s.id, s.user_id AS userId, s.name, s.email, s.roll_number AS rollNumber,
                    s.registration_number AS registrationNumber, s.academic_session AS academicSession,
                    s.department_id AS departmentId, d.name AS departmentName,
                    s.course_id AS courseId, c.name AS courseName, c.code AS courseCode,
                    s.semester, s.section, s.date_of_birth AS dateOfBirth, s.phone, s.address,
                    s.emergency_contact AS emergencyContact, s.status, s.profile_photo AS profilePhoto, s.enrolled_at AS enrolledAt
             FROM students s
             INNER JOIN departments d ON d.id = s.department_id
             INNER JOIN courses c ON c.id = s.course_id
             WHERE s.user_id = :uid
             LIMIT 1"
        );
        $stmt->execute([':uid' => $userId]);
        $row = $stmt->fetch();
        if (!$row) {
            throw ApiException::notFound('Student profile not found.');
        }
        $row['semester'] = (int) $row['semester'];
        return $row;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function updateOwnProfile(string $userId, array $payload): array
    {
        $immutable = ['rollNumber', 'registrationNumber', 'departmentId', 'courseId', 'semester', 'status'];
        foreach ($immutable as $field) {
            if (array_key_exists($field, $payload)) {
                throw ApiException::forbidden(sprintf('Field "%s" cannot be modified by student.', $field));
            }
        }

        $pdo = Database::getConnection();
        $student = $this->getProfileByUserId($userId);

        $email = array_key_exists('email', $payload) ? trim((string) $payload['email']) : $student['email'];
        if ($email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw ApiException::validation('Valid email is required.', ['email' => 'Invalid email format.']);
        }

        $this->ensureUniqueIdentity($pdo, $email, $student['rollNumber'], $student['id'], $userId);

        $name = array_key_exists('name', $payload) ? trim((string) $payload['name']) : $student['name'];
        $phone = array_key_exists('phone', $payload) ? trim((string) $payload['phone']) : ($student['phone'] ?? '');
        $dob = array_key_exists('dateOfBirth', $payload) ? trim((string) $payload['dateOfBirth']) : ($student['dateOfBirth'] ?? '');
        $address = array_key_exists('address', $payload) ? trim((string) $payload['address']) : ($student['address'] ?? '');
        $emergency = array_key_exists('emergencyContact', $payload) ? trim((string) $payload['emergencyContact']) : ($student['emergencyContact'] ?? '');

        if ($name === '') {
            throw ApiException::validation('Name cannot be empty.', ['name' => 'Name is required.']);
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE students SET name = :name, email = :email, phone = :phone, date_of_birth = :dob, address = :addr, emergency_contact = :emg WHERE id = :id'
            )->execute([
                ':name' => $name,
                ':email' => $email,
                ':phone' => $phone !== '' ? $phone : null,
                ':dob' => $dob !== '' ? $dob : null,
                ':addr' => $address !== '' ? $address : null,
                ':emg' => $emergency !== '' ? $emergency : null,
                ':id' => $student['id'],
            ]);

            $pdo->prepare('UPDATE users SET name = :name, email = :email WHERE id = :uid')
                ->execute([':name' => $name, ':email' => $email, ':uid' => $userId]);

            AuditLogService::log($pdo, $userId, $name, 'student', 'PROFILE_UPDATED', $student['id'], "Updated student profile ({$student['rollNumber']})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getProfileByUserId($userId);
    }

    /**
     * @return array<string, mixed>
     */
    public function getFullDetails(string $studentId): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            "SELECT s.id, s.user_id AS userId, s.name, s.email, s.roll_number AS rollNumber,
                    s.registration_number AS registrationNumber, s.academic_session AS academicSession,
                    s.department_id AS departmentId, d.name AS departmentName,
                    s.course_id AS courseId, c.code AS courseCode, c.name AS courseName,
                    s.semester, s.section, s.date_of_birth AS dateOfBirth, s.phone, s.address,
                    s.emergency_contact AS emergencyContact, s.status, s.profile_photo AS profilePhoto, s.enrolled_at AS enrolledAt
             FROM students s
             INNER JOIN departments d ON d.id = s.department_id
             INNER JOIN courses c ON c.id = s.course_id
             WHERE s.id = :id LIMIT 1"
        );
        $stmt->execute([':id' => $studentId]);
        $student = $stmt->fetch();
        if (!$student) {
            throw ApiException::notFound('Student not found.');
        }
        $student['semester'] = (int) $student['semester'];

        $subStmt = $pdo->prepare(
            'SELECT sub.id, sub.code, sub.name, sub.semester, sub.credits, sub.subject_type AS subjectType
             FROM enrollments e
             INNER JOIN subjects sub ON sub.id = e.subject_id
             WHERE e.student_id = :sid
             ORDER BY sub.code ASC'
        );
        $subStmt->execute([':sid' => $studentId]);
        $enrolledSubjects = $subStmt->fetchAll();

        $attStmt = $pdo->prepare(
            "SELECT COUNT(*) AS conducted, SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS attended
             FROM attendance_records WHERE student_id = :sid"
        );
        $attStmt->execute([':sid' => $studentId]);
        $att = $attStmt->fetch();
        $conducted = (int) ($att['conducted'] ?? 0);
        $attended = (int) ($att['attended'] ?? 0);

        $marksStmt = $pdo->prepare(
            'SELECT m.id, m.assessment_id AS assessmentId, m.subject_id AS subjectId,
                    sub.code AS subjectCode, sub.name AS subjectName,
                    m.assessment_name AS assessmentName, m.max_marks AS maxMarks,
                    m.obtained_marks AS obtainedMarks, m.published
             FROM marks m
             INNER JOIN subjects sub ON sub.id = m.subject_id
             WHERE m.student_id = :sid AND m.published = 1'
        );
        $marksStmt->execute([':sid' => $studentId]);
        $publishedMarks = array_map(static function (array $m): array {
            $m['maxMarks'] = (float) $m['maxMarks'];
            $m['obtainedMarks'] = $m['obtainedMarks'] !== null ? (float) $m['obtainedMarks'] : null;
            $m['published'] = (bool) $m['published'];
            return $m;
        }, $marksStmt->fetchAll());

        $tktStmt = $pdo->prepare('SELECT id, category, subject, status, priority, created_at AS createdAt FROM support_tickets WHERE student_id = :sid ORDER BY created_at DESC');
        $tktStmt->execute([':sid' => $studentId]);

        return [
            'student' => $student,
            'enrolledSubjects' => $enrolledSubjects,
            'attendanceSummary' => [
                'conducted' => $conducted,
                'attended' => $attended,
                'percentage' => $conducted > 0 ? round(($attended / $conducted) * 100, 1) : 0,
            ],
            'publishedMarks' => $publishedMarks,
            'tickets' => $tktStmt->fetchAll(),
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function create(array $payload, array $actor): array
    {
        $name = trim((string) ($payload['name'] ?? ''));
        $email = trim((string) ($payload['email'] ?? ''));
        $rollNumber = trim((string) ($payload['rollNumber'] ?? ''));
        $departmentId = trim((string) ($payload['departmentId'] ?? ''));
        $courseId = trim((string) ($payload['courseId'] ?? ''));
        $semester = (int) ($payload['semester'] ?? 0);
        $section = strtoupper(trim((string) ($payload['section'] ?? 'A')));
        $status = (string) ($payload['status'] ?? 'Active');

        if ($name === '' || $email === '' || $rollNumber === '' || $departmentId === '' || $courseId === '') {
            throw ApiException::validation('name, email, rollNumber, departmentId, and courseId are required.');
        }
        if (filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw ApiException::validation('Invalid email address.', ['email' => 'Invalid email format.']);
        }
        if (!in_array($status, self::VALID_STATUSES, true)) {
            throw ApiException::validation('Invalid student status.');
        }

        $pdo = Database::getConnection();
        $this->validateHierarchy($pdo, $departmentId, $courseId, $semester);
        $this->ensureUniqueIdentity($pdo, $email, $rollNumber, null, null);

        $id = IdGenerator::generate('STU');
        $regNo = trim((string) ($payload['registrationNumber'] ?? ''));
        if ($regNo === '') {
            $regNo = 'REG-' . date('Y') . '-' . random_int(10000, 99999);
        }
        $term = (string) ($pdo->query('SELECT academic_term FROM system_config WHERE id = 1')->fetchColumn() ?: 'Fall 2026');
        $enrolledAt = date('Y-m-d');

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'INSERT INTO students (id, user_id, name, email, roll_number, registration_number, academic_session, department_id, course_id, semester, section, phone, address, emergency_contact, status, enrolled_at)
                 VALUES (:id, NULL, :name, :email, :roll, :reg, :sess, :dept, :course, :sem, :sec, :phone, :addr, :emg, :status, :enrolled)'
            )->execute([
                ':id' => $id,
                ':name' => $name,
                ':email' => $email,
                ':roll' => $rollNumber,
                ':reg' => $regNo,
                ':sess' => $term,
                ':dept' => $departmentId,
                ':course' => $courseId,
                ':sem' => $semester,
                ':sec' => $section !== '' ? $section : 'A',
                ':phone' => trim((string) ($payload['phone'] ?? '')) ?: null,
                ':addr' => trim((string) ($payload['address'] ?? '')) ?: null,
                ':emg' => trim((string) ($payload['emergencyContact'] ?? '')) ?: null,
                ':status' => $status,
                ':enrolled' => $enrolledAt,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'STUDENT_CREATED', $id, "Created student {$name} ({$rollNumber})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getFullDetails($id)['student'];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function update(string $studentId, array $payload, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->getFullDetails($studentId)['student'];

        $name = array_key_exists('name', $payload) ? trim((string) $payload['name']) : $existing['name'];
        $email = array_key_exists('email', $payload) ? trim((string) $payload['email']) : $existing['email'];
        $rollNumber = array_key_exists('rollNumber', $payload) ? trim((string) $payload['rollNumber']) : $existing['rollNumber'];
        $departmentId = array_key_exists('departmentId', $payload) ? trim((string) $payload['departmentId']) : $existing['departmentId'];
        $courseId = array_key_exists('courseId', $payload) ? trim((string) $payload['courseId']) : $existing['courseId'];
        $semester = array_key_exists('semester', $payload) ? (int) $payload['semester'] : (int) $existing['semester'];
        $section = array_key_exists('section', $payload) ? strtoupper(trim((string) $payload['section'])) : $existing['section'];
        $status = array_key_exists('status', $payload) ? (string) $payload['status'] : $existing['status'];

        if (!in_array($status, self::VALID_STATUSES, true)) {
            throw ApiException::validation('Invalid student status.');
        }

        $this->validateHierarchy($pdo, $departmentId, $courseId, $semester);
        $this->ensureUniqueIdentity($pdo, $email, $rollNumber, $studentId, $existing['userId']);

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE students SET name = :name, email = :email, roll_number = :roll, department_id = :dept, course_id = :course, semester = :sem, section = :sec, status = :status WHERE id = :id'
            )->execute([
                ':name' => $name,
                ':email' => $email,
                ':roll' => $rollNumber,
                ':dept' => $departmentId,
                ':course' => $courseId,
                ':sem' => $semester,
                ':sec' => $section !== '' ? $section : 'A',
                ':status' => $status,
                ':id' => $studentId,
            ]);

            if (!empty($existing['userId'])) {
                $pdo->prepare('UPDATE users SET name = :name, email = :email, institutional_id = :inst, status = :status WHERE id = :uid')
                    ->execute([
                        ':name' => $name,
                        ':email' => $email,
                        ':inst' => $rollNumber,
                        ':status' => $status,
                        ':uid' => $existing['userId'],
                    ]);
            }

            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'STUDENT_UPDATED', $studentId, "Updated student {$name} ({$rollNumber})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getFullDetails($studentId)['student'];
    }

    /**
     * @return array<string, mixed>
     */
    public function setStatus(string $studentId, string $nextStatus, array $actor): array
    {
        if (!in_array($nextStatus, self::VALID_STATUSES, true)) {
            throw ApiException::validation('Invalid student status.');
        }

        $pdo = Database::getConnection();
        $existing = $this->getFullDetails($studentId)['student'];

        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE students SET status = :status WHERE id = :id')
                ->execute([':status' => $nextStatus, ':id' => $studentId]);

            if (!empty($existing['userId'])) {
                $pdo->prepare('UPDATE users SET status = :status WHERE id = :uid')
                    ->execute([':status' => $nextStatus, ':uid' => $existing['userId']]);
            }

            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ACCOUNT_STATUS_CHANGED', $studentId, "Changed student {$existing['name']} status to {$nextStatus}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getFullDetails($studentId)['student'];
    }

    private function validateHierarchy(PDO $pdo, string $departmentId, string $courseId, int $semester): void
    {
        $dept = $pdo->prepare("SELECT id FROM departments WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $dept->execute([':id' => $departmentId]);
        if (!$dept->fetch()) {
            throw ApiException::validation('Selected department was not found or is archived.', ['departmentId' => 'Invalid department.'], 'INVALID_RELATIONSHIP');
        }

        $courseStmt = $pdo->prepare("SELECT id, code, total_semesters FROM courses WHERE id = :cid AND department_id = :did AND status <> 'Archived' LIMIT 1");
        $courseStmt->execute([':cid' => $courseId, ':did' => $departmentId]);
        $course = $courseStmt->fetch();
        if (!$course) {
            throw ApiException::validation('Selected course does not belong to the chosen active department.', ['courseId' => 'Invalid course.'], 'INVALID_RELATIONSHIP');
        }

        if ($semester < 1 || $semester > (int) $course['total_semesters']) {
            throw ApiException::validation(sprintf('Semester must be between 1 and %d for %s.', (int) $course['total_semesters'], $course['code']));
        }
    }

    private function ensureUniqueIdentity(PDO $pdo, string $email, string $rollNumber, ?string $excludeStudentId, ?string $excludeUserId): void
    {
        $sEmail = $pdo->prepare('SELECT id FROM students WHERE LOWER(email) = LOWER(:email) AND (:ex IS NULL OR id <> :ex2) LIMIT 1');
        $sEmail->execute([':email' => $email, ':ex' => $excludeStudentId, ':ex2' => $excludeStudentId]);
        $uEmail = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(:email) AND (:ex IS NULL OR id <> :ex2) LIMIT 1');
        $uEmail->execute([':email' => $email, ':ex' => $excludeUserId, ':ex2' => $excludeUserId]);

        if ($sEmail->fetch() || $uEmail->fetch()) {
            throw ApiException::conflict('Email address already exists in campus records.', 'DUPLICATE_EMAIL');
        }

        $sRoll = $pdo->prepare('SELECT id FROM students WHERE LOWER(roll_number) = LOWER(:roll) AND (:ex IS NULL OR id <> :ex2) LIMIT 1');
        $sRoll->execute([':roll' => $rollNumber, ':ex' => $excludeStudentId, ':ex2' => $excludeStudentId]);
        $uRoll = $pdo->prepare('SELECT id FROM users WHERE LOWER(institutional_id) = LOWER(:roll) AND (:ex IS NULL OR id <> :ex2) LIMIT 1');
        $uRoll->execute([':roll' => $rollNumber, ':ex' => $excludeUserId, ':ex2' => $excludeUserId]);

        if ($sRoll->fetch() || $uRoll->fetch()) {
            throw ApiException::conflict('Roll number already exists in campus records.', 'DUPLICATE_ROLL');
        }
    }
}

