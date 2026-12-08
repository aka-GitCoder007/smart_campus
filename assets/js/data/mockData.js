import { ROLES, TICKET_STATUS, DEFAULT_SYSTEM_CONFIG } from '../config/constants.js';

/**
 * Centralized Relational Mock Dataset — Smart Campus
 * Fictional placeholder institutional data only.
 * No real passwords, real personal data, or real university affiliations.
 */
export function createInitialMockData() {
  return {
    meta: {
      schemaVersion: 6,
      lastResetAt: '2026-12-01T08:00:00Z'
    },

    systemConfig: {
      ...DEFAULT_SYSTEM_CONFIG
    },

    users: [
      {
        id: 'USR-STU-001',
        role: ROLES.STUDENT,
        name: 'Aarav Mehta',
        email: 'student@smartcampus.demo',
        institutionalId: 'HITS-2024-0101',
        status: 'Active',
        avatarColor: '#4F46E5',
        demoLabel: 'Demo Student — Aarav Mehta (CSE Sem 5)'
      },
      {
        id: 'USR-FAC-001',
        role: ROLES.FACULTY,
        name: 'Dr. Kavita Nair',
        email: 'faculty@smartcampus.demo',
        institutionalId: 'FAC-CS-204',
        status: 'Active',
        avatarColor: '#7C3AED',
        demoLabel: 'Demo Faculty — Dr. Kavita Nair (CSE)'
      },
      {
        id: 'USR-ADM-001',
        role: ROLES.ADMIN,
        name: 'Rohan Deshmukh',
        email: 'admin@smartcampus.demo',
        institutionalId: 'ADM-001',
        status: 'Active',
        avatarColor: '#0F172A',
        demoLabel: 'Demo Administrator — Rohan Deshmukh'
      }
    ],

    departments: [
      {
        id: 'DEPT-CS',
        code: 'CSE',
        name: 'Computer Science & Engineering',
        headName: 'Dr. Kavita Nair',
        email: 'cse.office@campus.edu.sim',
        phone: '+1 (555) 210-4100',
        building: 'Turing Innovation Block, Floor 3',
        status: 'Active'
      },
      {
        id: 'DEPT-EC',
        code: 'ECE',
        name: 'Electronics & Communication',
        headName: 'Prof. Vikramaditya Rao',
        email: 'ece.office@campus.edu.sim',
        phone: '+1 (555) 210-4200',
        building: 'Maxwell Engineering Wing, Floor 2',
        status: 'Active'
      },
      {
        id: 'DEPT-BA',
        code: 'BBA',
        name: 'School of Business & Management',
        headName: 'Dr. Elena Rostova',
        email: 'bba.office@campus.edu.sim',
        phone: '+1 (555) 210-4300',
        building: 'Founders Pavilion, Floor 1',
        status: 'Active'
      },
      {
        id: 'DEPT-ME',
        code: 'ME',
        name: 'Mechanical & Automation',
        headName: 'Prof. Siddharth Kulkarni',
        email: 'me.office@campus.edu.sim',
        phone: '+1 (555) 210-4400',
        building: 'Workshop Complex, Block B',
        status: 'Active'
      }
    ],

    courses: [
      {
        id: 'CRS-BTCS',
        code: 'B.Tech CSE',
        name: 'Bachelor of Technology in Computer Science',
        departmentId: 'DEPT-CS',
        durationYears: 4,
        totalSemesters: 8,
        status: 'Active'
      },
      {
        id: 'CRS-BTEC',
        code: 'B.Tech ECE',
        name: 'Bachelor of Technology in Electronics',
        departmentId: 'DEPT-EC',
        durationYears: 4,
        totalSemesters: 8,
        status: 'Active'
      },
      {
        id: 'CRS-BBA',
        code: 'BBA',
        name: 'Bachelor of Business Administration',
        departmentId: 'DEPT-BA',
        durationYears: 3,
        totalSemesters: 6,
        status: 'Active'
      },
      {
        id: 'CRS-BTME',
        code: 'B.Tech ME',
        name: 'Bachelor of Technology in Mechanical Engineering',
        departmentId: 'DEPT-ME',
        durationYears: 4,
        totalSemesters: 8,
        status: 'Active'
      }
    ],

    subjects: [
      {
        id: 'SUB-CS501',
        code: 'CS-501',
        name: 'Database Management Systems',
        courseId: 'CRS-BTCS',
        departmentId: 'DEPT-CS',
        semester: 5,
        credits: 4,
        subjectType: 'Core',
        status: 'Active',
        maxInternalMarks: 30,
        maxFinalMarks: 70,
        overview: 'Relational modeling, normalization, SQL query optimization, transactions, concurrency control, and distributed indexing.'
      },
      {
        id: 'SUB-CS502',
        code: 'CS-502',
        name: 'Computer Networks',
        courseId: 'CRS-BTCS',
        departmentId: 'DEPT-CS',
        semester: 5,
        credits: 4,
        subjectType: 'Core',
        status: 'Active',
        maxInternalMarks: 30,
        maxFinalMarks: 70,
        overview: 'Layered network architectures, TCP/IP congestion control, routing protocols, DNS, and socket-level transport reliability.'
      },
      {
        id: 'SUB-CS503',
        code: 'CS-503',
        name: 'Software Engineering & Agile Systems',
        courseId: 'CRS-BTCS',
        departmentId: 'DEPT-CS',
        semester: 5,
        credits: 3,
        subjectType: 'Core',
        status: 'Active',
        maxInternalMarks: 30,
        maxFinalMarks: 70,
        overview: 'Requirements engineering, modular software architecture, iterative sprints, automated testing, and maintainability practices.'
      },
      {
        id: 'SUB-CS504',
        code: 'CS-504',
        name: 'Operating Systems Architecture',
        courseId: 'CRS-BTCS',
        departmentId: 'DEPT-CS',
        semester: 5,
        credits: 4,
        subjectType: 'Core',
        status: 'Active',
        maxInternalMarks: 30,
        maxFinalMarks: 70,
        overview: 'Process scheduling, deadlocks, virtual memory paging, file system design, and kernel synchronization primitives.'
      },
      {
        id: 'SUB-EC301',
        code: 'EC-301',
        name: 'Digital Signal Processing',
        courseId: 'CRS-BTEC',
        departmentId: 'DEPT-EC',
        semester: 3,
        credits: 4,
        subjectType: 'Core',
        status: 'Active',
        maxInternalMarks: 30,
        maxFinalMarks: 70
      },
      {
        id: 'SUB-BA301',
        code: 'BA-301',
        name: 'Organizational Behavior & Leadership',
        courseId: 'CRS-BBA',
        departmentId: 'DEPT-BA',
        semester: 3,
        credits: 3,
        subjectType: 'Core',
        status: 'Active',
        maxInternalMarks: 30,
        maxFinalMarks: 70
      }
    ],

    classes: [
      { id: 'CLS-001', code: 'CSE-S5-A-501', courseId: 'CRS-BTCS', semester: 5, section: 'A', subjectId: 'SUB-CS501', academicSession: 'Fall 2026', status: 'Active' },
      { id: 'CLS-002', code: 'CSE-S5-A-502', courseId: 'CRS-BTCS', semester: 5, section: 'A', subjectId: 'SUB-CS502', academicSession: 'Fall 2026', status: 'Active' },
      { id: 'CLS-003', code: 'CSE-S5-A-503', courseId: 'CRS-BTCS', semester: 5, section: 'A', subjectId: 'SUB-CS503', academicSession: 'Fall 2026', status: 'Active' },
      { id: 'CLS-004', code: 'CSE-S5-A-504', courseId: 'CRS-BTCS', semester: 5, section: 'A', subjectId: 'SUB-CS504', academicSession: 'Fall 2026', status: 'Active' },
      { id: 'CLS-005', code: 'ECE-S3-A-301', courseId: 'CRS-BTEC', semester: 3, section: 'A', subjectId: 'SUB-EC301', academicSession: 'Fall 2026', status: 'Active' },
      { id: 'CLS-006', code: 'BBA-S3-A-301', courseId: 'CRS-BBA', semester: 3, section: 'A', subjectId: 'SUB-BA301', academicSession: 'Fall 2026', status: 'Active' }
    ],

    students: [
      {
        id: 'STU-001',
        userId: 'USR-STU-001',
        name: 'Aarav Mehta',
        email: 'student@smartcampus.demo',
        rollNumber: 'CSE-24-0101',
        registrationNumber: 'REG-2024-88101',
        academicSession: '2026–2027 (Fall)',
        departmentId: 'DEPT-CS',
        courseId: 'CRS-BTCS',
        semester: 5,
        dateOfBirth: '2005-04-16',
        phone: '+1 (555) 301-1101',
        address: '42 Maple Residence Hall, North Campus',
        emergencyContact: 'Neha Mehta (+1 555-301-9901)',
        status: 'Active',
        enrolledAt: '2024-08-12'
      },
      {
        id: 'STU-002',
        userId: null,
        name: 'Diya Sharma',
        email: 'diya.sharma@campus.edu.sim',
        rollNumber: 'CSE-24-0102',
        departmentId: 'DEPT-CS',
        courseId: 'CRS-BTCS',
        semester: 5,
        phone: '+1 (555) 301-1102',
        address: '18 Cedar Court, West Campus',
        emergencyContact: 'Rajesh Sharma (+1 555-301-9902)',
        status: 'Active',
        enrolledAt: '2024-08-12'
      },
      {
        id: 'STU-003',
        userId: null,
        name: 'Liam O’Connor',
        email: 'liam.oconnor@campus.edu.sim',
        rollNumber: 'CSE-24-0103',
        departmentId: 'DEPT-CS',
        courseId: 'CRS-BTCS',
        semester: 5,
        phone: '+1 (555) 301-1103',
        address: '77 Oakwood Lane, South Block',
        emergencyContact: 'Claire O’Connor (+1 555-301-9903)',
        status: 'Active',
        enrolledAt: '2024-08-12'
      },
      {
        id: 'STU-004',
        userId: null,
        name: 'Maya Lin',
        email: 'maya.lin@campus.edu.sim',
        rollNumber: 'CSE-24-0104',
        departmentId: 'DEPT-CS',
        courseId: 'CRS-BTCS',
        semester: 5,
        phone: '+1 (555) 301-1104',
        address: '12 Pinecrest Hostel, Room 204',
        emergencyContact: 'Wei Lin (+1 555-301-9904)',
        status: 'Active',
        enrolledAt: '2024-08-12'
      },
      {
        id: 'STU-005',
        userId: null,
        name: 'Kabir Verma',
        email: 'kabir.verma@campus.edu.sim',
        rollNumber: 'ECE-25-0201',
        departmentId: 'DEPT-EC',
        courseId: 'CRS-BTEC',
        semester: 3,
        phone: '+1 (555) 301-1201',
        address: '05 Birch Avenue, East Campus',
        emergencyContact: 'Anil Verma (+1 555-301-9921)',
        status: 'Active',
        enrolledAt: '2025-08-10'
      },
      {
        id: 'STU-006',
        userId: null,
        name: 'Sophia Alvarez',
        email: 'sophia.alvarez@campus.edu.sim',
        rollNumber: 'BBA-25-0301',
        departmentId: 'DEPT-BA',
        courseId: 'CRS-BBA',
        semester: 3,
        phone: '+1 (555) 301-1301',
        address: '29 Horizon Suites, Apt 3B',
        emergencyContact: 'Carlos Alvarez (+1 555-301-9931)',
        status: 'Active',
        enrolledAt: '2025-08-11'
      },
      {
        id: 'STU-007',
        userId: null,
        name: 'Ethan Brooks',
        email: 'ethan.brooks@campus.edu.sim',
        rollNumber: 'CSE-24-0105',
        departmentId: 'DEPT-CS',
        courseId: 'CRS-BTCS',
        semester: 5,
        phone: '+1 (555) 301-1105',
        address: '91 Elm Street, North Campus',
        emergencyContact: 'Laura Brooks (+1 555-301-9905)',
        status: 'Inactive',
        enrolledAt: '2024-08-12'
      }
    ],

    faculty: [
      {
        id: 'FAC-001',
        userId: 'USR-FAC-001',
        facultyCode: 'FAC-CS-204',
        name: 'Dr. Kavita Nair',
        email: 'faculty@smartcampus.demo',
        departmentId: 'DEPT-CS',
        designation: 'Associate Professor',
        phone: '+1 (555) 410-2001',
        officeRoom: 'Turing Block, Room 312',
        officeHours: 'Mon & Wed, 3:00 PM – 4:30 PM',
        specialization: 'Distributed Databases & Software Architecture',
        status: 'Active'
      },
      {
        id: 'FAC-002',
        userId: null,
        facultyCode: 'FAC-CS-209',
        name: 'Prof. Marcus Vance',
        email: 'marcus.vance@campus.edu.sim',
        departmentId: 'DEPT-CS',
        designation: 'Assistant Professor',
        phone: '+1 (555) 410-2002',
        officeRoom: 'Turing Block, Room 318',
        status: 'Active'
      },
      {
        id: 'FAC-003',
        userId: null,
        facultyCode: 'FAC-EC-112',
        name: 'Prof. Vikramaditya Rao',
        email: 'vikram.rao@campus.edu.sim',
        departmentId: 'DEPT-EC',
        designation: 'Professor & HoD',
        phone: '+1 (555) 410-2003',
        officeRoom: 'Maxwell Wing, Room 201',
        status: 'Active'
      },
      {
        id: 'FAC-004',
        userId: null,
        facultyCode: 'FAC-BA-105',
        name: 'Dr. Elena Rostova',
        email: 'elena.rostova@campus.edu.sim',
        departmentId: 'DEPT-BA',
        designation: 'Professor & Dean',
        phone: '+1 (555) 410-2004',
        officeRoom: 'Founders Pavilion, Room 104',
        status: 'Active'
      }
    ],

    enrollments: [
      // Aarav Mehta (STU-001) - Sem 5 CSE
      { id: 'ENR-001', studentId: 'STU-001', subjectId: 'SUB-CS501', semester: 5 },
      { id: 'ENR-002', studentId: 'STU-001', subjectId: 'SUB-CS502', semester: 5 },
      { id: 'ENR-003', studentId: 'STU-001', subjectId: 'SUB-CS503', semester: 5 },
      { id: 'ENR-004', studentId: 'STU-001', subjectId: 'SUB-CS504', semester: 5 },
      // Diya Sharma (STU-002)
      { id: 'ENR-005', studentId: 'STU-002', subjectId: 'SUB-CS501', semester: 5 },
      { id: 'ENR-006', studentId: 'STU-002', subjectId: 'SUB-CS502', semester: 5 },
      { id: 'ENR-007', studentId: 'STU-002', subjectId: 'SUB-CS503', semester: 5 },
      // Liam O'Connor (STU-003)
      { id: 'ENR-008', studentId: 'STU-003', subjectId: 'SUB-CS501', semester: 5 },
      { id: 'ENR-009', studentId: 'STU-003', subjectId: 'SUB-CS503', semester: 5 },
      // Maya Lin (STU-004)
      { id: 'ENR-010', studentId: 'STU-004', subjectId: 'SUB-CS501', semester: 5 },
      { id: 'ENR-011', studentId: 'STU-004', subjectId: 'SUB-CS502', semester: 5 },
      // Kabir Verma (STU-005)
      { id: 'ENR-012', studentId: 'STU-005', subjectId: 'SUB-EC301', semester: 3 },
      // Sophia Alvarez (STU-006)
      { id: 'ENR-013', studentId: 'STU-006', subjectId: 'SUB-BA301', semester: 3 }
    ],

    facultyAssignments: [
      { id: 'FA-001', facultyId: 'FAC-001', subjectId: 'SUB-CS501', courseId: 'CRS-BTCS', semester: 5, section: 'A' },
      { id: 'FA-002', facultyId: 'FAC-001', subjectId: 'SUB-CS503', courseId: 'CRS-BTCS', semester: 5, section: 'A' },
      { id: 'FA-003', facultyId: 'FAC-002', subjectId: 'SUB-CS502', courseId: 'CRS-BTCS', semester: 5, section: 'A' },
      { id: 'FA-004', facultyId: 'FAC-002', subjectId: 'SUB-CS504', courseId: 'CRS-BTCS', semester: 5, section: 'A' },
      { id: 'FA-005', facultyId: 'FAC-003', subjectId: 'SUB-EC301', courseId: 'CRS-BTEC', semester: 3, section: 'A' },
      { id: 'FA-006', facultyId: 'FAC-004', subjectId: 'SUB-BA301', courseId: 'CRS-BBA', semester: 3, section: 'A' }
    ],

    attendance: [
      {
        id: 'ATT-001',
        subjectId: 'SUB-CS501',
        date: '2026-12-02',
        sessionSlot: '09:00 - 10:00',
        markedByFacultyId: 'FAC-001',
        records: [
          { studentId: 'STU-001', status: 'Present' },
          { studentId: 'STU-002', status: 'Present' },
          { studentId: 'STU-003', status: 'Absent' },
          { studentId: 'STU-004', status: 'Present' }
        ]
      },
      {
        id: 'ATT-002',
        subjectId: 'SUB-CS501',
        date: '2026-12-04',
        sessionSlot: '09:00 - 10:00',
        markedByFacultyId: 'FAC-001',
        records: [
          { studentId: 'STU-001', status: 'Present' },
          { studentId: 'STU-002', status: 'Present' },
          { studentId: 'STU-003', status: 'Present' },
          { studentId: 'STU-004', status: 'Present' }
        ]
      },
      {
        id: 'ATT-003',
        subjectId: 'SUB-CS502',
        date: '2026-12-03',
        sessionSlot: '10:15 - 11:15',
        markedByFacultyId: 'FAC-002',
        records: [
          { studentId: 'STU-001', status: 'Absent' },
          { studentId: 'STU-002', status: 'Present' },
          { studentId: 'STU-004', status: 'Present' }
        ]
      },
      {
        id: 'ATT-004',
        subjectId: 'SUB-CS503',
        date: '2026-12-05',
        sessionSlot: '11:30 - 12:30',
        markedByFacultyId: 'FAC-001',
        records: [
          { studentId: 'STU-001', status: 'Present' },
          { studentId: 'STU-002', status: 'Present' },
          { studentId: 'STU-003', status: 'Present' }
        ]
      },
      {
        id: 'ATT-005',
        subjectId: 'SUB-CS504',
        date: '2026-12-06',
        sessionSlot: '14:00 - 15:00',
        markedByFacultyId: 'FAC-002',
        records: [
          { studentId: 'STU-001', status: 'Present' }
        ]
      }
    ],

    assessments: [
      { id: 'ASM-001', subjectId: 'SUB-CS501', facultyId: 'FAC-001', semester: 5, title: 'Mid-Term Internal', category: 'Internal examination', maxMarks: 30, status: 'Published', publishedAt: '2026-11-18T10:00:00Z' },
      { id: 'ASM-002', subjectId: 'SUB-CS501', facultyId: 'FAC-001', semester: 5, title: 'Lab Evaluation 1', category: 'Practical', maxMarks: 20, status: 'Published', publishedAt: '2026-11-25T14:00:00Z' },
      { id: 'ASM-003', subjectId: 'SUB-CS503', facultyId: 'FAC-001', semester: 5, title: 'Mid-Term Internal', category: 'Internal examination', maxMarks: 30, status: 'Published', publishedAt: '2026-11-20T11:00:00Z' },
      { id: 'ASM-004', subjectId: 'SUB-CS503', facultyId: 'FAC-001', semester: 5, title: 'Agile Sprint Assignment', category: 'Assignment', maxMarks: 25, status: 'Draft', publishedAt: null },
      { id: 'ASM-005', subjectId: 'SUB-CS502', facultyId: 'FAC-002', semester: 5, title: 'Mid-Term Internal', category: 'Internal examination', maxMarks: 30, status: 'Published', publishedAt: '2026-11-19T09:00:00Z' },
      { id: 'ASM-006', subjectId: 'SUB-CS502', facultyId: 'FAC-002', semester: 5, title: 'Lab Evaluation 1', category: 'Practical', maxMarks: 20, status: 'Published', publishedAt: '2026-11-25T14:00:00Z' },
      { id: 'ASM-007', subjectId: 'SUB-CS504', facultyId: 'FAC-002', semester: 5, title: 'Mid-Term Internal', category: 'Internal examination', maxMarks: 30, status: 'Published', publishedAt: '2026-11-21T10:00:00Z' }
    ],

    marks: [
      { id: 'MRK-001', assessmentId: 'ASM-001', studentId: 'STU-001', subjectId: 'SUB-CS501', semester: 5, assessmentName: 'Mid-Term Internal', maxMarks: 30, obtainedMarks: 27, published: true, updatedAt: '2026-11-18' },
      { id: 'MRK-002', assessmentId: 'ASM-001', studentId: 'STU-002', subjectId: 'SUB-CS501', semester: 5, assessmentName: 'Mid-Term Internal', maxMarks: 30, obtainedMarks: 28, published: true, updatedAt: '2026-11-18' },
      { id: 'MRK-003', assessmentId: 'ASM-001', studentId: 'STU-003', subjectId: 'SUB-CS501', semester: 5, assessmentName: 'Mid-Term Internal', maxMarks: 30, obtainedMarks: 22, published: true, updatedAt: '2026-11-18' },
      { id: 'MRK-004', assessmentId: 'ASM-001', studentId: 'STU-004', subjectId: 'SUB-CS501', semester: 5, assessmentName: 'Mid-Term Internal', maxMarks: 30, obtainedMarks: 26, published: true, updatedAt: '2026-11-18' },
      { id: 'MRK-005', assessmentId: 'ASM-005', studentId: 'STU-001', subjectId: 'SUB-CS502', semester: 5, assessmentName: 'Mid-Term Internal', maxMarks: 30, obtainedMarks: 24, published: true, updatedAt: '2026-11-19' },
      { id: 'MRK-006', assessmentId: 'ASM-003', studentId: 'STU-001', subjectId: 'SUB-CS503', semester: 5, assessmentName: 'Mid-Term Internal', maxMarks: 30, obtainedMarks: 29, published: true, updatedAt: '2026-11-20' },
      { id: 'MRK-007', assessmentId: 'ASM-007', studentId: 'STU-001', subjectId: 'SUB-CS504', semester: 5, assessmentName: 'Mid-Term Internal', maxMarks: 30, obtainedMarks: 25, published: true, updatedAt: '2026-11-21' },
      { id: 'MRK-008', assessmentId: 'ASM-002', studentId: 'STU-001', subjectId: 'SUB-CS501', semester: 5, assessmentName: 'Lab Evaluation 1', maxMarks: 20, obtainedMarks: 18, published: true, updatedAt: '2026-11-25' },
      { id: 'MRK-009', assessmentId: 'ASM-006', studentId: 'STU-001', subjectId: 'SUB-CS502', semester: 5, assessmentName: 'Lab Evaluation 1', maxMarks: 20, obtainedMarks: null, published: true, updatedAt: '2026-11-25' },
      { id: 'MRK-010', assessmentId: 'ASM-004', studentId: 'STU-001', subjectId: 'SUB-CS503', semester: 5, assessmentName: 'Agile Sprint Assignment', maxMarks: 25, obtainedMarks: 23, published: false, updatedAt: '2026-12-07' },
      { id: 'MRK-011', assessmentId: 'ASM-004', studentId: 'STU-002', subjectId: 'SUB-CS503', semester: 5, assessmentName: 'Agile Sprint Assignment', maxMarks: 25, obtainedMarks: 24, published: false, updatedAt: '2026-12-07' }
    ],

    timetables: [
      { id: 'TT-001', day: 'Monday', startTime: '09:00', endTime: '10:00', subjectId: 'SUB-CS501', facultyId: 'FAC-001', room: 'Turing 302', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-002', day: 'Monday', startTime: '11:30', endTime: '12:30', subjectId: 'SUB-CS504', facultyId: 'FAC-002', room: 'Turing 301', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-003', day: 'Tuesday', startTime: '10:15', endTime: '11:15', subjectId: 'SUB-CS502', facultyId: 'FAC-002', room: 'Turing 304', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-004', day: 'Tuesday', startTime: '14:00', endTime: '15:00', subjectId: 'SUB-CS503', facultyId: 'FAC-001', room: 'Lab C-2', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-005', day: 'Wednesday', startTime: '09:00', endTime: '10:00', subjectId: 'SUB-CS501', facultyId: 'FAC-001', room: 'Turing 302', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-006', day: 'Wednesday', startTime: '10:15', endTime: '11:15', subjectId: 'SUB-CS502', facultyId: 'FAC-002', room: 'Turing 304', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-007', day: 'Wednesday', startTime: '11:30', endTime: '12:30', subjectId: 'SUB-CS503', facultyId: 'FAC-001', room: 'Lab C-2', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-008', day: 'Wednesday', startTime: '14:00', endTime: '15:00', subjectId: 'SUB-CS504', facultyId: 'FAC-002', room: 'Turing 301', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-009', day: 'Thursday', startTime: '09:00', endTime: '10:00', subjectId: 'SUB-CS503', facultyId: 'FAC-001', room: 'Turing 302', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-010', day: 'Thursday', startTime: '11:30', endTime: '12:30', subjectId: 'SUB-CS504', facultyId: 'FAC-002', room: 'Lab OS-1', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-011', day: 'Friday', startTime: '10:15', endTime: '11:15', subjectId: 'SUB-CS501', facultyId: 'FAC-001', room: 'Lab DB-1', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-012', day: 'Friday', startTime: '13:30', endTime: '14:30', subjectId: 'SUB-CS502', facultyId: 'FAC-002', room: 'Turing 304', courseId: 'CRS-BTCS', semester: 5 },
      { id: 'TT-013', day: 'Saturday', startTime: '10:00', endTime: '11:30', subjectId: 'SUB-CS503', facultyId: 'FAC-001', room: 'Innovation Hall', courseId: 'CRS-BTCS', semester: 5 }
    ],

    announcements: [
      {
        id: 'ANN-001',
        title: 'Fall 2026 End-Semester Examination Schedule Released',
        content: 'The tentative examination timetable for Fall 2026 undergraduate programs is now available. Students are advised to verify their enrolled subject codes and report discrepancies via Student Support before December 18.',
        category: 'Examination',
        priority: 'Urgent',
        audience: 'Everyone',
        status: 'Published',
        isPinned: true,
        publishedAt: '2026-12-08T09:30:00Z',
        authorName: 'Office of Academic Affairs',
        readByUserIds: []
      },
      {
        id: 'ANN-002',
        title: 'Database Systems Lab Project Evaluation Rubric',
        content: 'CS-501 project demonstrations will be evaluated during regular lab hours next week. Please ensure your ER diagram and normalization report are uploaded before the session.',
        category: 'Academic',
        priority: 'Important',
        audience: 'Class',
        targetSubjectIds: ['SUB-CS501'],
        status: 'Published',
        isPinned: false,
        publishedAt: '2026-12-07T14:15:00Z',
        authorId: 'USR-FAC-001',
        authorName: 'Dr. Kavita Nair',
        readByUserIds: ['USR-STU-001']
      },
      {
        id: 'ANN-003',
        title: 'Annual Tech Symposium: Innovation Showcase Call for Demos',
        content: 'Student teams and faculty mentors are invited to register prototypes for the Winter Innovation Expo at the Main Auditorium.',
        category: 'Campus Events',
        priority: 'Normal',
        audience: 'Everyone',
        status: 'Published',
        isPinned: false,
        publishedAt: '2026-12-06T11:00:00Z',
        authorName: 'Campus Student Council',
        readByUserIds: []
      },
      {
        id: 'ANN-004',
        title: 'Faculty Gradebook Submission Deadline Reminder',
        content: 'All internal assessment marks must be finalized in the Faculty Portal by December 20 for administrative verification.',
        category: 'General',
        priority: 'Important',
        audience: 'Faculty',
        status: 'Published',
        isPinned: true,
        publishedAt: '2026-12-05T10:00:00Z',
        authorName: 'Administration Command Centre',
        readByUserIds: []
      },
      {
        id: 'ANN-005',
        title: 'Draft: Spring 2027 Elective Pre-Registration Policy',
        content: 'Internal administrative draft — not yet published.',
        category: 'Academic',
        priority: 'Normal',
        audience: 'Students',
        status: 'Draft',
        isPinned: false,
        publishedAt: '2026-12-08T16:00:00Z',
        authorName: 'Office of Academic Affairs',
        readByUserIds: []
      },
      {
        id: 'ANN-006',
        title: 'CS-503 Sprint Review Demo Guidelines',
        content: 'Draft checklist for Semester 5 Software Engineering teams ahead of Saturday demonstration.',
        category: 'Assignment',
        priority: 'Normal',
        audience: 'Class',
        targetSubjectIds: ['SUB-CS503'],
        status: 'Draft',
        isPinned: false,
        publishedAt: null,
        authorId: 'USR-FAC-001',
        authorName: 'Dr. Kavita Nair',
        readByUserIds: []
      }
    ],

    supportTickets: [
      {
        id: 'TKT-1042',
        studentId: 'STU-001',
        userId: 'USR-STU-001',
        category: 'Administrative',
        subject: 'Request for Bonafide Enrollment Certificate',
        description: 'Need an official enrollment verification letter for my summer internship application.',
        status: TICKET_STATUS.IN_PROGRESS,
        priority: 'Normal',
        createdAt: '2026-12-05T10:20:00Z',
        updatedAt: '2026-12-07T15:10:00Z',
        statusHistory: [
          { status: TICKET_STATUS.OPEN, changedBy: 'Aarav Mehta', role: ROLES.STUDENT, timestamp: '2026-12-05T10:20:00Z' },
          { status: TICKET_STATUS.IN_PROGRESS, changedBy: 'Rohan Deshmukh', role: ROLES.ADMIN, timestamp: '2026-12-07T15:10:00Z' }
        ]
      },
      {
        id: 'TKT-1039',
        studentId: 'STU-002',
        userId: null,
        category: 'Technical',
        subject: 'Campus Wi-Fi Certificate Renewal on Linux Laptop',
        description: 'Unable to authenticate with EduNet secure profile after OS update.',
        status: TICKET_STATUS.OPEN,
        priority: 'High',
        createdAt: '2026-12-08T08:45:00Z',
        updatedAt: '2026-12-08T08:45:00Z',
        statusHistory: [
          { status: TICKET_STATUS.OPEN, changedBy: 'Diya Sharma', role: ROLES.STUDENT, timestamp: '2026-12-08T08:45:00Z' }
        ]
      },
      {
        id: 'TKT-1031',
        studentId: 'STU-001',
        userId: 'USR-STU-001',
        category: 'Academic',
        subject: 'Extended Loan Request for Reference Textbook',
        description: 'Requesting a 7-day extension for Distributed Systems text due to mid-term project.',
        status: TICKET_STATUS.RESOLVED,
        priority: 'Low',
        createdAt: '2026-11-28T13:00:00Z',
        updatedAt: '2026-11-29T16:30:00Z',
        statusHistory: [
          { status: TICKET_STATUS.OPEN, changedBy: 'Aarav Mehta', role: ROLES.STUDENT, timestamp: '2026-11-28T13:00:00Z' },
          { status: TICKET_STATUS.RESOLVED, changedBy: 'Central Library Desk', role: ROLES.ADMIN, timestamp: '2026-11-29T16:30:00Z' }
        ]
      }
    ],

    supportReplies: [
      {
        id: 'RPL-001',
        ticketId: 'TKT-1042',
        authorName: 'Rohan Deshmukh (Admin)',
        authorRole: ROLES.ADMIN,
        message: 'Your enrollment record has been verified. The signed digital letter is being prepared by the Registrar desk.',
        createdAt: '2026-12-07T15:10:00Z'
      },
      {
        id: 'RPL-002',
        ticketId: 'TKT-1031',
        authorName: 'Central Library Desk',
        authorRole: ROLES.ADMIN,
        message: 'Loan extended through December 6. Please return or renew at the digital kiosk.',
        createdAt: '2026-11-29T16:30:00Z'
      }
    ],

    campusInfo: {
      importantContacts: [
        { id: 'CNT-01', title: 'Academic Registrar Office', email: 'registrar@campus.edu.sim', phone: '+1 (555) 210-4001', hours: 'Mon–Fri, 9:00 AM – 5:00 PM', location: 'Admin Block, Ground Floor', status: 'Published' },
        { id: 'CNT-02', title: 'Campus Health & Wellness Center', email: 'wellness@campus.edu.sim', phone: '+1 (555) 210-4911', hours: '24/7 Emergency Desk', location: 'Medical Wing, East Gate', status: 'Published' },
        { id: 'CNT-03', title: 'IT Helpdesk & Network Operations', email: 'ithelp@campus.edu.sim', phone: '+1 (555) 210-4500', hours: 'Mon–Sat, 8:00 AM – 8:00 PM', location: 'Turing Block, Room 101', status: 'Published' }
      ],
      academicCalendar: [
        { id: 'CAL-01', title: 'Fall 2026 Project Evaluations', date: '2026-12-14', endDate: '2026-12-16', category: 'Academic', description: 'Semester project evaluations across engineering labs.', targetAudience: 'Everyone', status: 'Published' },
        { id: 'CAL-02', title: 'End-Semester Theory Examinations Begin', date: '2026-12-22', endDate: '2026-12-30', category: 'Examination', description: 'Final semester theory examinations as per published schedule.', targetAudience: 'Everyone', status: 'Published' },
        { id: 'CAL-03', title: 'Winter Recess', date: '2027-01-04', endDate: '2027-01-12', category: 'Holiday', description: 'Institutional winter break before Spring session.', targetAudience: 'Everyone', status: 'Published' }
      ],
      libraryInfo: {
        name: 'Horizon Central Digital Library',
        hours: 'Mon–Sat: 7:30 AM – 10:00 PM | Sun: 10:00 AM – 6:00 PM',
        capacity: '620 Seating Capacity, 14 Group Study Pods',
        portalNote: 'Digital journal access available on campus intranet.',
        status: 'Published'
      },
      facilities: [
        { id: 'FACIL-01', name: 'High-Performance Computing Lab', location: 'Turing Block 2F', status: 'Open', publishStatus: 'Published', description: '64 workstations with Linux/Windows dual-boot and GPU nodes.' },
        { id: 'FACIL-02', name: 'Student Innovation & Maker Studio', location: 'Founders Pavilion B1', status: 'Open', publishStatus: 'Published', description: '3D printers, IoT prototyping kits, and collaborative whiteboards.' },
        { id: 'FACIL-03', name: 'Indoor Sports & Fitness Arena', location: 'South Recreation Complex', status: 'Open', publishStatus: 'Published', description: 'Badminton courts, gymnasium, and track.' }
      ],
      studentServices: [
        { id: 'SVC-01', title: 'Academic Advising & Mentorship', location: 'Student Success Suite 102', hours: 'Mon–Fri, 10:00 AM – 4:00 PM', status: 'Published', description: 'Course planning, faculty mentorship matching, and academic progress guidance.' },
        { id: 'SVC-02', title: 'Career & Internship Readiness Cell', location: 'Founders Pavilion 205', hours: 'Mon–Fri, 9:30 AM – 5:00 PM', status: 'Published', description: 'Resume reviews, mock technical interviews, and employer campus connect schedules.' },
        { id: 'SVC-03', title: 'Campus Counseling & Accessibility', location: 'Wellness Wing, Room 14', hours: 'Mon–Sat, 9:00 AM – 6:00 PM', status: 'Published', description: 'Confidential student wellbeing consultations and learning accommodation coordination.' }
      ]
    },

    attendanceCorrections: [],

    userPreferences: {
      'USR-STU-001': {
        emailNotifs: true,
        announcementAlerts: true,
        attendanceReminders: true,
        ticketUpdates: true,
        eventNotifs: true,
        largeText: false,
        reducedMotion: false
      },
      'USR-FAC-001': { emailNotifs: true, announcementAlerts: true, largeText: false, reducedMotion: false },
      'USR-ADM-001': { emailNotifs: true, announcementAlerts: true, largeText: false, reducedMotion: false }
    },

    activityLogs: [
      { id: 'ACT-001', actorId: 'USR-FAC-001', actor: 'Dr. Kavita Nair', actorRole: ROLES.FACULTY, actionType: 'ATTENDANCE_MARKED', targetEntity: 'SUB-CS501', action: 'Marked attendance for CS-501 (Dec 04)', summary: 'Marked 5 records for CS-501', timestamp: '2026-12-04T10:05:00Z' },
      { id: 'ACT-002', actorId: 'USR-STU-001', actor: 'Aarav Mehta', actorRole: ROLES.STUDENT, actionType: 'TICKET_CREATED', targetEntity: 'TKT-1042', action: 'Submitted support ticket TKT-1042', summary: 'Request for Bonafide Enrollment Certificate', timestamp: '2026-12-05T10:20:00Z' },
      { id: 'ACT-003', actorId: 'USR-ADM-001', actor: 'Rohan Deshmukh', actorRole: ROLES.ADMIN, actionType: 'ANNOUNCEMENT_PUBLISHED', targetEntity: 'ANN-001', action: 'Published Fall 2026 Exam Schedule notice', summary: 'Broadcasted to Everyone', timestamp: '2026-12-08T09:30:00Z' }
    ]
  };
}
