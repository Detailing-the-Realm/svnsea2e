// Pure data for map scenes: 7th Sea does not count squares, so every scene is gridless and vision-free.
// No Foundry globals here, so Jest can test it directly.

export const GRIDLESS = 0; // CONST.GRID_TYPES.GRIDLESS
export const LEVEL_ID = 'defaultLevel0000'; // Scene.metadata.defaultLevelId in v14
export const ATLAS_PACK = 'svnsea2e.theah-atlas';
export const SCENES_PACK = 'svnsea2e.theah-scenes';
export const MAP_PDF_URL =
  'https://www.chaosium.com/content/FreePDFs/7th%20Sea/7th%20Sea%20-%20Map%20of%20Th%C3%A9ah.pdf';

/** Lighting per environment: only darkness and global light differ. */
export const PRESETS = {
  world: { darkness: 0 },
  deck: { darkness: 0 },
  port: { darkness: 0 },
  tavern: { darkness: 0.3 },
  ballroom: { darkness: 0.1 },
  alleys: { darkness: 0.6 },
  cathedral: { darkness: 0.3 },
  waiting: { darkness: 0 },
};

/** Licenses the importer records; the GM picks one per image. */
export const LICENSES = ['cc-by-nc', 'dyson-commercial', 'chaosium', 'own', 'other'];

/** The attribution line placed on the scene, e.g. "Map by 2-Minute Tabletop (CC BY-NC 4.0)". */
export function attributionText({ attribution = '', licenseLabel = '' } = {}) {
  const a = attribution.trim();
  if (!a) return '';
  return licenseLabel ? `${a} (${licenseLabel})` : a;
}

/** A locked text Drawing in the bottom-left corner: licenses ask for the credit next to the image. */
export function attributionDrawing(text, height) {
  return {
    x: 20,
    y: Math.max(0, height - 70),
    shape: { type: 'r', width: Math.max(200, text.length * 13), height: 50 },
    text,
    fontSize: 22,
    textColor: '#F4EFE6',
    fillType: 1, // CONST.DRAWING_FILL_TYPES.SOLID
    fillColor: '#1B365D',
    fillAlpha: 0.6,
    strokeWidth: 0,
    locked: true,
  };
}

/** Scene create data for an imported image, with the 7th Sea defaults. */
export function sceneData({ name, src, width, height, preset = 'world', attribution = '', license = '', licenseLabel = '', sourceUrl = '' }) {
  if (!name?.trim()) throw new Error('scene name required');
  if (!(width > 0 && height > 0)) throw new Error('image size required');
  const { darkness } = PRESETS[preset] ?? PRESETS.world;
  const credit = attributionText({ attribution, licenseLabel });
  return {
    name: name.trim(),
    width,
    height,
    // No border: notes and drawings are placed in image coordinates, which match the canvas only without padding
    padding: 0,
    navigation: true,
    grid: { type: GRIDLESS },
    tokenVision: false,
    levels: [{ _id: LEVEL_ID, name: name.trim(), background: { src } }],
    initialLevel: LEVEL_ID,
    environment: { darknessLevel: darkness, globalLight: { enabled: darkness < 0.5 } },
    drawings: credit ? [attributionDrawing(credit, height)] : [],
    flags: { svnsea2e: { preset, attribution: credit, license, sourceUrl } },
  };
}
