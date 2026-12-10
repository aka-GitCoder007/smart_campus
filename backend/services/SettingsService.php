<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;

/**
 * System Configuration, User Preferences & Account Status Guard Service
 */
final class SettingsService
{
    private const PREF_DEFAULTS = [
        'emailNotifs' => true,
        'announcementAlerts' => true,
        'attendanceReminders' => true,
        'ticketUpdates' => true,
        'eventNotifs' => true,
        'largeText' => false,
        'reducedMotion' => false,
    ];

    /**
     * @return array<string, mixed>
     */
    public function getSystemConfig(): array
    {
        $pdo = Database::getConnection();
        $row = $pdo->query('SELECT * FROM system_config WHERE id = 1 LIMIT 1')->fetch();
        if (!$row) {
            throw ApiException::serverError('System configuration row is missing.');
        }

        return [
            'institutionName' => $row['institution_name'],
            'institutionCode' => $row['institution_code'],
            'institutionEmail' => $row['institution_email'],
            'institutionPhone' => $row['institution_phone'],
            'institutionAddress' => $row['institution_address'],
            'academicTerm' => $row['academic_term'],
            'lowAttendanceThreshold' => (int) $row['low_attendance_threshold'],
            'allowStudentSelfRegistration' => (bool) $row['allow_student_self_registration'],
            'requireStudentApproval' => (bool) $row['require_student_approval'],
            'allowFacultyAnnouncementPublish' => (bool) $row['allow_faculty_announcement_publish'],
            'allowFacultyCampusWideAnnouncements' => (bool) $row['allow_faculty_campus_wide_announcements'],
            'allowFacultyAttendanceEdit' => (bool) $row['allow_faculty_attendance_edit'],
            'allowAdminAttendanceCorrection' => (bool) $row['allow_admin_attendance_correction'],
            'allowFacultyCreateAssessment' => (bool) $row['allow_faculty_create_assessment'],
            'allowFacultyPublishResults' => (bool) $row['allow_faculty_publish_results'],
            'allowTicketReopen' => (bool) $row['allow_ticket_reopen'],
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function updateSystemConfig(array $payload, array $actor): array
    {
        $current = $this->getSystemConfig();
        $merged = array_merge($current, $payload);

        $thresh = (int) $merged['lowAttendanceThreshold'];
        if ($thresh < 0 || $thresh > 100) {
            throw ApiException::validation('Attendance threshold must be between 0% and 100%.');
        }

        $pdo = Database::getConnection();
        $pdo->prepare(
            'UPDATE system_config SET
                institution_name = :iname, institution_code = :icode, institution_email = :iemail,
                institution_phone = :iphone, institution_address = :iaddr, academic_term = :term,
                low_attendance_threshold = :thresh,
                allow_student_self_registration = :asr, require_student_approval = :rsa,
                allow_faculty_announcement_publish = :afap, allow_faculty_campus_wide_announcements = :afcw,
                allow_faculty_attendance_edit = :afae, allow_admin_attendance_correction = :aaac,
                allow_faculty_create_assessment = :afca, allow_faculty_publish_results = :afpr,
                allow_ticket_reopen = :atr
             WHERE id = 1'
        )->execute([
            ':iname' => trim((string) $merged['institutionName']),
            ':icode' => trim((string) $merged['institutionCode']),
            ':iemail' => trim((string) $merged['institutionEmail']),
            ':iphone' => trim((string) $merged['institutionPhone']),
            ':iaddr' => trim((string) $merged['institutionAddress']),
            ':term' => trim((string) $merged['academicTerm']),
            ':thresh' => $thresh,
            ':asr' => !empty($merged['allowStudentSelfRegistration']) ? 1 : 0,
            ':rsa' => !empty($merged['requireStudentApproval']) ? 1 : 0,
            ':afap' => !empty($merged['allowFacultyAnnouncementPublish']) ? 1 : 0,
            ':afcw' => !empty($merged['allowFacultyCampusWideAnnouncements']) ? 1 : 0,
            ':afae' => !empty($merged['allowFacultyAttendanceEdit']) ? 1 : 0,
            ':aaac' => !empty($merged['allowAdminAttendanceCorrection']) ? 1 : 0,
            ':afca' => !empty($merged['allowFacultyCreateAssessment']) ? 1 : 0,
            ':afpr' => !empty($merged['allowFacultyPublishResults']) ? 1 : 0,
            ':atr' => !empty($merged['allowTicketReopen']) ? 1 : 0,
        ]);

        AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'SETTINGS_UPDATED', 'systemConfig', 'Updated institution policies and preferences');
        return $this->getSystemConfig();
    }

    /**
     * @return array<string, bool>
     */
    public function getUserPreferences(string $userId): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT * FROM user_preferences WHERE user_id = :uid LIMIT 1');
        $stmt->execute([':uid' => $userId]);
        $row = $stmt->fetch();
        if (!$row) {
            return self::PREF_DEFAULTS;
        }
        return [
            'emailNotifs' => (bool) $row['email_notifs'],
            'announcementAlerts' => (bool) $row['announcement_alerts'],
            'attendanceReminders' => (bool) $row['attendance_reminders'],
            'ticketUpdates' => (bool) $row['ticket_updates'],
            'eventNotifs' => (bool) $row['event_notifs'],
            'largeText' => (bool) $row['large_text'],
            'reducedMotion' => (bool) $row['reduced_motion'],
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, bool>
     */
    public function updateUserPreferences(string $userId, array $payload): array
    {
        $merged = array_merge($this->getUserPreferences($userId), $payload);
        $pdo = Database::getConnection();
        $pdo->prepare(
            'INSERT INTO user_preferences (user_id, email_notifs, announcement_alerts, attendance_reminders, ticket_updates, event_notifs, large_text, reduced_motion)
             VALUES (:uid, :en, :aa, :ar, :tu, :ev, :lt, :rm)
             ON DUPLICATE KEY UPDATE email_notifs = VALUES(email_notifs), announcement_alerts = VALUES(announcement_alerts),
                attendance_reminders = VALUES(attendance_reminders), ticket_updates = VALUES(ticket_updates),
                event_notifs = VALUES(event_notifs), large_text = VALUES(large_text), reduced_motion = VALUES(reduced_motion)'
        )->execute([
            ':uid' => $userId,
            ':en' => !empty($merged['emailNotifs']) ? 1 : 0,
            ':aa' => !empty($merged['announcementAlerts']) ? 1 : 0,
            ':ar' => !empty($merged['attendanceReminders']) ? 1 : 0,
            ':tu' => !empty($merged['ticketUpdates']) ? 1 : 0,
            ':ev' => !empty($merged['eventNotifs']) ? 1 : 0,
            ':lt' => !empty($merged['largeText']) ? 1 : 0,
            ':rm' => !empty($merged['reducedMotion']) ? 1 : 0,
        ]);
        return $this->getUserPreferences($userId);
    }

    /**
     * @return array<string, bool>
     */
    public function resetUserPreferences(string $userId): array
    {
        return $this->updateUserPreferences($userId, self::PREF_DEFAULTS);
    }

    /**
     * @return array<string, mixed>
     */
    public function updateAdminProfile(string $userId, array $payload): array
    {
        $name = trim((string) ($payload['name'] ?? ''));
        $email = trim((string) ($payload['email'] ?? ''));
        if ($name === '' || $email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            throw ApiException::validation('Valid name and email are required.');
        }

        $pdo = Database::getConnection();
        $dup = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(:email) AND id <> :id LIMIT 1');
        $dup->execute([':email' => $email, ':id' => $userId]);
        if ($dup->fetch()) {
            throw ApiException::conflict('Email address already in use.', 'DUPLICATE_EMAIL');
        }

        $pdo->prepare('UPDATE users SET name = :name, email = :email WHERE id = :id')
            ->execute([':name' => $name, ':email' => $email, ':id' => $userId]);
        AuditLogService::log($pdo, $userId, $name, 'admin', 'PROFILE_UPDATED', $userId, "Updated administrator profile ({$name})");

        $stmt = $pdo->prepare('SELECT id, role, name, email, institutional_id AS institutionalId, status FROM users WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $userId]);
        return $stmt->fetch();
    }

    /**
     * @return array<string, mixed>
     */
    public function setUserStatus(string $targetUserId, string $nextStatus, array $actor): array
    {
        $valid = ['Active', 'Provisional', 'Pending Approval', 'Inactive', 'Archived'];
        if (!in_array($nextStatus, $valid, true)) {
            throw ApiException::validation('Invalid account status.');
        }

        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT id, role, name, status FROM users WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $targetUserId]);
        $target = $stmt->fetch();
        if (!$target) {
            throw ApiException::notFound('User account not found.');
        }

        if ($target['role'] === 'admin' && in_array($nextStatus, ['Inactive', 'Archived', 'Pending Approval'], true)) {
            $cStmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'Active' AND id <> :id");
            $cStmt->execute([':id' => $targetUserId]);
            $rem = (int) $cStmt->fetchColumn();
            if ($rem === 0) {
                throw ApiException::forbidden('Operation blocked: at least one active Administrator account must remain enabled.');
            }
        }

        $pdo->prepare('UPDATE users SET status = :st WHERE id = :id')->execute([':st' => $nextStatus, ':id' => $targetUserId]);
        AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ACCOUNT_STATUS_CHANGED', $targetUserId, "Updated account status for {$target['name']} to {$nextStatus}");

        $out = $pdo->prepare('SELECT id, role, name, email, institutional_id AS institutionalId, status FROM users WHERE id = :id LIMIT 1');
        $out->execute([':id' => $targetUserId]);
        return $out->fetch();
    }
}

