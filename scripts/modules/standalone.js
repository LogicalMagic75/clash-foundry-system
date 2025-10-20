/**
 * CLASH System - Standalone Module
 * Handles standalone skill and technique creation in the Items directory
 */

export class CLASHStandalone {
  /**
   * Create standalone skill item
   */
  static async createStandaloneSkill() {
    try {
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Create Skill Item",
          content: `
            <form>
              <div class="form-group">
                <label>Skill Name</label>
                <input type="text" name="name" placeholder="e.g., Swordplay, Archery, Dodging" autofocus/>
              </div>
              <div class="form-group">
                <label>Base Attribute</label>
                <select name="attribute">
                  <option value="force">Force</option>
                  <option value="resilience">Resilience</option>
                  <option value="deftness" selected>Deftness</option>
                  <option value="reason">Reason</option>
                  <option value="will">Will</option>
                  <option value="acuity">Acuity</option>
                </select>
              </div>
              <div class="form-group">
                <label>Category</label>
                <select name="category">
                  <option value="other" selected>Other</option>
                  <option value="attack">Attack</option>
                  <option value="defense">Defense</option>
                  <option value="stabilization">Stabilization</option>
                  <option value="healing">Healing</option>
                </select>
              </div>
              <div class="form-group">
                <label>Range</label>
                <select name="range">
                  <option value="adjacent" selected>Adjacent</option>
                  <option value="distant">Distant</option>
                </select>
              </div>
              <div class="form-group">
                <label>Targets</label>
                <select name="targets">
                  <option value="single" selected>Single</option>
                  <option value="multiple">Multiple</option>
                </select>
              </div>
              <div class="form-group">
                <label>Source</label>
                <select name="source">
                  <option value="mundane" selected>Mundane</option>
                  <option value="power">Power</option>
                </select>
              </div>
              <div class="form-group">
                <label>Description</label>
                <textarea name="description" rows="2"></textarea>
              </div>
            </form>
          `,
          buttons: {
            create: {
              label: "Create Skill",
              callback: html => { submitted = true; resolve(html); }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }).render(true);
      });
      
      if (!dlg) return;
      
      const name = dlg.find('[name="name"]').val().trim();
      if (!name) {
        ui.notifications.warn("Skill name is required.");
        return;
      }
      
      const itemData = {
        name: name,
        type: "skill",
        system: {
          description: dlg.find('[name="description"]').val(),
          attribute: dlg.find('[name="attribute"]').val(),
          category: dlg.find('[name="category"]').val(),
          range: dlg.find('[name="range"]').val(),
          targets: dlg.find('[name="targets"]').val(),
          source: dlg.find('[name="source"]').val(),
          level: 0,
          successes: 0
        }
      };
      
