/**
 * Bridge: Driver.js hooks → GamePage (destroy cleanup + overlay = Далее).
 */

import type { Driver } from 'driver.js';

type GameTourDestroyCleanup = () => void;
type GameTourOverlayAdvance = (driver: Driver) => void;

let cleanup: GameTourDestroyCleanup | null = null;
let overlayAdvance: GameTourOverlayAdvance | null = null;

export function registerGameTourDestroyCleanup(fn: GameTourDestroyCleanup | null): void {
  cleanup = fn;
}

export function runGameTourDestroyCleanup(): void {
  cleanup?.();
}

/** Overlay click during game tour — same as Далее / last-step Готово (not abort). */
export function registerGameTourOverlayAdvance(fn: GameTourOverlayAdvance | null): void {
  overlayAdvance = fn;
}

export function runGameTourOverlayAdvance(driver: Driver): void {
  overlayAdvance?.(driver);
}
