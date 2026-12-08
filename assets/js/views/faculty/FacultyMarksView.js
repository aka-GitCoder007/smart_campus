import { ASSESSMENT_CATEGORIES } from '../../config/constants.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { validators, validateFields } from '../../utils/validators.js';
import { facultyService } from '../../services/facultyService.js';
import { academicService } from '../../services/academicService.js';
import { settingsService } from '../../services/settingsService.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, SelectField, applyFormErrors } from '../../components/FormControls.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderFacultyMarksView({ user, queryParams = {} }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 5, type: 'table' });

  const [profRes, configRes] = await Promise.all([
    facultyService.getProfile(user.id),
    settingsService.getSystemConfig()
  ]);

  if (!profRes.ok) {
    main.innerHTML = EmptyState({ icon: 'award', title: 'Marks workspace unavailable', description: profRes.error });
    refreshIcons(main);
    return;
  }

  const faculty = profRes.data;
  const sysConfig = configRes.ok ? configRes.data : { allowFacultyCreateAssessment: true, allowFacultyPublishResults: true };
  const classesRes = await facultyService.getAssignedClasses(faculty.id);
  const classes = classesRes.ok ? classesRes.data : [];

  if (classes.length === 0) {
    main.innerHTML = EmptyState({ icon: 'presentation', title: 'No assigned classes', description: 'You have no assigned classes for marks management.' });
    refreshIcons(main);
    return;
  }

  let selectedSubjectId = classes.some((c) => c.subjectId === queryParams.subjectId)
    ? queryParams.subjectId
    : classes[0].subjectId;
  let assessments = [];
  let selectedAssessmentId = '';
  let entryData = { assessment: null, subject: null, rows: [] };
  let search = '';
  let isDirty = false;
  let validationErrors = {};

  async function loadAssessmentsAndMarks(keepAssessmentId = false) {
    const asmRes = await academicService.getAssessments({ facultyId: faculty.id, subjectId: selectedSubjectId });
    assessments = asmRes.ok ? asmRes.data : [];

    if (!keepAssessmentId || !assessments.some((a) => a.id === selectedAssessmentId)) {
      selectedAssessmentId = assessments[0]?.id || '';
    }

    if (selectedAssessmentId) {
      const entryRes = await academicService.getAssessmentMarksEntry({
        assessmentId: selectedAssessmentId,
        facultyId: faculty.id
      });
      entryData = entryRes.ok ? entryRes.data : { assessment: null, subject: null, rows: [] };
    } else {
      entryData = { assessment: null, subject: null, rows: [] };
    }

    isDirty = false;
    validationErrors = {};
    draw();
  }

  function validateRow(row, rawValue) {
    const max = Number(entryData.assessment?.maxMarks || 0);
    if (rawValue === '' || rawValue === null || rawValue === undefined) {
      row.obtainedMarks = null;
      delete validationErrors[row.studentId];
      return true;
    }
    const num = Number(rawValue);
    if (Number.isNaN(num) || num < 0 || num > max) {
      validationErrors[row.studentId] = `Must be 0–${max}`;
      return false;
    }
    row.obtainedMarks = num;
    delete validationErrors[row.studentId];
    return true;
  }

  function openCreateAssessmentModal() {
    openModal({
      title: 'Create Fictional Assessment',
      bodyHtml: `
        <form id="create-asm-form" novalidate>
          ${FormField({ id: 'asm-title', name: 'title', label: 'Assessment Title', placeholder: 'e.g. Lab Evaluation 2', required: true })}
          ${SelectField({
            id: 'asm-cat',
            name: 'category',
            label: 'Category',
            required: true,
            options: ASSESSMENT_CATEGORIES.map((c) => ({ value: c, label: c }))
          })}
          ${FormField({ id: 'asm-max', name: 'maxMarks', type: 'number', label: 'Maximum Marks', value: '25', required: true })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="submit" form="create-asm-form" class="btn btn-dc-primary">Create Draft Assessment</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#create-asm-form');
        form?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(form).entries());
          const validation = validateFields(values, {
            title: [validators.required('Title'), validators.minLength(3, 'Title')],
            category: [validators.required('Category')],
            maxMarks: [validators.required('Maximum Marks'), validators.numberRange(1, 500, 'Maximum Marks')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return;

          const res = await academicService.createAssessment({
            subjectId: selectedSubjectId,
            facultyId: faculty.id,
            title: values.title,
            category: values.category,
            maxMarks: Number(values.maxMarks)
          });
          if (!res.ok) {
            toast.error('Creation Failed', res.error);
            return;
          }
          close();
          selectedAssessmentId = res.data.id;
          toast.success('Assessment Created', `"${res.data.title}" saved as Draft.`);
          await loadAssessmentsAndMarks(true);
        });
      }
    });
  }

  function draw() {
    const asm = entryData.assessment;
    const rows = entryData.rows || [];
    const visibleRows = rows.filter((r) => {
      if (!search) return true;
      const q = search.toLowerCase();
      return r.name.toLowerCase().includes(q) || r.rollNumber.toLowerCase().includes(q);
    });

    const completedCount = rows.filter((r) => r.obtainedMarks !== null && r.obtainedMarks !== undefined).length;
    const missingCount = rows.length - completedCount;

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Marks and Results</h1>
            <p class="text-secondary-dc mb-0">Draft marks remain private to faculty. Publish results only when entries are complete.</p>
          </div>
          ${sysConfig.allowFacultyCreateAssessment ? `
            <button type="button" class="btn btn-dc-secondary" id="marks-new-asm-btn">
              ${renderIcon('plus', 15)}
              <span>New Assessment</span>
            </button>
          ` : ''}
        </div>

        <!-- Step 1 & 2: Class & Assessment Selector -->
        <section class="dc-card">
          <div class="row g-3 align-items-end">
            <div class="col-md-5">
              <label for="marks-class-sel" class="form-label">1. Select Assigned Class</label>
              <select id="marks-class-sel" class="form-select">
                ${classes.map((c) => `<option value="${escapeHtml(c.subjectId)}" ${c.subjectId === selectedSubjectId ? 'selected' : ''}>${escapeHtml(c.subjectCode)} — ${escapeHtml(c.subjectName)}</option>`).join('')}
              </select>
            </div>
            <div class="col-md-5">
              <label for="marks-asm-sel" class="form-label">2. Select Assessment</label>
              <select id="marks-asm-sel" class="form-select" ${assessments.length === 0 ? 'disabled' : ''}>
                ${assessments.length === 0
                  ? `<option value="">No assessments for this class</option>`
                  : assessments.map((a) => `<option value="${escapeHtml(a.id)}" ${a.id === selectedAssessmentId ? 'selected' : ''}>${escapeHtml(a.title)} (${escapeHtml(a.category)} • Max ${a.maxMarks}) — ${a.status}</option>`).join('')
                }
              </select>
            </div>
            <div class="col-md-2 d-flex justify-content-md-end">
              ${asm ? StatusBadge({ label: asm.status }) : ''}
            </div>
          </div>
        </section>

        ${!asm ? `
          <div class="dc-card">${EmptyState({ icon: 'award', title: 'No assessment selected', description: 'Select or create an assessment to enter student marks.' })}</div>
        ` : `
          <section class="dc-card">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <span class="dc-badge dc-badge-indigo">Max Marks: <strong>${asm.maxMarks}</strong></span>
                <span class="dc-badge dc-badge-success">Completed: <strong id="marks-completed-count">${completedCount}</strong></span>
                <span class="dc-badge dc-badge-warning">Missing: <strong id="marks-missing-count">${missingCount}</strong></span>
                ${isDirty ? `<span class="dc-badge dc-badge-warning" id="marks-dirty-pill">Unsaved changes</span>` : `<span id="marks-dirty-pill"></span>`}
              </div>
              <div class="dc-search-box" style="max-width:300px;">
                <span class="dc-search-icon">${renderIcon('search', 16)}</span>
                <input type="search" id="marks-search" class="form-control" placeholder="Search roll no or name..." value="${escapeHtml(search)}" aria-label="Search students in marks table" />
              </div>
            </div>

            <div class="dc-table-wrap mb-4">
              <table class="dc-table">
                <thead>
                  <tr>
                    <th>Roll Number</th>
                    <th>Student Name</th>
                    <th>Max Marks</th>
                    <th>Marks Obtained (Tab-friendly)</th>
                    <th>Entry Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${visibleRows.map((row) => {
                    const isMissing = row.obtainedMarks === null || row.obtainedMarks === undefined;
                    const err = validationErrors[row.studentId];
                    return `
                      <tr>
                        <td class="fw-medium">${escapeHtml(row.rollNumber)}</td>
                        <td class="fw-semibold">${escapeHtml(row.name)}</td>
                        <td>${asm.maxMarks}</td>
                        <td>
                          <div class="d-flex align-items-center gap-2">
                            <input
                              type="number"
                              min="0"
                              max="${asm.maxMarks}"
                              step="0.5"
                              class="form-control form-control-sm dc-marks-input ${err ? 'is-invalid' : ''}"
                              value="${isMissing ? '' : escapeHtml(row.obtainedMarks)}"
                              placeholder="Missing"
                              data-marks-input="${escapeHtml(row.studentId)}"
                              aria-label="Marks for ${escapeHtml(row.name)} out of ${asm.maxMarks}"
                            />
                            <span class="text-caption text-danger" data-marks-err="${escapeHtml(row.studentId)}">${escapeHtml(err || '')}</span>
                          </div>
                        </td>
                        <td data-marks-status="${escapeHtml(row.studentId)}">
                          ${isMissing
                            ? StatusBadge({ label: 'Missing', tone: 'warning' })
                            : StatusBadge({ label: 'Entered', tone: 'success' })
                          }
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>

            <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 pt-3 border-top">
              <span class="text-caption">Leave input blank for Missing (distinct from 0). Publishing authority is configurable.</span>
              <div class="d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-dc-secondary" id="marks-save-draft-btn">
                  ${renderIcon('save', 15)}
                  <span>Save Draft</span>
                </button>
                ${sysConfig.allowFacultyPublishResults ? `
                  <button type="button" class="btn btn-dc-primary" id="marks-publish-btn">
                    ${renderIcon('upload-cloud', 15)}
                    <span>${asm.status === 'Published' ? 'Re-Publish Results' : 'Publish Results'}</span>
                  </button>
                ` : ''}
              </div>
            </div>
          </section>
        `}
      </div>
    `;

    refreshIcons(main);

    const confirmDiscardIfDirty = (nextFn) => {
      if (!isDirty) return nextFn();
      openConfirmDialog({
        title: 'Unsaved Marks Changes',
        message: 'You have unsaved marks entries. Switching now will discard unsaved edits.',
        confirmLabel: 'Discard & Switch',
        tone: 'danger',
        onConfirm: nextFn
      });
    };

    main.querySelector('#marks-new-asm-btn')?.addEventListener('click', openCreateAssessmentModal);

    main.querySelector('#marks-class-sel')?.addEventListener('change', (e) => {
      const nextSub = e.target.value;
      confirmDiscardIfDirty(() => {
        selectedSubjectId = nextSub;
        loadAssessmentsAndMarks(false);
      });
    });

    main.querySelector('#marks-asm-sel')?.addEventListener('change', (e) => {
      const nextAsm = e.target.value;
      confirmDiscardIfDirty(() => {
        selectedAssessmentId = nextAsm;
        loadAssessmentsAndMarks(true);
      });
    });

    const searchInput = main.querySelector('#marks-search');
    searchInput?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      search = e.target.value;
      draw();
      const next = main.querySelector('#marks-search');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });

    main.querySelectorAll('[data-marks-input]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const sid = inp.dataset.marksInput;
        const row = entryData.rows.find((r) => r.studentId === sid);
        if (!row) return;
        isDirty = true;
        const ok = validateRow(row, inp.value);
        inp.classList.toggle('is-invalid', !ok);

        const errEl = main.querySelector(`[data-marks-err="${CSS.escape(sid)}"]`);
        if (errEl) errEl.textContent = validationErrors[sid] || '';

        const statusCell = main.querySelector(`[data-marks-status="${CSS.escape(sid)}"]`);
        if (statusCell) {
          const isMissing = row.obtainedMarks === null || row.obtainedMarks === undefined;
          statusCell.innerHTML = isMissing
            ? StatusBadge({ label: 'Missing', tone: 'warning' })
            : StatusBadge({ label: 'Entered', tone: 'success' });
        }

        const comp = entryData.rows.filter((r) => r.obtainedMarks !== null && r.obtainedMarks !== undefined).length;
        const miss = entryData.rows.length - comp;
        const cEl = main.querySelector('#marks-completed-count');
        const mEl = main.querySelector('#marks-missing-count');
        const dEl = main.querySelector('#marks-dirty-pill');
        if (cEl) cEl.textContent = String(comp);
        if (mEl) mEl.textContent = String(miss);
        if (dEl) {
          dEl.className = 'dc-badge dc-badge-warning';
          dEl.textContent = 'Unsaved changes';
        }
      });
    });

    const saveDraftNow = async () => {
      if (Object.keys(validationErrors).length > 0) {
        toast.error('Invalid Marks', 'Fix out-of-range or negative marks before saving.');
        return false;
      }
      const res = await academicService.saveMarksDraft({
        assessmentId: asm.id,
        facultyId: faculty.id,
        entries: entryData.rows.map((r) => ({ studentId: r.studentId, obtainedMarks: r.obtainedMarks }))
      });
      if (!res.ok) {
        toast.error('Save Failed', res.error);
        return false;
      }
      isDirty = false;
      toast.success('Draft Saved', `Saved ${res.data.savedCount} entries (drafts remain hidden from students).`);
      await loadAssessmentsAndMarks(true);
      return true;
    };

    main.querySelector('#marks-save-draft-btn')?.addEventListener('click', saveDraftNow);

    main.querySelector('#marks-publish-btn')?.addEventListener('click', async () => {
      if (Object.keys(validationErrors).length > 0) {
        toast.error('Invalid Marks', 'Fix invalid marks before publishing.');
        return;
      }
      const comp = entryData.rows.filter((r) => r.obtainedMarks !== null && r.obtainedMarks !== undefined).length;
      const miss = entryData.rows.length - comp;

      if (miss > 0) {
        toast.warning('Missing Marks', `${miss} student(s) still have missing marks. Complete all entries before publishing.`);
        return;
      }

      openConfirmDialog({
        title: 'Publish Assessment Results?',
        message: `Class: ${entryData.subject?.code} | Assessment: ${asm.title} | Completed: ${comp} | Missing: ${miss}. Published results become visible in the Student Portal.`,
        confirmLabel: 'Publish Results',
        onConfirm: async () => {
          if (isDirty) {
            const saved = await academicService.saveMarksDraft({
              assessmentId: asm.id,
              facultyId: faculty.id,
              entries: entryData.rows.map((r) => ({ studentId: r.studentId, obtainedMarks: r.obtainedMarks }))
            });
            if (!saved.ok) {
              toast.error('Save Failed', saved.error);
              return;
            }
          }
          const pubRes = await academicService.publishResults({ assessmentId: asm.id, facultyId: faculty.id });
          if (!pubRes.ok) {
            toast.error('Publication Blocked', pubRes.error);
            return;
          }
          toast.success('Results Published', `${asm.title} is now visible to enrolled demo students.`);
          await loadAssessmentsAndMarks(true);
        }
      });
    });
  }

  await loadAssessmentsAndMarks(false);
}
