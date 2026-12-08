import { escapeHtml, renderIcon } from '../utils/dom.js';

/**
 * Reusable Form Controls & Validation Display Helpers
 */
export function FormField({
  id,
  name = id,
  label,
  type = 'text',
  value = '',
  placeholder = '',
  required = false,
  readonly = false,
  disabled = false,
  error = '',
  helpText = ''
}) {
  const inputId = escapeHtml(id);
  const describedBy = [
    error ? `${inputId}-error` : '',
    helpText ? `${inputId}-help` : ''
  ].filter(Boolean).join(' ');

  return `
    <div class="mb-3">
      <label for="${inputId}" class="form-label">
        ${escapeHtml(label)} ${required ? '<span class="text-danger" aria-hidden="true">*</span>' : ''}
      </label>
      <input
        id="${inputId}"
        name="${escapeHtml(name)}"
        type="${escapeHtml(type)}"
        class="form-control ${error ? 'is-invalid' : ''}"
        value="${escapeHtml(value)}"
        placeholder="${escapeHtml(placeholder)}"
        ${required ? 'required' : ''}
        ${readonly ? 'readonly' : ''}
        ${disabled ? 'disabled' : ''}
        ${describedBy ? `aria-describedby="${describedBy}"` : ''}
        ${error ? 'aria-invalid="true"' : ''}
      />
      ${helpText ? `<div id="${inputId}-help" class="text-caption mt-1">${escapeHtml(helpText)}</div>` : ''}
      ${error ? `<div id="${inputId}-error" class="dc-field-error" role="alert">${renderIcon('alert-circle', 13)}<span>${escapeHtml(error)}</span></div>` : ''}
    </div>
  `;
}

export function SelectField({
  id,
  name = id,
  label,
  options = [],
  value = '',
  required = false,
  disabled = false,
  error = ''
}) {
  const selectId = escapeHtml(id);
  return `
    <div class="mb-3">
      <label for="${selectId}" class="form-label">
        ${escapeHtml(label)} ${required ? '<span class="text-danger" aria-hidden="true">*</span>' : ''}
      </label>
      <select
        id="${selectId}"
        name="${escapeHtml(name)}"
        class="form-select ${error ? 'is-invalid' : ''}"
        ${required ? 'required' : ''}
        ${disabled ? 'disabled' : ''}
        ${error ? `aria-invalid="true" aria-describedby="${selectId}-error"` : ''}
      >
        ${options.map((opt) => {
          const optVal = typeof opt === 'object' ? opt.value : opt;
          const optLabel = typeof opt === 'object' ? opt.label : opt;
          const selected = String(optVal) === String(value) ? 'selected' : '';
          return `<option value="${escapeHtml(optVal)}" ${selected}>${escapeHtml(optLabel)}</option>`;
        }).join('')}
      </select>
      ${error ? `<div id="${selectId}-error" class="dc-field-error" role="alert">${renderIcon('alert-circle', 13)}<span>${escapeHtml(error)}</span></div>` : ''}
    </div>
  `;
}

export function TextareaField({
  id,
  name = id,
  label,
  value = '',
  rows = 3,
  placeholder = '',
  required = false,
  error = ''
}) {
  const fieldId = escapeHtml(id);
  return `
    <div class="mb-3">
      <label for="${fieldId}" class="form-label">
        ${escapeHtml(label)} ${required ? '<span class="text-danger" aria-hidden="true">*</span>' : ''}
      </label>
      <textarea
        id="${fieldId}"
        name="${escapeHtml(name)}"
        rows="${rows}"
        class="form-control ${error ? 'is-invalid' : ''}"
        placeholder="${escapeHtml(placeholder)}"
        ${required ? 'required' : ''}
        ${error ? `aria-invalid="true" aria-describedby="${fieldId}-error"` : ''}
      >${escapeHtml(value)}</textarea>
      ${error ? `<div id="${fieldId}-error" class="dc-field-error" role="alert">${renderIcon('alert-circle', 13)}<span>${escapeHtml(error)}</span></div>` : ''}
    </div>
  `;
}

export function applyFormErrors(formEl, errors) {
  if (!formEl) return;
  formEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  formEl.querySelectorAll('.dc-dynamic-error').forEach((el) => el.remove());

  for (const [name, message] of Object.entries(errors)) {
    const input = formEl.querySelector(`[name="${CSS.escape(name)}"]`);
    if (!input) continue;
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
    const errEl = document.createElement('div');
    errEl.className = 'dc-field-error dc-dynamic-error';
    errEl.setAttribute('role', 'alert');
    errEl.textContent = message;
    input.insertAdjacentElement('afterend', errEl);
  }
}
