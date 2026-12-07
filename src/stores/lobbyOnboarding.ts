import { acceptHMRUpdate, defineStore } from 'pinia';
import { ref } from 'vue';

/** Device-local lobby onboarding flag (SC-ONBOARD-09) — no HTTP sync. */
export const LOBBY_ONBOARDING_STORAGE_KEY = 'ht-lobby-onboarding';

type StoredLobbyOnboarding = {
  completed: boolean;
};

/** Read completion from localStorage (JSON `{ completed }` or `'1'`/`'0'`). */
export function readLobbyOnboardingCompleted(): boolean {
  try {
    const raw = localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY);
    if (raw == null) {
      return false;
    }
    if (raw === '1' || raw === '0') {
      return raw === '1';
    }
    const parsed = JSON.parse(raw) as StoredLobbyOnboarding;
    return parsed?.completed === true;
  } catch {
    return false;
  }
}

export function writeLobbyOnboardingCompleted(completed: boolean): void {
  try {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ completed } satisfies StoredLobbyOnboarding),
    );
  } catch {
    // ignore quota / private-mode failures
  }
}

export function clearLobbyOnboardingStored(): void {
  try {
    localStorage.removeItem(LOBBY_ONBOARDING_STORAGE_KEY);
  } catch {
    // ignore quota / private-mode failures
  }
}

/**
 * Lobby first-visit onboarding gate (design D4).
 * Persist only `lobbyCompleted` on device; `tourStarted` is session-only
 * so we do not retry `driver.start('lobby')` in the same visit.
 */
export const useLobbyOnboardingStore = defineStore('lobbyOnboarding', () => {
  const lobbyCompleted = ref(readLobbyOnboardingCompleted());
  /** Session-only — do not persist; gate against re-starting the tour. */
  const tourStarted = ref(false);

  function markCompleted() {
    lobbyCompleted.value = true;
    writeLobbyOnboardingCompleted(true);
  }

  /** Session gate — Explain called `driver.start` (do not re-start same visit). */
  function markTourStarted() {
    tourStarted.value = true;
  }

  function reset() {
    lobbyCompleted.value = false;
    tourStarted.value = false;
    clearLobbyOnboardingStored();
  }

  /** Driver `onDestroyed` / any tour abort after Explain (SC-ONBOARD-04). */
  function onTourDestroyed() {
    if (tourStarted.value) {
      markCompleted();
    }
  }

  return {
    lobbyCompleted,
    tourStarted,
    markCompleted,
    markTourStarted,
    reset,
    onTourDestroyed,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useLobbyOnboardingStore, import.meta.hot));
}
