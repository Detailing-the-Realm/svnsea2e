// Players can't change shared documents. A player's request goes to the active GM, who runs it on their own client.
// Foundry passes the real sender, so the handler gets the requester's id from there, never from the data.

const TIMEOUT = 15000;

let queue = Promise.resolve();

/**
 * The GM runs one request at a time: two that change the same document (two Wounds cards on one Hero, two
 * first Sorte draws) would otherwise both read it before either saves, and one change would be lost.
 */
function serial(run, payload) {
  const result = queue.then(() => run(payload));
  queue = result.catch(() => {}); // one failed request must not block the next ones
  return result;
}

/** Call once at startup: the GM's client answers the players' requests with `handler`. */
export function registerGmQuery(name, handler) {
  CONFIG.queries[name] = (data, { user }) => serial(handler, { ...data, userId: user.id });
}

/**
 * Runs `payload` here when this user is the active GM, otherwise asks the active GM to run it. Every request
 * goes through that one client, so its locks and queues also hold when a second GM clicks.
 */
export function askGm(name, payload, runHere) {
  if (game.users.activeGM?.isSelf) return serial(runHere, payload);
  return game.users.activeGM.query(name, payload, { timeout: TIMEOUT });
}

/**
 * askGm for a player's action: adds the requester's id, and on failure logs `label` and shows `warn(err)`
 * (a localized text). Returns undefined when it failed.
 */
export async function requestGm(name, data, runHere, { label, warn }) {
  if (!game.users.activeGM) return ui.notifications.warn('SVNSEA2E.NoGM', { localize: true });
  try {
    return await askGm(name, { ...data, userId: game.user.id }, runHere);
  } catch (err) {
    console.error(`SVNSEA2E | ${label} failed`, err);
    ui.notifications.warn(warn(err));
  }
}
