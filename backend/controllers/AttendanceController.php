<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\AttendanceService;

/**
 * Attendance Controller (Student, Faculty, Admin)
 */
final class AttendanceController
{
    private AttendanceService $service;

    public function __construct(?AttendanceService $service = null)
    {
        $this->service = $service ?? new AttendanceService();
    }

    public function studentRecords(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getStudentRecords((string) $user['id'], [
                'subjectId' => $request->query('subjectId'),
                'status' => $request->query('status'),
                'dateFrom' => $request->query('dateFrom'),
                'dateTo' => $request->query('dateTo'),
            ]),
        ];
    }

    public function studentSummary(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getStudentSummary((string) $user['id'], [
                'subjectId' => $request->query('subjectId'),
                'dateFrom' => $request->query('dateFrom'),
                'dateTo' => $request->query('dateTo'),
            ]),
        ];
    }

    public function facultySessions(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getFacultyClassSessions(
                (string) $user['id'],
                (string) $request->query('subjectId', ''),
                (string) $request->query('date', '')
            ),
        ];
    }

    public function facultySessionRecords(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getFacultySessionRecords(
                (string) $user['id'],
                (string) $request->query('subjectId', ''),
                (string) $request->query('date', ''),
                (string) $request->query('sessionSlot', '')
            ),
        ];
    }

    public function facultySaveSession(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'Attendance saved.',
            'data' => $this->service->saveFacultySessionRecords((string) $user['id'], $request->getBody(), $user),
        ];
    }

    public function adminSummary(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getInstitutionSummary([
                'departmentId' => $request->query('departmentId'),
                'subjectId' => $request->query('subjectId'),
                'dateFrom' => $request->query('dateFrom'),
                'dateTo' => $request->query('dateTo'),
            ]),
        ];
    }

    public function adminSessionDetails(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getSessionDetails((string) $request->param('sessionId')),
        ];
    }

    public function adminCorrect(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'Attendance record corrected.',
            'data' => $this->service->adminCorrectRecord((string) $request->param('sessionId'), $request->getBody(), $user),
        ];
    }
}

