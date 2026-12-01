// GM tool: turns any image (2-Minute Tabletop, Dyson Logos, BirdieMaps, r/battlemaps, the Chaosium map
// downloaded by the GM) into a gridless 7th Sea scene with its attribution, and installs the Théah atlas.
// No image ships with the system: Chaosium's Fan Material Policy does not cover VTTs.
import { saveFailed } from '../helpers.js';
import { ATLAS_PACK, LEVEL_ID, LICENSES, MAP_PDF_URL, PRESETS, SCENES_PACK, attributionDrawing, sceneData } from '../maps/scene-data.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const CHAOSIUM_CREDIT = 'Map of Théah © Chaosium Inc.';

/** Natural size of an image served by Foundry. */
async function imageSize(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return { width: img.naturalWidth, height: img.naturalHeight };
}

export class MapImportApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'svnsea2e-map-import',
    tag: 'div',
    classes: ['svnsea2e', 'map-import-app'],
    window: { title: 'SVNSEA2E.Maps.Title', icon: 'fa-solid fa-map' },
    position: { width: 520, height: 'auto' },
    actions: {
      pick: MapImportApp.#onPick,
      create: MapImportApp.#onCreate,
      installAtlas: MapImportApp.#onInstallAtlas,
    },
  };

  static PARTS = { main: { template: 'systems/svnsea2e/templates/apps/map-import.hbs' } };

  async _prepareContext() {
    const t = (k) => game.i18n.localize(k);
    return {
      presets: Object.keys(PRESETS).map((value) => ({ value, label: t(`SVNSEA2E.Maps.Preset.${value}`) })),
      licenses: LICENSES.map((value) => ({ value, label: t(`SVNSEA2E.Maps.License.${value}`) })),
      mapUrl: MAP_PDF_URL,
    };
  }

  /** Current form values. */
  #values() {
    const form = this.element.querySelector('form');
    return new foundry.applications.ux.FormDataExtended(form).object;
  }

  static async #onPick() {
    const input = this.element.querySelector('[name="src"]');
    const picker = new foundry.applications.apps.FilePicker.implementation({
      type: 'image',
      current: input.value,
      callback: (path) => {
        input.value = path;
        const name = this.element.querySelector('[name="name"]');
        if (!name.value) name.value = decodeURIComponent(path.split('/').pop().replace(/\.[^.]+$/, ''));
      },
    });
    return picker.render({ force: true });
  }

  static async #onCreate() {
    const v = this.#values();
    if (!v.src) return ui.notifications.warn('SVNSEA2E.Maps.NoImage', { localize: true });
    if (!v.name?.trim()) return ui.notifications.warn('SVNSEA2E.Maps.NoName', { localize: true });
    let size;
    try {
      size = await imageSize(v.src);
    } catch {
      return ui.notifications.error('SVNSEA2E.Maps.BadImage', { localize: true });
    }
    const licenseLabel = v.license ? game.i18n.localize(`SVNSEA2E.Maps.License.${v.license}`) : '';
    try {
      const scene = await Scene.create(sceneData({ ...v, ...size, licenseLabel }));
      ui.notifications.info(game.i18n.format('SVNSEA2E.Maps.Created', { name: scene.name }));
      await scene.view();
    } catch (err) {
      saveFailed(err);
    }
  }

  /** Imports the atlas and the Théah scene keeping their ids, since Note pins reference pages by id. */
  static async #onInstallAtlas() {
    const src = this.#values().src;
    const atlasPack = game.packs.get(ATLAS_PACK);
    const scenePack = game.packs.get(SCENES_PACK);
    const [entry] = await atlasPack.getIndex();
    const [sceneIndex] = await scenePack.getIndex();
    if (!game.journal.has(entry._id)) await game.journal.importFromCompendium(atlasPack, entry._id, {}, { keepId: true });

    let scene = game.scenes.get(sceneIndex._id);
    if (!scene) scene = await game.scenes.importFromCompendium(scenePack, sceneIndex._id, {}, { keepId: true });
    if (src) {
      // The credit Chaosium asks for, next to the image; added once.
      await scene.updateEmbeddedDocuments('Level', [{ _id: LEVEL_ID, 'background.src': src }]);
      if (!scene.drawings.some((d) => d.text === CHAOSIUM_CREDIT))
        await scene.createEmbeddedDocuments('Drawing', [attributionDrawing(CHAOSIUM_CREDIT, scene.height)]);
    } else {
      ui.notifications.warn('SVNSEA2E.Maps.AtlasNoImage', { localize: true });
    }
    await scene.view();
  }
}
