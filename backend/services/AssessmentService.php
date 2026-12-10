<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Assessments & Marks Service (Student, Faculty, Admin)
 * Preserves NULL as Missing; never coerces NULL to 0.
 */
final class AssessmentService
{
    private const VALID_CATEGORIES = [
        'Internal examination',
        'Assignment',
        'Practical',
        'Semester examination',
    ];

    /**
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function getStudentPublishedMarks(string $userId, array $filters = []): array
    {
        $pdo = Database::getConnection();
        $stuStmt = $pdo->prepare('SELECT id FROM students WHERE user_id = :uid LIMIT 1');
        $stuStmt->execute([':uid' => $userId]);
        $studentId = $stuStmt->fetchColumn();
        if ($studentId === false) {
            throw ApiException::notFound('Student profile not found.');
        }

        $sql = 'SELECT m.id, m.assessment_id AS assessmentId, m.student_id AS studentId, m.subject_id AS subjectId,
                       m.semester, m.assessment_name AS assessmentName, m.max_marks AS maxMarks,
                       m.obtained_marks AS obtainedMarks, m.published, DATE(m.updated_at) AS updatedAt,
                       sub.code AS subjectCode, sub.name AS subjectName
                FROM marks m
                INNER JOIN subjects sub ON sub.id = m.subject_id
                LEFT JOIN assessments a ON a.id = m.assessment_id
                WHERE m.student_id = :sid
                  AND m.published = 1
                  AND (a.id IS NULL OR a.status = \'Published\')';
        $params = [':sid' => (string) $studentId];

        if (!empty($filters['semester'])) {
            $sql .= ' AND m.semester = :sem';
            $params[':sem'] = (int) $filters['semester'];
        }
        if (!empty($filters['assessmentName']) && $filters['assessmentName'] !== 'All') {
            $sql .= ' AND m.assessment_name = :aname';
            $params[':aname'] = $filters['assessmentName'];
        }
        $sql .= ' ORDER BY sub.code ASC, m.assessment_name ASC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        return array_map(static function (array $r): array {
            $r['semester'] = (int) $r['semester'];
            $r['maxMarks'] = (float) $r['maxMarks'];
            $r['obtainedMarks'] = $r['obtainedMarks'] !== null ? (float) $r['obtainedMarks'] : null;
            $r['published'] = (bool) $r['published'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listAssessments(?string $facultyUserId, array $filters = []): array
    {
        $pdo = Database::getConnection();
        $facultyId = null;
        if ($facultyUserId !== null) {
            $facultyId = $this->resolveFacultyId($pdo, $facultyUserId);
        }

        $sql = "SELECT a.id, a.subject_id AS subjectId, a.faculty_id AS facultyId, a.semester,
                       a.title, a.category, a.max_marks AS maxMarks, a.status, a.published_at AS publishedAt,
                       sub.code AS subjectCode, sub.name AS subjectName,
                       (SELECT COUNT(*) FROM enrollments e WHERE e.subject_id = a.subject_id) AS enrolledCount,
                       (SELECT COUNT(*) FROM marks m WHERE m.assessment_id = a.id AND m.obtained_marks IS NOT NULL) AS completedCount
                FROM assessments a
                INNER JOIN subjects sub ON sub.id = a.subject_id
                WHERE 1=1";
        $params = [];

        if ($facultyId !== null) {
            $sql .= ' AND a.faculty_id = :fid';
            $params[':fid'] = $facultyId;
        }
        if (!empty($filters['subjectId'])) {
            $sql .= ' AND a.subject_id = :sid';
            $params[':sid'] = $filters['subjectId'];
        }
        if (!empty($filters['status'])) {
            $sql .= ' AND a.status = :status';
            $params[':status'] = $filters['status'];
        }
        $sql .= ' ORDER BY a.created_at DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        return array_map(static function (array $r): array {
            $r['semester'] = (int) $r['semester'];
            $r['maxMarks'] = (float) $r['maxMarks'];
            $r['enrolledCount'] = (int) $r['enrolledCount'];
            $r['completedCount'] = (int) $r['completedCount'];
            $r['missingCount'] = max(0, $r['enrolledCount'] - $r['completedCount']);
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function createAssessment(?string $facultyUserId, array $payload): array
    {
        $pdo = Database::getConnection();
        if ($facultyUserId !== null) {
            $allowed = (bool) $pdo->query('SELECT allow_faculty_create_assessment FROM system_config WHERE id = 1')->fetchColumn();
            if (!$allowed) {
                throw ApiException::forbidden('Assessment creation is currently disabled by institution configuration.');
            }
            $facultyId = $this->resolveFacultyId($pdo, $facultyUserId);
        } else {
            $facultyId = trim((string) ($payload['facultyId'] ?? ''));
        }

        $subjectId = trim((string) ($payload['subjectId'] ?? ''));
        $title = trim((string) ($payload['title'] ?? ''));
        $category = trim((string) ($payload['category'] ?? ''));
        $maxMarks = is_numeric($payload['maxMarks'] ?? null) ? (float) $payload['maxMarks'] : 0.0;

        if ($subjectId === '' || $facultyId === '' || $title === '' || $category === '') {
            throw ApiException::validation('subjectId, facultyId, title, and category are required.');
        }
        if (!in_array($category, self::VALID_CATEGORIES, true)) {
            throw ApiException::validation('Invalid assessment category.');
        }
        if ($maxMarks <= 0) {
            throw ApiException::validation('Maximum marks must be greater than zero.');
        }

        if ($facultyUserId !== null) {
            $own = $pdo->prepare('SELECT id FROM faculty_assignments WHERE faculty_id = :fid AND subject_id = :sid LIMIT 1');
            $own->execute([':fid' => $facultyId, ':sid' => $subjectId]);
            if (!$own->fetch()) {
                throw ApiException::forbidden('Unauthorized: cannot create assessment for an unassigned class.');
            }
        }

        $subStmt = $pdo->prepare('SELECT semester FROM subjects WHERE id = :id LIMIT 1');
        $subStmt->execute([':id' => $subjectId]);
        $semester = $subStmt->fetchColumn();
        if ($semester === false) {
            throw ApiException::notFound('Subject not found.');
        }

        $id = IdGenerator::generate('ASM');
        $pdo->prepare(
            "INSERT INTO assessments (id, subject_id, faculty_id, semester, title, category, max_marks, status, published_at)
             VALUES (:id, :sid, :fid, :sem, :title, :cat, :max, 'Draft', NULL)"
        )->execute([
            ':id' => $id,
            ':sid' => $subjectId,
            ':fid' => $facultyId,
            ':sem' => (int) $semester,
            ':title' => $title,
            ':cat' => $category,
            ':max' => $maxMarks,
        ]);

        return [
            'id' => $id,
            'subjectId' => $subjectId,
            'facultyId' => $facultyId,
            'semester' => (int) $semester,
            'title' => $title,
            'category' => $category,
            'maxMarks' => $maxMarks,
            'status' => 'Draft',
            'publishedAt' => null,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getAssessmentMarksEntry(string $facultyUserId, string $assessmentId): array
    {
        $pdo = Database::getConnection();
        $facultyId = $this->resolveFacultyId($pdo, $facultyUserId);
        $assessment = $this->findOwnedAssessmentOrFail($pdo, $assessmentId, $facultyId);

        $subStmt = $pdo->prepare('SELECT id, code, name, semester FROM subjects WHERE id = :id LIMIT 1');
        $subStmt->execute([':id' => $assessment['subjectId']]);
        $subject = $subStmt->fetch();

        $stuStmt = $pdo->prepare(
            'SELECT s.id AS studentId, s.roll_number AS rollNumber, s.name,
                    m.obtained_marks AS obtainedMarks, m.published
             FROM enrollments e
             INNER JOIN students s ON s.id = e.student_id
             LEFT JOIN marks m ON m.assessment_id = :aid AND m.student_id = s.id
             WHERE e.subject_id = :sid
             ORDER BY s.roll_number ASC'
        );
        $stuStmt->execute([':aid' => $assessmentId, ':sid' => $assessment['subjectId']]);
        $rows = array_map(static function (array $r) use ($assessment): array {
            $r['maxMarks'] = $assessment['maxMarks'];
            $r['obtainedMarks'] = $r['obtainedMarks'] !== null ? (float) $r['obtainedMarks'] : null;
            $r['published'] = (bool) ($r['published'] ?? false);
            return $r;
        }, $stuStmt->fetchAll());

        return [
            'assessment' => $assessment,
            'subject' => $subject,
            'rows' => $rows,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array{savedCount: int}
     */
    public function saveMarksDraft(string $facultyUserId, string $assessmentId, array $payload, array $actor): array
    {
        $entries = $payload['entries'] ?? null;
        if (!is_array($entries) || empty($entries)) {
            throw ApiException::badRequest('Non-empty entries array is required.', 'MISSING_FIELDS');
        }

        $pdo = Database::getConnection();
        $facultyId = $this->resolveFacultyId($pdo, $facultyUserId);
        $assessment = $this->findOwnedAssessmentOrFail($pdo, $assessmentId, $facultyId);
        $max = (float) $assessment['maxMarks'];

        $enrStmt = $pdo->prepare('SELECT student_id FROM enrollments WHERE subject_id = :sid');
        $enrStmt->execute([':sid' => $assessment['subjectId']]);
        $enrolledSet = array_flip($enrStmt->fetchAll(PDO::FETCH_COLUMN));

        $pdo->beginTransaction();
        try {
            $upsert = $pdo->prepare(
                'INSERT INTO marks (id, assessment_id, student_id, subject_id, semester, assessment_name, max_marks, obtained_marks, published)
                 VALUES (:id, :aid, :stu, :sid, :sem, :aname, :max, :obt, :pub)
                 ON DUPLICATE KEY UPDATE obtained_marks = VALUES(obtained_marks), max_marks = VALUES(max_marks), published = VALUES(published)'
            );

            $isPub = $assessment['status'] === 'Published' ? 1 : 0;
            foreach ($entries as $entry) {
                $stuId = trim((string) ($entry['studentId'] ?? ''));
                if ($stuId === '' || !isset($enrolledSet[$stuId])) {
                    throw ApiException::validation(sprintf('Student %s is not enrolled in this subject.', $stuId), [], 'INVALID_RELATIONSHIP');
                }

                $raw = $entry['obtainedMarks'] ?? null;
                $score = null;
                if ($raw !== null && $raw !== '') {
                    if (!is_numeric($raw)) {
                        throw ApiException::validation("Invalid marks for {$stuId}: must be numeric.");
                    }
                    $score = (float) $raw;
                    if ($score < 0 || $score > $max) {
                        throw ApiException::validation(sprintf('Invalid marks for %s: must be between 0 and %s.', $stuId, (string) $max));
                    }
                }

                $upsert->execute([
                    ':id' => IdGenerator::generate('MRK'),
                    ':aid' => $assessmentId,
                    ':stu' => $stuId,
                    ':sid' => $assessment['subjectId'],
                    ':sem' => $assessment['semester'],
                    ':aname' => $assessment['title'],
                    ':max' => $max,
                    ':obt' => $score,
                    ':pub' => $isPub,
                ]);
            }

            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'MARKS_DRAFT_SAVED', $assessmentId, "Saved draft marks for {$assessment['title']}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return ['savedCount' => count($entries)];
    }

    /**
     * @return array<string, mixed>
     */
    public function publishResults(string $facultyUserId, string $assessmentId, array $actor): array
    {
        $pdo = Database::getConnection();
        $allowed = (bool) $pdo->query('SELECT allow_faculty_publish_results FROM system_config WHERE id = 1')->fetchColumn();
        if (!$allowed) {
            throw ApiException::forbidden('Result publication authority is currently disabled in institution settings.');
        }

        $facultyId = $this->resolveFacultyId($pdo, $facultyUserId);
        $assessment = $this->findOwnedAssessmentOrFail($pdo, $assessmentId, $facultyId);

        $missingStmt = $pdo->prepare(
            'SELECT COUNT(*)
             FROM enrollments e
             LEFT JOIN marks m ON m.assessment_id = :aid AND m.student_id = e.student_id
             WHERE e.subject_id = :sid AND (m.id IS NULL OR m.obtained_marks IS NULL)'
        );
        $missingStmt->execute([':aid' => $assessmentId, ':sid' => $assessment['subjectId']]);
        $missingCount = (int) $missingStmt->fetchColumn();

        if ($missingCount > 0) {
            throw ApiException::validation(sprintf('Cannot publish: %d enrolled student(s) still have missing marks.', $missingCount));
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare("UPDATE assessments SET status = 'Published', published_at = UTC_TIMESTAMP() WHERE id = :id")
                ->execute([':id' => $assessmentId]);
            $pdo->prepare('UPDATE marks SET published = 1 WHERE assessment_id = :id')
                ->execute([':id' => $assessmentId]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'MARKS_PUBLISHED', $assessmentId, "Published {$assessment['title']} results");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findOwnedAssessmentOrFail($pdo, $assessmentId, $facultyId);
    }

    private function resolveFacultyId(PDO $pdo, string $userId): string
    {
        $stmt = $pdo->prepare('SELECT id FROM faculty WHERE user_id = :uid LIMIT 1');
        $stmt->execute([':uid' => $userId]);
        $id = $stmt->fetchColumn();
        if ($id === false) {
            throw ApiException::notFound('Faculty profile not found.');
        }
        return (string) $id;
    }

    /**
     * @return array<string, mixed>
     */
    private function findOwnedAssessmentOrFail(PDO $pdo, string $assessmentId, string $facultyId): array
    {
        $stmt = $pdo->prepare(
            'SELECT id, subject_id AS subjectId, faculty_id AS facultyId, semester, title, category, max_marks AS maxMarks, status, published_at AS publishedAt
             FROM assessments WHERE id = :id LIMIT 1'
        );
        $stmt->execute([':id' => $assessmentId]);
        $asm = $stmt->fetch();
        if (!$asm) {
            throw ApiException::notFound('Assessment not found.');
        }
        if ($asm['facultyId'] !== $facultyId) {
            throw ApiException::forbidden('Unauthorized: assessment belongs to another faculty member.');
        }
        $asm['semester'] = (int) $asm['semester'];
        $asm['maxMarks'] = (float) $asm['maxMarks'];
        return $asm;
    }
}

