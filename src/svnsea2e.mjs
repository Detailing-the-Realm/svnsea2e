// Import Modules
import './assets/svnsea2e.scss';
import { SVNSEA2E } from './config.js';
import { registerSystemSettings } from './settings.js';
import { preloadHandlebarsTemplates } from './templates.js';
import { ActorType, ItemTypes } from './enums';

// Import System Data Models
import { BruteModel } from './actor/models/bruteModel';
import { DangerPointsModel } from './actor/models/dangerPointsModel';
import { HeroModel } from './actor/models/heroModel';
import { MonsterModel } from './actor/models/monsterModel';
import { PlayerModel } from './actor/models/playerModel';
import { ShipModel } from './actor/models/shipModel';
import { VillainModel } from './actor/models/villainModel';
import { cleanRichText, woundBox } from './helpers.js';

import { AdvantageModel } from './item/models/advantageModel';
import { ArtifactModel } from './item/models/artifactModel';
import { BackgroundModel } from './item/models/backgroundModel';
import { DuelStyleModel } from './item/models/duelStyleModel';
import { MonsterQualityModel } from './item/models/monsterQualityModel';
import { SchemeModel } from './item/models/schemeModel';
import { ShipAdventureModel } from './item/models/shipAdventureModel';
import { ShipBackgroundModel } from './item/models/shipBackgroundModel';
import { VirtueModel } from './item/models/virtueModel';
import { HubrisModel } from './item/models/hubrisModel';
import { SecretSocietyModel } from './item/models/secretSocietyModel';
import { SorceryModel } from './item/models/sorceryModel';
import { StoryModel } from './item/models/storyModel';

// Import Applications
import { SvnSea2EActor } from './actor/actor.js';
import { ActorSheetSS2eBrute } from './actor/sheets/brute.js';
import { ActorSheetSS2eDangerPts } from './actor/sheets/dangerpts.js';
import { ActorSheetSS2eHero } from './actor/sheets/hero.js';
import { ActorSheetSS2eMonster } from './actor/sheets/monster.js';
import { ActorSheetSS2ePlayerCharacter } from './actor/sheets/playercharacter.js';
import { ActorSheetSS2eShip } from './actor/sheets/ship.js';
import { ActorSheetSS2eVillain } from './actor/sheets/villain.js';
import { SvnSea2EItem } from './item/item.js';
import { ItemSheetSS2eAdvantage } from './item/sheets/advantage.js';
import { ItemSheetSS2eArtifact } from './item/sheets/artifact.js';
import { ItemSheetSS2eBackground } from './item/sheets/background.js';
import { ItemSheetSS2eDuelStyle } from './item/sheets/duelstyle.js';
import { ItemSheetSS2eMonsterQuality } from './item/sheets/monsterquality.js';
import { ItemSheetSS2eScheme } from './item/sheets/scheme.js';
import { ItemSheetSS2eSecretSociety } from './item/sheets/secretsociety.js';
import { ItemSheetSS2eShipAdventure } from './item/sheets/shipadventure.js';
import { ItemSheetSS2eShipBackground } from './item/sheets/shipbackground.js';
import { ItemSheetSS2eSorcery } from './item/sheets/sorcery.js';
import { ItemSheetSS2eStory } from './item/sheets/story.js';

import { chatEventHandler, hideBuyDice, hideTrackerAdd } from './eventhandler.js';
import { SorteCardModel } from './card/card-sorte-model.js';
import { animateSorteReveal, hideSorteActions, postSorteDraw, registerSorteQuery, sorteChatHandler } from './card/sorte-chat.js';
import { SorteReadingApp } from './card/sorte-reading-app.js';
import { compareInitiative } from './actor/rules.js';
import { clearRaisesAfterCombat, resetRaisesForRound, spendRaise } from './combat.js';
import { hideWoundsControls, inflictWounds, registerWoundsQuery, woundsChatHandler } from './wounds-chat.js';
import { ItemSheetSS2eHubris } from './item/sheets/hubris.js';
import { ItemSheetSS2eVirtue } from './item/sheets/virtue.js';
import * as migrations from './migration.js';
import { Toolbox } from './toolbox/toolbox.js';
import { CombatHud } from './combat-hud.js';
import CharacterCreatorApp from './apps/character-creator/creator-app.js';
import { MapImportApp } from './apps/map-import.js';
import { PackBuilderApp } from './apps/pack-builder/pack-builder-app.js';


