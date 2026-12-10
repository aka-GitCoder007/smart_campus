<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Support Tickets & Threaded Replies Service
 */
final class TicketService
{
    private const VALID_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];
    private const VALID_PRIORITIES = ['Low', 'Normal', 'High'];

    /**
     * @param array<string, mixed> $user
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listTickets(array $user, array $filters = []): array
    {
        $pdo = Database::getConnection();
        $sql = "SELECT t.id, t.student_id AS studentId, t.user_id AS userId, t.category, t.subject,
                       t.description, t.status, t.priority, t.created_at AS createdAt, t.updated_at AS updatedAt,
                       s.name AS studentName, s.roll_number AS rollNumber, s.department_id AS departmentId,
                       d.code AS departmentCode, d.name AS departmentName
                FROM support_tickets t
                INNER JOIN students s ON s.id = t.student_id
                INNER JOIN departments d ON d.id = s.department_id
                WHERE 1=1";
        $params = [];

        if ($user['role'] === 'student') {
            $studentId = $this->resolveStudentId($pdo, $user['id']);
            $sql .= ' AND t.student_id = :stuId';
            $params[':stuId'] = $studentId;
        } elseif (!empty($filters['departmentId']) && $filters['departmentId'] !== 'ALL') {
            $sql .= ' AND s.department_id = :deptId';
            $params[':deptId'] = $filters['departmentId'];
        }

        if (!empty($filters['status']) && $filters['status'] !== 'All') {
            $sql .= ' AND t.status = :status';
            $params[':status'] = $filters['status'];
        }
        if (!empty($filters['category']) && $filters['category'] !== 'All') {
            $sql .= ' AND t.category = :cat';
            $params[':cat'] = $filters['category'];
        }
        if (!empty($filters['search'])) {
            $sql .= ' AND (LOWER(t.id) LIKE :q1 OR LOWER(t.subject) LIKE :q2 OR LOWER(s.name) LIKE :q3 OR LOWER(s.roll_number) LIKE :q4)';
            $q = '%' . strtolower(trim((string) $filters['search'])) . '%';
            $params[':q1'] = $q;
            $params[':q2'] = $q;
            $params[':q3'] = $q;
            $params[':q4'] = $q;
        }

        $sql .= ' ORDER BY t.updated_at DESC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    /**
     * @param array<string, mixed> $user
     * @return array<string, mixed>
     */
    public function getDetails(string $ticketId, array $user): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            'SELECT t.id, t.student_id AS studentId, t.user_id AS userId, t.category, t.subject,
                    t.description, t.status, t.priority, t.created_at AS createdAt, t.updated_at AS updatedAt,
                    s.name AS studentName, s.roll_number AS rollNumber, d.code AS departmentCode
             FROM support_tickets t
             INNER JOIN students s ON s.id = t.student_id
             INNER JOIN departments d ON d.id = s.department_id
             WHERE t.id = :id LIMIT 1'
        );
        $stmt->execute([':id' => $ticketId]);
        $ticket = $stmt->fetch();
        if (!$ticket) {
            throw ApiException::notFound('Support ticket not found.');
        }

        if ($user['role'] === 'student') {
            $studentId = $this->resolveStudentId($pdo, $user['id']);
            if ($ticket['studentId'] !== $studentId) {
                throw ApiException::forbidden('Unauthorized access to unrelated student ticket.');
            }
        }

        $repStmt = $pdo->prepare(
            'SELECT id, ticket_id AS ticketId, author_id AS authorId, author_name AS authorName, author_role AS authorRole, message, created_at AS createdAt
             FROM support_replies WHERE ticket_id = :tid ORDER BY created_at ASC'
        );
        $repStmt->execute([':tid' => $ticketId]);

        $histStmt = $pdo->prepare(
            'SELECT status, changed_by AS changedBy, role, created_at AS timestamp
             FROM support_ticket_status_history WHERE ticket_id = :tid ORDER BY id ASC'
        );
        $histStmt->execute([':tid' => $ticketId]);

        $ticket['replies'] = $repStmt->fetchAll();
        $ticket['statusHistory'] = $histStmt->fetchAll();
        return $ticket;
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $user
     * @return array<string, mixed>
     */
    public function create(array $payload, array $user): array
    {
        $category = trim((string) ($payload['category'] ?? 'General'));
        $subject = trim((string) ($payload['subject'] ?? ''));
        $description = trim((string) ($payload['description'] ?? ''));
        $priority = (string) ($payload['priority'] ?? 'Normal');

        if (strlen($subject) < 5 || strlen($subject) > 150) {
            throw ApiException::validation('Subject must be between 5 and 150 characters.', ['subject' => '5–150 characters required.']);
        }
        if (strlen($description) < 10) {
            throw ApiException::validation('Description must be at least 10 characters.', ['description' => 'Minimum 10 characters required.']);
        }
        if (!in_array($priority, self::VALID_PRIORITIES, true)) {
            throw ApiException::validation('Invalid priority.');
        }

        $pdo = Database::getConnection();
        $studentId = $this->resolveStudentId($pdo, $user['id']);

        // Prevent rapid duplicate ticket submission within 5s
        $dup = $pdo->prepare(
            'SELECT id FROM support_tickets WHERE student_id = :sid AND LOWER(subject) = LOWER(:sub) AND created_at >= DATE_SUB(NOW(), INTERVAL 5 SECOND) LIMIT 1'
        );
        $dup->execute([':sid' => $studentId, ':sub' => $subject]);
        if ($dup->fetch()) {
            throw ApiException::conflict('Duplicate submission suppressed.', 'DUPLICATE_SUBMISSION');
        }

        $id = IdGenerator::generate('TKT');
        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                "INSERT INTO support_tickets (id, student_id, user_id, category, subject, description, status, priority)
                 VALUES (:id, :sid, :uid, :cat, :sub, :desc, 'Open', :prio)"
            )->execute([
                ':id' => $id,
                ':sid' => $studentId,
                ':uid' => $user['id'],
                ':cat' => $category,
                ':sub' => $subject,
                ':desc' => $description,
                ':prio' => $priority,
            ]);

            $pdo->prepare(
                "INSERT INTO support_ticket_status_history (ticket_id, status, changed_by, role)
                 VALUES (:tid, 'Open', :by, 'student')"
            )->execute([':tid' => $id, ':by' => $user['name']]);

            AuditLogService::log($pdo, $user['id'], $user['name'], 'student', 'TICKET_CREATED', $id, "Submitted support ticket {$id}: {$subject}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getDetails($id, $user);
    }

    /**
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $user
     * @return array<string, mixed>
     */
    public function addReply(string $ticketId, array $payload, array $user): array
    {
        $message = trim((string) ($payload['message'] ?? ''));
        if ($message === '') {
            throw ApiException::validation('Reply message cannot be empty.', ['message' => 'Message is required.']);
        }

        $pdo = Database::getConnection();
        $ticket = $this->getDetails($ticketId, $user);

        // 5-second duplicate reply check
        $dup = $pdo->prepare(
            'SELECT id FROM support_replies WHERE ticket_id = :tid AND author_role = :role AND TRIM(message) = :msg AND created_at >= DATE_SUB(NOW(), INTERVAL 5 SECOND) LIMIT 1'
        );
        $dup->execute([':tid' => $ticketId, ':role' => $user['role'], ':msg' => $message]);
        if ($dup->fetch()) {
            throw ApiException::conflict('Duplicate reply detected. Your message was already posted.', 'DUPLICATE_SUBMISSION');
        }

        $replyId = IdGenerator::generate('RPL');
        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'INSERT INTO support_replies (id, ticket_id, author_id, author_name, author_role, message)
                 VALUES (:id, :tid, :uid, :uname, :role, :msg)'
            )->execute([
                ':id' => $replyId,
                ':tid' => $ticket['id'],
                ':uid' => $user['id'],
                ':uname' => $user['name'],
                ':role' => $user['role'],
                ':msg' => $message,
            ]);
            $pdo->prepare('UPDATE support_tickets SET updated_at = CURRENT_TIMESTAMP WHERE id = :id')->execute([':id' => $ticketId]);
            AuditLogService::log($pdo, $user['id'], $user['name'], $user['role'], 'TICKET_REPLIED', $ticketId, "Replied to support ticket {$ticketId}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'id' => $replyId,
            'ticketId' => $ticketId,
            'authorId' => $user['id'],
            'authorName' => $user['name'],
            'authorRole' => $user['role'],
            'message' => $message,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function updateStatus(string $ticketId, string $nextStatus, array $actor): array
    {
        if (!in_array($nextStatus, self::VALID_STATUSES, true)) {
            throw ApiException::validation('Invalid ticket status.');
        }

        $pdo = Database::getConnection();
        $ticket = $this->getDetails($ticketId, $actor);

        $wasFinal = in_array($ticket['status'], ['Resolved', 'Closed'], true);
        $reopening = in_array($nextStatus, ['Open', 'In Progress'], true);
        if ($wasFinal && $reopening) {
            $allowReopen = (bool) $pdo->query('SELECT allow_ticket_reopen FROM system_config WHERE id = 1')->fetchColumn();
            if (!$allowReopen) {
                throw ApiException::forbidden('Ticket reopening is disabled by current support policy.');
            }
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE support_tickets SET status = :st WHERE id = :id')->execute([':st' => $nextStatus, ':id' => $ticketId]);
            $pdo->prepare('INSERT INTO support_ticket_status_history (ticket_id, status, changed_by, role) VALUES (:tid, :st, :by, :role)')
                ->execute([':tid' => $ticketId, ':st' => $nextStatus, ':by' => $actor['name'], ':role' => $actor['role']]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'TICKET_STATUS_UPDATED', $ticketId, "Updated ticket {$ticketId} status ({$ticket['status']} -> {$nextStatus})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $this->getDetails($ticketId, $actor);
    }

    private function resolveStudentId(PDO $pdo, string $userId): string
    {
        $stmt = $pdo->prepare('SELECT id FROM students WHERE user_id = :uid LIMIT 1');
        $stmt->execute([':uid' => $userId]);
        $id = $stmt->fetchColumn();
        if ($id === false) {
            throw ApiException::notFound('Student profile not found.');
        }
        return (string) $id;
    }
}

