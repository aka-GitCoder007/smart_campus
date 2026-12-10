<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Announcements & Read-Tracking Service
 */
final class AnnouncementService
{
    private const VALID_PRIORITIES = ['Normal', 'Important', 'Urgent'];
    private const VALID_AUDIENCES = ['Everyone', 'Students', 'Faculty', 'Department', 'Course', 'Class'];

    /**
     * @param array<string, mixed> $user
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listForUser(array $user, array $filters = []): array
    {
        $pdo = Database::getConnection();
        $role = $user['role'];

        $sql = 'SELECT a.id, a.title, a.content, a.category, a.priority, a.audience,
                       a.target_department_id AS targetDepartmentId, a.target_course_id AS targetCourseId,
                       a.status, a.is_pinned AS isPinned, a.published_at AS publishedAt,
                       a.author_id AS authorId, a.author_name AS authorName,
                       EXISTS(SELECT 1 FROM announcement_reads ar WHERE ar.announcement_id = a.id AND ar.user_id = :me_read) AS isRead
                FROM announcements a
                WHERE 1=1';
        $params = [':me_read' => $user['id']];

        if ($role === 'student') {
            $stuStmt = $pdo->prepare('SELECT id, department_id, course_id FROM students WHERE user_id = :uid LIMIT 1');
            $stuStmt->execute([':uid' => $user['id']]);
            $stu = $stuStmt->fetch();
            $stuId = $stu['id'] ?? '';
            $deptId = $stu['department_id'] ?? '';
            $courseId = $stu['course_id'] ?? '';

            $sql .= " AND a.status = 'Published'
                      AND (
                        a.audience IN ('Everyone', 'Students')
                        OR (a.audience = 'Department' AND a.target_department_id = :stuDept)
                        OR (a.audience = 'Course' AND a.target_course_id = :stuCourse)
                        OR (a.audience = 'Class' AND EXISTS(
                            SELECT 1 FROM announcement_target_subjects ats
                            INNER JOIN enrollments e ON e.subject_id = ats.subject_id
                            WHERE ats.announcement_id = a.id AND e.student_id = :stuId
                        ))
                      )";
            $params[':stuDept'] = $deptId;
            $params[':stuCourse'] = $courseId;
            $params[':stuId'] = $stuId;
        } elseif ($role === 'faculty') {
            $facStmt = $pdo->prepare('SELECT department_id FROM faculty WHERE user_id = :uid LIMIT 1');
            $facStmt->execute([':uid' => $user['id']]);
            $facDept = (string) ($facStmt->fetchColumn() ?: '');

            $sql .= " AND (
                        (a.author_id = :facAuthor)
                        OR (a.status = 'Published' AND (
                            a.audience IN ('Everyone', 'Faculty')
                            OR (a.audience = 'Department' AND a.target_department_id = :facDept)
                        ))
                      )";
            $params[':facAuthor'] = $user['id'];
            $params[':facDept'] = $facDept;
        } else {
            // Admin sees all unless filtered by status
            if (!empty($filters['status']) && $filters['status'] !== 'All') {
                $sql .= ' AND a.status = :status';
                $params[':status'] = $filters['status'];
            }
        }

        if (!empty($filters['category']) && $filters['category'] !== 'All') {
            $sql .= ' AND a.category = :cat';
            $params[':cat'] = $filters['category'];
        }
        if (!empty($filters['search'])) {
            $sql .= ' AND (LOWER(a.title) LIKE :q1 OR LOWER(a.content) LIKE :q2)';
            $q = '%' . strtolower(trim((string) $filters['search'])) . '%';
            $params[':q1'] = $q;
            $params[':q2'] = $q;
        }

        $sql .= ' ORDER BY a.is_pinned DESC, a.published_at DESC, a.created_at DESC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        if (empty($rows)) {
            return [];
        }

        $ids = array_column($rows, 'id');
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $subMap = [];
        $subStmt = $pdo->prepare("SELECT announcement_id, subject_id FROM announcement_target_subjects WHERE announcement_id IN ({$placeholders})");
        $subStmt->execute($ids);
        foreach ($subStmt->fetchAll() as $sr) {
            $subMap[$sr['announcement_id']][] = $sr['subject_id'];
        }

        $readMap = [];
        $readStmt = $pdo->prepare("SELECT announcement_id, user_id FROM announcement_reads WHERE announcement_id IN ({$placeholders})");
        $readStmt->execute($ids);
        foreach ($readStmt->fetchAll() as $rr) {
            $readMap[$rr['announcement_id']][] = $rr['user_id'];
        }

        return array_map(static function (array $r) use ($subMap, $readMap): array {
            $r['isPinned'] = (bool) $r['isPinned'];
            $r['isRead'] = (bool) $r['isRead'];
            $r['targetSubjectIds'] = $subMap[$r['id']] ?? [];
            $r['readByUserIds'] = $readMap[$r['id']] ?? [];
            return $r;
        }, $rows);
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $actor
     * @return array<string, mixed>
     */
    public function create(array $payload, array $actor): array
    {
        $title = trim((string) ($payload['title'] ?? ''));
        $content = trim((string) ($payload['content'] ?? ''));
        $category = trim((string) ($payload['category'] ?? 'General'));
        $priority = (string) ($payload['priority'] ?? 'Normal');
        $audience = (string) ($payload['audience'] ?? 'Everyone');
        $status = (string) ($payload['status'] ?? 'Published');
        $isPinned = (bool) ($payload['isPinned'] ?? false);
        $targetDeptId = !empty($payload['targetDepartmentId']) ? (string) $payload['targetDepartmentId'] : null;
        $targetCourseId = !empty($payload['targetCourseId']) ? (string) $payload['targetCourseId'] : null;
        $targetSubjectIds = is_array($payload['targetSubjectIds'] ?? null) ? array_values(array_unique($payload['targetSubjectIds'])) : [];

        if ($title === '' || $content === '') {
            throw ApiException::validation('Title and content are required.');
        }
        if (!in_array($priority, self::VALID_PRIORITIES, true)) {
            throw ApiException::validation('Invalid priority.');
        }
        if (!in_array($audience, self::VALID_AUDIENCES, true)) {
            throw ApiException::validation('Invalid audience.');
        }
        if (!in_array($status, ['Draft', 'Published'], true)) {
            throw ApiException::validation('Initial status must be Draft or Published.');
        }

        $pdo = Database::getConnection();
        if ($actor['role'] === 'faculty') {
            $cfg = $pdo->query('SELECT allow_faculty_announcement_publish, allow_faculty_campus_wide_announcements FROM system_config WHERE id = 1')->fetch();
            if ($status === 'Published' && empty($cfg['allow_faculty_announcement_publish'])) {
                throw ApiException::forbidden('Announcement publishing is disabled for faculty.');
            }
            if ($audience === 'Everyone' && empty($cfg['allow_faculty_campus_wide_announcements'])) {
                throw ApiException::forbidden('Campus-wide announcements are disabled for faculty.');
            }
            if (in_array($audience, ['Department', 'Course', 'Students'], true)) {
                throw ApiException::forbidden('Faculty may only publish announcements to Faculty or assigned Class subjects.');
            }
            if ($audience === 'Class') {
                $this->assertFacultyOwnsSubjects($pdo, $actor['id'], $targetSubjectIds);
            }
            $isPinned = false;
        }

        if ($audience === 'Department' && $targetDeptId === null) {
            throw ApiException::validation('Select a target department.');
        }
        if ($audience === 'Course' && $targetCourseId === null) {
            throw ApiException::validation('Select a target course.');
        }
        if ($audience === 'Class' && empty($targetSubjectIds)) {
            throw ApiException::validation('Select at least one target class.');
        }

        $id = IdGenerator::generate('ANN');
        $publishedAt = $status === 'Published' ? gmdate('Y-m-d H:i:s') : null;

        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'INSERT INTO announcements (id, title, content, category, priority, audience, target_department_id, target_course_id, status, is_pinned, published_at, author_id, author_name)
                 VALUES (:id, :title, :content, :cat, :prio, :aud, :dept, :course, :status, :pin, :pubAt, :uid, :uname)'
            )->execute([
                ':id' => $id,
                ':title' => $title,
                ':content' => $content,
                ':cat' => $category,
                ':prio' => $priority,
                ':aud' => $audience,
                ':dept' => $targetDeptId,
                ':course' => $targetCourseId,
                ':status' => $status,
                ':pin' => $isPinned ? 1 : 0,
                ':pubAt' => $publishedAt,
                ':uid' => $actor['id'],
                ':uname' => $actor['name'],
            ]);

