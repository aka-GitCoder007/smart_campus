<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\AcademicOperationsService;

/**
 * Admin Academic Operations Controller (Batch C: Assignments, Enrollments, Timetables)
 */
final class AcademicOperationsController
{
    private AcademicOperationsService $service;

    public function __construct(?AcademicOperationsService $service = null)
    {
        $this->service = $service ?? new AcademicOperationsService();
    }

    public function assignFaculty(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Faculty assigned.', 'data' => $this->service->assignFaculty($request->getBody(), $actor)];
    }

    public function removeAssignment(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Assignment removed.', 'data' => $this->service->removeAssignment((string) $request->param('id'), $actor)];
    }

    public function listEnrollments(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->listEnrollments()];
    }

    public function addEnrollment(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Enrollment added.', 'data' => $this->service->addEnrollment($request->getBody(), $actor)];
    }

    public function removeEnrollment(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Enrollment removed.', 'data' => $this->service->removeEnrollment((string) $request->param('id'), $actor)];
    }

    public function listTimetable(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->listTimetable([
                'courseId' => $request->query('courseId'),
                'semester' => $request->query('semester'),
                'facultyId' => $request->query('facultyId'),
                'day' => $request->query('day'),
            ]),
        ];
    }

    public function createTimetableSlot(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Timetable slot created.', 'data' => $this->service->saveTimetableSlot($request->getBody(), null, $actor)];
    }

    public function updateTimetableSlot(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Timetable slot updated.', 'data' => $this->service->saveTimetableSlot($request->getBody(), (string) $request->param('id'), $actor)];
    }

    public function removeTimetableSlot(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Timetable slot removed.', 'data' => $this->service->removeTimetableSlot((string) $request->param('id'), $actor)];
    }
}

