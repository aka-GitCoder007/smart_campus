import { ANNOUNCEMENT_CATEGORIES } from '../../config/constants.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate } from '../../utils/formatters.js';
import { validators, validateFields } from '../../utils/validators.js';
import { announcementService } from '../../services/announcementService.js';
import { departmentService } from '../../services/departmentService.js';
import { academicService } from '../../services/academicService.js';
import { renderTabs } from '../../components/Tabs.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, SelectField, TextareaField, applyFormErrors } from '../../components/FormControls.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderAdminAnnouncementsView({ user, queryParams = {} }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'table' });

  const [deptRes, courseRes, subRes] = await Promise.all([
    departmentService.getAll(),
    academicService.getCourses(),
    academicService.getSubjects()
  ]);

  const departments = deptRes.ok ? deptRes.data : [];
  const courses = courseRes.ok ? courseRes.data : [];
  const subjects = subRes.ok ? subRes.data : [];

  let announcements = [];
  let activeTab = 'published';

  async function loadAll() {
    const res = await announcementService.getAll({});
    announcements = res.ok ? res.data : [];
    draw();
  }

  function openEditorModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal({
      title: isEdit ? 'Edit Announcement' : 'Create Announcement',
      size: 'lg',
      bodyHtml: `
        <form id="adm-ann-form" novalidate>
          ${FormField({ id: 'a-title', name: 'title', label: 'Title', value: existing?.title || '', required: true })}
          <div class="row g-3">
            <div class="col-sm-4">${SelectField({ id: 'a-cat', name: 'category', label: 'Category', value: existing?.category || 'Academic', options: ANNOUNCEMENT_CATEGORIES })}</div>
            <div class="col-sm-4">${SelectField({ id: 'a-prio', name: 'priority', label: 'Priority', value: existing?.priority || 'Normal', options: ['Normal', 'Important', 'Urgent'] })}</div>
            <div class="col-sm-4">${SelectField({ id: 'a-aud', name: 'audience', label: 'Target Audience', value: existing?.audience || 'Everyone', options: ['Everyone', 'Students', 'Faculty', 'Department', 'Course', 'Class'] })}</div>
          </div>

          <div id="a-target-extra"></div>

          ${TextareaField({ id: 'a-content', name: 'content', label: 'Description', value: existing?.content || '', rows: 4, required: true })}
          <div class="form-check form-switch">
            <input class="form-check-input" type="checkbox" role="switch" id="a-pin" name="isPinned" ${existing?.isPinned ? 'checked' : ''} />
            <label class="form-check-label text-body-sm fw-medium" for="a-pin">Pin notice at top of feed</label>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-ghost me-auto" id="a-preview-btn">Preview</button>
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-dc-secondary" id="a-draft-btn">Save Draft</button>
        <button type="button" class="btn btn-dc-primary" id="a-pub-btn">Publish</button>
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#adm-ann-form');
        const audSel = modalEl.querySelector('#a-aud');
        const extraBox = modalEl.querySelector('#a-target-extra');

        function renderTargetExtra() {
          const aud = audSel.value;
          if (aud === 'Department') {
            extraBox.innerHTML = SelectField({
              id: 'a-dept', name: 'targetDepartmentId', label: 'Select Target Department',
              value: existing?.targetDepartmentId || departments[0]?.id || '',
              options: departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))
            });
          } else if (aud === 'Course') {
            extraBox.innerHTML = SelectField({
              id: 'a-course', name: 'targetCourseId', label: 'Select Target Course',
              value: existing?.targetCourseId || courses[0]?.id || '',
              options: courses.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` }))
            });
          } else if (aud === 'Class') {
            extraBox.innerHTML = SelectField({
              id: 'a-class', name: 'targetSubjectId', label: 'Select Target Class / Subject',
              value: existing?.targetSubjectIds?.[0] || subjects[0]?.id || '',
              options: subjects.map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` }))
            });
          } else {
            extraBox.innerHTML = '';
          }
        }

        renderTargetExtra();
        audSel?.addEventListener('change', renderTargetExtra);

        const buildPayload = () => {
          const fd = new FormData(form);
          const values = Object.fromEntries(fd.entries());
          const validation = validateFields(values, {
            title: [validators.required('Title'), validators.minLength(4, 'Title')],
            content: [validators.required('Description'), validators.minLength(10, 'Description')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return null;

          return {
            title: values.title,
            content: values.content,
            category: values.category,
            priority: values.priority,
            audience: values.audience,
            targetDepartmentId: values.audience === 'Department' ? values.targetDepartmentId : null,
            targetCourseId: values.audience === 'Course' ? values.targetCourseId : null,
            targetSubjectIds: values.audience === 'Class' && values.targetSubjectId ? [values.targetSubjectId] : [],
            isPinned: Boolean(fd.get('isPinned')),
            authorId: user.id,
            authorName: user.name
          };
        };

        modalEl.querySelector('#a-preview-btn')?.addEventListener('click', () => {
          const p = buildPayload();
          if (!p) return;
          openModal({
            title: `Preview: ${p.title}`,
            bodyHtml: `
              <div class="d-flex gap-2 mb-3">
                ${StatusBadge({ label: p.category, tone: 'indigo', showDot: false })}
                ${StatusBadge({ label: p.priority })}
                ${StatusBadge({ label: `Audience: ${p.audience}`, tone: 'neutral', showDot: false })}
              </div>
              <p class="text-body-sm mb-0" style="white-space:pre-line;">${escapeHtml(p.content)}</p>
            `,
            footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close Preview</button>`
          });
        });

        modalEl.querySelector('#a-draft-btn')?.addEventListener('click', async () => {
          const p = buildPayload();
          if (!p) return;
          const res = isEdit
            ? await announcementService.update(existing.id, { ...p, status: 'Draft' })
            : await announcementService.createDraft(p);
          if (!res.ok) return toast.error('Error', res.error);
          close();
          activeTab = 'drafts';
          toast.success('Draft Saved', 'Draft saved privately.');
          await loadAll();
        });

        modalEl.querySelector('#a-pub-btn')?.addEventListener('click', () => {
          const p = buildPayload();
          if (!p) return;
          openConfirmDialog({
            title: 'Publish Announcement?',
            message: `Publish "${p.title}" to audience: ${p.audience}?`,
            confirmLabel: 'Publish Now',
            onConfirm: async () => {
              let res;
              if (isEdit) {
                await announcementService.update(existing.id, p);
                res = await announcementService.publish(existing.id, true);
              } else {
                res = await announcementService.create({ ...p, status: 'Published' });
              }
              if (!res.ok) return toast.error('Publish Failed', res.error);
              close();
              activeTab = 'published';
              toast.success('Announcement Published', 'Intended portals now display this notice.');
              await loadAll();
            }
          });
        });
      }
    });
  }

  function draw() {
    const published = announcements.filter((a) => a.status === 'Published');
    const drafts = announcements.filter((a) => a.status === 'Draft');
    const archived = announcements.filter((a) => a.status === 'Archived');

    const renderList = (items, mode) => {
      if (items.length === 0) {
        return EmptyState({
          icon: 'megaphone',
          title: `No ${mode} announcements`,
          description: 'Use Create Announcement to draft or publish institutional notices.'
        });
      }
      return `
        <div class="d-flex flex-column gap-3">
          ${items.map((a) => `
            <article class="dc-card">
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <div class="d-flex flex-wrap gap-2">
                  ${a.isPinned ? `<span class="dc-badge dc-badge-indigo">${renderIcon('pin', 12)}<span>Pinned</span></span>` : ''}
                  ${StatusBadge({ label: a.category, tone: 'indigo', showDot: false })}
                  ${StatusBadge({ label: a.priority })}
                  ${StatusBadge({ label: `Audience: ${a.audience}`, tone: 'neutral', showDot: false })}
                </div>
                <span class="text-caption">${a.publishedAt ? escapeHtml(formatDate(a.publishedAt)) : 'Draft'}</span>
              </div>
              <h2 class="dc-card-title mb-1">${escapeHtml(a.title)}</h2>
              <p class="text-secondary-dc mb-3" style="white-space:pre-line;">${escapeHtml(a.content)}</p>
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 border-top pt-2">
                <span class="text-caption">Author: ${escapeHtml(a.authorName)}</span>
                <div class="d-flex flex-wrap gap-2">
                  ${mode !== 'archived' ? `<button type="button" class="btn btn-sm btn-dc-secondary" data-adm-pin="${escapeHtml(a.id)}">${a.isPinned ? 'Unpin' : 'Pin'}</button>` : ''}
                  <button type="button" class="btn btn-sm btn-dc-secondary" data-adm-edit-ann="${escapeHtml(a.id)}">Edit</button>
                  ${mode === 'drafts' ? `<button type="button" class="btn btn-sm btn-dc-primary" data-adm-pub-ann="${escapeHtml(a.id)}">Publish</button>` : ''}
                  ${mode !== 'archived' ? `<button type="button" class="btn btn-sm btn-dc-ghost text-danger" data-adm-arch-ann="${escapeHtml(a.id)}">Archive</button>` : ''}
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `;
    };

    main.innerHTML = `
      <div class="anim-page-enter d-flex flex-column gap-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h1 class="text-page-title mb-1">Announcement Management</h1>
            <p class="text-secondary-dc mb-0">Institution-wide notice board overseeing admin and faculty communications.</p>
          </div>
          <button type="button" class="btn btn-dc-primary" id="adm-create-ann-btn">
            ${renderIcon('plus', 16)}
            <span>Create Announcement</span>
          </button>
        </div>
        <div class="dc-card">
          <div id="adm-ann-tabs-mount"></div>
        </div>
      </div>
    `;

    refreshIcons(main);
    main.querySelector('#adm-create-ann-btn')?.addEventListener('click', () => openEditorModal(null));

    const wireEvents = () => {
      refreshIcons(main);
      main.querySelectorAll('[data-adm-edit-ann]').forEach((b) => {
        b.addEventListener('click', () => openEditorModal(announcements.find((a) => a.id === b.dataset.admEditAnn)));
      });
      main.querySelectorAll('[data-adm-pin]').forEach((b) => {
        b.addEventListener('click', async () => {
          const item = announcements.find((a) => a.id === b.dataset.admPin);
          if (!item) return;
          await announcementService.update(item.id, { isPinned: !item.isPinned });
          toast.info(item.isPinned ? 'Unpinned' : 'Pinned', 'Notice priority updated.');
          await loadAll();
        });
      });
      main.querySelectorAll('[data-adm-pub-ann]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Publish Draft?',
            message: 'Make this announcement visible to its targeted recipients?',
            confirmLabel: 'Publish',
            onConfirm: async () => {
              await announcementService.publish(b.dataset.admPubAnn, true);
              activeTab = 'published';
              toast.success('Published', 'Announcement published.');
              await loadAll();
            }
          });
        });
      });
      main.querySelectorAll('[data-adm-arch-ann]').forEach((b) => {
        b.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Archive Announcement?',
            message: 'Archived notices are removed from active student and faculty feeds.',
            confirmLabel: 'Archive',
            tone: 'danger',
            onConfirm: async () => {
              await announcementService.archive(b.dataset.admArchAnn);
              toast.info('Archived', 'Announcement moved to archive.');
              await loadAll();
            }
          });
        });
      });
    };

    renderTabs({
      id: 'adm-ann-tabs-mount',
      activeKey: activeTab,
      tabs: [
        { key: 'published', label: `All Published (${published.length})`, icon: 'megaphone', contentHtml: renderList(published, 'published') },
        { key: 'drafts', label: `Drafts (${drafts.length})`, icon: 'file-edit', contentHtml: renderList(drafts, 'drafts') },
        { key: 'archived', label: `Archived (${archived.length})`, icon: 'archive', contentHtml: renderList(archived, 'archived') }
      ],
      onChange: (next) => {
        activeTab = next;
        wireEvents();
      }
    });
    wireEvents();
  }

  await loadAll();
  if (queryParams.action === 'add') {
    openEditorModal(null);
  }
}
