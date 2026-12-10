<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Academic Hierarchy Service (Departments, Courses, Subjects)
 */
final class DepartmentService
{
    /**
     * @return array<int, array<string, mixed>>
     */
    public function listDepartments(): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->query(
            "SELECT d.id, d.code, d.name, d.head_name AS headName, d.email, d.phone, d.building, d.status,
                    (SELECT COUNT(*) FROM students s WHERE s.department_id = d.id AND s.status <> 'Archived') AS studentCount,
                    (SELECT COUNT(*) FROM faculty f WHERE f.department_id = d.id AND f.status <> 'Archived') AS facultyCount,
                    (SELECT COUNT(*) FROM courses c WHERE c.department_id = d.id AND c.status <> 'Archived') AS courseCount
             FROM departments d
             ORDER BY d.name ASC"
        );
        return array_map(static function (array $r): array {
            $r['studentCount'] = (int) $r['studentCount'];
            $r['facultyCount'] = (int) $r['facultyCount'];
            $r['courseCount'] = (int) $r['courseCount'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function createDepartment(array $payload, array $actor): array
    {
        $code = strtoupper(trim((string) ($payload['code'] ?? '')));
        $name = trim((string) ($payload['name'] ?? ''));
        $email = trim((string) ($payload['email'] ?? ''));
        $phone = trim((string) ($payload['phone'] ?? ''));
        $building = trim((string) ($payload['building'] ?? ''));
        $headName = trim((string) ($payload['headName'] ?? 'Unassigned'));

        if ($code === '' || $name === '' || $email === '' || $phone === '' || $building === '') {
            throw ApiException::validation('Department code, name, email, phone, and building are required.');
        }

        $pdo = Database::getConnection();
        $dup = $pdo->prepare('SELECT id FROM departments WHERE UPPER(code) = :code LIMIT 1');
        $dup->execute([':code' => $code]);
        if ($dup->fetch()) {
            throw ApiException::conflict(sprintf('Department code "%s" already exists.', $code));
        }

        $id = IdGenerator::generate('DEPT');
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                "INSERT INTO departments (id, code, name, head_name, email, phone, building, status)
                 VALUES (:id, :code, :name, :head_name, :email, :phone, :building, 'Active')"
            );
            $stmt->execute([
                ':id' => $id,
                ':code' => $code,
                ':name' => $name,
                ':head_name' => $headName !== '' ? $headName : null,
                ':email' => $email,
                ':phone' => $phone,
                ':building' => $building,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'DEPARTMENT_CREATED', $id, "Created department {$name} ({$code})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findDepartmentOrFail($pdo, $id);
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function updateDepartment(string $id, array $payload, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->findDepartmentOrFail($pdo, $id);

        $code = array_key_exists('code', $payload) ? strtoupper(trim((string) $payload['code'])) : $existing['code'];
        $name = array_key_exists('name', $payload) ? trim((string) $payload['name']) : $existing['name'];
        $email = array_key_exists('email', $payload) ? trim((string) $payload['email']) : $existing['email'];
        $phone = array_key_exists('phone', $payload) ? trim((string) $payload['phone']) : $existing['phone'];
        $building = array_key_exists('building', $payload) ? trim((string) $payload['building']) : $existing['building'];
        $headName = array_key_exists('headName', $payload) ? trim((string) $payload['headName']) : ($existing['headName'] ?? '');

        if ($code === '' || $name === '' || $email === '' || $phone === '' || $building === '') {
            throw ApiException::validation('Department code, name, email, phone, and building cannot be empty.');
        }

        $dup = $pdo->prepare('SELECT id FROM departments WHERE UPPER(code) = :code AND id <> :id LIMIT 1');
        $dup->execute([':code' => $code, ':id' => $id]);
        if ($dup->fetch()) {
            throw ApiException::conflict(sprintf('Department code "%s" already exists.', $code));
        }

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'UPDATE departments SET code = :code, name = :name, head_name = :head_name, email = :email, phone = :phone, building = :building WHERE id = :id'
            );
            $stmt->execute([
                ':code' => $code,
                ':name' => $name,
                ':head_name' => $headName !== '' ? $headName : null,
                ':email' => $email,
                ':phone' => $phone,
                ':building' => $building,
                ':id' => $id,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'DEPARTMENT_UPDATED', $id, "Updated department {$name} ({$code})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findDepartmentOrFail($pdo, $id);
    }

    /**
     * @return array<string, mixed>
     */
    public function archiveDepartment(string $id, array $actor): array
    {
        $pdo = Database::getConnection();
        $dept = $this->findDepartmentOrFail($pdo, $id);

        $cStmt = $pdo->prepare("SELECT COUNT(*) FROM courses WHERE department_id = :id AND status <> 'Archived'");
        $cStmt->execute([':id' => $id]);
        $activeCourses = (int) $cStmt->fetchColumn();

        $fStmt = $pdo->prepare("SELECT COUNT(*) FROM faculty WHERE department_id = :id AND status <> 'Archived'");
        $fStmt->execute([':id' => $id]);
        $activeFaculty = (int) $fStmt->fetchColumn();

        $sStmt = $pdo->prepare("SELECT COUNT(*) FROM students WHERE department_id = :id AND status <> 'Archived'");
        $sStmt->execute([':id' => $id]);
        $activeStudents = (int) $sStmt->fetchColumn();

        if ($activeCourses > 0 || $activeFaculty > 0 || $activeStudents > 0) {
            throw ApiException::conflict(
                sprintf(
                    'Cannot archive %s: %d active course(s), %d faculty, and %d student(s) depend on it.',
                    $dept['name'],
                    $activeCourses,
                    $activeFaculty,
                    $activeStudents
                )
            );
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare("UPDATE departments SET status = 'Archived' WHERE id = :id")->execute([':id' => $id]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'DEPARTMENT_ARCHIVED', $id, "Archived department {$dept['name']}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findDepartmentOrFail($pdo, $id);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listCourses(): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->query(
            "SELECT c.id, c.code, c.name, c.department_id AS departmentId, d.name AS departmentName,
                    c.duration_years AS durationYears, c.total_semesters AS totalSemesters, c.status,
                    (SELECT COUNT(*) FROM students s WHERE s.course_id = c.id AND s.status <> 'Archived') AS enrollmentCount
             FROM courses c
             INNER JOIN departments d ON d.id = c.department_id
             ORDER BY c.name ASC"
        );
        return array_map(static function (array $r): array {
            $r['durationYears'] = (int) $r['durationYears'];
            $r['totalSemesters'] = (int) $r['totalSemesters'];
            $r['enrollmentCount'] = (int) $r['enrollmentCount'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function createCourse(array $payload, array $actor): array
    {
        $code = trim((string) ($payload['code'] ?? ''));
        $name = trim((string) ($payload['name'] ?? ''));
        $departmentId = trim((string) ($payload['departmentId'] ?? ''));
        $durationYears = (int) ($payload['durationYears'] ?? 4);
        $totalSemesters = (int) ($payload['totalSemesters'] ?? 8);

        if ($code === '' || $name === '' || $departmentId === '' || $durationYears < 1 || $totalSemesters < 1) {
            throw ApiException::validation('Valid course code, name, active department, durationYears, and totalSemesters are required.');
        }

        $pdo = Database::getConnection();
        $dept = $pdo->prepare("SELECT id FROM departments WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $dept->execute([':id' => $departmentId]);
        if (!$dept->fetch()) {
            throw ApiException::validation('Valid active parent department is required.', ['departmentId' => 'Department not found or archived.'], 'INVALID_RELATIONSHIP');
        }

        $dup = $pdo->prepare('SELECT id FROM courses WHERE LOWER(code) = LOWER(:code) LIMIT 1');
        $dup->execute([':code' => $code]);
        if ($dup->fetch()) {
            throw ApiException::conflict(sprintf('Course code "%s" already exists.', $code));
        }

        $id = IdGenerator::generate('CRS');
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                "INSERT INTO courses (id, code, name, department_id, duration_years, total_semesters, status)
                 VALUES (:id, :code, :name, :dept, :dur, :sem, 'Active')"
            );
            $stmt->execute([
                ':id' => $id,
                ':code' => $code,
                ':name' => $name,
                ':dept' => $departmentId,
                ':dur' => $durationYears,
                ':sem' => $totalSemesters,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'COURSE_CREATED', $id, "Created course {$code}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findCourseOrFail($pdo, $id);
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function updateCourse(string $id, array $payload, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->findCourseOrFail($pdo, $id);

        $code = array_key_exists('code', $payload) ? trim((string) $payload['code']) : $existing['code'];
        $name = array_key_exists('name', $payload) ? trim((string) $payload['name']) : $existing['name'];
        $departmentId = array_key_exists('departmentId', $payload) ? trim((string) $payload['departmentId']) : $existing['departmentId'];
        $durationYears = array_key_exists('durationYears', $payload) ? (int) $payload['durationYears'] : (int) $existing['durationYears'];
        $totalSemesters = array_key_exists('totalSemesters', $payload) ? (int) $payload['totalSemesters'] : (int) $existing['totalSemesters'];

        if ($code === '' || $name === '' || $departmentId === '' || $durationYears < 1 || $totalSemesters < 1) {
            throw ApiException::validation('Invalid course parameters.');
        }

        $dept = $pdo->prepare("SELECT id FROM departments WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $dept->execute([':id' => $departmentId]);
        if (!$dept->fetch()) {
            throw ApiException::validation('Valid active parent department is required.', ['departmentId' => 'Invalid department.'], 'INVALID_RELATIONSHIP');
        }

        $dup = $pdo->prepare('SELECT id FROM courses WHERE LOWER(code) = LOWER(:code) AND id <> :id LIMIT 1');
        $dup->execute([':code' => $code, ':id' => $id]);
        if ($dup->fetch()) {
            throw ApiException::conflict(sprintf('Course code "%s" already exists.', $code));
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE courses SET code = :code, name = :name, department_id = :dept, duration_years = :dur, total_semesters = :sem WHERE id = :id'
            )->execute([
                ':code' => $code,
                ':name' => $name,
                ':dept' => $departmentId,
                ':dur' => $durationYears,
                ':sem' => $totalSemesters,
                ':id' => $id,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'COURSE_UPDATED', $id, "Updated course {$code}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findCourseOrFail($pdo, $id);
    }

    /**
     * @return array<string, mixed>
     */
    public function archiveCourse(string $id, array $actor): array
    {
        $pdo = Database::getConnection();
        $course = $this->findCourseOrFail($pdo, $id);

        $subStmt = $pdo->prepare("SELECT COUNT(*) FROM subjects WHERE course_id = :id AND status <> 'Archived'");
        $subStmt->execute([':id' => $id]);
        $activeSubjects = (int) $subStmt->fetchColumn();

        $stuStmt = $pdo->prepare("SELECT COUNT(*) FROM students WHERE course_id = :id AND status <> 'Archived'");
        $stuStmt->execute([':id' => $id]);
        $activeStudents = (int) $stuStmt->fetchColumn();

        if ($activeSubjects > 0 || $activeStudents > 0) {
            throw ApiException::conflict(
                sprintf('Cannot archive %s: %d active subject(s) and %d student(s) depend on it.', $course['code'], $activeSubjects, $activeStudents)
            );
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare("UPDATE courses SET status = 'Archived' WHERE id = :id")->execute([':id' => $id]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'COURSE_ARCHIVED', $id, "Archived course {$course['code']}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findCourseOrFail($pdo, $id);
    }

    /**
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listSubjects(array $filters = []): array
    {
        $pdo = Database::getConnection();
        $sql = "SELECT s.id, s.code, s.name, s.course_id AS courseId, c.code AS courseCode,
                       s.department_id AS departmentId, s.semester, s.credits,
                       s.subject_type AS subjectType, s.status,
                       s.max_internal_marks AS maxInternalMarks, s.max_final_marks AS maxFinalMarks, s.overview
                FROM subjects s
                INNER JOIN courses c ON c.id = s.course_id
                WHERE 1=1";
        $params = [];

        if (!empty($filters['courseId'])) {
            $sql .= ' AND s.course_id = :courseId';
            $params[':courseId'] = $filters['courseId'];
        }
        if (!empty($filters['semester'])) {
            $sql .= ' AND s.semester = :semester';
            $params[':semester'] = (int) $filters['semester'];
        }
        $sql .= ' ORDER BY s.semester ASC, s.code ASC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        return array_map(static function (array $r): array {
            $r['semester'] = (int) $r['semester'];
            $r['credits'] = (int) $r['credits'];
            $r['maxInternalMarks'] = (int) $r['maxInternalMarks'];
            $r['maxFinalMarks'] = (int) $r['maxFinalMarks'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function createSubject(array $payload, array $actor): array
    {
        $code = strtoupper(trim((string) ($payload['code'] ?? '')));
        $name = trim((string) ($payload['name'] ?? ''));
        $courseId = trim((string) ($payload['courseId'] ?? ''));
        $semester = (int) ($payload['semester'] ?? 0);
        $credits = (int) ($payload['credits'] ?? 3);
        $subjectType = (string) ($payload['subjectType'] ?? 'Core');
        $overview = trim((string) ($payload['overview'] ?? ''));

        if ($code === '' || $name === '' || $courseId === '') {
            throw ApiException::validation('Subject code, name, and courseId are required.');
        }
        if (!in_array($subjectType, ['Core', 'Lab', 'Elective'], true)) {
            throw ApiException::validation('Invalid subjectType.', ['subjectType' => 'Must be Core, Lab, or Elective.']);
        }

        $pdo = Database::getConnection();
        $cStmt = $pdo->prepare("SELECT id, code, department_id, total_semesters FROM courses WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $cStmt->execute([':id' => $courseId]);
        $course = $cStmt->fetch();
        if (!$course) {
            throw ApiException::validation('Valid active course is required.', ['courseId' => 'Course not found or archived.'], 'INVALID_RELATIONSHIP');
        }

        if ($semester < 1 || $semester > (int) $course['total_semesters']) {
            throw ApiException::validation(
                sprintf('Semester must be between 1 and %d for %s.', (int) $course['total_semesters'], $course['code'])
            );
        }

        $dup = $pdo->prepare('SELECT id FROM subjects WHERE course_id = :cid AND UPPER(code) = :code LIMIT 1');
        $dup->execute([':cid' => $courseId, ':code' => $code]);
        if ($dup->fetch()) {
            throw ApiException::conflict(sprintf('Subject code "%s" already exists in %s.', $code, $course['code']));
        }

        $id = IdGenerator::generate('SUB');
        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                "INSERT INTO subjects (id, code, name, course_id, department_id, semester, credits, subject_type, status, overview)
                 VALUES (:id, :code, :name, :cid, :did, :sem, :cred, :stype, 'Active', :ov)"
            )->execute([
                ':id' => $id,
                ':code' => $code,
                ':name' => $name,
                ':cid' => $courseId,
                ':did' => $course['department_id'],
                ':sem' => $semester,
                ':cred' => max(1, $credits),
                ':stype' => $subjectType,
                ':ov' => $overview !== '' ? $overview : null,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'SUBJECT_CREATED', $id, "Created subject {$code}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findSubjectOrFail($pdo, $id);
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function updateSubject(string $id, array $payload, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->findSubjectOrFail($pdo, $id);

        $code = array_key_exists('code', $payload) ? strtoupper(trim((string) $payload['code'])) : $existing['code'];
        $name = array_key_exists('name', $payload) ? trim((string) $payload['name']) : $existing['name'];
        $courseId = array_key_exists('courseId', $payload) ? trim((string) $payload['courseId']) : $existing['courseId'];
        $semester = array_key_exists('semester', $payload) ? (int) $payload['semester'] : (int) $existing['semester'];
        $credits = array_key_exists('credits', $payload) ? (int) $payload['credits'] : (int) $existing['credits'];
        $subjectType = array_key_exists('subjectType', $payload) ? (string) $payload['subjectType'] : $existing['subjectType'];
        $overview = array_key_exists('overview', $payload) ? trim((string) $payload['overview']) : ($existing['overview'] ?? '');

        $cStmt = $pdo->prepare("SELECT id, code, department_id, total_semesters FROM courses WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $cStmt->execute([':id' => $courseId]);
        $course = $cStmt->fetch();
        if (!$course) {
            throw ApiException::validation('Valid active course is required.', [], 'INVALID_RELATIONSHIP');
        }

        if ($semester < 1 || $semester > (int) $course['total_semesters']) {
            throw ApiException::validation(sprintf('Semester must be between 1 and %d for %s.', (int) $course['total_semesters'], $course['code']));
        }
        if (!in_array($subjectType, ['Core', 'Lab', 'Elective'], true)) {
            throw ApiException::validation('Invalid subjectType.');
        }

        $dup = $pdo->prepare('SELECT id FROM subjects WHERE course_id = :cid AND UPPER(code) = :code AND id <> :id LIMIT 1');
        $dup->execute([':cid' => $courseId, ':code' => $code, ':id' => $id]);
        if ($dup->fetch()) {
            throw ApiException::conflict(sprintf('Subject code "%s" already exists in %s.', $code, $course['code']));
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'UPDATE subjects SET code = :code, name = :name, course_id = :cid, department_id = :did, semester = :sem, credits = :cred, subject_type = :stype, overview = :ov WHERE id = :id'
            )->execute([
                ':code' => $code,
                ':name' => $name,
                ':cid' => $courseId,
                ':did' => $course['department_id'],
                ':sem' => $semester,
                ':cred' => max(1, $credits),
                ':stype' => $subjectType,
                ':ov' => $overview !== '' ? $overview : null,
                ':id' => $id,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'SUBJECT_UPDATED', $id, "Updated subject {$code}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findSubjectOrFail($pdo, $id);
    }

    /**
     * @return array<string, mixed>
     */
    public function archiveSubject(string $id, array $actor): array
    {
        $pdo = Database::getConnection();
        $sub = $this->findSubjectOrFail($pdo, $id);

        $enrStmt = $pdo->prepare('SELECT COUNT(*) FROM enrollments WHERE subject_id = :id');
        $enrStmt->execute([':id' => $id]);
        $activeEnrollments = (int) $enrStmt->fetchColumn();

        $faStmt = $pdo->prepare('SELECT COUNT(*) FROM faculty_assignments WHERE subject_id = :id');
        $faStmt->execute([':id' => $id]);
        $activeAssignments = (int) $faStmt->fetchColumn();

        if ($activeEnrollments > 0 || $activeAssignments > 0) {
            throw ApiException::conflict(
                sprintf('Cannot archive %s: %d enrollment(s) and %d faculty assignment(s) depend on it.', $sub['code'], $activeEnrollments, $activeAssignments)
            );
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare("UPDATE subjects SET status = 'Archived' WHERE id = :id")->execute([':id' => $id]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'SUBJECT_ARCHIVED', $id, "Archived subject {$sub['code']}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findSubjectOrFail($pdo, $id);
    }

    /**
     * @return array<string, mixed>
     */
    private function findDepartmentOrFail(PDO $pdo, string $id): array
    {
        $stmt = $pdo->prepare('SELECT id, code, name, head_name AS headName, email, phone, building, status FROM departments WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        if (!$row) {
            throw ApiException::notFound('Department not found.');
        }
        return $row;
    }

    /**
     * @return array<string, mixed>
     */
    private function findCourseOrFail(PDO $pdo, string $id): array
    {
        $stmt = $pdo->prepare('SELECT id, code, name, department_id AS departmentId, duration_years AS durationYears, total_semesters AS totalSemesters, status FROM courses WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        if (!$row) {
            throw ApiException::notFound('Course not found.');
        }
        $row['durationYears'] = (int) $row['durationYears'];
        $row['totalSemesters'] = (int) $row['totalSemesters'];
        return $row;
    }

    /**
     * @return array<string, mixed>
     */
    private function findSubjectOrFail(PDO $pdo, string $id): array
    {
        $stmt = $pdo->prepare('SELECT id, code, name, course_id AS courseId, department_id AS departmentId, semester, credits, subject_type AS subjectType, status, max_internal_marks AS maxInternalMarks, max_final_marks AS maxFinalMarks, overview FROM subjects WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        if (!$row) {
            throw ApiException::notFound('Subject not found.');
        }
        $row['semester'] = (int) $row['semester'];
        $row['credits'] = (int) $row['credits'];
        $row['maxInternalMarks'] = (int) $row['maxInternalMarks'];
        $row['maxFinalMarks'] = (int) $row['maxFinalMarks'];
        return $row;
    }
}

