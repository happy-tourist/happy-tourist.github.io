import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  GAME_ONBOARDING_BUNDLE_IDS,
  GAME_ONBOARDING_STORAGE_KEY,
  useGameOnboardingStore,
} from '@/stores/gameOnboarding';

describe('gameOnboarding store (SC-GAMEON-01)', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('SC-GAMEON-01: empty progress is incomplete and no bundles are done', () => {
    const store = useGameOnboardingStore();
    expect(store.doneBundles).toEqual([]);
    expect(store.isFullyComplete).toBe(false);
    expect(store.activeBundleId).toBeNull();
    expect(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)).toBeNull();
    for (const id of GAME_ONBOARDING_BUNDLE_IDS) {
      expect(store.isBundleDone(id)).toBe(false);
    }
  });

  it('markBundleDone persists only that bundle (Готово ≠ full catalog)', () => {
    const store = useGameOnboardingStore();
    store.markBundleDone('intro');

    expect(store.doneBundles).toEqual(['intro']);
    expect(store.isFullyComplete).toBe(false);
    expect(store.isBundleDone('intro')).toBe(true);
    expect(store.isBundleDone('moves')).toBe(false);
    expect(JSON.parse(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneBundles: ['intro'],
    });
  });

  it('markAllDone writes all catalog ids as doneBundles', () => {
    const store = useGameOnboardingStore();
    store.markAllDone();

    expect(store.doneBundles).toEqual([...GAME_ONBOARDING_BUNDLE_IDS]);
    expect(store.isFullyComplete).toBe(true);
    expect(JSON.parse(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneBundles: [...GAME_ONBOARDING_BUNDLE_IDS],
    });
  });

  it('clear removes progress and storage', () => {
    const store = useGameOnboardingStore();
    store.markBundleDone('intro');
    store.setActiveBundleId('moves');

    store.clear();

    expect(store.doneBundles).toEqual([]);
    expect(store.isFullyComplete).toBe(false);
    expect(store.activeBundleId).toBeNull();
    expect(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it('revisit reads doneBundles from device storage', () => {
    localStorage.setItem(
      GAME_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneBundles: ['intro', 'moves'] }),
    );
    setActivePinia(createPinia());

    const store = useGameOnboardingStore();
    expect(store.doneBundles).toEqual(['intro', 'moves']);
    expect(store.isFullyComplete).toBe(false);
  });

  it('full doneBundles survives revisit as complete', () => {
    localStorage.setItem(
      GAME_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneBundles: [...GAME_ONBOARDING_BUNDLE_IDS] }),
    );
    setActivePinia(createPinia());

    const store = useGameOnboardingStore();
    expect(store.isFullyComplete).toBe(true);
  });

  it('onTourDestroyed clears active without marking (mid-dismiss ≠ Готово)', () => {
    const store = useGameOnboardingStore();
    store.setActiveBundleId('intro');
    store.onTourDestroyed();

    expect(store.doneBundles).toEqual([]);
    expect(store.activeBundleId).toBeNull();
    expect(store.isFullyComplete).toBe(false);
  });

  it('ignores unknown bundle ids on mark and normalize', () => {
    localStorage.setItem(
      GAME_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneBundles: ['intro', 'not-a-bundle'] }),
    );
    setActivePinia(createPinia());

    const store = useGameOnboardingStore();
    expect(store.doneBundles).toEqual(['intro']);
    store.markBundleDone('nope');
    expect(store.doneBundles).toEqual(['intro']);
  });
});
