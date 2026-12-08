import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { facultyService } from '../../services/facultyService.js';
import { attendanceService } from '../../services/attendanceService.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderFacultyAttendanceView({ user, queryParams = {} }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const profRes = await facultyService.getProfile(user.id);
  if (!profRes.ok) {
    main.innerHTML = EmptyState({ icon: 'clipboard-x', title: 'Attendance unavailable', description: profRes.error });
    refreshIcons(main);
    return;
  }

  const faculty = profRes.data;
  const classesRes = await facultyService.getAssignedClasses(faculty.id);
  const classes = classesRes.ok ? classesRes.data : [];

  if (classes.length === 0) {
    main.innerHTML = EmptyState({ icon: 'presentation', title: 'No assigned classes', description: 'You have no assigned classes for attendance entry.' });
    refreshIcons(main);
    return;
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  let selectedSubjectId = classes.some((c) => c.subjectId === queryParams.subjectId)
    ? queryParams.subjectId
    : classes[0].subjectId;
  let selectedDate = todayIso;
  let availableSessions = [];
  let selectedSlot = '';
  let sessionData = { existingSession: null, canEditExisting: true, students: [] };
  let studentSearch = '';

  async function loadSessionsAndRecords(keepSlot = false) {
    const sessRes = await attendanceService.getClassSessions({
      subjectId: selectedSubjectId,
      date: selectedDate
    });
    availableSessions = sessRes.ok ? sessRes.data : [];
    if (!keepSlot || !availableSessions.some((s) => s.sessionSlot === selectedSlot)) {
      selectedSlot = availableSessions[0]?.sessionSlot || '09:00 - 10:00';
    }

    const recRes = await attendanceService.getSessionRecords({
      subjectId: selectedSubjectId,
      date: selectedDate,
      sessionSlot: selectedSlot,
      facultyId: faculty.id
    });
    if (recRes.ok) {
      sessionData = recRes.data;
    } else {
      sessionData = { existingSession: null, canEditExisting: true, students: [] };
      toast.error('Load Failed', recRes.error);
    }
    draw();
  }

  function updateSummaryDom() {
    const total = sessionData.students.length;
    const present = sessionData.students.filter((s) => s.status === 'Present').length;
    const absent = sessionData.students.filter((s) => s.status === 'Absent').length;
    const unmarked = total - present - absent;

    const pEl = main.querySelector('#att-sum-present');
    const aEl = main.querySelector('#att-sum-absent');
    const uEl = main.querySelector('#att-sum-unmarked');
    if (pEl) pEl.textContent = String(present);
    if (aEl) aEl.textContent = String(absent);
    if (uEl) uEl.textContent = String(unmarked);
  }

  function draw() {
    const isFuture = selectedDate > todayIso;
    const isLocked = Boolean(sessionData.existingSession) && !sessionData.canEditExisting;
    const total = sessionData.students.length;
    const present = sessionData.students.filter((s) => s.status === 'Present').length;
    const absent = sessionData.students.filter((s) => s.status === 'Absent').length;
    const unmarked = total - present - absent;
    const currentClass = classes.find((c) => c.subjectId === selectedSubjectId);

    const visibleStudents = sessionData.students.filter((s) => {
      if (!studentSearch) return true;
      const q = studentSearch.toLowerCase();
      return s.name.toLowerCase().includes(q) || s.rollNumber.toLowerCase().includes(q);
    });

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Mark Attendance</h1>
            <p class="text-secondary-dc mb-0">Efficient class attendance capture with duplicate-session prevention.</p>
          </div>
          <span class="dc-badge dc-badge-indigo">
            ${renderIcon('info', 13)}
            <span>Provisional edit policy: ${sessionData.canEditExisting ? 'Editing enabled (pending client confirmation)' : 'Locked after submit'}</span>
          </span>
        </div>

        <!-- 3-Step Productivity Strip -->
        <div class="dc-step-strip" aria-label="Attendance workflow steps">
          <div class="dc-step-pill is-active">
            <span class="dc-step-num">1</span>
            <div><div class="fw-semibold text-body-sm">Select Class & Session</div><div class="text-caption">${escapeHtml(currentClass?.subjectCode || '')} • ${escapeHtml(selectedDate)}</div></div>
          </div>
          <div class="dc-step-pill ${!isFuture ? 'is-active' : ''}">
            <span class="dc-step-num">2</span>
            <div><div class="fw-semibold text-body-sm">Mark Students</div><div class="text-caption">${total - unmarked} of ${total} marked</div></div>
          </div>
          <div class="dc-step-pill ${unmarked === 0 && total > 0 && !isFuture ? 'is-active' : ''}">
            <span class="dc-step-num">3</span>
            <div><div class="fw-semibold text-body-sm">Review & Save</div><div class="text-caption">${sessionData.existingSession ? 'Existing session loaded' : 'New session'}</div></div>
          </div>
        </div>

        <!-- STEP 1: Class, Date, Session Selector -->
        <section class="dc-card" aria-label="Step 1: Select class and session">
          <div class="row g-3 align-items-end">
            <div class="col-md-5">
              <label for="att-class-select" class="form-label">Assigned Class</label>
              <select id="att-class-select" class="form-select">
                ${classes.map((c) => `<option value="${escapeHtml(c.subjectId)}" ${c.subjectId === selectedSubjectId ? 'selected' : ''}>${escapeHtml(c.subjectCode)} — ${escapeHtml(c.subjectName)} (Sec ${escapeHtml(c.section)})</option>`).join('')}
              </select>
            </div>
            <div class="col-md-3">
              <label for="att-date-input" class="form-label">Session Date</label>
              <input id="att-date-input" type="date" max="${todayIso}" class="form-control" value="${escapeHtml(selectedDate)}" />
            </div>
            <div class="col-md-4">
              <label for="att-slot-select" class="form-label">Class Session</label>
              <select id="att-slot-select" class="form-select">
                ${availableSessions.map((s) => `
                  <option value="${escapeHtml(s.sessionSlot)}" ${s.sessionSlot === selectedSlot ? 'selected' : ''}>
                    ${escapeHtml(s.sessionSlot)}${s.alreadyMarked ? ' (Marked)' : s.isScheduled ? ' (Scheduled)' : ''}
                  </option>
                `).join('')}
              </select>
            </div>
          </div>

          ${isFuture ? `
            <div class="dc-auth-alert tone-error mt-3 mb-0" role="alert">
              ${renderIcon('alert-circle', 18)}
              <div>Future attendance sessions (${escapeHtml(selectedDate)}) cannot be submitted as completed.</div>
            </div>
          ` : sessionData.existingSession ? `
            <div class="dc-auth-alert tone-info mt-3 mb-0" role="status">
              ${renderIcon('check-circle-2', 18)}
              <div>Existing attendance records loaded for <strong>${escapeHtml(selectedDate)} (${escapeHtml(selectedSlot)})</strong>. No duplicate session will be created.</div>
            </div>
          ` : ''}
        </section>

        <!-- STEP 2 & LIVE SUMMARY -->
        <section class="dc-card" aria-label="Step 2: Student attendance roster">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
            <div class="d-flex flex-wrap gap-3">
              <span class="dc-badge dc-badge-neutral">Total: <strong>${total}</strong></span>
              <span class="dc-badge dc-badge-success">Present: <strong id="att-sum-present">${present}</strong></span>
              <span class="dc-badge dc-badge-error">Absent: <strong id="att-sum-absent">${absent}</strong></span>
              <span class="dc-badge dc-badge-warning">Unmarked: <strong id="att-sum-unmarked">${unmarked}</strong></span>
            </div>

            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-sm btn-dc-secondary" id="att-all-present" ${isLocked || isFuture ? 'disabled' : ''}>Mark All Present</button>
              <button type="button" class="btn btn-sm btn-dc-secondary" id="att-all-absent" ${isLocked || isFuture ? 'disabled' : ''}>Mark All Absent</button>
              <button type="button" class="btn btn-sm btn-dc-ghost" id="att-clear-all" ${isLocked || isFuture ? 'disabled' : ''}>Clear</button>
            </div>
          </div>

          <div class="dc-search-box mb-3" style="max-width:340px;">
            <span class="dc-search-icon">${renderIcon('search', 16)}</span>
            <input type="search" id="att-stu-search" class="form-control" placeholder="Search enrolled student..." value="${escapeHtml(studentSearch)}" aria-label="Search students in attendance list" />
          </div>

          ${visibleStudents.length === 0 ? EmptyState({ icon: 'users', title: 'No matching students', description: 'No enrolled students match your search.' }) : `
            <div class="dc-table-wrap mb-4">
              <table class="dc-table">
                <thead>
                  <tr>
                    <th>Roll Number</th>
                    <th>Student Name</th>
                    <th class="text-end">Attendance Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${visibleStudents.map((stu) => `
                    <tr>
                      <td class="fw-medium">${escapeHtml(stu.rollNumber)}</td>
                      <td class="fw-semibold">${escapeHtml(stu.name)}</td>
                      <td class="text-end">
                        <div class="dc-att-toggle-group" role="group" aria-label="Attendance for ${escapeHtml(stu.name)}">
                          <button
                            type="button"
                            class="dc-att-btn ${stu.status === 'Present' ? 'is-present' : ''}"
                            aria-pressed="${stu.status === 'Present' ? 'true' : 'false'}"
                            data-mark-student="${escapeHtml(stu.studentId)}"
                            data-mark-val="Present"
                            ${isLocked || isFuture ? 'disabled' : ''}
                          >
                            ${renderIcon('check', 14)}
                            <span>Present</span>
                          </button>
                          <button
                            type="button"
                            class="dc-att-btn ${stu.status === 'Absent' ? 'is-absent' : ''}"
                            aria-pressed="${stu.status === 'Absent' ? 'true' : 'false'}"
                            data-mark-student="${escapeHtml(stu.studentId)}"
                            data-mark-val="Absent"
                            ${isLocked || isFuture ? 'disabled' : ''}
                          >
                            ${renderIcon('x', 14)}
                            <span>Absent</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}

          <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 pt-2 border-top">
            <span class="text-caption">All students must be marked Present or Absent before saving.</span>
            <button type="button" class="btn btn-dc-primary" id="att-save-btn" ${isLocked || isFuture || total === 0 ? 'disabled' : ''}>
              ${renderIcon('save', 16)}
              <span>${sessionData.existingSession ? 'Update Attendance' : 'Review & Save Attendance'}</span>
            </button>
          </div>
        </section>
      </div>
    `;

    refreshIcons(main);

    main.querySelector('#att-class-select')?.addEventListener('change', (e) => {
      selectedSubjectId = e.target.value;
      loadSessionsAndRecords(false);
    });

    main.querySelector('#att-date-input')?.addEventListener('change', (e) => {
      selectedDate = e.target.value || todayIso;
      loadSessionsAndRecords(false);
    });

    main.querySelector('#att-slot-select')?.addEventListener('change', (e) => {
      selectedSlot = e.target.value;
      loadSessionsAndRecords(true);
    });

    const searchInput = main.querySelector('#att-stu-search');
    searchInput?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      studentSearch = e.target.value;
      draw();
      const next = main.querySelector('#att-stu-search');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });

    main.querySelectorAll('[data-mark-student]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.markStudent;
        const val = btn.dataset.markVal;
        const stu = sessionData.students.find((s) => s.studentId === sid);
        if (!stu) return;
        stu.status = val;

        // Fast surgical DOM update without losing scroll or focus
        const group = btn.closest('.dc-att-toggle-group');
        if (group) {
          group.querySelectorAll('.dc-att-btn').forEach((b) => {
            const isP = b.dataset.markVal === 'Present' && val === 'Present';
            const isA = b.dataset.markVal === 'Absent' && val === 'Absent';
            b.classList.toggle('is-present', isP);
            b.classList.toggle('is-absent', isA);
            b.setAttribute('aria-pressed', isP || isA ? 'true' : 'false');
          });
        }
        updateSummaryDom();
      });
    });

    main.querySelector('#att-all-present')?.addEventListener('click', () => {
      sessionData.students.forEach((s) => { s.status = 'Present'; });
      draw();
    });

    main.querySelector('#att-all-absent')?.addEventListener('click', () => {
      sessionData.students.forEach((s) => { s.status = 'Absent'; });
      draw();
    });

    main.querySelector('#att-clear-all')?.addEventListener('click', () => {
      sessionData.students.forEach((s) => { s.status = null; });
      draw();
    });

    main.querySelector('#att-save-btn')?.addEventListener('click', () => {
      const currentUnmarked = sessionData.students.filter((s) => s.status !== 'Present' && s.status !== 'Absent').length;
      if (currentUnmarked > 0) {
        toast.warning('Incomplete Attendance', `${currentUnmarked} student(s) remain unmarked. Please mark every student first.`);
        return;
      }

      const pCount = sessionData.students.filter((s) => s.status === 'Present').length;
      const aCount = sessionData.students.filter((s) => s.status === 'Absent').length;

      openConfirmDialog({
        title: sessionData.existingSession ? 'Update Attendance Session?' : 'Confirm Attendance Submission',
        message: `${currentClass?.subjectCode} on ${selectedDate} (${selectedSlot}) — Present: ${pCount}, Absent: ${aCount}. Save to campus records?`,
        confirmLabel: sessionData.existingSession ? 'Update Records' : 'Save Attendance',
        onConfirm: async () => {
          const saveRes = await attendanceService.saveSessionRecords({
            subjectId: selectedSubjectId,
            date: selectedDate,
            sessionSlot: selectedSlot,
            markedByFacultyId: faculty.id,
            records: sessionData.students.map((s) => ({ studentId: s.studentId, status: s.status }))
          });
          if (!saveRes.ok) {
            toast.error('Save Failed', saveRes.error);
            return;
          }
          toast.success('Attendance Saved', 'Records synchronized with student attendance views.');
          await loadSessionsAndRecords(true);
        }
      });
    });
  }

  await loadSessionsAndRecords(false);
}