Hooks.once('init', async function () {
  console.log(`7th Sea 2E | Initializing 7th Sea Second Edition System
    ${SVNSEA2E.ASCII}`);
  game.svnsea2e = {
    applications: {
      SvnSea2EActor,
      SvnSea2EItem,
      CharacterCreatorApp,
    },
    config: SVNSEA2E,
    migrations: migrations,
    sorte: { postSorteDraw },
    toolbox: new Toolbox(),
    combatHud: new CombatHud(),
  };

  /**
   * Set an initiative formula for the system
   * @type {String}
   */
  // Initiative is the raises left, set from roll cards; rolling just copies it
  CONFIG.Combat.initiative = {
    formula: '@initiative',
    decimals: 0,
  };
  CONFIG.Combat.documentClass = class SvnSea2ECombat extends Combat {
    _sortCombatants(a, b) {
      return compareInitiative(a, b);
    }
  };

  // 7th Sea conditions next to the core ones; helpless is toggled from Dramatic Wounds
  CONFIG.statusEffects.push(
    { id: 'helpless', name: 'SVNSEA2E.Helpless', img: 'icons/svg/unconscious.svg' },
    { id: 'pressured', name: 'SVNSEA2E.Pressured', img: 'icons/svg/hazard.svg' },
    { id: 'mutinous', name: 'SVNSEA2E.Mutinous', img: 'icons/svg/combat.svg' },
  );

  CONFIG.SVNSEA2E = SVNSEA2E;
  CONFIG.SVNSEA2E.natTypes = foundry.utils.duplicate(SVNSEA2E.nations);
  CONFIG.SVNSEA2E.natTypes.gisles = 'SVNSEA2E.RegionGlamourIsles';

  // Define custom Entity classes
  CONFIG.Actor.documentClass = SvnSea2EActor;
  CONFIG.Item.documentClass = SvnSea2EItem;

  CONFIG.Actor.dataModels[ActorType.BRUTE] = BruteModel;
  CONFIG.Actor.dataModels[ActorType.DANGERPOINTS] = DangerPointsModel;
  CONFIG.Actor.dataModels[ActorType.HERO] = HeroModel;
  CONFIG.Actor.dataModels[ActorType.MONSTER] = MonsterModel;
  CONFIG.Actor.dataModels[ActorType.PLAYER] = PlayerModel;
  CONFIG.Actor.dataModels[ActorType.SHIP] = ShipModel;
  CONFIG.Actor.dataModels[ActorType.VILLAIN] = VillainModel;

  CONFIG.Item.dataModels[ItemTypes.ADVANTAGE] = AdvantageModel;
  CONFIG.Item.dataModels[ItemTypes.ARTIFACT] = ArtifactModel;
  CONFIG.Item.dataModels[ItemTypes.BACKGROUND] = BackgroundModel;
  CONFIG.Item.dataModels[ItemTypes.DUEL_STYLE] = DuelStyleModel;
  CONFIG.Item.dataModels[ItemTypes.MONSTER_QUALITY] = MonsterQualityModel;
  CONFIG.Item.dataModels[ItemTypes.SCHEME] = SchemeModel;
  CONFIG.Item.dataModels[ItemTypes.SECRET_SOCIETY] = SecretSocietyModel;
  CONFIG.Item.dataModels[ItemTypes.SHIP_ADVENTURE] = ShipAdventureModel;
  CONFIG.Item.dataModels[ItemTypes.SHIP_BACKGROUND] = ShipBackgroundModel;
  CONFIG.Item.dataModels[ItemTypes.VIRTUE] = VirtueModel;
  CONFIG.Item.dataModels[ItemTypes.HUBRIS] = HubrisModel;
  CONFIG.Item.dataModels[ItemTypes.SORCERY] = SorceryModel;
  CONFIG.Item.dataModels[ItemTypes.STORY] = StoryModel;
  CONFIG.Card.dataModels.sorte = SorteCardModel;

  // Register System Settings
  registerSystemSettings();
  // Here, not in settings.js: the app needs foundry.applications at import time
  game.settings.registerMenu('svnsea2e', 'packBuilder', {
    name: 'SVNSEA2E.PackBuilder.Title',
    label: 'SVNSEA2E.PackBuilder.Open',
    hint: 'SVNSEA2E.PackBuilder.Hint',
    icon: 'fa-solid fa-boxes-packing',
    type: PackBuilderApp,
    restricted: true,
  });

  // Register sheet application classes
  const { DocumentSheetConfig } = foundry.applications.apps;
  const sheets = [
    [Actor, ActorType.PLAYER, ActorSheetSS2ePlayerCharacter],
    [Actor, ActorType.HERO, ActorSheetSS2eHero],
    [Actor, ActorType.BRUTE, ActorSheetSS2eBrute],
    [Actor, ActorType.MONSTER, ActorSheetSS2eMonster],
    [Actor, ActorType.VILLAIN, ActorSheetSS2eVillain],
    [Actor, ActorType.SHIP, ActorSheetSS2eShip],
    [Actor, ActorType.DANGERPOINTS, ActorSheetSS2eDangerPts],
    [Item, ItemTypes.ADVANTAGE, ItemSheetSS2eAdvantage],
    [Item, ItemTypes.ARTIFACT, ItemSheetSS2eArtifact],
    [Item, ItemTypes.BACKGROUND, ItemSheetSS2eBackground],
    [Item, ItemTypes.DUEL_STYLE, ItemSheetSS2eDuelStyle],
    [Item, ItemTypes.MONSTER_QUALITY, ItemSheetSS2eMonsterQuality],
    [Item, ItemTypes.SCHEME, ItemSheetSS2eScheme],
    [Item, ItemTypes.SECRET_SOCIETY, ItemSheetSS2eSecretSociety],
    [Item, ItemTypes.SHIP_ADVENTURE, ItemSheetSS2eShipAdventure],
    [Item, ItemTypes.SHIP_BACKGROUND, ItemSheetSS2eShipBackground],
    [Item, ItemTypes.SORCERY, ItemSheetSS2eSorcery],
    [Item, ItemTypes.STORY, ItemSheetSS2eStory],
    [Item, ItemTypes.VIRTUE, ItemSheetSS2eVirtue],
    [Item, ItemTypes.HUBRIS, ItemSheetSS2eHubris],
  ];
  for (const [documentClass, type, sheet] of sheets)
    DocumentSheetConfig.registerSheet(documentClass, 'svnsea2e', sheet, { types: [type], makeDefault: true });

  // Stored rich text printed with {{{ }}} goes through the cleaner, so a shared item cannot run a script
  Handlebars.registerHelper('richText', (html) => cleanRichText(html));

  Handlebars.registerHelper('capitalize', function (str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  });

  Handlebars.registerHelper('for', function (from, to, incr, block) {
    var accum = '';

    const count = parseInt(from) + parseInt(to);

    for (var i = from; i < count; i += incr) {
      block.data.index = i;
      // wound tracks pass steps=dwounds.max (5 with Duro da Uccidere)
      Object.assign(block.data, woundBox(i, count - 1, block.hash?.steps));
      accum += block.fn(this);
    }
    return accum;
  });

  // Preload Handlebars Templates
  preloadHandlebarsTemplates();
});

