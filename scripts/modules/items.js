/**
 * CLASH System - Item Management Module
 * Handles item sheets and item-specific functionality
 */

export class ClashItemSheet extends ItemSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["clash", "sheet", "item"],
      width: 525,
      height: 520,
      resizable: false
    });
  }

  get template() {
    return `systems/clash-system/templates/items/${this.item.type}-sheet.hbs`;
  }

  getData(options = {}) {
    const context = super.getData(options);
    context.system = this.item.system;
    
    // Add actor data for dice size lookup
    if (this.item.actor) {
      context.actor = this.item.actor;
    }
    
    return context;
  }

  activateListeners(html) {
    super.activateListeners(html);
    
    // Edit skill button
    html.find('[data-action="edit-skill"]').on('click', ev => {
      ev.preventDefault();
      game.clash.skillDialog(this.item);
    });
    
    // Dynamic cost fields for techniques
    if (this.item.type === "technique") {
      this.setupTechniqueFields(html);
    }
  }

  setupTechniqueFields(html) {
    const typeSelect = html.find('#techniqueTypeField');
    const exhaustionField = html.find('#exhaustionCostField');
    const tradeoffField = html.find('#tradeoffField');
    
    const updateCostFields = () => {
      try {
        const type = typeSelect.val();
        const category = html.find('[name="system.category"]').val();
        
        // Hide all fields first
        exhaustionField.hide();
        tradeoffField.hide();
        
        // Show appropriate fields based on type
        if (type === 'exhaustive') {
          exhaustionField.show();
        } else if (type === 'tradeoff') {
          tradeoffField.show();
        } else if (category === 'healing') {
          // Healing techniques always show exhaustion cost field
          exhaustionField.show();
        }
      } catch (error) {
        console.error("CLASH: Error updating technique fields:", error);
      }
    };
    
    // Bind events
    typeSelect.on('change', updateCostFields);
    html.find('[name="system.category"]').on('change', updateCostFields);
    
    // Initial update
    updateCostFields();
  }
}
