<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;
use SmartCampus\Core\IdGenerator;
use Throwable;

/**
 * Faculty Assignments, Student Enrollments, and Conflict-Checked Timetables Service
 */
final class AcademicOperationsService
{
    private const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function assignFaculty(array $payload, array $actor): array
    {
        $facultyId = trim((string) ($payload['facultyId'] ?? ''));
        $subjectId = trim((string) ($payload['subjectId'] ?? ''));
        $section = strtoupper(trim((string) ($payload['section'] ?? 'A')));

        if ($facultyId === '' || $subjectId === '' || $section === '') {
            throw ApiException::validation('facultyId, subjectId, and section are required.');
        }

        $pdo = Database::getConnection();
        $facStmt = $pdo->prepare("SELECT id, faculty_code, name, department_id FROM faculty WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $facStmt->execute([':id' => $facultyId]);
        $fac = $facStmt->fetch();

        $subStmt = $pdo->prepare("SELECT id, code, course_id, department_id, semester FROM subjects WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $subStmt->execute([':id' => $subjectId]);
        $sub = $subStmt->fetch();

        if (!$fac || !$sub) {
            throw ApiException::validation('Valid active faculty member and subject are required.', [], 'INVALID_RELATIONSHIP');
        }

        if ($fac['department_id'] !== $sub['department_id']) {
            throw ApiException::validation('Department mismatch: faculty department must match subject department.', [], 'INVALID_RELATIONSHIP');
        }

        $dup = $pdo->prepare('SELECT id FROM faculty_assignments WHERE faculty_id = :fid AND subject_id = :sid AND section = :sec LIMIT 1');
        $dup->execute([':fid' => $facultyId, ':sid' => $subjectId, ':sec' => $section]);
        if ($dup->fetch()) {
            throw ApiException::conflict('This faculty assignment already exists.');
        }

        // Check timetable overlap between subject's existing slots and faculty's existing slots
        $clashStmt = $pdo->prepare(
            'SELECT ns.day, ns.start_time, ns.end_time
             FROM timetables ns
             INNER JOIN timetables es
               ON es.day = ns.day
              AND ns.start_time < es.end_time
              AND es.start_time < ns.end_time
             WHERE ns.subject_id = :sid AND es.faculty_id = :fid AND es.subject_id <> :sid2
             LIMIT 1'
        );
        $clashStmt->execute([':sid' => $subjectId, ':fid' => $facultyId, ':sid2' => $subjectId]);
        $clash = $clashStmt->fetch();
        if ($clash) {
            throw ApiException::conflict(
                sprintf('Timetable conflict detected on %s (%s–%s).', $clash['day'], substr((string) $clash['start_time'], 0, 5), substr((string) $clash['end_time'], 0, 5))
            );
        }

        $id = IdGenerator::generate('FA');
        $pdo->beginTransaction();
        try {
            $pdo->prepare(
                'INSERT INTO faculty_assignments (id, faculty_id, subject_id, course_id, semester, section)
                 VALUES (:id, :fid, :sid, :cid, :sem, :sec)'
            )->execute([
                ':id' => $id,
                ':fid' => $facultyId,
                ':sid' => $subjectId,
                ':cid' => $sub['course_id'],
                ':sem' => (int) $sub['semester'],
                ':sec' => $section,
            ]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'FACULTY_ASSIGNED', $id, "Assigned {$fac['name']} to {$sub['code']} (Sec {$section})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'id' => $id,
            'facultyId' => $facultyId,
            'subjectId' => $subjectId,
            'courseId' => $sub['course_id'],
            'semester' => (int) $sub['semester'],
            'section' => $section,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function removeAssignment(string $assignmentId, array $actor): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT id, faculty_id AS facultyId, subject_id AS subjectId, section FROM faculty_assignments WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $assignmentId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            throw ApiException::notFound('Assignment not found.');
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM faculty_assignments WHERE id = :id')->execute([':id' => $assignmentId]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ASSIGNMENT_REMOVED', $assignmentId, "Removed faculty assignment {$existing['subjectId']} (Sec {$existing['section']})");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return $existing;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function listEnrollments(): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->query(
            'SELECT e.id, e.student_id AS studentId, e.subject_id AS subjectId, e.semester,
                    s.name AS studentName, s.roll_number AS rollNumber,
                    c.code AS courseCode, sub.code AS subjectCode, sub.name AS subjectName
             FROM enrollments e
             INNER JOIN students s ON s.id = e.student_id
             INNER JOIN courses c ON c.id = s.course_id
             INNER JOIN subjects sub ON sub.id = e.subject_id
             ORDER BY s.roll_number ASC, sub.code ASC'
        );
        return array_map(static function (array $r): array {
            $r['semester'] = (int) $r['semester'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function addEnrollment(array $payload, array $actor): array
    {
        $studentId = trim((string) ($payload['studentId'] ?? ''));
        $subjectId = trim((string) ($payload['subjectId'] ?? ''));

        if ($studentId === '' || $subjectId === '') {
            throw ApiException::validation('studentId and subjectId are required.');
        }

        $pdo = Database::getConnection();
        $stuStmt = $pdo->prepare("SELECT id, name, roll_number FROM students WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $stuStmt->execute([':id' => $studentId]);
        $stu = $stuStmt->fetch();

        $subStmt = $pdo->prepare("SELECT id, code, semester FROM subjects WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $subStmt->execute([':id' => $subjectId]);
        $sub = $subStmt->fetch();

        if (!$stu || !$sub) {
            throw ApiException::validation('Active student and subject are required.', [], 'INVALID_RELATIONSHIP');
        }

        $dup = $pdo->prepare('SELECT id FROM enrollments WHERE student_id = :stu AND subject_id = :sub LIMIT 1');
        $dup->execute([':stu' => $studentId, ':sub' => $subjectId]);
        if ($dup->fetch()) {
            throw ApiException::conflict('Student is already enrolled in this subject.');
        }

        $id = IdGenerator::generate('ENR');
        $pdo->beginTransaction();
        try {
            $pdo->prepare('INSERT INTO enrollments (id, student_id, subject_id, semester) VALUES (:id, :stu, :sub, :sem)')
                ->execute([':id' => $id, ':stu' => $studentId, ':sub' => $subjectId, ':sem' => (int) $sub['semester']]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ENROLLMENT_ADDED', $id, "Enrolled {$stu['name']} ({$stu['roll_number']}) in {$sub['code']}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'id' => $id,
            'studentId' => $studentId,
            'subjectId' => $subjectId,
            'semester' => (int) $sub['semester'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function removeEnrollment(string $enrollmentId, array $actor): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT id, student_id AS studentId, subject_id AS subjectId, semester FROM enrollments WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $enrollmentId]);
        $existing = $stmt->fetch();
        if (!$existing) {
            throw ApiException::notFound('Enrollment record not found.');
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM enrollments WHERE id = :id')->execute([':id' => $enrollmentId]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'ENROLLMENT_REMOVED', $enrollmentId, "Removed enrollment {$existing['studentId']} from {$existing['subjectId']}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        $existing['semester'] = (int) $existing['semester'];
        return $existing;
    }

    /**
     * @param array<string, string|null> $filters
     * @return array<int, array<string, mixed>>
     */
    public function listTimetable(array $filters = []): array
    {
        $pdo = Database::getConnection();
        $sql = "SELECT t.id, t.day, TIME_FORMAT(t.start_time, '%H:%i') AS startTime, TIME_FORMAT(t.end_time, '%H:%i') AS endTime,
                       t.subject_id AS subjectId, sub.code AS subjectCode, sub.name AS subjectName,
                       t.faculty_id AS facultyId, f.name AS facultyName, t.room,
                       t.course_id AS courseId, c.code AS courseCode, t.semester
                FROM timetables t
                INNER JOIN subjects sub ON sub.id = t.subject_id
                INNER JOIN faculty f ON f.id = t.faculty_id
                INNER JOIN courses c ON c.id = t.course_id
                WHERE 1=1";
        $params = [];

        if (!empty($filters['courseId'])) {
            $sql .= ' AND t.course_id = :cid';
            $params[':cid'] = $filters['courseId'];
        }
        if (!empty($filters['semester'])) {
            $sql .= ' AND t.semester = :sem';
            $params[':sem'] = (int) $filters['semester'];
        }
        if (!empty($filters['facultyId'])) {
            $sql .= ' AND t.faculty_id = :fid';
            $params[':fid'] = $filters['facultyId'];
        }
        if (!empty($filters['day'])) {
            $sql .= ' AND t.day = :day';
            $params[':day'] = $filters['day'];
        }
        $sql .= " ORDER BY FIELD(t.day, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), t.start_time ASC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        return array_map(static function (array $r): array {
            $r['semester'] = (int) $r['semester'];
            return $r;
        }, $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $payload
     * @return array<string, mixed>
     */
    public function saveTimetableSlot(array $payload, ?string $slotId, array $actor): array
    {
        $pdo = Database::getConnection();
        $existing = null;
        if ($slotId !== null) {
            $exStmt = $pdo->prepare("SELECT id, day, TIME_FORMAT(start_time, '%H:%i') AS startTime, TIME_FORMAT(end_time, '%H:%i') AS endTime, subject_id AS subjectId, faculty_id AS facultyId, room, course_id AS courseId, semester FROM timetables WHERE id = :id LIMIT 1");
            $exStmt->execute([':id' => $slotId]);
            $existing = $exStmt->fetch();
            if (!$existing) {
                throw ApiException::notFound('Timetable slot not found.');
            }
        }

        $day = (string) ($payload['day'] ?? $existing['day'] ?? '');
        $startTime = $this->normalizeTime((string) ($payload['startTime'] ?? $existing['startTime'] ?? ''));
        $endTime = $this->normalizeTime((string) ($payload['endTime'] ?? $existing['endTime'] ?? ''));
        $subjectId = trim((string) ($payload['subjectId'] ?? $existing['subjectId'] ?? ''));
        $facultyId = trim((string) ($payload['facultyId'] ?? $existing['facultyId'] ?? ''));
        $room = trim((string) ($payload['room'] ?? $existing['room'] ?? ''));

        if (!in_array($day, self::VALID_DAYS, true) || $startTime === '' || $endTime === '' || $subjectId === '' || $facultyId === '' || $room === '') {
            throw ApiException::validation('Valid day, startTime, endTime, subjectId, facultyId, and room are required.');
        }

        if ($endTime <= $startTime) {
            throw ApiException::validation('End time must be strictly after start time.');
        }

        $subStmt = $pdo->prepare("SELECT id, code, course_id, semester FROM subjects WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $subStmt->execute([':id' => $subjectId]);
        $sub = $subStmt->fetch();

        $facStmt = $pdo->prepare("SELECT id, name FROM faculty WHERE id = :id AND status <> 'Archived' LIMIT 1");
        $facStmt->execute([':id' => $facultyId]);
        $fac = $facStmt->fetch();

        if (!$sub || !$fac) {
            throw ApiException::validation('Valid active subject and faculty member are required.', [], 'INVALID_RELATIONSHIP');
        }

        $pdo->beginTransaction();
        try {
            $overlapStmt = $pdo->prepare(
                "SELECT id, faculty_id, room, course_id, semester, TIME_FORMAT(start_time, '%H:%i') AS st, TIME_FORMAT(end_time, '%H:%i') AS et
                 FROM timetables
                 WHERE day = :day
                   AND start_time < :end_time
                   AND :start_time < end_time
                   AND (:ex IS NULL OR id <> :ex2)"
            );
            $overlapStmt->execute([
                ':day' => $day,
                ':end_time' => $endTime,
                ':start_time' => $startTime,
                ':ex' => $slotId,
                ':ex2' => $slotId,
            ]);

            foreach ($overlapStmt->fetchAll() as $slot) {
                if ($slot['faculty_id'] === $facultyId) {
                    throw ApiException::conflict(sprintf('Faculty conflict: %s already has a class on %s (%s–%s).', $fac['name'], $day, $slot['st'], $slot['et']));
                }
                if (strtolower(trim((string) $slot['room'])) === strtolower($room)) {
                    throw ApiException::conflict(sprintf('Classroom conflict: %s is already booked on %s (%s–%s).', $slot['room'], $day, $slot['st'], $slot['et']));
                }
                if ($slot['course_id'] === $sub['course_id'] && (int) $slot['semester'] === (int) $sub['semester']) {
                    throw ApiException::conflict(sprintf('Student group conflict: Sem %d already has a class on %s (%s–%s).', (int) $sub['semester'], $day, $slot['st'], $slot['et']));
                }
            }

            if ($slotId !== null) {
                $pdo->prepare(
                    'UPDATE timetables SET day = :day, start_time = :st, end_time = :et, subject_id = :sid, faculty_id = :fid, room = :room, course_id = :cid, semester = :sem WHERE id = :id'
                )->execute([
                    ':day' => $day,
                    ':st' => $startTime,
                    ':et' => $endTime,
                    ':sid' => $subjectId,
                    ':fid' => $facultyId,
                    ':room' => $room,
                    ':cid' => $sub['course_id'],
                    ':sem' => (int) $sub['semester'],
                    ':id' => $slotId,
                ]);
                $id = $slotId;
                AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'TIMETABLE_UPDATED', $id, "Updated timetable slot {$sub['code']}");
            } else {
                $id = IdGenerator::generate('TT');
                $pdo->prepare(
                    'INSERT INTO timetables (id, day, start_time, end_time, subject_id, faculty_id, room, course_id, semester)
                     VALUES (:id, :day, :st, :et, :sid, :fid, :room, :cid, :sem)'
                )->execute([
                    ':id' => $id,
                    ':day' => $day,
                    ':st' => $startTime,
                    ':et' => $endTime,
                    ':sid' => $subjectId,
                    ':fid' => $facultyId,
                    ':room' => $room,
                    ':cid' => $sub['course_id'],
                    ':sem' => (int) $sub['semester'],
                ]);
                AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'TIMETABLE_UPDATED', $id, "Added timetable slot {$sub['code']} ({$day})");
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'id' => $id,
            'day' => $day,
            'startTime' => substr($startTime, 0, 5),
            'endTime' => substr($endTime, 0, 5),
            'subjectId' => $subjectId,
            'facultyId' => $facultyId,
            'room' => $room,
            'courseId' => $sub['course_id'],
            'semester' => (int) $sub['semester'],
        ];
    }

    /**
     * @return array{deletedId: string}
     */
    public function removeTimetableSlot(string $slotId, array $actor): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare('SELECT id FROM timetables WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $slotId]);
        if (!$stmt->fetch()) {
            throw ApiException::notFound('Timetable slot not found.');
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare('DELETE FROM timetables WHERE id = :id')->execute([':id' => $slotId]);
            AuditLogService::log($pdo, $actor['id'], $actor['name'], $actor['role'], 'TIMETABLE_UPDATED', $slotId, "Removed timetable slot {$slotId}");
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return ['deletedId' => $slotId];
    }

    private function normalizeTime(string $t): string
    {
        $clean = trim($t);
        if (preg_match('/^\d{2}:\d{2}$/', $clean)) {
            return $clean . ':00';
        }
        if (preg_match('/^\d{2}:\d{2}:\d{2}$/', $clean)) {
            return $clean;
        }
        return '';
    }
}
