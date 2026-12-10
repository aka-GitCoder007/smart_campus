<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Database;
use SmartCampus\Core\Request;

/**
 * Public Bootstrap Controller
 * Serves read-only non-sensitive institutional metadata for Login & Registration screens.
 */
final class PublicController
{
    /**
     * GET /api/public/system-config (and /api/public/config alias)
     * @return array<string, mixed>
     */
    public function systemConfig(Request $request): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->query(
            'SELECT institution_name, institution_code, academic_term, low_attendance_threshold,
                    allow_student_self_registration, require_student_approval,
                    allow_faculty_create_assessment, allow_faculty_publish_results,
                    allow_faculty_attendance_edit, allow_faculty_announcement_publish,
                    allow_faculty_campus_wide_announcements
             FROM system_config
             WHERE id = 1
             LIMIT 1'
        );
        $row = $stmt->fetch();

        $data = $row ? [
            'institutionName' => $row['institution_name'],
            'institutionCode' => $row['institution_code'],
            'academicTerm' => $row['academic_term'],
            'lowAttendanceThreshold' => (int) $row['low_attendance_threshold'],
            'allowStudentSelfRegistration' => (bool) $row['allow_student_self_registration'],
            'requireStudentApproval' => (bool) $row['require_student_approval'],
            'allowFacultyCreateAssessment' => (bool) $row['allow_faculty_create_assessment'],
            'allowFacultyPublishResults' => (bool) $row['allow_faculty_publish_results'],
            'allowFacultyAttendanceEdit' => (bool) $row['allow_faculty_attendance_edit'],
            'allowFacultyAnnouncementPublish' => (bool) $row['allow_faculty_announcement_publish'],
            'allowFacultyCampusWideAnnouncements' => (bool) $row['allow_faculty_campus_wide_announcements'],
        ] : [
            'institutionName' => 'Smart Campus',
            'institutionCode' => 'SC',
            'academicTerm' => 'Fall 2026',
            'lowAttendanceThreshold' => 75,
            'allowStudentSelfRegistration' => true,
            'requireStudentApproval' => false,
        ];

        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $data,
        ];
    }

    /**
     * GET /api/public/departments
     * @return array<string, mixed>
     */
    public function departments(Request $request): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            "SELECT id, code, name FROM departments WHERE status = 'Active' ORDER BY name ASC"
        );
        $stmt->execute();

        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $stmt->fetchAll(),
        ];
    }

    /**
     * GET /api/public/courses
     * @return array<string, mixed>
     */
    public function courses(Request $request): array
    {
        $pdo = Database::getConnection();
        $stmt = $pdo->prepare(
            "SELECT id, code, name, department_id AS departmentId, duration_years AS durationYears, total_semesters AS totalSemesters
             FROM courses
             WHERE status = 'Active'
             ORDER BY name ASC"
        );
        $stmt->execute();

        $rows = array_map(static function (array $row): array {
            $row['durationYears'] = (int) $row['durationYears'];
            $row['totalSemesters'] = (int) $row['totalSemesters'];
            return $row;
        }, $stmt->fetchAll());

        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $rows,
        ];
    }
}

