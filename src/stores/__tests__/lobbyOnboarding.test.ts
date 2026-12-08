import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  LOBBY_ONBOARDING_HINT_IDS,
  LOBBY_ONBOARDING_STORAGE_KEY,
  useLobbyOnboardingStore,
} from '@/stores/lobbyOnboarding';

describe('lobbyOnboarding store (SC-ONBOARD-05/09)', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('is incomplete by default when storage is empty', () => {
    const store = useLobbyOnboardingStore();
    expect(store.doneHints).toEqual([]);
    expect(store.isFullyComplete).toBe(false);
    expect(store.lobbyCompleted).toBe(false);
    expect(store.tourStarted).toBe(false);
    expect(store.activeHintId).toBeNull();
    expect(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it('markCompleted (Already know) writes all catalog ids as doneHints', () => {
    const store = useLobbyOnboardingStore();
    store.markCompleted();

    expect(store.doneHints).toEqual([...LOBBY_ONBOARDING_HINT_IDS]);
    expect(store.isFullyComplete).toBe(true);
    expect(store.lobbyCompleted).toBe(true);
    expect(JSON.parse(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneHints: [...LOBBY_ONBOARDING_HINT_IDS],
    });
  });

  it('reset clears hint progress and session gates', () => {
    const store = useLobbyOnboardingStore();
    store.markHintDone('createBtn');
    store.setActiveHintId('rooms');
    store.markTourStarted();

    store.reset();

    expect(store.doneHints).toEqual([]);
    expect(store.isFullyComplete).toBe(false);
    expect(store.lobbyCompleted).toBe(false);
    expect(store.activeHintId).toBeNull();
    expect(store.tourStarted).toBe(false);
    expect(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it('SC-ONBOARD-09: revisit reads per-hint progress from device storage', () => {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneHints: ['createBtn', 'rooms'] }),
    );
    setActivePinia(createPinia());

    const store = useLobbyOnboardingStore();
    expect(store.doneHints).toEqual(['createBtn', 'rooms']);
    expect(store.isFullyComplete).toBe(false);
    expect(store.lobbyCompleted).toBe(false);
  });

  it('SC-ONBOARD-09: full doneHints survives Lobby revisit', () => {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneHints: [...LOBBY_ONBOARDING_HINT_IDS] }),
    );
    setActivePinia(createPinia());

    const store = useLobbyOnboardingStore();
    expect(store.isFullyComplete).toBe(true);
    expect(store.lobbyCompleted).toBe(true);
  });

  it('migrates legacy { completed: true } / "1" to all catalog ids', () => {
    localStorage.setItem(LOBBY_ONBOARDING_STORAGE_KEY, JSON.stringify({ completed: true }));
    setActivePinia(createPinia());
    expect(useLobbyOnboardingStore().doneHints).toEqual([...LOBBY_ONBOARDING_HINT_IDS]);
    expect(useLobbyOnboardingStore().isFullyComplete).toBe(true);

    localStorage.setItem(LOBBY_ONBOARDING_STORAGE_KEY, '1');
    setActivePinia(createPinia());
    expect(useLobbyOnboardingStore().doneHints).toEqual([...LOBBY_ONBOARDING_HINT_IDS]);
  });

  it('migrates legacy incomplete / "0" to empty doneHints', () => {
    localStorage.setItem(LOBBY_ONBOARDING_STORAGE_KEY, JSON.stringify({ completed: false }));
    setActivePinia(createPinia());
    expect(useLobbyOnboardingStore().doneHints).toEqual([]);

    localStorage.setItem(LOBBY_ONBOARDING_STORAGE_KEY, '0');
    setActivePinia(createPinia());
    expect(useLobbyOnboardingStore().doneHints).toEqual([]);
  });

  it('markHintDone persists only that hint (dismiss ≠ full complete)', () => {
    const store = useLobbyOnboardingStore();
    store.setActiveHintId('createBtn');
    store.markHintDone('createBtn');

    expect(store.doneHints).toEqual(['createBtn']);
    expect(store.isFullyComplete).toBe(false);
    // Keeps activeHintId so mid-segment Next can moveNext without continueAfterHint.
    expect(store.activeHintId).toBe('createBtn');
    expect(JSON.parse(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneHints: ['createBtn'],
    });
  });

  it('mid-segment markHintDone does not clear active (Prev stays in same drive)', () => {
    const store = useLobbyOnboardingStore();
    store.setActiveHintId('map');
    store.markHintDone('map');
    expect(store.doneHints).toEqual(['map']);
    expect(store.activeHintId).toBe('map');
    store.setActiveHintId('pack');
    expect(store.activeHintId).toBe('pack');
  });

  it('onTourDestroyed marks only activeHintId when set (SC-ONBOARD-04)', () => {
    const store = useLobbyOnboardingStore();
    store.onTourDestroyed();
    expect(store.doneHints).toEqual([]);

    store.setActiveHintId('createBtn');
    store.onTourDestroyed();
    expect(store.doneHints).toEqual(['createBtn']);
    expect(store.isFullyComplete).toBe(false);
    expect(store.activeHintId).toBeNull();
  });

  it('abort clearActiveHintId before destroy does not mark current hint', () => {
    const store = useLobbyOnboardingStore();
    store.markHintDone('createBtn');
    store.setActiveHintId('rooms');

    store.clearActiveHintId();
    store.onTourDestroyed();

    expect(store.doneHints).toEqual(['createBtn']);
    expect(store.activeHintId).toBeNull();
    expect(store.isFullyComplete).toBe(false);
  });

  it('SC-ONBOARD-18: last remaining hint done → fully complete', () => {
    const store = useLobbyOnboardingStore();
    const last = LOBBY_ONBOARDING_HINT_IDS.at(-1)!;
    for (const id of LOBBY_ONBOARDING_HINT_IDS) {
      if (id !== last) {
        store.markHintDone(id);
      }
    }
    expect(store.isFullyComplete).toBe(false);

    store.setActiveHintId(last);
    store.onTourDestroyed();

    expect(store.doneHints).toEqual([...LOBBY_ONBOARDING_HINT_IDS]);
    expect(store.isFullyComplete).toBe(true);
  });
});
