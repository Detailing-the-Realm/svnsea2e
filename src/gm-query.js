// Players can't change shared documents. A player's request goes to the active GM, who runs it on their own client.
// Foundry passes the real sender, so the handler gets the requester's id from there, never from the data.

const TIMEOUT = 15000;

/** Call once at startup: the GM's client answers the players' requests with `handler`. */
export function registerGmQuery(name, handler) {
  CONFIG.queries[name] = (data, { user }) => handler({ ...data, userId: user.id });
}

/** Runs `payload` here when this user is the GM, otherwise asks the active GM to run it. */
export function askGm(name, payload, runHere) {
  if (game.user.isGM) return runHere(payload);
  return game.users.activeGM.query(name, payload, { timeout: TIMEOUT });
}
