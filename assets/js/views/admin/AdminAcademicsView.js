import { ASSESSMENT_CATEGORIES } from '../../config/constants.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { validators, validateFields } from '../../utils/validators.js';
import { academicService } from '../../services/academicService.js';
import { facultyService } from '../../services/facultyService.js';
import { studentService } from '../../services/studentService.js';
import { renderTabs } from '../../components/Tabs.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, SelectField, applyFormErrors } from '../../components/FormControls.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export async function renderAdminAcademicsView() {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  let activeTab = 'classes';
  let classes = [];
  let subjects = [];
  let faculty = [];
  let students = [];
  let enrollments = [];
  let timetable = [];
  let assessments = [];
  let assignments = [];

  async function loadAll() {
    const [clsRes, subRes, facRes, stuRes, enrRes, ttRes, asmRes] = await Promise.all([
      academicService.getClasses(),
      academicService.getSubjects(),
      facultyService.getAll(),
      studentService.getAll(),
      academicService.getEnrollments(),
      academicService.getTimetable(),
      academicService.getAssessments()
    ]);

    classes = clsRes.ok ? clsRes.data : [];
    subjects = (subRes.ok ? subRes.data : []).filter((s) => s.status !== 'Archived');
    faculty = (facRes.ok ? facRes.data : []).filter((f) => f.status !== 'Archived');
    students = (stuRes.ok ? stuRes.data : []).filter((s) => s.status !== 'Archived');
    enrollments = enrRes.ok ? enrRes.data : [];
    timetable = ttRes.ok ? ttRes.data : [];
    assessments = asmRes.ok ? asmRes.data : [];

    assignments = [];
    for (const f of faculty) {
      const profRes = await facultyService.getProfile(f.id);
      if (profRes.ok) {
        for (const a of profRes.data.assignments || []) {
          assignments.push({ ...a, facultyName: f.name, departmentName: f.departmentName });
        }
      }
    }

    draw();
  }

  function openCreateClassModal() {
    openModal({
      title: 'Create Class & Section',
      bodyHtml: `
        <form id="adm-class-form" novalidate>
          ${SelectField({
            id: 'cls-sub',
            name: 'subjectId',
            label: 'Subject',
            required: true,
            options: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name} (${s.courseCode} Sem ${s.semester})` }))
          })}
          <div class="row g-3">
            <div class="col-sm-6">${FormField({ id: 'cls-sec', name: 'section', label: 'Section', value: 'B', required: true })}</div>
            <div class="col-sm-6">${FormField({ id: 'cls-sess', name: 'academicSession', label: 'Academic Session', value: 'Fall 2026', required: true })}</div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-class-form" class="btn btn-dc-primary">Create Class</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-class-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const res = await academicService.createClass(values);
          if (!res.ok) return toast.error('Cannot Create Class', res.error);
          close();
          toast.success('Class Created', `${res.data.code} added.`);
          await loadAll();
        });
      }
    });
  }

  function openAssignFacultyModal() {
    openModal({
      title: 'Assign Faculty to Class',
      bodyHtml: `
        <form id="adm-assign-form" novalidate>
          ${SelectField({
            id: 'fa-fac',
            name: 'facultyId',
            label: 'Faculty Member',
            required: true,
            options: faculty.map((f) => ({ value: f.id, label: `${f.name} (${f.departmentCode})` }))
          })}
          ${SelectField({
            id: 'fa-sub',
            name: 'subjectId',
            label: 'Subject / Class',
            required: true,
            options: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name} (${s.courseCode} Sem ${s.semester})` }))
          })}
          ${FormField({ id: 'fa-sec', name: 'section', label: 'Section', value: 'A', required: true })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-assign-form" class="btn btn-dc-primary">Assign Faculty</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-assign-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const res = await facultyService.assignClass(values);
          if (!res.ok) return toast.error('Assignment Rejected', res.error);
          close();
          toast.success('Faculty Assigned', 'Assignment reflected in Faculty My Classes.');
          await loadAll();
        });
      }
    });
  }

  function openEnrollmentModal() {
    openModal({
      title: 'Enroll Student in Subject',
      bodyHtml: `
        <form id="adm-enroll-form" novalidate>
          ${SelectField({
            id: 'enr-stu',
            name: 'studentId',
            label: 'Student',
            required: true,
            options: students.map((s) => ({ value: s.id, label: `${s.name} (${s.rollNumber} • ${s.courseCode} Sem ${s.semester})` }))
          })}
          ${SelectField({
            id: 'enr-sub',
            name: 'subjectId',
            label: 'Subject',
            required: true,
            options: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name} (${s.courseCode} Sem ${s.semester})` }))
          })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-enroll-form" class="btn btn-dc-primary">Confirm Enrollment</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-enroll-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const res = await academicService.addEnrollment(values);
          if (!res.ok) return toast.error('Enrollment Blocked', res.error);
          close();
          toast.success('Student Enrolled', 'Enrollment added to student and faculty rosters.');
          await loadAll();
        });
      }
    });
  }

  function openTimetableModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Timetable Slot' : 'Add Timetable Slot',
      bodyHtml: `
        <div id="tt-conflict-alert"></div>
        <form id="adm-tt-form" novalidate>
          ${SelectField({
            id: 'tt-sub',
            name: 'subjectId',
            label: 'Subject / Class',
            value: existing?.subjectId || subjects[0]?.id || '',
            required: true,
            options: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name} (${s.courseCode} Sem ${s.semester})` }))
          })}
          ${SelectField({
            id: 'tt-fac',
            name: 'facultyId',
            label: 'Assigned Faculty',
            value: existing?.facultyId || faculty[0]?.id || '',
            required: true,
            options: faculty.map((f) => ({ value: f.id, label: `${f.name} (${f.departmentCode})` }))
          })}
          <div class="row g-3">
            <div class="col-sm-4">${SelectField({ id: 'tt-day', name: 'day', label: 'Day', value: existing?.day || 'Monday', options: WEEK_DAYS })}</div>
            <div class="col-sm-4">${FormField({ id: 'tt-start', name: 'startTime', type: 'time', label: 'Start Time', value: existing?.startTime || '09:00', required: true })}</div>
            <div class="col-sm-4">${FormField({ id: 'tt-end', name: 'endTime', type: 'time', label: 'End Time', value: existing?.endTime || '10:00', required: true })}</div>
          </div>
          ${FormField({ id: 'tt-room', name: 'room', label: 'Classroom / Lab', value: existing?.room || 'Turing 305', required: true })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-tt-form" class="btn btn-dc-primary">${isEdit ? 'Save Slot' : 'Add Slot'}</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-tt-form');
        const conflictEl = modalEl.querySelector('#tt-conflict-alert');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            subjectId: [validators.required('Subject')],
            facultyId: [validators.required('Faculty')],
            startTime: [validators.required('Start Time')],
            endTime: [validators.required('End Time')],
            room: [validators.required('Classroom')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = await academicService.saveTimetableSlot(isEdit ? { id: existing.id, ...values } : values);
          if (!res.ok) {
            if (conflictEl) {
              conflictEl.innerHTML = `<div class="dc-auth-alert tone-error mb-3">${renderIcon('alert-triangle', 17)}<div>${escapeHtml(res.error)}</div></div>`;
              refreshIcons(conflictEl);
            }
            return;
          }
          close();
          toast.success('Timetable Updated', 'Student and faculty timetables reflect this schedule.');
          await loadAll();
        });
      }
    });
  }

  function openAssessmentModal() {
    openModal({
      title: 'Create Draft Assessment',
      bodyHtml: `
        <form id="adm-asm-form" novalidate>
          ${SelectField({
            id: 'asm-sub',
            name: 'subjectId',
            label: 'Subject',
            required: true,
            options: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))
          })}
          ${FormField({ id: 'asm-ttl', name: 'title', label: 'Assessment Title', placeholder: 'e.g. End-Term Practical', required: true })}
          <div class="row g-3">
            <div class="col-sm-6">${SelectField({ id: 'asm-cat', name: 'category', label: 'Type', options: ASSESSMENT_CATEGORIES })}</div>
            <div class="col-sm-6">${FormField({ id: 'asm-max', name: 'maxMarks', type: 'number', label: 'Maximum Marks', value: '30', required: true })}</div>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="adm-asm-form" class="btn btn-dc-primary">Create Draft</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-asm-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const sub = subjects.find((s) => s.id === values.subjectId);
          const res = await academicService.createAssessment({
            subjectId: values.subjectId,
            facultyId: sub?.facultyId || faculty[0]?.id,
            title: values.title,
            category: values.category,
            maxMarks: Number(values.maxMarks)
          });
          if (!res.ok) return toast.error('Creation Failed', res.error);
          close();
          toast.success('Draft Assessment Created', 'Visible to assigned faculty for marks entry.');
          await loadAll();
        });
      }
    });
  }

  function draw() {
    const classesHtml = `
      <div class="d-flex justify-content-end mb-3">
        <button type="button" class="btn btn-sm btn-dc-primary" id="acad-add-class">${renderIcon('plus', 14)}<span>Create Class</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Class ID</th><th>Course</th><th>Sem / Sec</th><th>Subject</th><th>Faculty</th><th>Session</th><th>Enrolled</th></tr></thead>
          <tbody>
            ${classes.map((c) => `
              <tr>
                <td class="fw-bold">${escapeHtml(c.code)}</td>
                <td>${escapeHtml(c.courseCode)}</td>
                <td>Sem ${escapeHtml(c.semester)} (${escapeHtml(c.section)})</td>
                <td><strong>${escapeHtml(c.subjectCode)}</strong> — ${escapeHtml(c.subjectName)}</td>
                <td>${escapeHtml(c.facultyName)}</td>
                <td>${escapeHtml(c.academicSession)}</td>
                <td>${c.enrolledCount}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const assignmentsHtml = `
      <div class="d-flex justify-content-end mb-3">
        <button type="button" class="btn btn-sm btn-dc-primary" id="acad-add-assign">${renderIcon('plus', 14)}<span>Assign Faculty</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Subject</th><th>Course / Sem</th><th>Section</th><th>Assigned Faculty</th><th>Department</th><th>Actions</th></tr></thead>
          <tbody>
            ${assignments.map((a) => `
              <tr>
                <td><strong>${escapeHtml(a.subject?.code || '—')}</strong> — ${escapeHtml(a.subject?.name || '—')}</td>
                <td>${escapeHtml(a.course?.code || '—')} • Sem ${escapeHtml(a.semester)}</td>
                <td>Sec ${escapeHtml(a.section)}</td>
                <td class="fw-semibold">${escapeHtml(a.facultyName)}</td>
                <td>${escapeHtml(a.departmentName)}</td>
                <td><button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-rem-fa="${escapeHtml(a.id)}">Remove</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const enrollmentsHtml = `
      <div class="d-flex justify-content-end mb-3">
        <button type="button" class="btn btn-sm btn-dc-primary" id="acad-add-enr">${renderIcon('plus', 14)}<span>Enroll Student</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Roll No</th><th>Student Name</th><th>Course</th><th>Subject</th><th>Sem</th><th>Actions</th></tr></thead>
          <tbody>
            ${enrollments.map((e) => `
              <tr>
                <td class="fw-medium">${escapeHtml(e.rollNumber)}</td>
                <td class="fw-semibold">${escapeHtml(e.studentName)}</td>
                <td>${escapeHtml(e.courseCode)}</td>
                <td><strong>${escapeHtml(e.subjectCode)}</strong> — ${escapeHtml(e.subjectName)}</td>
                <td>Sem ${escapeHtml(e.semester)}</td>
                <td><button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-rem-enr="${escapeHtml(e.id)}">Remove</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const timetableHtml = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <span class="text-caption">Conflict detection prevents overlapping faculty, classroom, and student-group slots.</span>
        <button type="button" class="btn btn-sm btn-dc-primary" id="acad-add-tt">${renderIcon('plus', 14)}<span>Add Schedule Slot</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Day</th><th>Time</th><th>Subject</th><th>Course / Sem</th><th>Faculty</th><th>Classroom</th><th>Actions</th></tr></thead>
          <tbody>
            ${timetable.map((t) => `
              <tr>
                <td class="fw-semibold">${escapeHtml(t.day)}</td>
                <td class="text-nowrap">${escapeHtml(t.startTime)}–${escapeHtml(t.endTime)}</td>
                <td><strong>${escapeHtml(t.subjectCode)}</strong> — ${escapeHtml(t.subjectName)}</td>
                <td>${escapeHtml(t.courseCode)} Sem ${escapeHtml(t.semester)}</td>
                <td>${escapeHtml(t.facultyName)}</td>
                <td>${escapeHtml(t.room)}</td>
                <td>
                  <div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-dc-secondary" data-edit-tt="${escapeHtml(t.id)}">Edit</button>
                    <button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-del-tt="${escapeHtml(t.id)}">Remove</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const assessmentsHtml = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <span class="text-caption">Published marks cannot be silently modified. Grading/CGPA rules remain unconfigured.</span>
        <button type="button" class="btn btn-sm btn-dc-primary" id="acad-add-asm">${renderIcon('plus', 14)}<span>Create Assessment</span></button>
      </div>
      <div class="dc-table-wrap">
        <table class="dc-table">
          <thead><tr><th>Assessment</th><th>Subject</th><th>Type</th><th>Max Marks</th><th>Entries</th><th>Status</th></tr></thead>
          <tbody>
            ${assessments.map((a) => `
              <tr>
                <td class="fw-semibold">${escapeHtml(a.title)}</td>
                <td><strong>${escapeHtml(a.subjectCode)}</strong> — ${escapeHtml(a.subjectName)}</td>
                <td>${escapeHtml(a.category)}</td>
                <td>${escapeHtml(a.maxMarks)}</td>
                <td>${a.completedCount}/${a.enrolledCount}</td>
                <td>${StatusBadge({ label: a.status })}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div>
          <h1 class="text-page-title mb-1">Academic Management</h1>
          <p class="text-secondary-dc mb-0">Centralized control of classes, faculty assignments, student enrollments, timetables, and assessments.</p>
        </div>
        <div class="dc-card">
          <div id="adm-acad-tabs-mount"></div>
        </div>
      </div>
    `;

    const wireEvents = () => {
      refreshIcons(main);
      main.querySelector('#acad-add-class')?.addEventListener('click', openCreateClassModal);
      main.querySelector('#acad-add-assign')?.addEventListener('click', openAssignFacultyModal);
      main.querySelector('#acad-add-enr')?.addEventListener('click', openEnrollmentModal);
      main.querySelector('#acad-add-tt')?.addEventListener('click', () => openTimetableModal(null));
      main.querySelector('#acad-add-asm')?.addEventListener('click', openAssessmentModal);

      main.querySelectorAll('[data-rem-fa]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Remove Faculty Assignment?',
            message: 'Historical attendance and marks remain intact.',
            confirmLabel: 'Remove',
            tone: 'danger',
            onConfirm: async () => {
              await facultyService.removeAssignment(b.dataset.remFa);
              toast.info('Removed', 'Faculty assignment removed.');
              await loadAll();
            }
          });
        });
      });

      main.querySelectorAll('[data-rem-enr]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Remove Student Enrollment?',
            message: 'Remove this student enrollment? Historical records are preserved.',
            confirmLabel: 'Remove',
            tone: 'danger',
            onConfirm: async () => {
              await academicService.removeEnrollment(b.dataset.remEnr);
              toast.info('Removed', 'Enrollment removed.');
              await loadAll();
            }
          });
        });
      });

      main.querySelectorAll('[data-edit-tt]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = timetable.find((t) => t.id === b.dataset.editTt);
          if (slot) openTimetableModal(slot);
        });
      });

      main.querySelectorAll('[data-del-tt]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Remove Timetable Slot?',
            message: 'Remove this lecture slot from Student and Faculty timetables?',
            confirmLabel: 'Remove',
            tone: 'danger',
            onConfirm: async () => {
              await academicService.removeTimetableSlot(b.dataset.delTt);
              toast.info('Removed', 'Timetable slot removed.');
              await loadAll();
            }
          });
        });
      });
    };

    renderTabs({
      id: 'adm-acad-tabs-mount',
      activeKey: activeTab,
      tabs: [
        { key: 'classes', label: 'Classes & Sections', icon: 'layers', contentHtml: classesHtml },
        { key: 'assignments', label: 'Faculty Assignments', icon: 'user-check', contentHtml: assignmentsHtml },
        { key: 'enrollments', label: 'Student Enrollments', icon: 'users', contentHtml: enrollmentsHtml },
        { key: 'timetable', label: 'Timetable', icon: 'calendar-days', contentHtml: timetableHtml },
        { key: 'assessments', label: 'Assessments', icon: 'award', contentHtml: assessmentsHtml }
      ],
      onChange: (next) => {
        activeTab = next;
        wireEvents();
      }
    });
    wireEvents();
  }

  await loadAll();
}
