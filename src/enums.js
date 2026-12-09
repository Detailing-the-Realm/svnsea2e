export const ActorType = {
  PLAYER: 'playercharacter',
  HERO: 'hero',
  VILLAIN: 'villain',
  MONSTER: 'monster',
  BRUTE: 'brute',
  SHIP: 'ship',
  DANGERPOINTS: 'dangerpts',
};

/** Player characters and Heroes share the Hero rules (Hero Points, the Hero wound track). */
export const isHero = (type) => [ActorType.PLAYER, ActorType.HERO].includes(type);

export const ItemTypes = {
  ADVANTAGE: 'advantage',
  ARTIFACT: 'artifact',
  BACKGROUND: 'background',
  DUEL_STYLE: 'duelstyle',
  MONSTER_QUALITY: 'monsterquality',
  SCHEME: 'scheme',
  SECRET_SOCIETY: 'secretsociety',
  SHIP_ADVENTURE: 'shipadventure',
  SHIP_BACKGROUND: 'shipbackground',
  SORCERY: 'sorcery',
  STORY: 'story',
  VIRTUE: 'virtue',
  HUBRIS: 'hubris',
}