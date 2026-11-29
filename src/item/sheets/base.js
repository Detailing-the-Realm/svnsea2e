import { SVNSEA2E } from '../../config.js';
import SkillSelector from '../../apps/skill-selector.js';
import AdvantageSelector from '../../apps/advantage-selector.js';
import { getAllPackAdvantages } from '../../helpers.js';

const { HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Base item sheet. Subclasses set `static PARTS` (one `sheet` part) and `static INITIAL_TAB`.
 */
export class ItemSheetSS2e extends HandlebarsApplicationMixin(
  foundry.applications.sheets.ItemSheetV2,
) {
  static DEFAULT_OPTIONS = {
    classes: ['svnsea2e', 'sheet', 'item'],
    position: { width: 600, height: 700 },
    window: { resizable: true },
    form: { submitOnChange: true },
  };

  static INITIAL_TAB = null;

  /** Window title is the document name, as before (the core adds an unlocalized type label). */
  get title() {
    return this.document.name;
  }

  /* -------------------------------------------- */

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.document;
    const itemData = item.system;
    const { isOwner } = this.document;

    const sheetData = {
      owner: isOwner,
      itemType: SVNSEA2E.itemTypes[item.type],
      options: this.options,
      editable: this.isEditable,
      cssClass: isOwner ? 'editable' : 'locked',
      config: CONFIG.SVNSEA2E,
      dtypes: ['String', 'Number', 'Boolean'],

      name: item.name,
      img: item.img,
      type: item.type,
      infosource: itemData.infosource,
      description: itemData.description,
      quirk: itemData.quirk,
    };

    if (item.type === 'background') {
      sheetData.selectedskills = itemData.skills.map(
        (s) => CONFIG.SVNSEA2E.skills[s],
      );
      sheetData.selectedadvantages = itemData.advantages;

      sheetData.nation = itemData.nation;
    } else if (item.type === 'advantage') {
      sheetData.normalCost = itemData.cost.normal;
      sheetData.reducedCost = itemData.cost.reducecost;
      sheetData.reducedFor = itemData.cost.reducedFor;
      sheetData.knack = itemData.knack;
      sheetData.innate = itemData.innate;
    } else if (item.type === 'duelstyle') {
      sheetData.bonus = itemData.bonus;
    } else if (item.type === 'scheme') {
      sheetData.influence = itemData.influence;
    } else if (item.type === 'secretsociety') {
      sheetData.concern = itemData.concern;
      sheetData.favor = itemData.favor;
      sheetData.earnFavor = itemData.earnfavor;
      sheetData.callUpon = itemData.callupon;
    } else if (item.type === 'monsterquality') {
      sheetData.qualityKey = itemData.key;
    } else if (item.type === 'sorcery') {
      sheetData.sorceryType = itemData.sorctype;
      sheetData.sorceryDuration = itemData.sorcdur;
      sheetData.sorceryCategory = itemData.sorccat;
      sheetData.sorcerySubCategory = itemData.sorcsubcat;
      sheetData.heroPointCost = itemData.heroPointCost;
    } else if (item.type === 'story') {
      sheetData.storyStatus = itemData.status;
      sheetData.reward = itemData.reward;
      sheetData.endings = itemData.endings;
      sheetData.steps = itemData.steps;
      sheetData.acts = itemData.acts;
      sheetData.actsDone = itemData.actsDone;
    } else if (item.type === 'artifact') {
      sheetData.artifactType = itemData.artifactType;
    }
    return Object.assign(context, sheetData);
  }

  /* -------------------------------------------- */

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options);
    if (this.constructor.INITIAL_TAB) {
      new foundry.applications.ux.Tabs({
        navSelector: '.sheet-tabs',
        contentSelector: '.sheet-body',
        initial: this._activeTab ?? this.constructor.INITIAL_TAB,
        callback: (event, tabs, active) => (this._activeTab = active),
      }).bind(this.element);
    }
    if (!this.isEditable) return;
    for (const el of this.element.querySelectorAll('.skill-selector'))
      el.addEventListener('click', this._onSkillSelector.bind(this));
    for (const el of this.element.querySelectorAll('.advantage-selector'))
      el.addEventListener('click', this._onAdvantageSelector.bind(this));
  }

  /* -------------------------------------------- */

  async _getAllAdvantages() {
    const names = game.items
      .filter((item) => item.type === 'advantage')
      .map((item) => item.name);
    for (const adv of await getAllPackAdvantages()) {
      if (!names.includes(adv.name)) names.push(adv.name);
    }
    return names;
  }

  /* -------------------------------------------- */

  /**
   * Handle spawning the skillSelector application which allows a checkbox of multiple skill options
   * @param {Event} event   The click event which originated the selection
   * @private
   */
  _onSkillSelector(event) {
    event.preventDefault();
    const a = event.currentTarget;
    const options = {
      title: game.i18n.localize('SVNSEA2E.Skills'),
      choices: CONFIG.SVNSEA2E[a.dataset.options],
    };
    new SkillSelector(this.item, options).render(true);
  }

  /* -------------------------------------------- */

  /**
   * Handle spawning the advantageSelector application which allows a checkbox of multiple advantage options
   * @param {Event} event   The click event which originated the selection
   * @private
   */
  async _onAdvantageSelector(event) {
    event.preventDefault();
    const options = {
      title: game.i18n.localize('SVNSEA2E.Advantages'),
      choices: await this._getAllAdvantages(),
    };
    new AdvantageSelector(this.item, options).render(true);
  }
}
