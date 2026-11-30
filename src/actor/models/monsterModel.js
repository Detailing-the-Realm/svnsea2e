import { generateTrait, template_schema_base, template_schema_details, template_schema_vtraits } from "./shared";
import { terrifyingFear, villainDerived } from "../rules";

const monsterSchema = {
  ...template_schema_base(),
  // the sheet's Concept tab (nation, age, religion, reputation, concept) saves into these
  ...template_schema_details(),
  ...template_schema_vtraits(),
  fear: generateTrait(),
}

export class MonsterModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return monsterSchema;
  }

  prepareDerivedData() {
    const strength = this.traits.strength.value;
    const d = villainDerived(strength, this.traits.influence.value, this.dwounds.max);
    this.villainy = d.villainy;
    this.skillEquivalent = d.skillEquivalent;
    this.wounds.max = d.woundsMax;
    this.wounds.value = Math.min(this.wounds.value, d.woundsMax);

    const terrifying = this.parent.items.some(
      (i) => i.type === "monsterquality" && i.system.key === "terrifying",
    );
    if (terrifying) this.fear.value = Math.min(terrifyingFear(strength), this.fear.max);
  }
}
