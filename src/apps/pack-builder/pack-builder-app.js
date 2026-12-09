// GM tool: rebuilds the system compendia from the sources shipped with the system, without the CLI.
// A checklist of packs, a "clean rebuild" option, a live progress bar and a final report with the save errors.
import { PackSourceRegistry } from './registry.js';
import { CompendiumSyncEngine } from './sync-engine.js';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export class PackBuilderApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'svnsea2e-pack-builder',
    tag: 'div',
    classes: ['svnsea2e', 'pack-builder-app'],
    window: { title: 'SVNSEA2E.PackBuilder.Title', icon: 'fa-solid fa-boxes-packing' },
    position: { width: 520, height: 'auto' },
    actions: { build: PackBuilderApp.#onBuild },
  };

  static PARTS = { main: { template: 'systems/svnsea2e/templates/apps/pack-builder.hbs' } };

  /** The last build's report, one entry per pack; null before the first build. */
  #report = null;
  #running = false;

  async _prepareContext() {
    const packs = await PackSourceRegistry.packs();
    return {
      packs: packs.map((pack) => ({
        name: pack.metadata.name,
        label: pack.title,
        type: game.i18n.localize(pack.documentClass.metadata.labelPlural),
      })),
      report: this.#report,
    };
  }

  static async #onBuild() {
    if (this.#running || !game.user.isGM) return;
    const el = this.element;
    const names = [...el.querySelectorAll('[name="packs"]:checked')].map((input) => input.value);
    if (!names.length) return ui.notifications.warn('SVNSEA2E.PackBuilder.NoSelection', { localize: true });
    const clean = el.querySelector('[name="clean"]').checked;
    // A clean rebuild deletes what the GM added to these packs: ask first
    if (clean && !(await DialogV2.confirm({
      window: { title: 'SVNSEA2E.PackBuilder.Clean' },
      content: `<p>${game.i18n.localize('SVNSEA2E.PackBuilder.CleanConfirm')}</p>`,
      rejectClose: false,
    }))) return;

    this.#running = true;
    el.querySelector('[data-action="build"]').disabled = true;
    const bar = el.querySelector('.pack-builder__progress');
    const status = el.querySelector('.pack-builder__status');
    bar.max = names.length;
    const report = [];
    for (const [i, name] of names.entries()) {
      const pack = game.packs.get(`svnsea2e.${name}`);
      const show = (done, total) => {
        bar.value = i + (total ? done / total : 1);
        status.textContent = `${pack.title}: ${done}/${total}`;
      };
      show(0, 0);
      try {
        report.push(await CompendiumSyncEngine.sync(pack, await PackSourceRegistry.load(pack), { clean, onProgress: show }));
      } catch (err) {
        // The source could not be read, or the pack could not be unlocked: nothing of this pack was written
        console.error(`SVNSEA2E | Pack Builder: ${name} failed`, err);
        report.push({ label: pack.title, created: 0, updated: 0, removed: 0, errors: [{ name: pack.title, message: err.message }] });
      }
    }
    this.#running = false;
    this.#report = report;
    const failed = report.some((r) => r.errors.length);
    ui.notifications[failed ? 'warn' : 'info'](failed ? 'SVNSEA2E.PackBuilder.DoneErrors' : 'SVNSEA2E.PackBuilder.Done', { localize: true });
    return this.render();
  }
}
