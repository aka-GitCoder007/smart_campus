/**
 * Reusable Client-Side Validation Utilities
 * Note: Server-side validation must be enforced by the PHP backend.
 */

export const validators = {
  required(label) {
    return (value) => {
      if (value === null || value === undefined || String(value).trim() === '') {
        return `${label} is required.`;
      }
      return null;
    };
  },

  email(value) {
    if (!value) return null;
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(String(value).trim()) ? null : 'Please enter a valid email address.';
  },

  minLength(min, label = 'Field') {
    return (value) => {
      if (!value) return null;
      return String(value).length >= min ? null : `${label} must be at least ${min} characters.`;
    };
  },

  phone(value) {
    if (!value) return null;
    const re = /^[+]?[\d\s()-]{7,20}$/;
    return re.test(String(value).trim()) ? null : 'Please enter a valid contact number.';
  },

  numberRange(min, max, label = 'Value') {
    return (value) => {
      const num = Number(value);
      if (value === '' || Number.isNaN(num)) return `${label} must be a number.`;
      if (num < min || num > max) return `${label} must be between ${min} and ${max}.`;
      return null;
    };
  }
};

export function validateFields(values, schema) {
  const errors = {};
  for (const [field, rules] of Object.entries(schema)) {
    for (const rule of rules) {
      const msg = rule(values[field], values);
      if (msg) {
        errors[field] = msg;
        break;
      }
    }
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors
  };
}