/* -------------------------------------------- */

Hooks.once('ready', async function () {
  // Wait to register hotbar drop hook on ready so that
  // modules could register earlier if they want to
  // Hooks.on('hotbarDrop', (bar, data, slot) => createSvnSea2EMacro(data, slot))
  const storedVersion = game.settings.get('svnsea2e', 'systemMigrationVersion');
  if (
    // Only the active GM: two GMs migrating together would both add the missing effects.
    game.users.activeGM?.isSelf &&
    migrations.needsMigration(storedVersion, game.system.version)
  ) {
    try {
      await migrations.migrateWorld();
    } catch (err) {
      console.error('SVNSEA2E | World migration failed', err);
      ui.notifications.error('7th Sea 2E: world migration failed, see console.');
    }
  }

  chatEventHandler();
  sorteChatHandler();
  registerSorteQuery();
  woundsChatHandler();
  registerWoundsQuery();

  game.svnsea2e.toolbox.render(true);
  game.svnsea2e.combatHud.refresh();
});

// Debounced: a new Round updates every combatant at once
const refreshCombatHud = foundry.utils.debounce(() => game.svnsea2e.combatHud.refresh(), 50);
for (const hook of ['createCombat', 'updateCombat', 'deleteCombat', 'createCombatant', 'updateCombatant', 'deleteCombatant', 'canvasReady'])
  Hooks.on(hook, refreshCombatHud);
