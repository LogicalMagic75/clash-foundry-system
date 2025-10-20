/**
 * CLASH System - Dialog Builder Service
 * Reusable dialog builder to eliminate code duplication
 * Provides consistent styling and validation across all dialogs
 */

import { ValidationService } from './ValidationService.js';

export class DialogBuilder {
  /**
   * Create a new dialog builder
   * @param {object} options - Dialog configuration
   */
  constructor(options = {}) {
    this.title = options.title || 'Dialog';
    this.content = options.content || '';
    this.buttons = options.buttons || {};
    this.defaultButton = options.defaultButton || null;
    this.closeButton = options.closeButton !== false;
    this.width = options.width || 400;
    this.height = options.height || null;
    this.classes = options.classes || [];
    this.validators = options.validators || {};
    this.onRender = options.onRender || null;
  }

  /**
   * Add a form field to the dialog
   * @param {object} field - Field configuration
   * @returns {DialogBuilder} - This builder for chaining
   */
  addField(field) {
    if (!this.fields) {
      this.fields = [];
    }
    this.fields.push(field);
    return this;
  }

  /**
   * Add a button to the dialog
   * @param {string} key - Button key
   * @param {object} config - Button configuration
   * @returns {DialogBuilder} - This builder for chaining
   */
  addButton(key, config) {
    this.buttons[key] = config;
    return this;
  }

  /**
   * Set custom content HTML
   * @param {string} html - HTML content
   * @returns {DialogBuilder} - This builder for chaining
   */
  setContent(html) {
    this.content = html;
    return this;
  }

  /**
   * Build and show the dialog
   * @returns {Promise<object|null>} - Form data or null if cancelled
   */
  async show() {
    return new Promise((resolve) => {
      let submitted = false;

      // Build content if using fields
      if (this.fields && this.fields.length > 0) {
        this.content = this.buildFieldsHTML();
      }

      // Wrap buttons to include validation
      const wrappedButtons = {};
      for (const [key, config] of Object.entries(this.buttons)) {
        wrappedButtons[key] = {
          ...config,
          callback: async (html) => {
            // Validate if this is a submit button
            if (config.validate !== false) {
              const validation = this.validateForm(html);
              if (!validation.valid) {
                ValidationService.displayErrors(validation.errors, 'Form Validation');
                return false; // Prevent dialog from closing
              }
            }

            submitted = true;

            // Extract form data
            const formData = this.extractFormData(html);

            // Call original callback if provided
            if (config.callback) {
              const result = await config.callback(html, formData);
              resolve(result !== undefined ? result : formData);
            } else {
              resolve(formData);
            }
          }
        };
      }

      // Add default close button if needed
      if (this.closeButton && !wrappedButtons.close && !wrappedButtons.cancel) {
        wrappedButtons.cancel = {
          label: 'Cancel',
          callback: () => {
            resolve(null);
          }
        };
      }

      const dialog = new Dialog({
        title: this.title,
        content: this.content,
        buttons: wrappedButtons,
        default: this.defaultButton,
        close: () => {
          if (!submitted) {
            resolve(null);
          }
        },
        render: (html) => {
          if (this.onRender) {
            this.onRender(html);
          }
        }
      }, {
        width: this.width,
        height: this.height,
        classes: ['clash-dialog', ...this.classes]
      });

      dialog.render(true);
    });
  }

  /**
   * Build HTML for form fields
   * @returns {string} - HTML
   */
  buildFieldsHTML() {
    let html = '<form class="clash-dialog-form">';

    for (const field of this.fields) {
      html += this.buildFieldHTML(field);
    }

    html += '</form>';
    return html;
  }

  /**
   * Build HTML for a single field
   * @param {object} field - Field configuration
   * @returns {string} - HTML
   */
  buildFieldHTML(field) {
    const type = field.type || 'text';
    const name = field.name || '';
    const label = field.label || '';
    const value = field.value !== undefined ? field.value : '';
    const placeholder = field.placeholder || '';
    const required = field.required ? 'required' : '';
    const disabled = field.disabled ? 'disabled' : '';
    const help = field.help || '';
    const options = field.options || [];

    let html = '<div class="form-group">';
    
    if (label) {
      html += `<label>${label}${field.required ? ' *' : ''}</label>`;
    }

    switch (type) {
      case 'text':
      case 'number':
        html += `<input type="${type}" name="${name}" value="${value}" placeholder="${placeholder}" ${required} ${disabled}/>`;
        break;

      case 'textarea':
        const rows = field.rows || 3;
        html += `<textarea name="${name}" rows="${rows}" placeholder="${placeholder}" ${required} ${disabled}>${value}</textarea>`;
        break;

      case 'select':
        html += `<select name="${name}" ${required} ${disabled}>`;
        for (const opt of options) {
          const optValue = typeof opt === 'object' ? opt.value : opt;
          const optLabel = typeof opt === 'object' ? opt.label : opt;
          const selected = optValue === value ? 'selected' : '';
          html += `<option value="${optValue}" ${selected}>${optLabel}</option>`;
        }
        html += '</select>';
        break;

      case 'checkbox':
        const checked = value ? 'checked' : '';
        html += `<input type="checkbox" name="${name}" ${checked} ${disabled}/>`;
        if (field.checkboxLabel) {
          html += ` <span>${field.checkboxLabel}</span>`;
        }
        break;

      case 'radio':
        for (const opt of options) {
          const optValue = typeof opt === 'object' ? opt.value : opt;
          const optLabel = typeof opt === 'object' ? opt.label : opt;
          const checked = optValue === value ? 'checked' : '';
          html += `<label><input type="radio" name="${name}" value="${optValue}" ${checked} ${disabled}/> ${optLabel}</label><br/>`;
        }
        break;

      case 'html':
        html += field.html || '';
        break;
    }

    if (help) {
      html += `<div class="form-help">${help}</div>`;
    }

    html += '</div>';
    return html;
  }

