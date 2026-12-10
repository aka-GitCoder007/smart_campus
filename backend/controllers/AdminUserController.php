<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\ClassService;
use SmartCampus\Services\FacultyService;
use SmartCampus\Services\StudentService;

/**
 * Admin User & Class Cohort Controller (Batch B)
 */
final class AdminUserController
{
    private StudentService $students;
    private FacultyService $faculty;
    private ClassService $classes;

    public function __construct(?StudentService $students = null, ?FacultyService $faculty = null, ?ClassService $classes = null)
    {
        $this->students = $students ?? new StudentService();
        $this->faculty = $faculty ?? new FacultyService();
        $this->classes = $classes ?? new ClassService();
    }

    public function listClasses(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->classes->listClasses()];
    }

    public function createClass(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Class created.', 'data' => $this->classes->createClass($request->getBody(), $actor)];
    }

    public function listStudents(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->students->listAll([
                'departmentId' => $request->query('departmentId'),
                'courseId' => $request->query('courseId'),
                'semester' => $request->query('semester'),
                'status' => $request->query('status'),
                'search' => $request->query('search'),
                'page' => $request->query('page'),
                'limit' => $request->query('limit'),
            ]),
        ];
    }

    public function createStudent(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Student created.', 'data' => $this->students->create($request->getBody(), $actor)];
    }

    public function getStudent(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->students->getFullDetails((string) $request->param('id'))];
    }

    public function updateStudent(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Student updated.', 'data' => $this->students->update((string) $request->param('id'), $request->getBody(), $actor)];
    }

    public function setStudentStatus(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Student status updated.', 'data' => $this->students->setStatus((string) $request->param('id'), (string) $request->input('status', ''), $actor)];
    }

    public function listFaculty(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->faculty->listAll([
                'departmentId' => $request->query('departmentId'),
                'status' => $request->query('status'),
                'search' => $request->query('search'),
                'page' => $request->query('page'),
                'limit' => $request->query('limit'),
            ]),
        ];
    }

    public function createFaculty(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 201, 'message' => 'Faculty created.', 'data' => $this->faculty->create($request->getBody(), $actor)];
    }

    public function getFaculty(Request $request): array
    {
        return ['status' => 200, 'message' => 'OK', 'data' => $this->faculty->getProfile((string) $request->param('id'))];
    }

    public function updateFaculty(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Faculty updated.', 'data' => $this->faculty->update((string) $request->param('id'), $request->getBody(), $actor)];
    }

    public function setFacultyStatus(Request $request): array
    {
        $actor = AuthMiddleware::currentUser() ?? [];
        return ['status' => 200, 'message' => 'Faculty status updated.', 'data' => $this->faculty->setStatus((string) $request->param('id'), (string) $request->input('status', ''), $actor)];
    }
}

