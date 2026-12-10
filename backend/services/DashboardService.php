<?php

declare(strict_types=1);

namespace SmartCampus\Services;

use PDO;
use SmartCampus\Core\ApiException;
use SmartCampus\Core\Database;

/**
 * Role-Specific Dashboards, Activity Logs & Portal Read Queries
 */
final class DashboardService
{
    /**
     * @param array<string, string|null> $filters
     * @return array<string, mixed>
     */
    public function getAdminDashboard(array $filters = []): array
    {
        $pdo = Database::getConnection();
        $deptFilter = (!empty($filters['departmentId']) && $filters['departmentId'] !== 'ALL') ? $filters['departmentId'] : null;

        $cfg = $pdo->query('SELECT institution_name, academic_term, low_attendance_threshold FROM system_config WHERE id = 1')->fetch();
        $threshold = (int) ($cfg['low_attendance_threshold'] ?? 75);

        $stuSql = "SELECT COUNT(*) FROM students WHERE status IN ('Active', 'Provisional')";
        $facSql = "SELECT COUNT(*) FROM faculty WHERE status = 'Active'";
        $crsSql = "SELECT COUNT(*) FROM courses WHERE status = 'Active'";
        $params = $deptFilter ? [':dept' => $deptFilter] : [];
        if ($deptFilter) {
            $stuSql .= ' AND department_id = :dept';
            $facSql .= ' AND department_id = :dept';
            $crsSql .= ' AND department_id = :dept';
        }

        $sStmt = $pdo->prepare($stuSql); $sStmt->execute($params);
        $fStmt = $pdo->prepare($facSql); $fStmt->execute($params);
        $cStmt = $pdo->prepare($crsSql); $cStmt->execute($params);
        $activeDepts = (int) $pdo->query("SELECT COUNT(*) FROM departments WHERE status = 'Active'")->fetchColumn();
        $openTickets = (int) $pdo->query("SELECT COUNT(*) FROM support_tickets WHERE status IN ('Open', 'In Progress')")->fetchColumn();

        // Valid institution-wide attendance ratio
        $attSql = "SELECT COUNT(*) AS rec, SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS pres
                   FROM attendance_records ar
                   INNER JOIN attendance_sessions sess ON sess.id = ar.session_id
                   INNER JOIN subjects sub ON sub.id = sess.subject_id
                   WHERE 1=1";
        $attParams = [];
        if ($deptFilter) { $attSql .= ' AND sub.department_id = :dept'; $attParams[':dept'] = $deptFilter; }
        if (!empty($filters['dateFrom'])) { $attSql .= ' AND sess.session_date >= :df'; $attParams[':df'] = $filters['dateFrom']; }
        if (!empty($filters['dateTo'])) { $attSql .= ' AND sess.session_date <= :dt'; $attParams[':dt'] = $filters['dateTo']; }
        $aStmt = $pdo->prepare($attSql);
        $aStmt->execute($attParams);
        $attRow = $aStmt->fetch();
        $rec = (int) ($attRow['rec'] ?? 0);
        $pres = (int) ($attRow['pres'] ?? 0);

        $enrByDept = $pdo->query(
            "SELECT d.id AS departmentId, d.code, d.name, COUNT(s.id) AS count
             FROM departments d
             LEFT JOIN students s ON s.department_id = d.id AND s.status <> 'Archived'
             GROUP BY d.id ORDER BY d.name ASC"
        )->fetchAll();

        $attByDept = $pdo->query(
            "SELECT d.id AS departmentId, d.code, d.name,
                    COUNT(ar.id) AS recorded,
                    SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS present
             FROM departments d
             LEFT JOIN subjects sub ON sub.department_id = d.id
             LEFT JOIN attendance_sessions sess ON sess.subject_id = sub.id
             LEFT JOIN attendance_records ar ON ar.session_id = sess.id
             GROUP BY d.id ORDER BY d.name ASC"
        )->fetchAll();
        $attByDept = array_map(static function (array $r): array {
            $recCount = (int) $r['recorded'];
            $presCount = (int) ($r['present'] ?? 0);
            return [
                'departmentId' => $r['departmentId'],
                'code' => $r['code'],
                'name' => $r['name'],
                'percentage' => $recCount > 0 ? round(($presCount / $recCount) * 100, 1) : 0,
                'recorded' => $recCount,
            ];
        }, $attByDept);

        $tktDist = $pdo->query('SELECT status, COUNT(*) AS count FROM support_tickets GROUP BY status')->fetchAll();
        $enrTrend = $pdo->query(
            "SELECT COALESCE(DATE_FORMAT(enrolled_at, '%Y-%m'), DATE_FORMAT(created_at, '%Y-%m')) AS period,
                    COUNT(*) AS count
             FROM students
             WHERE status <> 'Archived'
             GROUP BY period
             ORDER BY period ASC"
        )->fetchAll();
        $pendingApprovals = (int) $pdo->query("SELECT COUNT(*) FROM students WHERE status = 'Pending Approval'")->fetchColumn();
        $draftAnn = (int) $pdo->query("SELECT COUNT(*) FROM announcements WHERE status = 'Draft'")->fetchColumn();
        $todayName = date('l');
        $todayIso = date('Y-m-d');
        $missStmt = $pdo->prepare(
            "SELECT COUNT(*) FROM timetables t
             WHERE t.day = :day
               AND NOT EXISTS (
                   SELECT 1 FROM attendance_sessions a
                   WHERE a.subject_id = t.subject_id
                     AND a.session_date = :dt
                     AND a.session_slot = CONCAT(TIME_FORMAT(t.start_time, '%H:%i'), ' - ', TIME_FORMAT(t.end_time, '%H:%i'))
               )"
        );
        $missStmt->execute([':day' => $todayName, ':dt' => $todayIso]);
        $missingAtt = (int) $missStmt->fetchColumn();
        $recent = $pdo->query('SELECT id, actor_id AS actorId, actor, actor_role AS actorRole, action_type AS actionType, target_entity AS targetEntity, action, summary, created_at AS timestamp FROM activity_logs ORDER BY created_at DESC LIMIT 8')->fetchAll();

        return [
            'institutionName' => $cfg['institution_name'] ?? 'Smart Campus',
            'academicTerm' => $cfg['academic_term'] ?? 'Fall 2026',
            'threshold' => $threshold,
            'kpis' => [
                'activeStudents' => (int) $sStmt->fetchColumn(),
                'activeFaculty' => (int) $fStmt->fetchColumn(),
                'departments' => $activeDepts,
                'activeCourses' => (int) $cStmt->fetchColumn(),
                'overallAttendancePct' => $rec > 0 ? round(($pres / $rec) * 100, 1) : 0,
                'openSupportTickets' => $openTickets,
            ],
            'charts' => [
                'enrollmentByDepartment' => $enrByDept,
                'enrollmentTrend' => $enrTrend,
                'attendanceByDepartment' => $attByDept,
                'ticketDistribution' => $tktDist,
            ],
            'actionRequired' => [
                'pendingApprovalsCount' => $pendingApprovals,
                'unresolvedTicketsCount' => $openTickets,
                'draftAnnouncementsCount' => $draftAnn,
                'missingAttendanceCount' => $missingAtt,
            ],
            'recentActivity' => $recent,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getAdminActivity(int $page = 1, int $limit = 50): array
    {
        $pdo = Database::getConnection();
        $limit = max(1, min(200, $limit));
        $offset = (max(1, $page) - 1) * $limit;
        $stmt = $pdo->prepare(
            'SELECT id, actor_id AS actorId, actor, actor_role AS actorRole, action_type AS actionType,
                    target_entity AS targetEntity, action, summary, created_at AS timestamp
             FROM activity_logs ORDER BY created_at DESC LIMIT :lim OFFSET :off'
        );
        $stmt->bindValue(':lim', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll();
    }

    /**
     * @return array<string, mixed>
     */
    public function getFacultyDashboard(string $userId): array
    {
        $pdo = Database::getConnection();
        $facId = $this->resolveFacultyId($pdo, $userId);

        $clsStmt = $pdo->prepare('SELECT COUNT(*) FROM faculty_assignments WHERE faculty_id = :fid');
        $clsStmt->execute([':fid' => $facId]);
        $assignedClassesCount = (int) $clsStmt->fetchColumn();

        $stuStmt = $pdo->prepare(
            'SELECT COUNT(DISTINCT e.student_id)
             FROM enrollments e
             INNER JOIN faculty_assignments fa ON fa.subject_id = e.subject_id
             WHERE fa.faculty_id = :fid'
        );
        $stuStmt->execute([':fid' => $facId]);
        $assignedStudentsCount = (int) $stuStmt->fetchColumn();

        $draftListStmt = $pdo->prepare(
            "SELECT id, title, max_marks AS maxMarks
             FROM assessments
             WHERE faculty_id = :fid AND status = 'Draft'
             ORDER BY created_at DESC"
        );
        $draftListStmt->execute([':fid' => $facId]);
        $draftAssessments = $draftListStmt->fetchAll();
        $draftAssessmentsCount = count($draftAssessments);

        $todayName = date('l');
        $todayIso = date('Y-m-d');
        $schedStmt = $pdo->prepare(
            "SELECT t.id, t.day, TIME_FORMAT(t.start_time, '%H:%i') AS startTime, TIME_FORMAT(t.end_time, '%H:%i') AS endTime,
                    CONCAT(TIME_FORMAT(t.start_time, '%H:%i'), ' - ', TIME_FORMAT(t.end_time, '%H:%i')) AS slotLabel,
                    t.subject_id AS subjectId, sub.code AS subjectCode, sub.name AS subjectName,
                    c.code AS courseCode, t.semester, 'A' AS section, t.room,
                    EXISTS(SELECT 1 FROM attendance_sessions a WHERE a.subject_id = t.subject_id AND a.session_date = :dt AND a.session_slot = CONCAT(TIME_FORMAT(t.start_time, '%H:%i'), ' - ', TIME_FORMAT(t.end_time, '%H:%i'))) AS attendanceMarked
             FROM timetables t
             INNER JOIN subjects sub ON sub.id = t.subject_id
             LEFT JOIN courses c ON c.id = t.course_id
             WHERE t.faculty_id = :fid AND t.day = :day
             ORDER BY t.start_time ASC"
        );
        $schedStmt->execute([':dt' => $todayIso, ':fid' => $facId, ':day' => $todayName]);
        $todaysSchedule = array_map(static function (array $r): array {
            $r['attendanceMarked'] = (bool) $r['attendanceMarked'];
            return $r;
        }, $schedStmt->fetchAll());

        $pendingAttendance = array_values(array_filter($todaysSchedule, static fn (array $s): bool => !$s['attendanceMarked']));
        $pendingCount = count($pendingAttendance);

        $ovStmt = $pdo->prepare(
            "SELECT sub.id AS subjectId, sub.code AS subjectCode, sub.name AS subjectName,
                    COUNT(DISTINCT sess.id) AS sessionsCount,
                    COUNT(ar.id) AS totalRecords,
                    SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) AS presentRecords
             FROM faculty_assignments fa
             INNER JOIN subjects sub ON sub.id = fa.subject_id
             LEFT JOIN attendance_sessions sess ON sess.subject_id = sub.id
             LEFT JOIN attendance_records ar ON ar.session_id = sess.id
             WHERE fa.faculty_id = :fid
             GROUP BY sub.id, sub.code, sub.name
             ORDER BY sub.code ASC"
        );
        $ovStmt->execute([':fid' => $facId]);
        $classAttendanceOverview = array_map(static function (array $r): array {
            $tot = (int) $r['totalRecords'];
            $pres = (int) ($r['presentRecords'] ?? 0);
            return [
                'subjectId' => $r['subjectId'],
                'subjectCode' => $r['subjectCode'],
                'subjectName' => $r['subjectName'],
                'sessionsCount' => (int) $r['sessionsCount'],
                'averagePct' => $tot > 0 ? round(($pres / $tot) * 100, 1) : 0,
            ];
        }, $ovStmt->fetchAll());

        $recent = $pdo->query('SELECT id, actor, action, summary, created_at AS timestamp FROM activity_logs ORDER BY created_at DESC LIMIT 6')->fetchAll();

        return [
            'assignedClassesCount' => $assignedClassesCount,
            'assignedStudentsCount' => $assignedStudentsCount,
            'pendingAttendanceCount' => $pendingCount,
            'draftAssessmentsCount' => $draftAssessmentsCount,
            'todaysSchedule' => $todaysSchedule,
            'pendingAttendance' => $pendingAttendance,
            'draftAssessments' => $draftAssessments,
            'classAttendanceOverview' => $classAttendanceOverview,
            'recentActivity' => $recent,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getFacultyClasses(string $userId): array
    {
        $pdo = Database::getConnection();
        $facId = $this->resolveFacultyId($pdo, $userId);
        $stmt = $pdo->prepare(
            "SELECT fa.id, fa.faculty_id AS facultyId, fa.subject_id AS subjectId, fa.course_id AS courseId,
                    fa.semester, fa.section, sub.code AS subjectCode, sub.name AS subjectName, sub.credits,
                    c.code AS courseCode, c.name AS courseName,
                    (SELECT COUNT(*) FROM enrollments e WHERE e.subject_id = fa.subject_id) AS enrolledCount,
                    (SELECT COUNT(*) FROM attendance_sessions att WHERE att.subject_id = fa.subject_id) AS sessionsConducted,
                    (SELECT COUNT(*) FROM assessments asm WHERE asm.subject_id = fa.subject_id AND asm.faculty_id = fa.faculty_id) AS assessmentsCount,
                    (SELECT COUNT(*) FROM assessments asm WHERE asm.subject_id = fa.subject_id AND asm.faculty_id = fa.faculty_id AND asm.status = 'Draft') AS draftAssessmentsCount,
                    (SELECT ROUND(COALESCE(SUM(CASE WHEN ar.status = 'Present' THEN 1 ELSE 0 END) * 100.0 / NULLIF(COUNT(ar.id), 0), 0), 1)
                     FROM attendance_sessions sess
                     INNER JOIN attendance_records ar ON ar.session_id = sess.id
                     WHERE sess.subject_id = fa.subject_id) AS averageAttendance
             FROM faculty_assignments fa
             INNER JOIN subjects sub ON sub.id = fa.subject_id
             INNER JOIN courses c ON c.id = fa.course_id
             WHERE fa.faculty_id = :fid"
        );
        $stmt->execute([':fid' => $facId]);
        $rows = $stmt->fetchAll();

        $ttStmt = $pdo->prepare(
            "SELECT subject_id AS subjectId, day, TIME_FORMAT(start_time, '%H:%i') AS startTime,
                    TIME_FORMAT(end_time, '%H:%i') AS endTime, room
             FROM timetables
             WHERE faculty_id = :fid
             ORDER BY FIELD(day, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'), start_time ASC"
        );
        $ttStmt->execute([':fid' => $facId]);
        $schedBySubject = [];
        foreach ($ttStmt->fetchAll() as $slot) {
            $sid = $slot['subjectId'];
            unset($slot['subjectId']);
            $schedBySubject[$sid][] = $slot;
        }

        return array_map(static function (array $r) use ($schedBySubject): array {
            $r['enrolledCount'] = (int) $r['enrolledCount'];
            $r['sessionsConducted'] = (int) $r['sessionsConducted'];
            $r['assessmentsCount'] = (int) $r['assessmentsCount'];
            $r['draftAssessmentsCount'] = (int) $r['draftAssessmentsCount'];
            $r['averageAttendance'] = (float) ($r['averageAttendance'] ?? 0);
            $r['weeklySchedule'] = $schedBySubject[$r['subjectId']] ?? [];
            return $r;
        }, $rows);
    }

    /**
     * @return array<string, mixed>
     */
    public function getFacultyClassDetails(string $userId, string $subjectId): array
    {
        $pdo = Database::getConnection();
        $facId = $this->resolveFacultyId($pdo, $userId);
        $own = $pdo->prepare('SELECT * FROM faculty_assignments WHERE faculty_id = :fid AND subject_id = :sid LIMIT 1');
        $own->execute([':fid' => $facId, ':sid' => $subjectId]);
        $assignment = $own->fetch();
        if (!$assignment) {
            throw ApiException::forbidden('Unauthorized: this class is not assigned to your faculty profile.');
        }

        $subStmt = $pdo->prepare('SELECT * FROM subjects WHERE id = :id LIMIT 1');
        $subStmt->execute([':id' => $subjectId]);
        $stuStmt = $pdo->prepare('SELECT s.id, s.name, s.roll_number AS rollNumber, s.email, s.semester, s.status FROM enrollments e INNER JOIN students s ON s.id = e.student_id WHERE e.subject_id = :sid ORDER BY s.roll_number ASC');
        $stuStmt->execute([':sid' => $subjectId]);

        return [
            'assignment' => $assignment,
            'subject' => $subStmt->fetch(),
            'enrolledStudents' => $stuStmt->fetchAll(),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getFacultyAssignedStudents(string $userId, ?string $subjectId = null, ?string $search = null): array
    {
        $pdo = Database::getConnection();
        $facId = $this->resolveFacultyId($pdo, $userId);
        $sql = 'SELECT DISTINCT s.id, s.name, s.roll_number AS rollNumber, s.email, s.semester, s.status,
                       d.name AS departmentName, c.code AS courseCode
                FROM students s
                INNER JOIN departments d ON d.id = s.department_id
                INNER JOIN courses c ON c.id = s.course_id
                INNER JOIN enrollments e ON e.student_id = s.id
                INNER JOIN faculty_assignments fa ON fa.subject_id = e.subject_id
                WHERE fa.faculty_id = :fid';
        $params = [':fid' => $facId];

        if ($subjectId !== null && $subjectId !== '' && $subjectId !== 'ALL') {
            $sql .= ' AND fa.subject_id = :sid';
            $params[':sid'] = $subjectId;
        }
        if ($search !== null && $search !== '') {
            $sql .= ' AND (LOWER(s.name) LIKE :q1 OR LOWER(s.roll_number) LIKE :q2)';
            $q = '%' . strtolower(trim($search)) . '%';
            $params[':q1'] = $q;
            $params[':q2'] = $q;
        }
        $sql .= ' ORDER BY s.roll_number ASC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    /**
     * @return array<string, mixed>
     */
    public function getFacultyScopedStudentDetails(string $userId, string $studentId): array
    {
        $pdo = Database::getConnection();
        $facId = $this->resolveFacultyId($pdo, $userId);
        $relStmt = $pdo->prepare(
            'SELECT e.subject_id FROM enrollments e
             INNER JOIN faculty_assignments fa ON fa.subject_id = e.subject_id
             WHERE fa.faculty_id = :fid AND e.student_id = :sid'
        );
        $relStmt->execute([':fid' => $facId, ':sid' => $studentId]);
        $relevant = $relStmt->fetchAll(PDO::FETCH_COLUMN);
        if (empty($relevant)) {
            throw ApiException::forbidden('Unauthorized: student is not enrolled in any of your assigned classes.');
        }

        $stuStmt = $pdo->prepare('SELECT id, name, roll_number AS rollNumber, semester, status FROM students WHERE id = :id LIMIT 1');
        $stuStmt->execute([':id' => $studentId]);
        return [
            'academicIdentity' => $stuStmt->fetch(),
            'relevantSubjectIds' => $relevant,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getStudentSubjects(string $userId): array
    {
        $pdo = Database::getConnection();
        $stuId = $this->resolveStudentId($pdo, $userId);
        $stmt = $pdo->prepare(
            "SELECT sub.id, sub.code, sub.name, sub.semester, sub.credits, sub.subject_type AS subjectType, sub.overview,
                    c.code AS courseCode,
                    COALESCE((SELECT f.name FROM faculty_assignments fa INNER JOIN faculty f ON f.id = fa.faculty_id WHERE fa.subject_id = sub.id LIMIT 1), 'Unassigned') AS facultyName
             FROM enrollments e
             INNER JOIN subjects sub ON sub.id = e.subject_id
             INNER JOIN courses c ON c.id = sub.course_id
             WHERE e.student_id = :sid
             ORDER BY sub.code ASC"
        );
        $stmt->execute([':sid' => $stuId]);
        return $stmt->fetchAll();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function getStudentTimetable(string $userId, ?string $day = null): array
    {
        $pdo = Database::getConnection();
        $stuStmt = $pdo->prepare('SELECT course_id, semester FROM students WHERE user_id = :uid LIMIT 1');
        $stuStmt->execute([':uid' => $userId]);
        $stu = $stuStmt->fetch();
        if (!$stu) {
            throw ApiException::notFound('Student profile not found.');
        }

        $sql = "SELECT t.id, t.day, TIME_FORMAT(t.start_time, '%H:%i') AS startTime, TIME_FORMAT(t.end_time, '%H:%i') AS endTime,
                       t.subject_id AS subjectId, sub.code AS subjectCode, sub.name AS subjectName,
                       t.faculty_id AS facultyId, f.name AS facultyName, t.room, t.course_id AS courseId, t.semester
                FROM timetables t
                INNER JOIN subjects sub ON sub.id = t.subject_id
                INNER JOIN faculty f ON f.id = t.faculty_id
                WHERE t.course_id = :cid AND t.semester = :sem";
        $params = [':cid' => $stu['course_id'], ':sem' => (int) $stu['semester']];
        if ($day !== null && $day !== '') {
            $sql .= ' AND t.day = :day';
            $params[':day'] = $day;
        }
        $sql .= " ORDER BY FIELD(t.day, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), t.start_time ASC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    private function resolveStudentId(PDO $pdo, string $userId): string
    {
        $stmt = $pdo->prepare('SELECT id FROM students WHERE user_id = :uid LIMIT 1');
        $stmt->execute([':uid' => $userId]);
        $id = $stmt->fetchColumn();
        if ($id === false) throw ApiException::notFound('Student profile not found.');
        return (string) $id;
    }

    private function resolveFacultyId(PDO $pdo, string $userId): string
    {
        $stmt = $pdo->prepare('SELECT id FROM faculty WHERE user_id = :uid LIMIT 1');
        $stmt->execute([':uid' => $userId]);
        $id = $stmt->fetchColumn();
        if ($id === false) throw ApiException::notFound('Faculty profile not found.');
        return (string) $id;
    }
}