  /**
   * Validate form data
   * @param {jQuery} html - Dialog HTML
   * @returns {object} - {valid: boolean, errors: string[]}
   */
  validateForm(html) {
    const errors = [];

    if (!this.fields) {
      return { valid: true, errors: [] };
    }

    for (const field of this.fields) {
      if (!field.name) continue;

      const value = html.find(`[name="${field.name}"]`).val();
      const validator = this.validators[field.name];

      // Required field check
      if (field.required && (!value || value.toString().trim() === '')) {
        errors.push(`${field.label || field.name} is required`);
        continue;
      }

      // Custom validator
      if (validator && value) {
        const result = validator(value, html);
        if (result !== true) {
          errors.push(result || `Invalid ${field.label || field.name}`);
        }
      }

      // Type-specific validation
      if (field.type === 'number' && value) {
        const num = Number(value);
        if (isNaN(num)) {
          errors.push(`${field.label || field.name} must be a number`);
        } else {
          if (field.min !== undefined && num < field.min) {
            errors.push(`${field.label || field.name} must be at least ${field.min}`);
          }
          if (field.max !== undefined && num > field.max) {
            errors.push(`${field.label || field.name} must be at most ${field.max}`);
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  /**
   * Extract form data from dialog
   * @param {jQuery} html - Dialog HTML
   * @returns {object} - Form data
   */
  extractFormData(html) {
    const data = {};

    // Extract all form inputs
    html.find('input, select, textarea').each((i, el) => {
      const $el = $(el);
      const name = $el.attr('name');
      if (!name) return;

      if ($el.attr('type') === 'checkbox') {
        data[name] = $el.is(':checked');
      } else if ($el.attr('type') === 'number') {
        data[name] = Number($el.val());
      } else {
        data[name] = $el.val();
      }
    });

    return data;
  }

  /**
   * Create a confirmation dialog
   * @param {object} options - {title, content, confirmLabel, cancelLabel}
   * @returns {Promise<boolean>} - True if confirmed
   */
  static async confirm(options = {}) {
    const {
      title = 'Confirm',
      content = 'Are you sure?',
      confirmLabel = 'Confirm',
      cancelLabel = 'Cancel'
    } = options;

    return new Promise((resolve) => {
      new Dialog({
        title: title,
        content: `<div class="clash-confirm-dialog">${content}</div>`,
        buttons: {
          confirm: {
            label: confirmLabel,
            callback: () => resolve(true)
          },
          cancel: {
            label: cancelLabel,
            callback: () => resolve(false)
          }
        },
        default: 'cancel',
        close: () => resolve(false)
      }).render(true);
    });
  }

  /**
   * Create an alert dialog
   * @param {object} options - {title, content}
   * @returns {Promise<void>}
   */
  static async alert(options = {}) {
    const {
      title = 'Alert',
      content = ''
    } = options;

    return new Promise((resolve) => {
      new Dialog({
        title: title,
        content: `<div class="clash-alert-dialog">${content}</div>`,
        buttons: {
          ok: {
            label: 'OK',
            callback: () => resolve()
          }
        },
        default: 'ok',
        close: () => resolve()
      }).render(true);
    });
  }

  /**
   * Create a simple input prompt
   * @param {object} options - {title, label, value, type}
   * @returns {Promise<string|null>} - Input value or null
   */
  static async prompt(options = {}) {
    const {
      title = 'Input',
      label = 'Enter value:',
      value = '',
      type = 'text',
      placeholder = ''
    } = options;

    const builder = new DialogBuilder({ title });
    builder.addField({
      type: type,
      name: 'value',
      label: label,
      value: value,
      placeholder: placeholder,
      required: true
    });

    builder.addButton('submit', {
      label: 'Submit',
      callback: (html, data) => data.value
    });

    builder.addButton('cancel', {
      label: 'Cancel',
      callback: () => null
    });

    return await builder.show();
  }

  /**
   * Create a skill creation dialog
   * @param {object} options - {actor, attribute}
   * @returns {Promise<object|null>} - Skill data or null
   */
  static async skillCreation(options = {}) {
    const { actor = null, attribute = 'force' } = options;
    
    const builder = new DialogBuilder({ 
      title: 'Create New Skill',
      width: 500 
    });

    builder.addField({
      type: 'text',
      name: 'name',
      label: 'Skill Name',
      placeholder: 'Enter skill name',
      required: true
    });

    builder.addField({
      type: 'select',
      name: 'attribute',
      label: 'Attribute',
      value: attribute,
      options: [
        { value: 'force', label: 'Force' },
        { value: 'resilience', label: 'Resilience' },
        { value: 'deftness', label: 'Deftness' },
        { value: 'reason', label: 'Reason' },
        { value: 'will', label: 'Will' },
        { value: 'acuity', label: 'Acuity' }
      ],
      required: true
    });

    builder.addField({
      type: 'select',
      name: 'category',
      label: 'Category',
      value: 'other',
      options: [
        { value: 'attack', label: 'Attack' },
        { value: 'defense', label: 'Defense' },
        { value: 'stabilization', label: 'Stabilization' },
        { value: 'healing', label: 'Healing' },
        { value: 'initiative', label: 'Initiative' },
        { value: 'other', label: 'Other' }
      ],
      required: true
    });

    builder.addField({
      type: 'select',
      name: 'range',
      label: 'Range',
      value: 'adjacent',
      options: [
        { value: 'adjacent', label: 'Adjacent' },
        { value: 'distant', label: 'Distant' },
        { value: 'scene', label: 'Scene' }
      ],
      required: true
    });

    builder.addField({
      type: 'textarea',
      name: 'description',
      label: 'Description',
      placeholder: 'Enter skill description (optional)'
    });

    builder.addButton('create', {
      label: 'Create Skill',
      callback: (html, data) => {
        return {
          ...data,
          level: 2, // Default starting level
          targets: 'single',
          source: 'mundane',
          successes: 0
        };
      }
    });

    builder.addButton('cancel', {
      label: 'Cancel',
      callback: () => null
    });

    return await builder.show();
  }

  /**
   * Create a technique creation dialog
   * @param {object} options - {actor, attribute}
   * @returns {Promise<object|null>} - Technique data or null
   */
  static async techniqueCreation(options = {}) {
    const { actor = null, attribute = 'force' } = options;
    
    const builder = new DialogBuilder({ 
      title: 'Create New Technique',
      width: 600 
    });

    builder.addField({
      type: 'text',
      name: 'name',
      label: 'Technique Name',
      placeholder: 'Enter technique name',
      required: true
    });

    builder.addField({
      type: 'select',
      name: 'attribute',
      label: 'Attribute',
      value: attribute,
      options: [
        { value: 'force', label: 'Force' },
        { value: 'resilience', label: 'Resilience' },
        { value: 'deftness', label: 'Deftness' },
        { value: 'reason', label: 'Reason' },
        { value: 'will', label: 'Will' },
        { value: 'acuity', label: 'Acuity' }
      ],
      required: true
    });

    builder.addField({
      type: 'select',
      name: 'techniqueType',
      label: 'Technique Type',
      value: 'passive',
      options: [
        { value: 'passive', label: 'Passive (Always Active)' },
        { value: 'tradeoff', label: 'Trade-off (Costs Something)' },
        { value: 'exhaustive', label: 'Exhaustive (Costs Exhaustion)' }
      ],
      required: true
    });

    builder.addField({
      type: 'number',
      name: 'exhaustionCost',
      label: 'Exhaustion Cost',
      value: 0,
      min: 0,
      max: 6,
      help: 'Exhaustion points spent when using this technique'
    });

    builder.addField({
      type: 'textarea',
      name: 'effect',
      label: 'Effect Description',
      placeholder: 'Describe what this technique does',
      required: true
    });

    builder.addButton('create', {
      label: 'Create Technique',
      callback: (html, data) => {
        return {
          ...data,
          level: 2, // Default level
          category: 'other',
          targets: 'single',
          duration: 'instant',
          range: 'adjacent',
          successes: 0,
          tradeoffDescription: '',
          modifiers: {
            appliesTo: '',
            bonusType: '',
            bonusValue: 0,
            grantsUpperHand: false,
            extraDice: 0
          }
        };
      }
    });

    builder.addButton('cancel', {
      label: 'Cancel',
      callback: () => null
    });

    return await builder.show();
  }

  /**
   * Create a confirmation dialog
   * @param {object} options - {title, content, confirmLabel, cancelLabel}
   * @returns {Promise<boolean>} - True if confirmed
   */
  static async confirm(options = {}) {
    const {
      title = 'Confirm',
      content = 'Are you sure?',
      confirmLabel = 'Yes',
      cancelLabel = 'No'
    } = options;

    return new Promise((resolve) => {
      new Dialog({
        title: title,
        content: `<div class="clash-confirm-dialog">${content}</div>`,
        buttons: {
          confirm: {
            label: confirmLabel,
            callback: () => resolve(true)
          },
          cancel: {
            label: cancelLabel,
            callback: () => resolve(false)
          }
        },
        default: 'cancel',
        close: () => resolve(false)
      }).render(true);
    });
  }
}

