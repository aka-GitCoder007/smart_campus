<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;

/**
 * Campus Resources & Academic Calendar Events Service
 */
final class CampusService
{
    /**
     * @return array<string, mixed>
     */
    public function getPublishedResources(): array
    {
        $pdo = Database::getConnection();
        $resStmt = $pdo->query("SELECT * FROM campus_resources WHERE publish_status = 'Published' ORDER BY id ASC");
        $resources = $resStmt->fetchAll();

        $contacts = [];
        $facilities = [];
        $services = [];
        $library = null;

        foreach ($resources as $r) {
            if ($r['kind'] === 'contact') {
                $contacts[] = ['id' => $r['id'], 'title' => $r['title'], 'email' => $r['email'], 'phone' => $r['phone'], 'hours' => $r['hours'], 'location' => $r['location'], 'status' => $r['publish_status']];
            } elseif ($r['kind'] === 'library') {
                $library = ['name' => $r['title'], 'hours' => $r['hours'], 'capacity' => $r['location'], 'portalNote' => $r['description'], 'status' => $r['publish_status']];
            } elseif ($r['kind'] === 'facility') {
                $facilities[] = ['id' => $r['id'], 'name' => $r['title'], 'location' => $r['location'], 'description' => $r['description'], 'status' => $r['availability_status'] ?? 'Open', 'publishStatus' => $r['publish_status']];
            } elseif ($r['kind'] === 'service') {
                $services[] = ['id' => $r['id'], 'title' => $r['title'], 'location' => $r['location'], 'hours' => $r['hours'], 'description' => $r['description'], 'status' => $r['publish_status']];
            }
        }

        $depts = $pdo->query("SELECT id, code, name, head_name AS headName, email, phone, building, status FROM departments WHERE status <> 'Archived' ORDER BY name ASC")->fetchAll();

        return [
            'importantContacts' => $contacts,
            'academicCalendar' => $this->getPublishedEvents(),
            'libraryInfo' => $library,
            'facilities' => $facilities,
            'studentServices' => $services,
            'departments' => $depts,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getPublishedEvents(): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->query(
            "SELECT id, title, category, start_date AS date, end_date AS endDate, description, target_audience AS targetAudience, status
             FROM campus_events WHERE status = 'Published' ORDER BY start_date ASC"
        );
        return $stmt->fetchAll();
    }

    /**
     * @return array<string, mixed>
     */
    public function getAllAdmin(): array
    {
        $pdo = Database::getConnection();
        $resources = $pdo->query('SELECT * FROM campus_resources ORDER BY kind ASC, id ASC')->fetchAll();
        $events = $pdo->query('SELECT id, title, category, start_date AS date, end_date AS endDate, description, target_audience AS targetAudience, status FROM campus_events ORDER BY start_date ASC')->fetchAll();
        $depts = $pdo->query('SELECT id, code, name, head_name AS headName, email, phone, building, status FROM departments ORDER BY name ASC')->fetchAll();

        return [
            'resources' => $resources,
            'academicCalendar' => $events,
            'departments' => $depts,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function saveResource(string $kind, ?string $id, array $payload, array $actor): array
    {
        if (!in_array($kind, ['contact', 'library', 'facility', 'service'], true)) {
            throw ApiException::validation('Unknown resource kind.');
        }
        $title = trim((string) ($payload['title'] ?? $payload['name'] ?? ''));
        if ($title === '' && !array_key_exists('status', $payload)) {
            throw ApiException::validation('Resource title is required.');
        }

        $pdo = Database::getConnection();
        if ($id !== null) {
            $exStmt = $pdo->prepare('SELECT * FROM campus_resources WHERE id = :id AND kind = :kind LIMIT 1');
            $exStmt->execute([':id' => $id, ':kind' => $kind]);
            $existing = $exStmt->fetch();
            if (!$existing) {
                throw ApiException::notFound('Campus resource not found.');
            }
            $pdo->prepare(
                'UPDATE campus_resources SET title = :t, email = :e, phone = :p, hours = :h, location = :loc, description = :d, availability_status = :av, publish_status = :pub WHERE id = :id'
            )->execute([
                ':t' => $title !== '' ? $title : $existing['title'],
                ':e' => array_key_exists('email', $payload) ? (trim((string) $payload['email']) ?: null) : $existing['email'],
                ':p' => array_key_exists('phone', $payload) ? (trim((string) $payload['phone']) ?: null) : $existing['phone'],
                ':h' => array_key_exists('hours', $payload) ? (trim((string) $payload['hours']) ?: null) : $existing['hours'],
                ':loc' => array_key_exists('location', $payload) ? (trim((string) $payload['location']) ?: null) : $existing['location'],
                ':d' => array_key_exists('description', $payload) ? (trim((string) $payload['description']) ?: null) : $existing['description'],
                ':av' => array_key_exists('facilityAvailability', $payload) ? (string) $payload['facilityAvailability'] : $existing['availability_status'],
                ':pub' => array_key_exists('status', $payload) ? (string) $payload['status'] : $existing['publish_status'],
                ':id' => $id,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'RESOURCE_UPDATED', $id, "Updated campus {$kind}");
            return $pdo->query("SELECT * FROM campus_resources WHERE id = " . $pdo->quote($id))->fetch();
        }

        $prefix = ['contact' => 'CNT', 'library' => 'LIB', 'facility' => 'FACIL', 'service' => 'SVC'][$kind];
        $newId = IdGenerator::generate($prefix);
        $pdo->prepare(
            'INSERT INTO campus_resources (id, kind, title, email, phone, hours, location, description, availability_status, publish_status)
             VALUES (:id, :kind, :t, :e, :p, :h, :loc, :d, :av, :pub)'
        )->execute([
            ':id' => $newId,
            ':kind' => $kind,
            ':t' => $title,
            ':e' => trim((string) ($payload['email'] ?? '')) ?: null,
            ':p' => trim((string) ($payload['phone'] ?? '')) ?: null,
            ':h' => trim((string) ($payload['hours'] ?? '')) ?: null,
            ':loc' => trim((string) ($payload['location'] ?? '')) ?: null,
            ':d' => trim((string) ($payload['description'] ?? '')) ?: null,
            ':av' => $kind === 'facility' ? (string) ($payload['facilityAvailability'] ?? 'Open') : null,
            ':pub' => (string) ($payload['status'] ?? 'Published'),
        ]);
        AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'RESOURCE_UPDATED', $newId, "Added campus {$kind}: {$title}");
        return $pdo->query("SELECT * FROM campus_resources WHERE id = " . $pdo->quote($newId))->fetch();
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function saveEvent(?string $id, array $payload, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = null;
        if ($id !== null) {
            $ex = $pdo->prepare('SELECT * FROM campus_events WHERE id = :id LIMIT 1');
            $ex->execute([':id' => $id]);
            $existing = $ex->fetch();
            if (!$existing) {
                throw ApiException::notFound('Calendar event not found.');
            }
        }

        $title = trim((string) ($payload['title'] ?? $existing['title'] ?? ''));
        $date = trim((string) ($payload['date'] ?? $existing['start_date'] ?? ''));
        $endDate = trim((string) ($payload['endDate'] ?? $existing['end_date'] ?? $date));
        $category = trim((string) ($payload['category'] ?? $existing['category'] ?? 'Academic'));
        $description = trim((string) ($payload['description'] ?? $existing['description'] ?? ''));
        $targetAudience = trim((string) ($payload['targetAudience'] ?? $existing['target_audience'] ?? 'Everyone'));
        $status = (string) ($payload['status'] ?? $existing['status'] ?? 'Published');

        if ($title === '' || $date === '') {
            throw ApiException::validation('Event title and start date are required.');
        }
        if ($endDate < $date) {
            throw ApiException::validation('Event end date cannot be earlier than start date.');
        }

        if ($id !== null) {
            $pdo->prepare('UPDATE campus_events SET title = :t, category = :c, start_date = :sd, end_date = :ed, description = :d, target_audience = :ta, status = :st WHERE id = :id')
                ->execute([':t' => $title, ':c' => $category, ':sd' => $date, ':ed' => $endDate, ':d' => $description ?: null, ':ta' => $targetAudience, ':st' => $status, ':id' => $id]);
            $targetId = $id;
        } else {
            $targetId = IdGenerator::generate('CAL');
            $pdo->prepare('INSERT INTO campus_events (id, title, category, start_date, end_date, description, target_audience, status) VALUES (:id, :t, :c, :sd, :ed, :d, :ta, :st)')
                ->execute([':id' => $targetId, ':t' => $title, ':c' => $category, ':sd' => $date, ':ed' => $endDate, ':d' => $description ?: null, ':ta' => $targetAudience, ':st' => $status]);
        }

        AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'EVENT_SAVED', $targetId, "Saved calendar event: {$title}");
        return $pdo->query("SELECT id, title, category, start_date AS date, end_date AS endDate, description, target_audience AS targetAudience, status FROM campus_events WHERE id = " . $pdo->quote($targetId))->fetch();
    }
}

