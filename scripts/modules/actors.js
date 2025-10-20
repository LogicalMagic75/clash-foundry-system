/**
 * CLASH System - Actor Management Module
 * Handles actor sheets, data initialization, and actor-specific functionality
 */

export class ClashActorSheet extends ActorSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["clash", "sheet", "actor"],
      template: "systems/clash-system/templates/actors/character-sheet.hbs",
      width: 660, 
      height: 600
    });
  }

  constructor(...args) {
    super(...args);
  }
  
  async close(options={}) {
    // Clean up any tracking data
    return super.close(options);
  }

  async render(force = false, options = {}) {
    // Initialize actor data if needed
    await this.initializeActorData();
    return super.render(force, options);
  }

  async initializeActorData() {
    try {
      const system = this.actor.system || {};
      const updates = {};
      
      // Initialize attributes if missing
      if (!system.attributes) {
        updates["system.attributes"] = {
          force: { die: 6 },
          resilience: { die: 6 },
          deftness: { die: 6 },
          reason: { die: 6 },
          will: { die: 6 },
          acuity: { die: 6 }
        };
      }
      
      // Initialize resources if missing
      if (!system.resources) {
        updates["system.resources"] = {
          injuryPenalty: 0,
          exhaustionPoints: 0,
          shineAvailable: true
        };
      }
      
      // Set default initiative skill
      if (system.initiativeSkill === undefined) {
        updates["system.initiativeSkill"] = "deftness";
      }
      
      // Initialize active items if missing
      if (!system.activeItems) {
        updates["system.activeItems"] = [];
      }
      
      // Migrate old carried items structure
      if (!system.carriedItems) {
        updates["system.carriedItems"] = [];
        
        // Migrate from old structure if it exists
        if (system.carriedItemsLeft || system.carriedItemsRight) {
          const leftItems = system.carriedItemsLeft || [];
          const rightItems = system.carriedItemsRight || [];
          updates["system.carriedItems"] = [...leftItems, ...rightItems];
          
          // Clean up old fields
          delete updates["system.carriedItemsLeft"];
          delete updates["system.carriedItemsRight"];
        }
      }
      
      // Initialize injuries if missing
      if (!system.injuries) {
        updates["system.injuries"] = [];
      }
      
      // Apply updates if any
      if (Object.keys(updates).length > 0) {
        await this.actor.update(updates);
      }
    } catch (error) {
      console.error("CLASH: Error initializing actor data:", error);
      ui.notifications.error("Failed to initialize actor data. Please refresh the sheet.");
    }
  }

  async getData(options = {}) {
    try {
      const context = super.getData(options);
      const system = this.actor.system || {};
      
      // Process skills and techniques
      const skills = this.actor.items.filter(i => i.type === "skill");
      const techniques = this.actor.items.filter(i => i.type === "technique");
      
      // Group by attribute for slot calculation
      const skillsByAttr = {force:[], resilience:[], deftness:[], reason:[], will:[], acuity:[]};
      const techniquesByAttr = {force:[], resilience:[], deftness:[], reason:[], will:[], acuity:[]};
      
      skills.forEach(s => {
        const k = (s.system.attribute||"").toLowerCase().trim();
        if (skillsByAttr[k]) skillsByAttr[k].push(s);
      });
      
      techniques.forEach(t => {
        const k = (t.system.attribute||"").toLowerCase().trim();
        if (techniquesByAttr[k]) techniquesByAttr[k].push(t);
      });
      
      // Calculate slot usage
      const usage = {};
      Object.keys(system.attributes || {}).forEach(key => {
        const die = Number(system.attributes[key]?.die || 6);
        const skillCount = (skillsByAttr[key]||[]).length;
        const techniqueCount = (techniquesByAttr[key]||[]).length;
        const totalUsed = skillCount + techniqueCount;
        const limit = this.computeAttributeSlots(die);
        
        usage[key] = {
          used: totalUsed,
          limit: limit,
          available: limit - totalUsed
        };
      });
      
      return {
        ...context,
        system: system,
        skills: skills,
        techniques: techniques,
        slotUsage: usage
      };
    } catch (error) {
      console.error("CLASH: Error in getData:", error);
      return super.getData(options);
    }
  }

  computeAttributeSlots(die) {
    // Per CLASH rules: d4 => 4 slots, +1 per step up to 9 at d20
    const map = {4:4, 6:5, 8:6, 10:7, 12:8, 20:9};
    return map[Number(die)||6] || 5;
  }

  activateListeners(html) {
    super.activateListeners(html);
    
    // Create item buttons
    html.find('[data-action="create-skill"]').on('click', ev => {
      ev.preventDefault();
      game.clash.skillDialog(null, this.actor);
    });
    
    html.find('[data-action="create-technique"]').on('click', ev => {
      ev.preventDefault();
      game.clash.createTechniqueDialog(this.actor);
    });
    
    // Item actions
    html.find('[data-action="open-item"]').on('click', ev => {
      ev.preventDefault();
      const itemId = ev.currentTarget.dataset.itemId;
      const item = this.actor.items.get(itemId);
      if (item) item.sheet.render(true);
    });
    
    html.find('[data-action="roll-item"]').on('click', ev => {
      ev.preventDefault();
      const itemId = ev.currentTarget.dataset.itemId;
      const item = this.actor.items.get(itemId);
      if (item) {
        game.clash.rollItem({ actor: this.actor, item: item });
      }
    });
    
    html.find('[data-action="delete-item"]').on('click', async ev => {
      ev.preventDefault();
      const itemId = ev.currentTarget.dataset.itemId;
      const item = this.actor.items.get(itemId);
      if (item) {
        const confirmed = await Dialog.confirm({
          title: `Delete ${item.type === 'skill' ? 'Skill' : 'Technique'}`,
          content: `<p>Are you sure you want to delete <strong>${item.name}</strong>?</p>
            <p style="color: #aaa; font-size: 0.9em;">This action cannot be undone.</p>`,
          yes: () => true,
          no: () => false
        });
        
        if (confirmed) {
          await item.delete();
          ui.notifications.info(`Deleted ${item.name}`);
        }
      }
    });
    
    // Injury actions
    html.find('[data-action="treat-injury"]').on('click', ev => {
      ev.preventDefault();
      const injuryId = ev.currentTarget.dataset.injuryId;
      game.clash.treatInjury(this.actor, injuryId);
    });
    
    html.find('[data-action="remove-injury"]').on('click', async ev => {
      ev.preventDefault();
      const injuryId = ev.currentTarget.dataset.injuryId;
      const injuries = this.actor.system.injuries || [];
      const injury = injuries.find(i => i.id === injuryId);
      
      if (injury) {
        const confirmed = await Dialog.confirm({
          title: 'Remove Injury',
          content: `<p>Are you sure you want to remove this injury?</p>
            <p style="margin: 10px 0; padding: 10px; background: rgba(255, 170, 0, 0.1); border-radius: 4px;">
              <strong>${injury.description}</strong><br/>
              <span style="color: #aaa; font-size: 0.9em;">${injury.severity} (${injury.penalty} penalty)</span>
            </p>
            <p style="color: #aaa; font-size: 0.9em;">This action cannot be undone.</p>`,
          yes: () => true,
          no: () => false
        });
        
        if (confirmed) {
          const updatedInjuries = injuries.filter(i => i.id !== injuryId);
          await this.actor.update({"system.injuries": updatedInjuries});
          ui.notifications.info(`Removed injury: ${injury.description}`);
        }
      }
    });
    
    // Action buttons
    html.find('[data-action="roll-clash"]').on('click', ev => {
      ev.preventDefault();
      game.clash.rollClash({actor: this.actor});
    });
    
    html.find('[data-action="group-clash"]').on('click', ev => {
      ev.preventDefault();
      game.clash.groupClash();
    });
    
    html.find('[data-action="shine"]').on('click', ev => {
      ev.preventDefault();
      game.clash.spendShine(this.actor);
    });
    
    html.find('[data-action="shake-it-off"]').on('click', ev => {
      ev.preventDefault();
      game.clash.shakeItOff(this.actor);
    });
    
    html.find('[data-action="take-break"]').on('click', ev => {
      ev.preventDefault();
      game.clash.takeBreak(this.actor);
    });
    
    html.find('[data-action="take-core-rest"]').on('click', ev => {
      ev.preventDefault();
      game.clash.takeCoreRest(this.actor);
    });
    
    // Upper Hand checkbox
    html.find('[name="system.upperHand"]').on('change', ev => {
      const isChecked = ev.currentTarget.checked;
      this.actor.update({"system.upperHand": isChecked});
    });
    
    // Attribute rolls
    html.find('[data-action="roll-untrained"]').on('click', ev => {
      ev.preventDefault();
      const attrKey = ev.currentTarget.dataset.attribute;
      if (attrKey) {
        game.clash.rollUntrained({actor: this.actor, attributeKey: attrKey});
      }
    });
    
    // Scroll to injuries
    html.find('[data-action="scroll-to-injuries"]').on('click', ev => {
      ev.preventDefault();
      const injuriesSection = html.find('#injuries-section');
      if (injuriesSection.length) {
        injuriesSection[0].scrollIntoView({ behavior: 'smooth' });
      }
    });
    
    // Progress & Breakthrough actions
    html.find('[data-action="toggle-success"]').on('click', async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const itemId = ev.currentTarget.dataset.itemId;
      const item = this.actor.items.get(itemId);
      if (item && game.clash?.progress) {
        await game.clash.progress.toggleSuccess(this.actor, item, null, 1);
        this.render(false); // Refresh the sheet
      }
    });
    
    html.find('[data-action="display-progress"]').on('click', async ev => {
      ev.preventDefault();
      if (game.clash?.displayProgressSummary) {
        await game.clash.displayProgressSummary(this.actor);
      }
    });
    
    html.find('[data-action="attempt-breakthrough"]').on('click', async ev => {
      ev.preventDefault();
      if (game.clash?.attemptBreakthrough) {
        await game.clash.attemptBreakthrough(this.actor);
        this.render(false); // Refresh to show any new breakthrough
      }
    });
    
    html.find('[data-action="show-training"]').on('click', async ev => {
      ev.preventDefault();
      if (game.clash?.showTrainingDialog) {
        await game.clash.showTrainingDialog(this.actor);
        this.render(false); // Refresh after training completes
      }
    });
    
    html.find('[data-action="open-advancement"]').on('click', async ev => {
      ev.preventDefault();
      if (game.clash?.openAdvancementDialog) {
        await game.clash.openAdvancementDialog(this.actor);
      }
    });
  }

  /**
   * Handle form submission and sync name with tokens
   */
  async _updateObject(event, formData) {
    try {
      // Check if the name field was updated
      if (formData.name && formData.name !== this.actor.name) {
        // Update the actor name first
        await this.actor.update({ name: formData.name });
        
        // Update the appropriate token(s) based on whether this is linked or unlinked
        await this.updateTokenName(formData.name);
        
        // Remove name from formData to avoid double update
        delete formData.name;
      }
      
      // Update other fields normally
      if (Object.keys(formData).length > 0) {
        await this.actor.update(formData);
      }
      
    } catch (error) {
      console.error("CLASH: Error updating actor:", error);
      ui.notifications.error("Failed to update character. Please try again.");
    }
  }

  /**
   * Update the appropriate token(s) based on whether this is linked or unlinked
   */
  async updateTokenName(newName) {
    try {
      // Check if this actor sheet is associated with a specific token
      if (this.token) {
        // This is an unlinked token (mook) - only update the specific token that opened this sheet
        await this.token.update({ name: newName });
        ui.notifications.info(`Updated token name: ${newName}`);
        return;
      }
      
      // If no associated token, this is likely a linked actor sheet
      // Find all linked tokens associated with this actor
      const linkedTokens = [];
      for (const scene of game.scenes) {
        if (scene.tokens) {
          for (const token of scene.tokens) {
            if (token.actor && token.actor.id === this.actor.id && token.actorLink) {
              linkedTokens.push({ scene: scene, token: token });
            }
          }
        }
      }
      
      // Update all linked tokens
      for (const { scene, token } of linkedTokens) {
        try {
          await token.update({ name: newName });
        } catch (error) {
          console.warn(`CLASH: Could not update linked token ${token.id} in scene ${scene.id}:`, error);
        }
      }
      
      // Provide feedback
      if (linkedTokens.length > 0) {
        ui.notifications.info(`Updated ${linkedTokens.length} linked token(s) with new name: ${newName}`);
      }
      
    } catch (error) {
      console.error("CLASH: Error updating token name:", error);
      ui.notifications.warn("Character name updated, but token may not have been updated.");
    }
  }
}
