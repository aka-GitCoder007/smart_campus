<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\DepartmentService;

/**
 * Admin Academic Structure Controller (Batch A: Departments, Courses, Subjects)
 */
final class AcademicStructureController
{
    private DepartmentService $service;

    public function __construct(?DepartmentService $service = null)
    {
        $this->service = $service ?? new DepartmentService();
    }

    public function listDepartments(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->listDepartments()];
    }

    public function createDepartment(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Department created.', 'data' => $this->service->createDepartment($request->getBody(), $actor)];
    }

    public function updateDepartment(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Department updated.', 'data' => $this->service->updateDepartment((string) $request->param('id'), $request->getBody(), $actor)];
    }

    public function archiveDepartment(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Department archived.', 'data' => $this->service->archiveDepartment((string) $request->param('id'), $actor)];
    }

    public function listCourses(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->service->listCourses()];
    }

    public function createCourse(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Course created.', 'data' => $this->service->createCourse($request->getBody(), $actor)];
    }

    public function updateCourse(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Course updated.', 'data' => $this->service->updateCourse((string) $request->param('id'), $request->getBody(), $actor)];
    }

    public function archiveCourse(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Course archived.', 'data' => $this->service->archiveCourse((string) $request->param('id'), $actor)];
    }

    public function listSubjects(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->listSubjects([
                'courseId' => $request->query('courseId'),
                'semester' => $request->query('semester'),
            ]),
        ];
    }

    public function createSubject(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Subject created.', 'data' => $this->service->createSubject($request->getBody(), $actor)];
    }

    public function updateSubject(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Subject updated.', 'data' => $this->service->updateSubject((string) $request->param('id'), $request->getBody(), $actor)];
    }

    public function archiveSubject(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Subject archived.', 'data' => $this->service->archiveSubject((string) $request->param('id'), $actor)];
    }
}