      const item = await Item.create(itemData);
      ui.notifications.info(`Skill "${name}" created in Items directory!`);
      item.sheet.render(true);
      
    } catch (error) {
      console.error("CLASH: Error creating standalone skill:", error);
      ui.notifications.error("Failed to create skill. Please try again.");
    }
  }

  /**
   * Create standalone technique item
   */
  static async createStandaloneTechnique() {
    try {
      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: "Create Technique Item",
          content: `
            <form style="max-height: 500px; overflow-y: auto;">
              <div class="form-group">
                <label>Technique Name</label>
                <input type="text" name="name" placeholder="e.g., Flame Burst, Quick Reflexes" autofocus/>
              </div>
              <div class="form-group">
                <label>Base Attribute</label>
                <select name="attribute">
                  <option value="force">Force</option>
                  <option value="resilience">Resilience</option>
                  <option value="deftness" selected>Deftness</option>
                  <option value="reason">Reason</option>
                  <option value="will">Will</option>
                  <option value="acuity">Acuity</option>
                </select>
              </div>
              <div class="form-group">
                <label>Category</label>
                <select name="category">
                  <option value="other" selected>Other</option>
                  <option value="attack">Attack</option>
                  <option value="defense">Defense</option>
                  <option value="stabilization">Stabilization</option>
                  <option value="healing">Healing</option>
                </select>
              </div>
              <div class="form-group">
                <label>Technique Type</label>
                <select name="techniqueType" id="techniqueTypeSelectStandalone">
                  <option value="passive" selected>Passive</option>
                  <option value="tradeoff">Trade-Off</option>
                  <option value="exhaustive">Exhaustive</option>
                </select>
              </div>
              <div class="form-group" id="exhaustionCostGroupStandalone" style="display: none;">
                <label>Exhaustion Cost (points)</label>
                <input type="number" name="exhaustionCost" value="3" min="1" max="12"/>
              </div>
              <div class="form-group" id="tradeoffGroupStandalone" style="display: none;">
                <label>Trade-off Description</label>
                <input type="text" name="tradeoffDescription" placeholder="e.g., -2 to defense for 2 rounds"/>
              </div>
              <div class="form-group">
                <label>Targets</label>
                <select name="targets">
                  <option value="single" selected>Single</option>
                  <option value="multiple">Multiple</option>
                </select>
              </div>
              <div class="form-group">
                <label>Duration</label>
                <select name="duration">
                  <option value="instant" selected>Instant</option>
                  <option value="1round">1 Round</option>
                  <option value="2rounds">2 Rounds</option>
                  <option value="3rounds">3 Rounds</option>
                  <option value="scene">Scene</option>
                </select>
              </div>
              <div class="form-group">
                <label>Range</label>
                <select name="range">
                  <option value="adjacent" selected>Adjacent</option>
                  <option value="distant">Distant</option>
                  <option value="scene">Scene-wide</option>
                </select>
              </div>
              <div class="form-group">
                <label>Effect</label>
                <textarea name="effect" rows="3" placeholder="Describe the technique's effect..."></textarea>
              </div>
              <div class="form-group">
                <label>Description</label>
                <textarea name="description" rows="2"></textarea>
              </div>
            </form>
          `,
          render: html => {
            const select = html.find('#techniqueTypeSelectStandalone');
            const exhaustionGroup = html.find('#exhaustionCostGroupStandalone');
            const tradeoffGroup = html.find('#tradeoffGroupStandalone');
            
            const updateCostFields = () => {
              const type = select.val();
              const category = html.find('[name="category"]').val();
              exhaustionGroup.hide();
              tradeoffGroup.hide();
              
              if (type === 'exhaustive') {
                exhaustionGroup.show();
              } else if (type === 'tradeoff') {
                tradeoffGroup.show();
              } else if (category === 'healing') {
                exhaustionGroup.show();
              }
            };
            
            select.on('change', updateCostFields);
            html.find('[name="category"]').on('change', updateCostFields);
            updateCostFields();
          },
          buttons: {
            create: {
              label: "Create Technique",
              callback: html => { submitted = true; resolve(html); }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }).render(true);
      });
      
      if (!dlg) return;
      
      const name = dlg.find('[name="name"]').val().trim();
      if (!name) {
        ui.notifications.warn("Technique name is required.");
        return;
      }
      
      const itemData = {
        name: name,
        type: "technique",
        system: {
          description: dlg.find('[name="description"]').val(),
          attribute: dlg.find('[name="attribute"]').val(),
          category: dlg.find('[name="category"]').val(),
          techniqueType: dlg.find('[name="techniqueType"]').val(),
          targets: dlg.find('[name="targets"]').val(),
          duration: dlg.find('[name="duration"]').val(),
          range: dlg.find('[name="range"]').val(),
          exhaustionCost: parseInt(dlg.find('[name="exhaustionCost"]').val()) || 0,
          tradeoffDescription: dlg.find('[name="tradeoffDescription"]').val(),
          effect: dlg.find('[name="effect"]').val(),
          level: 2,
          successes: 0,
          modifiers: {
            appliesTo: "",
            bonusType: "",
            bonusValue: 0,
            grantsUpperHand: false,
            extraDice: 0
          }
        }
      };
      
      const item = await Item.create(itemData);
      ui.notifications.info(`Technique "${name}" created in Items directory!`);
      item.sheet.render(true);
      
    } catch (error) {
      console.error("CLASH: Error creating standalone technique:", error);
      ui.notifications.error("Failed to create technique. Please try again.");
    }
  }

  /**
   * Create item from template
   */
  static async createFromTemplate(templateType) {
    try {
      if (templateType === "skill") {
        await this.createStandaloneSkill();
      } else if (templateType === "technique") {
        await this.createStandaloneTechnique();
      } else {
        ui.notifications.warn("Invalid template type specified.");
      }
    } catch (error) {
      console.error("CLASH: Error creating from template:", error);
      ui.notifications.error("Failed to create item from template. Please try again.");
    }
  }

  /**
   * Duplicate existing item
   */
  static async duplicateItem(item) {
    try {
      if (!item) {
        ui.notifications.warn("No item specified for duplication.");
        return;
      }

      const itemData = foundry.utils.duplicate(item.toObject());
      itemData.name = `${item.name} (Copy)`;
      
      const newItem = await Item.create(itemData);
      ui.notifications.info(`"${item.name}" duplicated as "${newItem.name}"!`);
      newItem.sheet.render(true);
      
    } catch (error) {
      console.error("CLASH: Error duplicating item:", error);
      ui.notifications.error("Failed to duplicate item. Please try again.");
    }
  }

  /**
   * Create item from actor's item
   */
  static async createFromActorItem(actor, item) {
    try {
      if (!actor || !item) {
        ui.notifications.warn("Missing actor or item for standalone creation.");
        return;
      }

      const itemData = foundry.utils.duplicate(item.toObject());
      itemData.name = `${item.name} (Standalone)`;
      
      const standaloneItem = await Item.create(itemData);
      ui.notifications.info(`"${item.name}" from ${actor.name} created as standalone item!`);
      standaloneItem.sheet.render(true);
      
    } catch (error) {
      console.error("CLASH: Error creating standalone from actor item:", error);
      ui.notifications.error("Failed to create standalone item. Please try again.");
    }
  }

  /**
   * Bulk create items from actor
   */
  static async bulkCreateFromActor(actor, itemType = null) {
    try {
      if (!actor) {
        ui.notifications.warn("No actor specified for bulk creation.");
        return;
      }

      let items = actor.items;
      if (itemType) {
        items = items.filter(i => i.type === itemType);
      }

      if (items.length === 0) {
        ui.notifications.warn(`No ${itemType || 'items'} found on ${actor.name}.`);
        return;
      }

      const dlg = await new Promise(resolve => {
        let submitted = false;
        new Dialog({
          title: `Bulk Create Items from ${actor.name}`,
          content: `
            <form>
              <div class="form-group">
                <label>Select Items to Create</label>
                <div style="max-height: 300px; overflow-y: auto; border: 1px solid #666; padding: 10px; background: #222;">
                  ${items.map(item => `
                    <div style="margin: 5px 0;">
                      <input type="checkbox" name="item_${item.id}" value="${item.id}" checked/>
                      <label style="margin-left: 5px;">${item.name} (${item.type})</label>
                    </div>
                  `).join('')}
                </div>
              </div>
              <div class="form-group">
                <label>Name Prefix</label>
                <input type="text" name="prefix" placeholder="e.g., 'Standard' or leave blank"/>
              </div>
            </form>
          `,
          buttons: {
            create: {
              label: `Create ${items.length} Items`,
              callback: html => { submitted = true; resolve(html); }
            },
            cancel: {
              label: "Cancel",
              callback: () => resolve(null)
            }
          },
          close: () => { if (!submitted) resolve(null); }
        }).render(true);
      });
      
      if (!dlg) return;
      
      const prefix = dlg.find('[name="prefix"]').val().trim();
      const selectedItems = [];
      
      items.forEach(item => {
        if (dlg.find(`[name="item_${item.id}"]`).is(':checked')) {
          selectedItems.push(item);
        }
      });
      
      if (selectedItems.length === 0) {
        ui.notifications.warn("No items selected for creation.");
        return;
      }
      
      let created = 0;
      for (const item of selectedItems) {
        try {
          const itemData = foundry.utils.duplicate(item.toObject());
          itemData.name = prefix ? `${prefix} ${item.name}` : item.name;
          
          await Item.create(itemData);
          created++;
        } catch (error) {
          console.error(`CLASH: Error creating item ${item.name}:`, error);
        }
      }
      
      ui.notifications.info(`Created ${created} standalone items from ${actor.name}!`);
      
    } catch (error) {
      console.error("CLASH: Error in bulk create from actor:", error);
      ui.notifications.error("Failed to bulk create items. Please try again.");
    }
  }
}
