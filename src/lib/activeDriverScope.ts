/**
 * Session flag for vue3-driver `onDestroyed` routing (design D2).
 * Plugin callback has no scope arg — Lobby/Game set this before `start`.
 */
export type ActiveDriverScope = 'lobby' | 'game' | null;

let activeDriverScope: ActiveDriverScope = null;

/** Set before `driver.start(scope)`; clear after destroy/abort. */
export function setActiveDriverScope(scope: ActiveDriverScope): void {
  activeDriverScope = scope;
}

export function getActiveDriverScope(): ActiveDriverScope {
  return activeDriverScope;
}
