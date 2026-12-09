# 7th Sea Second Edition for Foundry VTT (unofficial)

Italiano: [README.it.md](README.it.md)

A game system for playing [7th Sea Second Edition](https://www.chaosium.com/7th-sea/) in Foundry Virtual Tabletop: hero sheets, dice pools grouped into Raises, Wounds and Dramatic Wounds, duels, naval battles and the Sorte deck. It follows the core rulebook: where the book leaves something to the GM, the system leaves it to the GM too.

![Hero sheet, light theme](tests/screenshots/character-sheet-light.png)

## Installation

The system needs **Foundry VTT v14**. In Foundry, open *Game Systems → Install System* and paste this manifest URL:

```text
https://github.com/digennarot/svnsea2e/releases/latest/download/system.json
```

The interface is translated into English, Italian, German, French, Spanish and Brazilian Portuguese. The compendium content (advantages, backgrounds, NPCs) is in Italian.

## Heroes

The hero sheet shows Traits and Skills as dots. Hero Points, Wealth and Raises sit in the header, with −/+ buttons. The wound track shows normal and Dramatic Wounds in order: every fifth heart is a Dramatic Wound, and *Duro da Uccidere* (Hard to Kill) adds a fifth one. Dramatic Wounds change the rolls by themselves: a bonus die from the first, extra dice for Villains who target the hero from the second, exploding tens from the third. At the fourth the hero is Helpless, and the token shows it. The button next to the track clears the normal Wounds at the end of a scene and keeps the Dramatic ones.

The sheet follows Foundry's own light or dark theme.

![Hero sheet, dark theme](tests/screenshots/character-sheet-dark.png)

### Creating a hero

**Create a Hero**, at the top of the Actors sidebar, opens a guided creator. Its steps are concept, nation, Traits, Backgrounds, Skills, Advantages, Arcana, Story, and a final summary. The nation comes before the Traits, so its bonus shows at once, and changing nation removes the Backgrounds that no longer fit. On the Arcana step you can draw an upright card for the Virtue and a reversed one for the Hubris, or pick them by hand. Drawing here does not touch the shared Sorte deck.

On a sheet that is already started, **Suggest Values** proposes a build. It keeps the nation, the Backgrounds and the Advantages already there, and spends what is left. Without Backgrounds it first asks for an archetype: Duelist, Courtier, Explorer or Scholar. Before anything changes, a preview shows the current and suggested values. **Apply to Sheet** overwrites Traits and Skills and only adds Backgrounds and Advantages. **Regenerate Variant** tries another build.

<p>
  <img src="tests/screenshots/suggest-build-preview.png" alt="Suggested build preview" width="360">
  <img src="tests/screenshots/suggest-build-applied.png" alt="Sheet after applying the suggestion" width="480">
</p>

### Backgrounds and Advantages

Dropping a Background on a hero raises its Skills by 1 and adds its Advantages, looked up by name in the Items directory first, then in the compendiums. Removing the Background takes back only what that drop added. An Advantage that another Background still gives stays on the hero.

### Stories

Stories live on the Fate tab. Pick the reward and the system counts the Acts: the next rank for a Trait or a Skill, the cost of an Advantage, 2 for Sorcery, 1 to 5 for a narrative goal. A hero has one active Story, two with *In Balia degli Eventi*. A completed Story goes to the Logbook and frees the slot. The reward is marked as redeemed, but you apply it to the sheet yourself.

## Rolling dice

A roll from the sheet builds the pool from Trait + Skill, bonus dice, Hero Points spent and help dice (worth 3 each). Each rank of Fear removes one die. With a Skill of 3 or more you can reroll one die after the roll. The system then proposes the groups that give the most Raises, and you can edit them before confirming: separate dice with `+` and groups with commas, for example `9 + 1, 8 + 2`. Skill 4 allows sums of 15 for two Raises, and at Skill 5 tens explode.

The chat card shows the Raises, the groups and the unused dice. From the card:

- **Add to initiative tracker** sets the hero's Raises in the current fight;
- **Inflict Wounds** spends Raises on the targeted token;
- **GM buys the unused dice** gives the hero 1 Hero Point per unused die and adds as many Danger Points (only the GM sees this button);
- a hero with a Duel Style also gets the duel Maneuvers: Slash, Parry, Feint, Lunge, Bash and Riposte. The same Maneuver can't be used twice in a row in one Round.

![Roll card](tests/screenshots/chat-roll-card.png)

Closing a choice dialog after the roll posts it with the suggested groups. Hero Points are spent when the roll is made. In a blind roll the player decides before rolling whether to reroll, and the groups are chosen automatically.

## Combat

A fight is a normal Action Sequence: initiative is the number of Raises, never a d20. In combat the first Approach roll of the Round sets the Raises by itself. Villains win ties against Heroes. A new Round clears all Raises, and so does the end of the fight.

While a fight is running, a bar at the bottom of the screen shows each player their own combatants, and the GM whoever is acting now. From the bar you can spend a Raise or inflict Wounds. The same actions are in the combat tracker's context menu.

To inflict Wounds, target one token, press **Inflict Wounds** and choose how many Raises to spend. A firearm adds a Dramatic Wound that can't be prevented. The target's owner sees **Take the Wounds** on the card and can prevent Wounds one for one with their own Raises. The GM's client applies them, so the GM must be connected. Brute squads have no Raises: they deal Wounds equal to the Strength they have left.

## Naval battles

Naval battles use the rules of chapter 7 of the core rulebook, implemented in the system itself, without external combat engines.

![Naval battle scene](tests/screenshots/naval-combat-scene.png)

- A battle is a normal Action Sequence. Heroes roll with their own Traits and Skills, and initiative counts Raises.
- The ship's track: 5 Hits make 1 Critical Hit (6 for a Castillian ship). With 4 Critical Hits (5 with the *Battaglia Famosa* background) the ship is Damaged: she can't fire and can't prevent Hits. The next Hit sinks her.
- The crew is 10 (15 for an Eisen ship), split into Crews that act like Brute squads at the end of the Round. On the ship's turn the bar shows one button per Crew that can still act.

  ![Crew buttons on the combat bar](tests/screenshots/naval-combat-hud.png)

- A Crew rolls as many dice as its Strength and spends every Raise on one target: 1 Raise is 1 Hit on the hull or 1 Wound on an enemy Crew. Each Wound costs that Crew 1 Strength. The order dialog has a +1 for combat Adventures, the first time in the Round.

  ![A Crew's broadside in chat](tests/screenshots/naval-combat-chat.png)

- Hits on a ship are prevented with the Raises of the player's own hero.

Shipboard roles (Captain, Bosun, Master Gunner…) are narrative, and so are rudder, mast and grapeshot: they are Consequences the GM describes. Origins, Backgrounds and Adventures are bonuses the GM grants. Ramming, critical damage tables, movement and wind are not implemented, because chapter 7 does not have them.

The *Guida al Combattimento & Battaglie Navali* compendium sums all this up as a journal.

## The Sorte deck

The system ships the 78 cards of the Sorte, the fate magic of Vodacce, as a Foundry Cards compendium: 22 Arcana and four suits of 14 minor cards.

In the Cards sidebar, **Reading of Fate** opens a reading of 1, 3 or 5 cards (the number of positions is a house rule: the book does not fix it). The same window draws a single card to chat. On the chat card, the card's owner and the GM can reveal it, discard it or pass it, and the GM can reshuffle the discards into the deck. **Interpret** shows the card's meaning, the Virtue upright or the Hubris reversed, on the screen of whoever presses it. A Major Arcana glows when revealed and, if enabled in the settings, plays a sound.

<p>
  <img src="tests/screenshots/sorte-back.png" alt="A face-down Sorte card in chat" width="260">
  <img src="tests/screenshots/sorte-major-revealed.png" alt="The Fool, revealed" width="260">
</p>

Actions on the shared deck and on other players' hands run on the GM's client: the GM must be connected.

## Maps

**Import Map**, in the Scenes sidebar, turns an image into a scene with a preset environment, the author's credit and the license. The Map of Théah is not included, because Chaosium's Fan Material Policy does not cover virtual tabletops. You download it from Chaosium and convert it with `tools/convert-map.py`. Then **Install the Atlas of Théah** adds the scene with pins for capitals, cities, ports and seas, linked to the *Atlante di Théah* journal. [docs/map-sources.md](docs/map-sources.md) lists sources and licenses.

![Import Map window](tests/screenshots/maps-theah-scene.png)

## Compendiums

Advantages, Backgrounds, Arcana (Virtues and Hubris), Sorcery, Duel Styles, Secret Societies, ship Backgrounds and Adventures, Monstrous Qualities, Brute squads, the NPCs and items of *Eroi & Malvagi* and of *Nazioni di Théah* volumes 1 and 2, the Sorte deck, the combat guide, the Atlas of Théah, and a macro that realigns the notes of scenes imported up to version 5.8.1.

The *Eroi & Malvagi* and *Nazioni di Théah* compendia are hidden from everyone, the GM included. They show up once the GM turns on **Enable official compendia** in the system settings and confirms owning the original books.

The GM also has a **Toolbox** (button in the Actors sidebar): drop actors on it to keep their Raises, Hero Points and Danger Points in view. Danger Points live on their own actor, of type *Danger Points*.

## For macro writers

On a hero, `system.wounds.value` counts normal Wounds only. Raising it alone counts as incoming Wounds, Dramatic Wounds included. To set both counts directly, update `system.wounds.value` and `system.dwounds.value` together. On a ship, `wounds` are Hits and `dwounds` Critical Hits.

## Contributing

The project uses Vite and Yarn.

1. `yarn install` installs the dependencies.
2. `yarn build` builds the system into `dist`.
3. Copy `foundryconfig.json.example` to `foundryconfig.json` and set `dataPath` to your Foundry data folder, for example `C:\\Users\\Me\\AppData\\Local\\FoundryVTT` on Windows.
4. `yarn link-package` links `dist` into your Foundry installation.
5. `yarn serve` starts the dev server on `http://localhost:30001`, which proxies Foundry on port 30000 and reloads while you edit.

Before a pull request, run `yarn test` (Jest and the tool tests), `yarn lint` and `yarn check:design`. The last one checks that the styles use only the `--ss-*` design tokens and that the colors have enough contrast. Game rules go in pure functions (`src/actor/rules.js` and the modules next to it), each with its test.

### End-to-end tests

The Playwright tests run against a live Foundry at `http://localhost:30000`, with the `svnsea2e-test` world already launched.

1. Run `yarn build` and reload Foundry: it serves `dist`, so an old build makes the tests fail.
2. Set `FOUNDRY_PASSWORD` if the world has one, and `FOUNDRY_URL` for another address.
3. Log out of the Gamemaster account in your browser: the tests log in as Gamemaster, and Foundry turns away a user who is already connected.
4. `yarn test:e2e` runs them all; `yarn test:e2e tests/e2e/naval-combat.e2e.js --headed` runs only the naval battle. `SLOWMO` (250 ms by default) slows the actions down, and `SLOWMO=0` runs at full speed.

The tests create scenes, actors and combats and delete them at the end. The screenshots in this README come from these runs and are saved in `tests/screenshots/`.

### Rebuilding the Sorte deck

The deck is generated from the rulebook PDF in three steps, each using the output of the one before.

1. `python tools/extract-sorte-cards.py "<PDF>" "<back image>"` extracts the 78 cards and the back and writes `src/card/sorte-manifest.json`. It stops unless the PDF has 22 Arcana and 4 × 14 minor cards. Needs PyMuPDF.
2. `python tools/convert-sorte-webp.py` converts the images to WebP and updates the manifest. Needs Pillow.
3. `node tools/build-sorte-deck.mjs` writes the compendium and syncs the `SORTE.*` keys in `public/lang/en.json` and `it.json`. Then `yarn test` checks the deck and the keys.

### Releases

Publishing a GitHub release runs the release workflow: it tests and builds the tagged version and uploads `system.json` and `system.zip`. To retry a failed run, use *Actions → Release Creation → Run workflow* with the existing tag. It replaces the two files and leaves the release notes alone.

## Credits

Started from the [FoundryVTT System Tutorial](https://gitlab.com/asacolips-projects/foundry-mods/foundryvtt-system-tutorial), with code and ideas from Atropos's D&D 5e system. Authors: psychoph, mattraykowski, schmurtz, digennarot.

This Foundry VTT system uses trademarks and/or copyrights owned by Chaosium Inc/Moon Design Publications LLC, which are used under Chaosium Inc's Fan Material Policy. We are expressly prohibited from charging you to use or access this content. This system is not published, endorsed, or specifically approved by Chaosium Inc. For more information about Chaosium Inc's products, please visit [www.chaosium.com](https://www.chaosium.com).
