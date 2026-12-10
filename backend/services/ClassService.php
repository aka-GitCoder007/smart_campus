<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Class Cohort Service
 */
final class ClassService
{
    /**
     * @return array<int, array<string, mixed>>
     */
    public function listClasses(): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->query(
            "SELECT cls.id, cls.code, cls.course_id AS courseId, c.code AS courseCode,
                    cls.semester, cls.section, cls.subject_id AS subjectId,
                    sub.code AS subjectCode, sub.name AS subjectName,
                    cls.academic_session AS academicSession, cls.status,
                    COALESCE((
                        SELECT f.name FROM faculty_assignments fa
                        INNER JOIN faculty f ON f.id = fa.faculty_id
                        WHERE fa.subject_id = cls.subject_id AND fa.section = cls.section
                        LIMIT 1
                    ), 'Unassigned') AS facultyName,
                    (SELECT COUNT(*) FROM enrollments e WHERE e.subject_id = cls.subject_id) AS enrolledCount
             FROM classes cls
             INNER JOIN courses c ON c.id = cls.course_id
             INNER JOIN subjects sub ON sub.id = cls.subject_id
             ORDER BY cls.semester ASC, cls.code ASC"
        );
        return array_map(static function (array $r): array {
            $r['semester'] = (int) $r['semester'];
            $r['enrolledCount'] = (int) $r['enrolledCount'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function createClass(array $payload, array $actor): array
    {
        $subjectId = trim((string) ($payload['subjectId'] ?? ''));
        $section = strtoupper(trim((string) ($payload['section'] ?? 'A')));
        $academicSession = trim((string) ($payload['academicSession'] ?? ''));

        if ($subjectId === '' || $section === '') {
            throw ApiException::validation('subjectId and section are required.');
        }

        $pdo = Database::getConnection();
        $subStmt = $pdo->prepare(
            "SELECT s.id, s.code, s.course_id, s.semester, c.code AS course_code
             FROM subjects s
             INNER JOIN courses c ON c.id = s.course_id
             WHERE s.id = :id AND s.status <> 'Archived' AND c.status <> 'Archived'
             LIMIT 1"
        );
        $subStmt->execute([':id' => $subjectId]);
        $sub = $subStmt->fetch();
        if (!$sub) {
            throw ApiException::validation('Valid active subject is required.', ['subjectId' => 'Subject not found or archived.'], 'INVALID_RELATIONSHIP');
        }

        if ($academicSession === '') {
            $academicSession = (string) ($pdo->query('SELECT academic_term FROM system_config WHERE id = 1')->fetchColumn() ?: 'Fall 2026');
        }

        $dup = $pdo->prepare(
            'SELECT id FROM classes WHERE course_id = :cid AND semester = :sem AND section = :sec AND subject_id = :sid AND academic_session = :sess LIMIT 1'
        );
        $dup->execute([
            ':cid' => $sub['course_id'],
            ':sem' => (int) $sub['semester'],
            ':sec' => $section,
            ':sid' => $subjectId,
            ':sess' => $academicSession,
        ]);
        if ($dup->fetch()) {
            throw ApiException::conflict('Duplicate class combination already exists.');
        }

        $id = IdGenerator::generate('CLS');
        $code = sprintf('%s-S%d-%s-%s', preg_replace('/\s+/', '', (string) $sub['course_code']), (int) $sub['semester'], $section, $sub['code']);

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                "INSERT INTO classes (id, code, course_id, semester, section, subject_id, academic_session, status)
                 VALUES (:id, :code, :cid, :sem, :sec, :sid, :sess, 'Active')"
            )->execute([
                ':id' => $id,
                ':code' => $code,
                ':cid' => $sub['course_id'],
                ':sem' => (int) $sub['semester'],
                ':sec' => $section,
                ':sid' => $subjectId,
                ':sess' => $academicSession,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'CLASS_CREATED', $id, "Created class {$code}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'id' => $id,
            'code' => $code,
            'courseId' => $sub['course_id'],
            'semester' => (int) $sub['semester'],
            'section' => $section,
            'subjectId' => $subjectId,
            'academicSession' => $academicSession,
            'status' => 'Active',
        ];
    }
}

