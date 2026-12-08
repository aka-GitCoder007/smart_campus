import { FACULTY_ANNOUNCEMENT_CATEGORIES } from '../../config/constants.js';
import { escapeHtml, renderIcon, refreshIcons } from '../../utils/dom.js';
import { formatDate } from '../../utils/formatters.js';
import { validators, validateFields } from '../../utils/validators.js';
import { facultyService } from '../../services/facultyService.js';
import { announcementService } from '../../services/announcementService.js';
import { settingsService } from '../../services/settingsService.js';
import { renderTabs } from '../../components/Tabs.js';
import { StatusBadge } from '../../components/StatusBadge.js';
import { FormField, SelectField, TextareaField, applyFormErrors } from '../../components/FormControls.js';
import { openModal, openConfirmDialog } from '../../components/Modal.js';
import { SkeletonLoader, EmptyState } from '../../components/States.js';
import { toast } from '../../components/Toast.js';

export async function renderFacultyAnnouncementsView({ user, onBadgesRefresh }) {
  const main = document.getElementById('main-content');
  if (!main) return;

  main.innerHTML = SkeletonLoader({ rows: 4, type: 'table' });

  const [profRes, configRes] = await Promise.all([
    facultyService.getProfile(user.id),
    settingsService.getSystemConfig()
  ]);

  if (!profRes.ok) {
    main.innerHTML = EmptyState({ icon: 'megaphone', title: 'Announcements unavailable', description: profRes.error });
    refreshIcons(main);
    return;
  }

  const faculty = profRes.data;
  const sysConfig = configRes.ok ? configRes.data : { allowFacultyAnnouncementPublish: true, allowFacultyCampusWideAnnouncements: false };
  const classesRes = await facultyService.getAssignedClasses(faculty.id);
  const assignedClasses = classesRes.ok ? classesRes.data : [];

  let activeTab = 'published';
  let announcements = [];

  async function loadAnnouncements() {
    const res = await announcementService.getAll({ audience: 'Faculty', facultyUserId: user.id });
    announcements = res.ok ? res.data : [];
    draw();
  }

  function openAnnouncementEditorModal(existingDraft = null) {
    const defaultTargets = existingDraft?.targetSubjectIds?.length
      ? existingDraft.targetSubjectIds
      : assignedClasses.slice(0, 1).map((c) => c.subjectId);

    openModal({
      title: existingDraft ? 'Edit Draft Announcement' : 'Create Announcement',
      size: 'lg',
      bodyHtml: `
        <form id="fac-ann-form" novalidate>
          ${FormField({ id: 'ann-title', name: 'title', label: 'Announcement Title', value: existingDraft?.title || '', placeholder: 'e.g. Lab Submission Schedule Update', required: true })}
          <div class="row g-3">
            <div class="col-sm-6">
              ${SelectField({
                id: 'ann-cat',
                name: 'category',
                label: 'Category',
                value: existingDraft?.category || 'Academic',
                options: FACULTY_ANNOUNCEMENT_CATEGORIES
              })}
            </div>
            <div class="col-sm-6">
              ${SelectField({
                id: 'ann-prio',
                name: 'priority',
                label: 'Priority',
                value: existingDraft?.priority || 'Normal',
                options: ['Normal', 'Important', 'Urgent']
              })}
            </div>
          </div>

          <div class="mb-3">
            <label class="form-label">Target Assigned Classes <span class="text-danger" aria-hidden="true">*</span></label>
            <div class="d-flex flex-column gap-2 p-3 rounded-3 border" style="border-color:var(--color-border);background:var(--color-surface-subtle);">
              ${assignedClasses.map((c) => `
                <div class="form-check">
                  <input class="form-check-input" type="checkbox" name="targetSubjectIds" value="${escapeHtml(c.subjectId)}" id="tgt-${escapeHtml(c.subjectId)}" ${defaultTargets.includes(c.subjectId) ? 'checked' : ''} />
                  <label class="form-check-label text-body-sm" for="tgt-${escapeHtml(c.subjectId)}">
                    <strong>${escapeHtml(c.subjectCode)}</strong> — ${escapeHtml(c.subjectName)} (Sec ${escapeHtml(c.section)})
                  </label>
                </div>
              `).join('')}
              ${sysConfig.allowFacultyCampusWideAnnouncements ? `
                <div class="form-check pt-1 border-top">
                  <input class="form-check-input" type="checkbox" id="tgt-campus-wide" name="campusWide" ${existingDraft?.audience === 'Everyone' ? 'checked' : ''} />
                  <label class="form-check-label text-body-sm" for="tgt-campus-wide">Campus-wide (Everyone)</label>
                </div>
              ` : `<div class="text-caption">Campus-wide announcements are restricted by configuration.</div>`}
            </div>
          </div>

          ${TextareaField({
            id: 'ann-content',
            name: 'content',
            label: 'Announcement Content',
            value: existingDraft?.content || '',
            rows: 4,
            placeholder: 'Write clear instructions or notice details for enrolled students...',
            required: true
          })}
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-dc-ghost me-auto" id="ann-preview-btn">Preview</button>
        <button type="button" class="btn btn-dc-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-dc-secondary" id="ann-save-draft-btn">Save Draft</button>
        ${sysConfig.allowFacultyAnnouncementPublish ? `
          <button type="button" class="btn btn-dc-primary" id="ann-publish-btn">Publish Now</button>
        ` : ''}
      `,
      onMount: (modalEl, close) => {
        const form = modalEl.querySelector('#fac-ann-form');

        const extractValidated = () => {
          const fd = new FormData(form);
          const values = Object.fromEntries(fd.entries());
          const targets = fd.getAll('targetSubjectIds');
          const validation = validateFields(values, {
            title: [validators.required('Title'), validators.minLength(4, 'Title')],
            content: [validators.required('Content'), validators.minLength(10, 'Content')]
          });
          applyFormErrors(form, validation.errors);
          if (!validation.isValid) return null;
          if (targets.length === 0 && !fd.get('campusWide')) {
            toast.warning('Select Target Class', 'Choose at least one assigned class.');
            return null;
          }
          return {
            title: values.title,
            category: values.category,
            priority: values.priority,
            content: values.content,
            audience: fd.get('campusWide') ? 'Everyone' : 'Class',
            targetSubjectIds: targets,
            authorId: user.id,
            authorName: faculty.name,
            authorRole: 'faculty'
          };
        };

        modalEl.querySelector('#ann-preview-btn')?.addEventListener('click', () => {
          const payload = extractValidated();
          if (!payload) return;
          openModal({
            title: `Preview: ${payload.title}`,
            bodyHtml: `
              <div class="d-flex gap-2 mb-3">
                ${StatusBadge({ label: payload.category, tone: 'indigo', showDot: false })}
                ${StatusBadge({ label: payload.priority })}
              </div>
              <p class="text-body-sm" style="white-space:pre-line;">${escapeHtml(payload.content)}</p>
              <div class="text-caption border-top pt-2">Author: ${escapeHtml(faculty.name)} • Targets: ${escapeHtml(payload.targetSubjectIds.join(', ') || 'Everyone')}</div>
            `,
            footerHtml: `<button type="button" class="btn btn-dc-primary" data-modal-close>Close Preview</button>`
          });
        });

        modalEl.querySelector('#ann-save-draft-btn')?.addEventListener('click', async () => {
          const payload = extractValidated();
          if (!payload) return;
          const res = existingDraft
            ? await announcementService.updateDraft(existingDraft.id, payload)
            : await announcementService.createDraft(payload);
          if (!res.ok) {
            toast.error('Error', res.error);
            return;
          }
          close();
          activeTab = 'drafts';
          toast.success('Draft Saved', 'Draft saved privately (not visible to students).');
          await loadAnnouncements();
        });

        modalEl.querySelector('#ann-publish-btn')?.addEventListener('click', async () => {
          const payload = extractValidated();
          if (!payload) return;
          let res;
          if (existingDraft) {
            await announcementService.updateDraft(existingDraft.id, payload);
            res = await announcementService.publish(existingDraft.id);
          } else {
            res = await announcementService.create({ ...payload, status: 'Published' });
          }
          if (!res.ok) {
            toast.error('Publish Blocked', res.error);
            return;
          }
          close();
          activeTab = 'published';
          toast.success('Announcement Published', 'Enrolled students in the selected class(es) can now view this notice.');
          if (typeof onBadgesRefresh === 'function') onBadgesRefresh();
          await loadAnnouncements();
        });
      }
    });
  }

  function draw() {
    const publishedList = announcements.filter((a) => a.status === 'Published');
    const draftList = announcements.filter((a) => a.status === 'Draft' && a.authorId === user.id);

    const renderListHtml = (items, isDraft) => {
      if (items.length === 0) {
        return EmptyState({
          icon: isDraft ? 'file-edit' : 'megaphone',
          title: isDraft ? 'No saved drafts' : 'No published announcements',
          description: isDraft ? 'Save an announcement as a draft to edit or publish later.' : 'Create an announcement to notify your assigned classes.'
        });
      }

      return `
        <div class="d-flex flex-column gap-3">
          ${items.map((ann) => `
            <article class="dc-card">
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                <div class="d-flex flex-wrap gap-2">
                  ${StatusBadge({ label: ann.category, tone: 'indigo', showDot: false })}
                  ${StatusBadge({ label: ann.priority })}
                  ${ann.audience === 'Class'
                    ? `<span class="dc-badge dc-badge-neutral">Classes: ${escapeHtml((ann.targetSubjectIds || []).join(', '))}</span>`
                    : `<span class="dc-badge dc-badge-neutral">${escapeHtml(ann.audience)}</span>`
                  }
                </div>
                <span class="text-caption">${ann.publishedAt ? escapeHtml(formatDate(ann.publishedAt)) : 'Unpublished Draft'}</span>
              </div>
              <h2 class="dc-card-title mb-1">${escapeHtml(ann.title)}</h2>
              <p class="text-secondary-dc mb-3" style="white-space:pre-line;">${escapeHtml(ann.content)}</p>
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 border-top pt-2">
                <span class="text-caption">By ${escapeHtml(ann.authorName)}</span>
                ${isDraft ? `
                  <div class="d-flex gap-2">
                    <button type="button" class="btn btn-sm btn-dc-secondary" data-edit-draft="${escapeHtml(ann.id)}">Edit</button>
                    <button type="button" class="btn btn-sm btn-dc-danger" data-del-draft="${escapeHtml(ann.id)}">Delete</button>
                    ${sysConfig.allowFacultyAnnouncementPublish ? `
                      <button type="button" class="btn btn-sm btn-dc-primary" data-pub-draft="${escapeHtml(ann.id)}">Publish</button>
                    ` : ''}
                  </div>
                ` : ''}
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
            <h1 class="text-page-title mb-1">Announcements</h1>
            <p class="text-secondary-dc mb-0">Publish class-targeted notices or manage private drafts.</p>
          </div>
          <button type="button" class="btn btn-dc-primary" id="fac-create-ann-btn">
            ${renderIcon('plus', 16)}
            <span>Create Announcement</span>
          </button>
        </div>

        <div class="dc-card">
          <div id="fac-ann-tabs-mount"></div>
        </div>
      </div>
    `;

    refreshIcons(main);
    main.querySelector('#fac-create-ann-btn')?.addEventListener('click', () => openAnnouncementEditorModal(null));

    const wireTabActions = () => {
      refreshIcons(main);
      main.querySelectorAll('[data-edit-draft]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = draftList.find((d) => d.id === btn.dataset.editDraft);
          if (item) openAnnouncementEditorModal(item);
        });
      });

      main.querySelectorAll('[data-del-draft]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openConfirmDialog({
            title: 'Delete Draft Announcement?',
            message: 'This draft will be permanently removed from simulated storage.',
            confirmLabel: 'Delete Draft',
            tone: 'danger',
            onConfirm: async () => {
              await announcementService.remove(btn.dataset.delDraft);
              toast.info('Draft Deleted', 'Draft removed.');
              await loadAnnouncements();
            }
          });
        });
      });

      main.querySelectorAll('[data-pub-draft]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const res = await announcementService.publish(btn.dataset.pubDraft);
          if (!res.ok) {
            toast.error('Publish Failed', res.error);
            return;
          }
          activeTab = 'published';
          toast.success('Published', 'Announcement is now visible to targeted enrolled students.');
          if (typeof onBadgesRefresh === 'function') onBadgesRefresh();
          await loadAnnouncements();
        });
      });
    };

    renderTabs({
      id: 'fac-ann-tabs-mount',
      activeKey: activeTab,
      tabs: [
        { key: 'published', label: `Published (${publishedList.length})`, icon: 'megaphone', contentHtml: renderListHtml(publishedList, false) },
        { key: 'drafts', label: `Drafts (${draftList.length})`, icon: 'file-edit', contentHtml: renderListHtml(draftList, true) }
      ],
      onChange: (next) => {
        activeTab = next;
        wireTabActions();
      }
    });
    wireTabActions();
  }

  await loadAnnouncements();
}
