import { ActorType } from "../enums";
import { dramaticFromWounds, heroWoundsUpdate, legacyHeroWounds, normalHeroWounds } from "./rules";

const isHero = (type) => [ActorType.PLAYER, ActorType.HERO].includes(type);

/**
 * Extend the base Actor entity by definin`g` a custom roll data structure which is ideal for the Simple system.
 * @extends {Actor}
 */
export class SvnSea2EActor extends Actor {
  /**
   * Augment the basic actor data with additional dynamic data.
   */
  prepareData() {
    super.prepareData();

    const actorData = this.system;

    // Make separate methods for each Actor type (character, npc, etc.) to keep
    // things organized.
    if (this.type === ActorType.PLAYER || this.type === ActorType.HERO)
      this._prepareHeroData(actorData);
    if (this.type === ActorType.VILLAIN || this.type === ActorType.MONSTER)
      this._prepareVillainData(actorData);
    if (this.type === ActorType.BRUTE) this._prepareBruteData(actorData);
  }

  async modifyTokenAttribute(attribute, value, isDelta = false, isBar = true) {
    if (isHero(this.type) && attribute === "wounds" && isBar) {
      const current = normalHeroWounds(this.system);
      const damage = isDelta ? value : value - current;
      if (damage > 0) {
        const updates = heroWoundsUpdate(this.system, damage);
        const data = { attribute, value, isDelta, isBar };
        if (Hooks.call("modifyTokenAttribute", data, updates, this) === false) return this;
        return this.update(updates);
      }
    }
    return super.modifyTokenAttribute(attribute, value, isDelta, isBar);
  }

  /**
   * Apply Hero damage from direct wound updates and migrate legacy tracks.
   * Explicit dramatic-wound or migration updates are already authoritative.
   * @override
   */
  async _preUpdate(changed, options, user) {
    const wounds = foundry.utils.getProperty(changed, "system.wounds.value");
    const explicitDw = foundry.utils.getProperty(changed, "system.dwounds.value");
    if (isHero(this.type)) {
      const version = foundry.utils.getProperty(changed, "system.woundTrackVersion");
      const previous = normalHeroWounds(this.system);
      if (wounds !== undefined && explicitDw === undefined && version === undefined && wounds > previous) {
        const update = heroWoundsUpdate(this.system, wounds - previous);
        for (const [path, value] of Object.entries(update)) foundry.utils.setProperty(changed, path, value);
      }
      if (!this.system.woundTrackVersion) {
        if (wounds === undefined)
          foundry.utils.setProperty(changed, "system.wounds.value", legacyHeroWounds(this.system));
        foundry.utils.setProperty(changed, "system.woundTrackVersion", 1);
      }
    } else if (wounds !== undefined && explicitDw === undefined && this.system.dwounds) {
      const { wounds: w, dwounds } = this.system;
      const dw = Math.min(dramaticFromWounds(wounds, w.max, dwounds.max), dwounds.max);
      if (dw > dwounds.value) foundry.utils.setProperty(changed, "system.dwounds.value", dw);
    }
    // Hits taken back below a full track refloat a ship (a wrong Hit, a new hull); sinking sets sunk explicitly
    const sunk = foundry.utils.getProperty(changed, "system.sunk");
    if (this.type === ActorType.SHIP && wounds !== undefined && sunk === undefined && wounds < this.system.wounds.max)
      foundry.utils.setProperty(changed, "system.sunk", false);
    return super._preUpdate(changed, options, user);
  }

  /**
   * Player characters and Heroes: keep wounds, traits and skills within their ranges
   */
  _prepareHeroData(actorData) {
    this._prepareWounds(actorData);
    this._prepareTraits(actorData);
    this._prepareSkills(actorData);
  }

  /**
   * Prepare Villain type specific data
   */
  _prepareVillainData(actorData) {
    // villainy and wounds.max are derived in VillainModel/MonsterModel
    this._prepareTraits(actorData);
  }

  /**
   * Prepare Brute type specific data
   */
  _prepareBruteData(actorData) {
    const { strength } = actorData.traits;
    strength.value = Math.clamp(strength.value, strength.min, strength.max);
    // wounds.max is derived in BruteModel
  }

  /**
   * Remove a member from the crew
   */
  async removeFromCrew() {
    await this.unsetFlag('svnsea2e', 'crewMember');
  }

  /**
   * Set a crew member's role
   */
  async setCrewMemberRole(shipId, role) {
    return this.setFlag('svnsea2e', 'crewMember', {
      shipId: shipId,
      role: role,
    });
  }

  /**
   *
   */
  _prepareTraits(actorData) {
    for (const trait of Object.values(actorData.traits)) {
      trait.value = Math.clamp(trait.value, trait.min, trait.max);
    }
  }

  /**
   *
   */
  _prepareSkills(actorData) {
    for (const skill of Object.values(actorData.skills)) {
      skill.value = Math.clamp(skill.value, skill.min, skill.max);
    }
  }

  /**
   * Establish the wound values based on the min and max for the actor type
   */
  _prepareWounds(actorData) {
    const { wounds, woundTrackVersion, woundTrackSize } = actorData;
    const max = woundTrackVersion ? wounds.max : woundTrackSize;
    wounds.value = Math.clamp(wounds.value, wounds.min, max);
  }
}
