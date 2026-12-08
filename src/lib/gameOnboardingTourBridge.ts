/**
 * Bridge: Driver.js `onDestroyed` (overlay / Esc dismiss) → GamePage cleanup.
 * Mid-dismiss must end `trainingPause` even when popover `onCloseClick` did not run.
 */

type GameTourDestroyCleanup = () => void;

let cleanup: GameTourDestroyCleanup | null = null;

export function registerGameTourDestroyCleanup(fn: GameTourDestroyCleanup | null): void {
  cleanup = fn;
}

export function runGameTourDestroyCleanup(): void {
  cleanup?.();
}
