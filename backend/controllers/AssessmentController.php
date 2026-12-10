<?php

declare(strict_types=1);

namespace SmartCampus\Controllers;

use SmartCampus\Core\Request;
use SmartCampus\Middleware\AuthMiddleware;
use SmartCampus\Services\AssessmentService;

/**
 * Assessments & Marks Controller (Student, Faculty, Admin)
 */
final class AssessmentController
{
    private AssessmentService $service;

    public function __construct(?AssessmentService $service = null)
    {
        $this->service = $service ?? new AssessmentService();
    }

    public function studentMarks(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getStudentPublishedMarks((string) $user['id'], [
                'semester' => $request->query('semester'),
                'assessmentName' => $request->query('assessmentName'),
            ]),
        ];
    }

    public function facultyAssessments(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->listAssessments((string) $user['id'], [
                'subjectId' => $request->query('subjectId'),
                'status' => $request->query('status'),
            ]),
        ];
    }

    public function facultyCreateAssessment(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 201,
            'message' => 'Assessment created.',
            'data' => $this->service->createAssessment((string) $user['id'], $request->getBody()),
        ];
    }

    public function facultyMarksEntry(Request $request): array
    {
        $user = AuthMiddleware::currentUser();
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->getAssessmentMarksEntry((string) $user['id'], (string) $request->param('id')),
        ];
    }

    public function facultySaveMarks(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'Draft marks saved.',
            'data' => $this->service->saveMarksDraft((string) $user['id'], (string) $request->param('id'), $request->getBody(), $user),
        ];
    }

    public function facultyPublish(Request $request): array
    {
        $user = AuthMiddleware::currentUser() ?? [];
        return [
            'status' => 200,
            'message' => 'Results published.',
            'data' => $this->service->publishResults((string) $user['id'], (string) $request->param('id'), $user),
        ];
    }

    public function adminAssessments(Request $request): array
    {
        return [
            'status' => 200,
            'message' => 'OK',
            'data' => $this->service->listAssessments(null, [
                'subjectId' => $request->query('subjectId'),
                'status' => $request->query('status'),
            ]),
        ];
    }

    public function adminCreateAssessment(Request $request): array
    {
        return [
            'status' => 201,
            'message' => 'Assessment created.',
            'data' => $this->service->createAssessment(null, $request->getBody()),
        ];
    }
}

