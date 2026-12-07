import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { LOBBY_ONBOARDING_STORAGE_KEY, useLobbyOnboardingStore } from '@/stores/lobbyOnboarding';

describe('lobbyOnboarding store (SC-ONBOARD-05/09)', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('is incomplete by default when storage is empty', () => {
    const store = useLobbyOnboardingStore();
    expect(store.lobbyCompleted).toBe(false);
    expect(store.tourStarted).toBe(false);
    expect(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it('markCompleted writes { completed: true } to localStorage', () => {
    const store = useLobbyOnboardingStore();
    store.markCompleted();

    expect(store.lobbyCompleted).toBe(true);
    expect(JSON.parse(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)!)).toEqual({
      completed: true,
    });
  });

  it('reset clears completion and session tourStarted', () => {
    const store = useLobbyOnboardingStore();
    store.markCompleted();
    store.markTourStarted();

    store.reset();

    expect(store.lobbyCompleted).toBe(false);
    expect(store.tourStarted).toBe(false);
    expect(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it('SC-ONBOARD-09: revisit reads completed from device storage', () => {
    localStorage.setItem(LOBBY_ONBOARDING_STORAGE_KEY, JSON.stringify({ completed: true }));
    setActivePinia(createPinia());

    const store = useLobbyOnboardingStore();
    expect(store.lobbyCompleted).toBe(true);
  });
});
