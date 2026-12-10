<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\IdGenerator;

/**
 * Institutional Activity Audit Logger
 */
final class AuditLogService
{
    public static function log(
        PDO $pdo,
        string $actorId,
        string $actor,
        string $actorRole,
        string $actionType,
        string $targetEntity,
        string $action,
        string $summary = ''
    ): void {
        $stmt = $pdo->prepare(
            'INSERT INTO activity_logs (id, actor_id, actor, actor_role, action_type, target_entity, action, summary)
             VALUES (:id, :actor_id, :actor, :actor_role, :action_type, :target_entity, :action, :summary)'
        );
        $stmt->execute([
            ':id' => IdGenerator::generate('ACT'),
            ':actor_id' => $actorId,
            ':actor' => $actor,
            ':actor_role' => $actorRole,
            ':action_type' => $actionType,
            ':target_entity' => $targetEntity,
            ':action' => mb_substr($action, 0, 255),
            ':summary' => mb_substr($summary !== '' ? $summary : $action, 0, 255),
        ]);
    }
}

