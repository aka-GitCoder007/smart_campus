<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\DashboardService;

final class DashboardController
{
    private DashboardService $service;

    public function __construct(?DashboardService $service = null)
    {
        $this->service = $service ?? new DashboardService();
    }

    public function adminDashboard(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getAdminDashboard([
                'departmentId' => $request->query('departmentId'),
                'dateFrom' => $request->query('dateFrom'),
                'dateTo' => $request->query('dateTo'),
            ]),
        ];
    }

    public function adminActivity(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getAdminActivity(
                (int) $request->query('page', '1'),
                (int) $request->query('limit', '50')
            ),
        ];
    }

    public function facultyDashboard(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getFacultyDashboard((string) $user['id'])];
    }

    public function facultyClasses(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getFacultyClasses((string) $user['id'])];
    }

    public function facultyClassDetails(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getFacultyClassDetails((string) $user['id'], (string) $request->param('subjectId'))];
    }

    public function facultyStudents(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getFacultyAssignedStudents(
                (string) $user['id'],
                $request->query('subjectId'),
                $request->query('search')
            ),
        ];
    }

    public function facultyStudentDetails(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getFacultyScopedStudentDetails((string) $user['id'], (string) $request->param('studentId'))];
    }

    public function studentSubjects(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getStudentSubjects((string) $user['id'])];
    }

    public function studentTimetable(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->getStudentTimetable((string) $user['id'], $request->query('day'))];
    }
}