            if (!empty($targetSubjectIds)) {
                $insSub = $pdo->prepare('INSERT INTO announcement_target_subjects (announcement_id, subject_id) VALUES (:aid, :sid)');
                foreach ($targetSubjectIds as $sid) {
                    $insSub->execute([':aid' => $id, ':sid' => $sid]);
                }
            }

            if ($status === 'Published') {
                AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ANNOUNCEMENT_PUBLISHED', $id, "Published announcement: {$title}", "Target: {$audience}");
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findByIdOrFail($pdo, $id);
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $actor
     * @return array<string, mixed>
     */
    public function update(string $id, array $payload, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->findByIdOrFail($pdo, $id);

        if ($actor['role'] === 'faculty') {
            if ($existing['authorId'] !== $actor['id']) {
                throw ApiException::forbidden('Unauthorized: you may only edit your own announcements.');
            }
            if ($existing['status'] !== 'Draft') {
                throw ApiException::forbidden('Only Draft announcements can be edited by faculty.');
            }
        }

        $title = array_key_exists('title', $payload) ? trim((string) $payload['title']) : $existing['title'];
        $content = array_key_exists('content', $payload) ? trim((string) $payload['content']) : $existing['content'];
        $category = array_key_exists('category', $payload) ? trim((string) $payload['category']) : $existing['category'];
        $priority = array_key_exists('priority', $payload) ? (string) $payload['priority'] : $existing['priority'];
        $isPinned = ($actor['role'] === 'admin' && array_key_exists('isPinned', $payload)) ? (bool) $payload['isPinned'] : (bool) $existing['isPinned'];

        if ($title === '' || $content === '') {
            throw ApiException::validation('Title and content cannot be empty.');
        }

        $pdo->prepare('UPDATE announcements SET title = :t, content = :c, category = :cat, priority = :p, is_pinned = :pin WHERE id = :id')
            ->execute([':t' => $title, ':c' => $content, ':cat' => $category, ':p' => $priority, ':pin' => $isPinned ? 1 : 0, ':id' => $id]);

        return $this->findByIdOrFail($pdo, $id);
    }

    /**
     * @return array<string, mixed>
     */
    public function publish(string $id, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->findByIdOrFail($pdo, $id);

        if ($actor['role'] === 'faculty') {
            $allowed = (bool) $pdo->query('SELECT allow_faculty_announcement_publish FROM system_config WHERE id = 1')->fetchColumn();
            if (!$allowed) {
                throw ApiException::forbidden('Announcement publishing is disabled in institution configuration.');
            }
            if ($existing['authorId'] !== $actor['id']) {
                throw ApiException::forbidden('Unauthorized: cannot publish another user\'s draft.');
            }
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare("UPDATE announcements SET status = 'Published', published_at = COALESCE(published_at, UTC_TIMESTAMP()) WHERE id = :id")
                ->execute([':id' => $id]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ANNOUNCEMENT_PUBLISHED', $id, "Published announcement: {$existing['title']}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->findByIdOrFail($pdo, $id);
    }

    /**
     * @return array<string, mixed>
     */
    public function archive(string $id, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->findByIdOrFail($pdo, $id);
        $pdo->prepare("UPDATE announcements SET status = 'Archived', is_pinned = 0 WHERE id = :id")->execute([':id' => $id]);
        AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ANNOUNCEMENT_ARCHIVED', $id, "Archived announcement: {$existing['title']}");
        return $this->findByIdOrFail($pdo, $id);
    }

    /**
     * @return array{deletedId: string}
     */
    public function deleteFacultyDraft(string $id, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = $this->findByIdOrFail($pdo, $id);
        if ($existing['authorId'] !== $actor['id'] || $existing['status'] !== 'Draft') {
            throw ApiException::forbidden('Only your own Draft announcements may be deleted.');
        }
        $pdo->prepare('DELETE FROM announcements WHERE id = :id')->execute([':id' => $id]);
        return ['deletedId' => $id];
    }

    /**
     * @return array{id: string, read: bool}
     */
    public function markAsRead(string $id, string $userId): array
    {
        $pdo = Database::getConnection();
        $this->findByIdOrFail($pdo, $id);
        $pdo->prepare('INSERT IGNORE INTO announcement_reads (announcement_id, user_id) VALUES (:aid, :uid)')
            ->execute([':aid' => $id, ':uid' => $userId]);
        return ['id' => $id, 'read' => true];
    }

    /**
     * @return array<string, mixed>
     */
    private function findByIdOrFail(PDO $pdo, string $id): array
    {
        $stmt = $pdo->prepare(
            'SELECT id, title, content, category, priority, audience,
                    target_department_id AS targetDepartmentId, target_course_id AS targetCourseId,
                    status, is_pinned AS isPinned, published_at AS publishedAt,
                    author_id AS authorId, author_name AS authorName
             FROM announcements WHERE id = :id LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        if (!$row) {
            throw ApiException::notFound('Announcement not found.');
        }
        $row['isPinned'] = (bool) $row['isPinned'];

        $subStmt = $pdo->prepare('SELECT subject_id FROM announcement_target_subjects WHERE announcement_id = :id');
        $subStmt->execute([':id' => $id]);
        $row['targetSubjectIds'] = $subStmt->fetchAll(PDO::FETCH_COLUMN);
        return $row;
    }

    /**
     * @param array<int, string> $subjectIds
     */
    private function assertFacultyOwnsSubjects(PDO $pdo, string $userId, array $subjectIds): void
    {
        $facStmt = $pdo->prepare('SELECT id FROM faculty WHERE user_id = :uid LIMIT 1');
        $facStmt->execute([':uid' => $userId]);
        $facultyId = $facStmt->fetchColumn();
        if ($facultyId === false) {
            throw ApiException::forbidden('Faculty profile not found.');
        }

        $faStmt = $pdo->prepare('SELECT subject_id FROM faculty_assignments WHERE faculty_id = :fid');
        $faStmt->execute([':fid' => $facultyId]);
        $owned = array_flip($faStmt->fetchAll(PDO::FETCH_COLUMN));

        foreach ($subjectIds as $sid) {
            if (!isset($owned[$sid])) {
                throw ApiException::forbidden('Unauthorized: faculty may only target their own assigned classes.');
            }
        }
    }
}

