<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Attendance Management Service (Student, Faculty, Admin)
 */
final class AttendanceService
{
    /**
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function getStudentRecords(string $userId, array $filters = []): array
    {
        $pdo = Database::getConnection();
        $studentId = $this->resolveStudentId($pdo, $userId);

        $sql = "SELECT CONCAT(sess.id, '-', ar.student_id) AS id, sess.id AS sessionId,
                       sess.session_date AS date, sess.session_slot AS sessionSlot,
                       sess.subject_id AS subjectId, sub.code AS subjectCode, sub.name AS subjectName,
                       f.name AS facultyName, ar.status
                FROM attendance_records ar
                INNER JOIN attendance_sessions sess ON sess.id = ar.session_id
                INNER JOIN subjects sub ON sub.id = sess.subject_id
                INNER JOIN faculty f ON f.id = sess.marked_by_faculty_id
                WHERE ar.student_id = :sid";
        $params = [':sid' => $studentId];

        if (!empty($filters['subjectId']) && $filters['subjectId'] !== 'ALL') {
            $sql .= ' AND sess.subject_id = :subId';
            $params[':subId'] = $filters['subjectId'];
        }
        if (!empty($filters['status']) && $filters['status'] !== 'ALL') {
            $sql .= ' AND ar.status = :status';
            $params[':status'] = $filters['status'];
        }
        if (!empty($filters['dateFrom'])) {
            $sql .= ' AND sess.session_date >= :dFrom';
            $params[':dFrom'] = $filters['dateFrom'];
        }
        if (!empty($filters['dateTo'])) {
            $sql .= ' AND sess.session_date <= :dTo';
            $params[':dTo'] = $filters['dateTo'];
        }

        $sql .= ' ORDER BY sess.session_date DESC, sess.session_slot ASC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    /**
     * @param array<string, string|null> $filters
     * @return array<string, mixed>
     */
    public function getStudentSummary(string $userId, array $filters = []): array
    {
        $pdo = Database::getConnection();
        $studentId = $this->resolveStudentId($pdo, $userId);
        $threshold = (int) ($pdo->query('SELECT low_attendance_threshold FROM system_config WHERE id = 1')->fetchColumn() ?: 75);

        $subSql = 'SELECT sub.id AS subjectId, sub.code AS subjectCode, sub.name AS subjectName,
                          COALESCE((SELECT f.name FROM faculty_assignments fa INNER JOIN faculty f ON f.id = fa.faculty_id WHERE fa.subject_id = sub.id LIMIT 1), \'Unassigned\') AS facultyName
                   FROM enrollments e
                   INNER JOIN subjects sub ON sub.id = e.subject_id
                   WHERE e.student_id = :sid';
        $subParams = [':sid' => $studentId];
        if (!empty($filters['subjectId']) && $filters['subjectId'] !== 'ALL') {
            $subSql .= ' AND sub.id = :subId';
            $subParams[':subId'] = $filters['subjectId'];
        }
        $subStmt = $pdo->prepare($subSql);
        $subStmt->execute($subParams);
        $subjects = $subStmt->fetchAll();

        $totalConducted = 0;
        $totalAttended = 0;
        $bySubject = [];

        foreach ($subjects as $sub) {
            $cSql = "SELECT COUNT(*) AS conducted, SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS attended
                     FROM attendance_records ar
                     INNER JOIN attendance_sessions sess ON sess.id = ar.session_id
                     WHERE ar.student_id = :stuId AND sess.subject_id = :subId";
            $cParams = [':stuId' => $studentId, ':subId' => $sub['subjectId']];
            if (!empty($filters['dateFrom'])) {
                $cSql .= ' AND sess.session_date >= :dFrom';
                $cParams[':dFrom'] = $filters['dateFrom'];
            }
            if (!empty($filters['dateTo'])) {
                $cSql .= ' AND sess.session_date <= :dTo';
                $cParams[':dTo'] = $filters['dateTo'];
            }
            $cStmt = $pdo->prepare($cSql);
            $cStmt->execute($cParams);
            $counts = $cStmt->fetch();

            $conducted = (int) ($counts['conducted'] ?? 0);
            $attended = (int) ($counts['attended'] ?? 0);
            $pct = $conducted > 0 ? round(($attended / $conducted) * 100, 1) : 0;

            $totalConducted += $conducted;
            $totalAttended += $attended;

            $bySubject[] = [
                'subjectId' => $sub['subjectId'],
                'subjectCode' => $sub['subjectCode'],
                'subjectName' => $sub['subjectName'],
                'facultyName' => $sub['facultyName'],
                'conducted' => $conducted,
                'attended' => $attended,
                'missed' => $conducted - $attended,
                'percentage' => $pct,
                'isBelowThreshold' => $conducted > 0 && $pct < $threshold,
            ];
        }

        $overallPct = $totalConducted > 0 ? round(($totalAttended / $totalConducted) * 100, 1) : 0;
        return [
            'threshold' => $threshold,
            'totalConducted' => $totalConducted,
            'totalAttended' => $totalAttended,
            'totalMissed' => $totalConducted - $totalAttended,
            'overallPercentage' => $overallPct,
            'isBelowThreshold' => $totalConducted > 0 && $overallPct < $threshold,
            'bySubject' => $bySubject,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getFacultyClassSessions(string $userId, string $subjectId, string $date): array
    {
        if ($subjectId === '' || $date === '') {
            throw ApiException::badRequest('subjectId and date are required.', 'MISSING_FIELDS');
        }

        $pdo = Database::getConnection();
        $facultyId = $this->resolveFacultyId($pdo, $userId);
        $this->assertFacultyOwnsSubject($pdo, $facultyId, $subjectId);

        $ts = strtotime($date);
        $dayName = $ts !== false ? date('l', $ts) : '';

        $ttStmt = $pdo->prepare(
            "SELECT CONCAT(TIME_FORMAT(start_time, '%H:%i'), ' - ', TIME_FORMAT(end_time, '%H:%i')) AS slot
             FROM timetables WHERE subject_id = :sid AND (:day = '' OR day = :day2)"
        );
        $ttStmt->execute([':sid' => $subjectId, ':day' => $dayName, ':day2' => $dayName]);
        $scheduled = $ttStmt->fetchAll(PDO::FETCH_COLUMN);

        $exStmt = $pdo->prepare('SELECT session_slot FROM attendance_sessions WHERE subject_id = :sid AND session_date = :dt');
        $exStmt->execute([':sid' => $subjectId, ':dt' => $date]);
        $marked = $exStmt->fetchAll(PDO::FETCH_COLUMN);

        $allSlots = array_values(array_unique(array_merge($scheduled, $marked)));
        if (empty($allSlots)) {
            $allSlots = ['09:00 - 10:00', '11:30 - 12:30'];
        }

        return array_map(static fn (string $slot): array => [
            'sessionSlot' => $slot,
            'isScheduled' => in_array($slot, $scheduled, true),
            'alreadyMarked' => in_array($slot, $marked, true),
        ], $allSlots);
    }

    /**
     * @return array<string, mixed>
     */
    public function getFacultySessionRecords(string $userId, string $subjectId, string $date, string $sessionSlot): array
    {
        if ($subjectId === '' || $date === '' || $sessionSlot === '') {
            throw ApiException::badRequest('subjectId, date, and sessionSlot are required.', 'MISSING_FIELDS');
        }

        $pdo = Database::getConnection();
        $facultyId = $this->resolveFacultyId($pdo, $userId);
        $this->assertFacultyOwnsSubject($pdo, $facultyId, $subjectId);

        $canEdit = (bool) $pdo->query('SELECT allow_faculty_attendance_edit FROM system_config WHERE id = 1')->fetchColumn();

        $sessStmt = $pdo->prepare('SELECT id, subject_id AS subjectId, session_date AS date, session_slot AS sessionSlot, marked_by_faculty_id AS markedByFacultyId FROM attendance_sessions WHERE subject_id = :sid AND session_date = :dt AND session_slot = :slot LIMIT 1');
        $sessStmt->execute([':sid' => $subjectId, ':dt' => $date, ':slot' => $sessionSlot]);
        $existingSession = $sessStmt->fetch() ?: null;

        $existingMap = [];
        if ($existingSession !== null) {
            $recStmt = $pdo->prepare('SELECT student_id, status FROM attendance_records WHERE session_id = :sessId');
            $recStmt->execute([':sessId' => $existingSession['id']]);
            foreach ($recStmt->fetchAll() as $rec) {
                $existingMap[$rec['student_id']] = $rec['status'];
            }
        }

        $stuStmt = $pdo->prepare(
            "SELECT s.id AS studentId, s.roll_number AS rollNumber, s.name
             FROM enrollments e
             INNER JOIN students s ON s.id = e.student_id
             WHERE e.subject_id = :sid AND s.status NOT IN ('Inactive', 'Archived')
             ORDER BY s.roll_number ASC"
        );
        $stuStmt->execute([':sid' => $subjectId]);
        $students = array_map(static function (array $s) use ($existingMap): array {
            $s['status'] = $existingMap[$s['studentId']] ?? null;
            return $s;
        }, $stuStmt->fetchAll());

        return [
            'existingSession' => $existingSession,
            'canEditExisting' => $canEdit,
            'students' => $students,
        ];
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function saveFacultySessionRecords(string $userId, array $payload, array $actor): array
    {
        $subjectId = trim((string) ($payload['subjectId'] ?? ''));
        $date = trim((string) ($payload['date'] ?? ''));
        $sessionSlot = trim((string) ($payload['sessionSlot'] ?? ''));
        $records = $payload['records'] ?? null;

        if ($subjectId === '' || $date === '' || $sessionSlot === '' || !is_array($records) || empty($records)) {
            throw ApiException::badRequest('subjectId, date, sessionSlot, and non-empty records array are required.', 'MISSING_FIELDS');
        }

        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            throw ApiException::validation('Invalid date format (expected YYYY-MM-DD).', ['date' => 'Invalid date format.']);
        }

        if ($date > date('Y-m-d')) {
            throw ApiException::validation('Future attendance sessions cannot be submitted as completed.');
        }

        $pdo = Database::getConnection();
        $facultyId = $this->resolveFacultyId($pdo, $userId);
        $this->assertFacultyOwnsSubject($pdo, $facultyId, $subjectId);

        // Validate statuses and deduplicate by studentId
        $cleanMap = [];
        foreach ($records as $rec) {
            $stuId = trim((string) ($rec['studentId'] ?? ''));
            $status = (string) ($rec['status'] ?? '');
            if ($stuId === '' || !in_array($status, ['Present', 'Absent'], true)) {
                throw ApiException::validation('All students must be marked Present or Absent.');
            }
            $cleanMap[$stuId] = $status;
        }

        // Verify every student is enrolled in the subject
        $enrStmt = $pdo->prepare('SELECT student_id FROM enrollments WHERE subject_id = :sid');
        $enrStmt->execute([':sid' => $subjectId]);
        $enrolledSet = array_flip($enrStmt->fetchAll(PDO::FETCH_COLUMN));
        foreach (array_keys($cleanMap) as $stuId) {
            if (!isset($enrolledSet[$stuId])) {
                throw ApiException::validation(sprintf('Student %s is not enrolled in subject %s.', $stuId, $subjectId), [], 'INVALID_RELATIONSHIP');
            }
        }

        $pdo->beginTransaction();
        try {
            $sessStmt = $pdo->prepare('SELECT id FROM attendance_sessions WHERE subject_id = :sid AND session_date = :dt AND session_slot = :slot LIMIT 1 FOR UPDATE');
            $sessStmt->execute([':sid' => $subjectId, ':dt' => $date, ':slot' => $sessionSlot]);
            $existingId = $sessStmt->fetchColumn();
            $updated = false;

            if ($existingId !== false) {
                $canEdit = (bool) $pdo->query('SELECT allow_faculty_attendance_edit FROM system_config WHERE id = 1')->fetchColumn();
                if (!$canEdit) {
                    throw ApiException::forbidden(sprintf('Attendance for %s (%s) already exists and editing is disabled by policy.', $date, $sessionSlot));
                }
                $sessionId = (string) $existingId;
                $updated = true;
                $pdo->prepare('UPDATE attendance_sessions SET marked_by_faculty_id = :fid WHERE id = :id')
                    ->execute([':fid' => $facultyId, ':id' => $sessionId]);
                $pdo->prepare('DELETE FROM attendance_records WHERE session_id = :id')
                    ->execute([':id' => $sessionId]);
            } else {
                $sessionId = IdGenerator::generate('ATT');
                $pdo->prepare('INSERT INTO attendance_sessions (id, subject_id, session_date, session_slot, marked_by_faculty_id) VALUES (:id, :sid, :dt, :slot, :fid)')
                    ->execute([':id' => $sessionId, ':sid' => $subjectId, ':dt' => $date, ':slot' => $sessionSlot, ':fid' => $facultyId]);
            }

            $insRec = $pdo->prepare('INSERT INTO attendance_records (session_id, student_id, status) VALUES (:sess, :stu, :st)');
            foreach ($cleanMap as $stuId => $status) {
                $insRec->execute([':sess' => $sessionId, ':stu' => $stuId, ':st' => $status]);
            }

            AuditLogService::log(
                $pdo,
                $actor['id'],
                $actor['name'],
                $actor['role'],
                $updated ? 'ATTENDANCE_UPDATED' : 'ATTENDANCE_SUBMITTED',
                $sessionId,
                sprintf('%s attendance for %s (%s, %s)', $updated ? 'Updated' : 'Marked', $subjectId, $date, $sessionSlot)
            );
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'session' => [
                'id' => $sessionId,
                'subjectId' => $subjectId,
                'date' => $date,
                'sessionSlot' => $sessionSlot,
                'markedByFacultyId' => $facultyId,
                'records' => array_map(static fn (string $k, string $v): array => ['studentId' => $k, 'status' => $v], array_keys($cleanMap), array_values($cleanMap)),
            ],
            'updated' => $updated,
        ];
    }

    /**
     * @param array<string, string|null> $filters
     * @return array<string, mixed>
     */
    public function getInstitutionSummary(array $filters = []): array
    {
        $pdo = Database::getConnection();
        $threshold = (int) ($pdo->query('SELECT low_attendance_threshold FROM system_config WHERE id = 1')->fetchColumn() ?: 75);

        $sql = "SELECT sess.id, sess.subject_id AS subjectId, sess.session_date AS date, sess.session_slot AS sessionSlot,
                       sess.marked_by_faculty_id AS markedByFacultyId,
                       sub.department_id AS departmentId, d.code AS departmentCode,
                       sub.course_id AS courseId, c.code AS courseCode,
                       sub.code AS subjectCode, sub.name AS subjectName, f.name AS facultyName,
                       SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS presentCount,
                       SUM(CASE WHEN ar.status = 'Absent' THEN 1 ELSE 0 END) AS absentCount
                FROM attendance_sessions sess
                INNER JOIN subjects sub ON sub.id = sess.subject_id
                INNER JOIN departments d ON d.id = sub.department_id
                INNER JOIN courses c ON c.id = sub.course_id
                INNER JOIN faculty f ON f.id = sess.marked_by_faculty_id
                LEFT JOIN attendance_records ar ON ar.session_id = sess.id
                WHERE 1=1";
        $params = [];

        if (!empty($filters['departmentId']) && $filters['departmentId'] !== 'ALL') {
            $sql .= ' AND sub.department_id = :deptId';
            $params[':deptId'] = $filters['departmentId'];
        }
        if (!empty($filters['subjectId']) && $filters['subjectId'] !== 'ALL') {
            $sql .= ' AND sess.subject_id = :subId';
            $params[':subId'] = $filters['subjectId'];
        }
        if (!empty($filters['dateFrom'])) {
            $sql .= ' AND sess.session_date >= :dFrom';
            $params[':dFrom'] = $filters['dateFrom'];
        }
        if (!empty($filters['dateTo'])) {
            $sql .= ' AND sess.session_date <= :dTo';
            $params[':dTo'] = $filters['dateTo'];
        }
        $sql .= ' GROUP BY sess.id ORDER BY sess.session_date DESC, sess.session_slot ASC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        $totalRecorded = 0;
        $totalPresent = 0;
        $totalAbsent = 0;
        $sessions = array_map(static function (array $r) use (&$totalRecorded, &$totalPresent, &$totalAbsent): array {
            $pres = (int) ($r['presentCount'] ?? 0);
            $abs = (int) ($r['absentCount'] ?? 0);
            $r['presentCount'] = $pres;
            $r['absentCount'] = $abs;
            $r['recordedCount'] = $pres + $abs;
            $r['submissionStatus'] = 'Submitted';
            $totalRecorded += $r['recordedCount'];
            $totalPresent += $pres;
            $totalAbsent += $abs;
            return $r;
        }, $stmt->fetchAll());

        $deptBuckets = [];
        $subBuckets = [];
        foreach ($sessions as $s) {
            $did = $s['departmentId'];
            if (!isset($deptBuckets[$did])) {
                $deptBuckets[$did] = ['departmentId' => $did, 'code' => $s['departmentCode'], 'present' => 0, 'recorded' => 0];
            }
            $deptBuckets[$did]['present'] += $s['presentCount'];
            $deptBuckets[$did]['recorded'] += $s['recordedCount'];

            $sid = $s['subjectId'];
            if (!isset($subBuckets[$sid])) {
                $subBuckets[$sid] = ['subjectId' => $sid, 'code' => $s['subjectCode'], 'name' => $s['subjectName'], 'present' => 0, 'recorded' => 0];
            }
            $subBuckets[$sid]['present'] += $s['presentCount'];
            $subBuckets[$sid]['recorded'] += $s['recordedCount'];
        }
        $byDepartment = array_values(array_map(static fn (array $b): array => [
            'departmentId' => $b['departmentId'],
            'code' => $b['code'],
            'percentage' => $b['recorded'] > 0 ? round(($b['present'] / $b['recorded']) * 100, 1) : 0,
        ], $deptBuckets));
        $bySubject = array_values(array_map(static fn (array $b): array => [
            'subjectId' => $b['subjectId'],
            'code' => $b['code'],
            'name' => $b['name'],
            'percentage' => $b['recorded'] > 0 ? round(($b['present'] / $b['recorded']) * 100, 1) : 0,
        ], $subBuckets));

        $todayName = date('l');
        $todayIso = date('Y-m-d');
        $missStmt = $pdo->prepare(
            "SELECT sub.code AS subjectCode, sub.name AS subjectName,
                    CONCAT(TIME_FORMAT(t.start_time, '%H:%i'), ' - ', TIME_FORMAT(t.end_time, '%H:%i')) AS sessionSlot,
                    f.name AS facultyName
             FROM timetables t
             INNER JOIN subjects sub ON sub.id = t.subject_id
             INNER JOIN faculty f ON f.id = t.faculty_id
             WHERE t.day = :day
               AND NOT EXISTS (
                   SELECT 1 FROM attendance_sessions a
                   WHERE a.subject_id = t.subject_id
                     AND a.session_date = :dt
                     AND a.session_slot = CONCAT(TIME_FORMAT(t.start_time, '%H:%i'), ' - ', TIME_FORMAT(t.end_time, '%H:%i'))
               )
             ORDER BY t.start_time ASC"
        );
        $missStmt->execute([':day' => $todayName, ':dt' => $todayIso]);
        $missingSessions = $missStmt->fetchAll();

        $corrStmt = $pdo->query(
            'SELECT id, session_id AS sessionId, student_id AS studentId, previous_status AS previousStatus,
                    new_status AS newStatus, reason, actor_name AS actorName, created_at AS timestamp
             FROM attendance_corrections ORDER BY created_at DESC LIMIT 50'
        );

        return [
            'threshold' => $threshold,
            'totalRecorded' => $totalRecorded,
            'totalPresent' => $totalPresent,
            'totalAbsent' => $totalAbsent,
            'overallPercentage' => $totalRecorded > 0 ? round(($totalPresent / $totalRecorded) * 100, 1) : 0,
            'missingCount' => count($missingSessions),
            'missingSessions' => $missingSessions,
            'byDepartment' => $byDepartment,
            'bySubject' => $bySubject,
            'sessions' => $sessions,
            'corrections' => $corrStmt->fetchAll(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function getSessionDetails(string $sessionId): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            'SELECT sess.id, sess.subject_id AS subjectId, sess.session_date AS date, sess.session_slot AS sessionSlot,
                    sess.marked_by_faculty_id AS markedByFacultyId, sub.code AS subjectCode, sub.name AS subjectName,
                    f.name AS facultyName
             FROM attendance_sessions sess
             INNER JOIN subjects sub ON sub.id = sess.subject_id
             INNER JOIN faculty f ON f.id = sess.marked_by_faculty_id
             WHERE sess.id = :id LIMIT 1'
        );
        $stmt->execute([':id' => $sessionId]);
        $session = $stmt->fetch();
        if (!$session) {
            throw ApiException::notFound('Attendance session not found.');
        }

        $recStmt = $pdo->prepare(
            'SELECT ar.student_id AS studentId, ar.status, s.name AS studentName, s.roll_number AS rollNumber
             FROM attendance_records ar
             INNER JOIN students s ON s.id = ar.student_id
             WHERE ar.session_id = :id
             ORDER BY s.roll_number ASC'
        );
        $recStmt->execute([':id' => $sessionId]);

        $allowCorrection = (bool) $pdo->query('SELECT allow_admin_attendance_correction FROM system_config WHERE id = 1')->fetchColumn();
        $session['allowCorrection'] = $allowCorrection;
        $session['records'] = $recStmt->fetchAll();
        return $session;
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function adminCorrectRecord(string $sessionId, array $payload, array $actor): array
    {
        $studentId = trim((string) ($payload['studentId'] ?? ''));
        $newStatus = (string) ($payload['newStatus'] ?? '');
        $reason = trim((string) ($payload['reason'] ?? ''));

        $pdo = Database::getConnection();
        $allowed = (bool) $pdo->query('SELECT allow_admin_attendance_correction FROM system_config WHERE id = 1')->fetchColumn();
        if (!$allowed) {
            throw ApiException::forbidden('Administrative attendance corrections are disabled in settings.');
        }

        if (strlen($reason) < 5) {
            throw ApiException::validation('A correction reason (minimum 5 characters) is required.', ['reason' => 'Minimum 5 characters required.']);
        }
        if ($studentId === '' || !in_array($newStatus, ['Present', 'Absent'], true)) {
            throw ApiException::validation('Valid studentId and newStatus (Present/Absent) are required.');
        }

        $pdo->beginTransaction();
        try {
            $recStmt = $pdo->prepare('SELECT id, status FROM attendance_records WHERE session_id = :sess AND student_id = :stu LIMIT 1 FOR UPDATE');
            $recStmt->execute([':sess' => $sessionId, ':stu' => $studentId]);
            $rec = $recStmt->fetch();
            if (!$rec) {
                $pdo->rollBack();
                throw ApiException::notFound('Attendance record for student in this session was not found.');
            }

            if ($rec['status'] === $newStatus) {
                $pdo->rollBack();
                throw ApiException::validation('New status matches current status.');
            }

            $prevStatus = $rec['status'];
            $pdo->prepare('UPDATE attendance_records SET status = :st WHERE id = :id')
                ->execute([':st' => $newStatus, ':id' => $rec['id']]);

            $corrId = IdGenerator::generate('COR');
            $pdo->prepare(
                'INSERT INTO attendance_corrections (id, session_id, student_id, previous_status, new_status, reason, actor_user_id, actor_name)
                 VALUES (:id, :sess, :stu, :prev, :next, :reason, :uid, :uname)'
            )->execute([
                ':id' => $corrId,
                ':sess' => $sessionId,
                ':stu' => $studentId,
                ':prev' => $prevStatus,
                ':next' => $newStatus,
                ':reason' => $reason,
                ':uid' => $actor['id'],
                ':uname' => $actor['name'],
            ]);

            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ATTENDANCE_CORRECTED', $sessionId, "Corrected attendance ({$studentId}: {$prevStatus} -> {$newStatus})", $reason);
            $pdo->commit();
        } catch (ApiException $e) {
            throw $e;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'id' => $corrId,
            'sessionId' => $sessionId,
            'studentId' => $studentId,
            'previousStatus' => $prevStatus,
            'newStatus' => $newStatus,
            'reason' => $reason,
            'actorName' => $actor['name'],
        ];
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

    private function assertFacultyOwnsSubject(PDO $pdo, string $facultyId, string $subjectId): void
    {
        $stmt = $pdo->prepare('SELECT id FROM faculty_assignments WHERE faculty_id = :fid AND subject_id = :sid LIMIT 1');
        $stmt->execute([':fid' => $facultyId, ':sid' => $subjectId]);
        if (!$stmt->fetch()) {
            throw ApiException::forbidden('Unauthorized: class is not assigned to your faculty profile.');
        }
    }
}