// The HUD shows the token's name and image: a token that only moves needs no refresh
Hooks.on('updateToken', (token, changes) => {
  if (['name', 'texture', 'actorId', 'actorLink', 'delta'].some((key) => key in changes)) refreshCombatHud();
});
// A fighter's own state shapes the HUD too: a ship that becomes Damaged or sinks can no longer send her Crews
Hooks.on('updateActor', (actor) => {
  if (game.combat?.combatants.some((c) => c.actorId === actor.id)) refreshCombatHud();
});

/* -------------------------------------------- */

/**
 * This function runs after game data has been requested
 * and loaded from the servers, so entities exist
 */
Hooks.once('setup', function () {
  // Localize CONFIG objects once up-front
  const toLocalize = [
    'actorTypes',
    'natTypes',
    'artifactTypes',
    'crewStatuses',
    'durations',
    'itemTypes',
    'languages',
    'nations',
    'traits',
    'shipRoles',
    'shipOrigins',
    'skills',
    'sorceryTypes',
    'sorceryCats',
    'sorcerySubcats',
    'storyStatuses',
  ];

  // Localize and sort CONFIG objects
  for (const o of toLocalize) {
    const localized = Object.entries(CONFIG.SVNSEA2E[o]).map((e) => {
      return [e[0], game.i18n.localize(e[1])];
    });
    localized.sort((a, b) => a[1].localeCompare(b[1]));
    CONFIG.SVNSEA2E[o] = localized.reduce((obj, e) => {
      obj[e[0]] = e[1];
      return obj;
    }, {});
  }
});

/* -------------------------------------------- */

/**
 * The type's icon instead of Foundry's placeholder (item bag, mystery man). A chosen image, from a
 * compendium, a duplicate or a drop, is kept.
 **/
const setDefaultImg = (document) => {
  const img = document._source.img;
  if (!img || img === document.constructor.DEFAULT_ICON)
    document.updateSource({ img: `systems/svnsea2e/icons/${document.type}.jpg` });
};
Hooks.on('preCreateItem', setDefaultImg);
Hooks.on('preCreateActor', setDefaultImg);

Hooks.on('renderChatMessageHTML', hideBuyDice);
Hooks.on('renderChatMessageHTML', hideTrackerAdd);
Hooks.on('renderChatMessageHTML', hideSorteActions);
Hooks.on('renderChatMessageHTML', animateSorteReveal);
Hooks.on('renderChatMessageHTML', hideWoundsControls);

// Entry point to the Sorte from the Cards sidebar: opens the reading of Fate.
Hooks.on('renderCardsDirectory', (app) => {
  const header = app.element.querySelector('.directory-header') ?? app.element;
  if (header.querySelector('.sorte-sidebar-open')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sorte-sidebar-open';
  button.style.margin = '0.25rem 0'; // inline: the Cards sidebar is outside every .svnsea2e root
  button.textContent = game.i18n.localize('SORTE.Sidebar.Open');
  button.addEventListener('click', () => new SorteReadingApp().render({ force: true }));
  header.prepend(button);
});

// Each new Round starts with no raises. updateCombat reaches every client (combatRound only the one that
// advanced, often a player ending the last turn); the active GM does the write, checked inside.
// Only a real advance resets; going back a Round (direction -1) must not wipe raises
Hooks.on('updateCombat', (combat, changes, options) => {
  if ('round' in changes && options.direction === 1) resetRaisesForRound(combat);
});

// deleteCombat reaches every client; the active GM does the write, checked inside
Hooks.on('deleteCombat', clearRaisesAfterCombat);

// V14 names this hook after the app class (get{Class}ContextOptions), not after the Combatant
Hooks.on('getCombatTrackerContextOptions', (app, options) => {
  const combatant = (li) => app.viewed?.combatants.get(li.dataset.combatantId);
  options.push({
    label: 'SVNSEA2E.SpendRaise',
    icon: 'fa-solid fa-bolt',
    visible: (li) => combatant(li)?.isOwner && combatant(li).initiative > 0,
    onClick: (event, li) => spendRaise(combatant(li)),
  });
  // Brute squads don't roll, so this is where they attack
  options.push({
    label: 'SVNSEA2E.WoundCard.Inflict',
    icon: 'fa-solid fa-burst',
    visible: (li) => combatant(li)?.isOwner,
    onClick: (event, li) => inflictWounds(combatant(li).actor),
  });
});

// Spend Raise button on each combatant the user owns, added to the core tracker instead of a copied template
Hooks.on('renderCombatTracker', (app, element) => {
  for (const li of element.querySelectorAll('[data-combatant-id]')) {
    const c = app.viewed?.combatants.get(li.dataset.combatantId);
    // A render of other parts keeps this list, so skip rows that already have the button
    if (!(c?.isOwner && c.initiative > 0) || li.querySelector('.spend-raise')) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inline-control combatant-control icon fa-solid fa-bolt spend-raise';
    button.dataset.tooltip = '';
    button.ariaLabel = game.i18n.localize('SVNSEA2E.SpendRaise');
    // Core's activateCombatant ignores clicks on buttons, so the row is not selected too
    // Disabled until the re-render, so a fast double click cannot read the same value twice
    button.addEventListener('click', () => {
      button.disabled = true;
      spendRaise(c);
    });
    li.querySelector('.combatant-controls')?.prepend(button);
  }
});

// updateActor already fires on every client, so no socket is needed
// Debounced: a migration or a combat round changes many actors at once
const refreshToolbox = foundry.utils.debounce(() => game.svnsea2e.toolbox.refresh(), 50);
Hooks.on('updateActor', function (actor, changes, options, userId) {
  refreshToolbox();
  // Only the client that made the change mirrors Helpless as a status, to avoid duplicate effects
  const helpless = actor.system.helpless;
  if (userId === game.user.id && helpless !== undefined && helpless !== actor.statuses.has('helpless'))
    actor.toggleStatusEffect('helpless', { active: helpless });
});

Hooks.on('renderActorDirectory', (app, html) => {
  const buttons = [];
  if (game.user.can('ACTOR_CREATE'))
    buttons.push(['SVNSEA2E.Creator.Open', () => new CharacterCreatorApp().render({ force: true })]);
  if (game.user.isGM)
    buttons.push(['SVNSEA2E.OpenToolbox', () => game.svnsea2e.toolbox.render(true)]);
  addDirectoryButtons(html, buttons);
});

Hooks.on('renderSceneDirectory', (app, html) => {
  if (game.user.isGM) addDirectoryButtons(html, [['SVNSEA2E.Maps.Open', () => new MapImportApp().render({ force: true })]]);
});

Hooks.on('renderCompendiumDirectory', (app, html) => {
  if (game.user.isGM) addDirectoryButtons(html, [['SVNSEA2E.PackBuilder.Open', () => new PackBuilderApp().render({ force: true })]]);
});

/** Full width buttons between the default header actions and the directory search box. */
function addDirectoryButtons(html, buttons) {
  const el = html?.querySelector('.directory-header');
  if (!buttons.length || !el) return;
  const div = document.createElement('div');
  div.className = 'header-actions action-buttons flexrow';
  for (const [label, onClick] of buttons) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = game.i18n.localize(label);
    button.addEventListener('click', onClick);
    div.appendChild(button);
  }
  el.insertBefore(div, el.querySelector('search'));
}

/* -------------------------------------------- */
/*  Hotbar Macros                               */
/* -------------------------------------------- */
