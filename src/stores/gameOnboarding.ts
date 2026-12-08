import { acceptHMRUpdate, defineStore } from 'pinia';
import { computed, ref } from 'vue';

/** Device-local game onboarding progress (SC-GAMEON-01) — no HTTP sync. */
export const GAME_ONBOARDING_STORAGE_KEY = 'ht-game-onboarding';

/** Ordered game training catalog (design D1 / game/onboarding). */
export const GAME_ONBOARDING_BUNDLE_IDS = [
  'intro',
  'moves',
  'task',
  'answer',
  'correct',
  'wrong',
  'jail',
  'rescue',
  'catapult',
  'finish',
] as const;

export type GameOnboardingBundleId = (typeof GAME_ONBOARDING_BUNDLE_IDS)[number];

type StoredGameOnboarding = {
  doneBundles?: string[];
};

const BUNDLE_ID_SET = new Set<string>(GAME_ONBOARDING_BUNDLE_IDS);

function allCatalogBundleIds(): GameOnboardingBundleId[] {
  return [...GAME_ONBOARDING_BUNDLE_IDS];
}

function normalizeDoneBundles(ids: unknown): GameOnboardingBundleId[] {
  if (!Array.isArray(ids)) {
    return [];
  }
  const seen = new Set<GameOnboardingBundleId>();
  for (const id of ids) {
    if (typeof id === 'string' && BUNDLE_ID_SET.has(id)) {
      seen.add(id as GameOnboardingBundleId);
    }
  }
  return GAME_ONBOARDING_BUNDLE_IDS.filter((id) => seen.has(id));
}

function isFullyDoneList(ids: readonly string[]): boolean {
  return GAME_ONBOARDING_BUNDLE_IDS.every((id) => ids.includes(id));
}

/** Read done bundle ids from localStorage (JSON `{ doneBundles }`). */
export function readGameOnboardingDoneBundles(): GameOnboardingBundleId[] {
  try {
    const raw = localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY);
    if (raw == null) {
      return [];
    }
    const parsed = JSON.parse(raw) as StoredGameOnboarding;
    if (Array.isArray(parsed?.doneBundles)) {
      return normalizeDoneBundles(parsed.doneBundles);
    }
    return [];
  } catch {
    return [];
  }
}

export function writeGameOnboardingDoneBundles(doneBundles: readonly string[]): void {
  try {
    localStorage.setItem(
      GAME_ONBOARDING_STORAGE_KEY,
      JSON.stringify({
        doneBundles: normalizeDoneBundles(doneBundles),
      } satisfies StoredGameOnboarding),
    );
  } catch {
    // ignore quota / private-mode failures
  }
}

export function clearGameOnboardingStored(): void {
  try {
    localStorage.removeItem(GAME_ONBOARDING_STORAGE_KEY);
  } catch {
    // ignore quota / private-mode failures
  }
}

/**
 * Game training catalog progress (design D1 / D7).
 * Persist only `doneBundles` on device; mid-bundle dismiss does not mark done
 * (mark only via `markBundleDone` / Готово — design D2).
 */
export const useGameOnboardingStore = defineStore('gameOnboarding', () => {
  const doneBundles = ref<GameOnboardingBundleId[]>(readGameOnboardingDoneBundles());
  /** Session — current shown bundle id (abort clears before destroy). */
  const activeBundleId = ref<GameOnboardingBundleId | null>(null);

  const isFullyComplete = computed(() => isFullyDoneList(doneBundles.value));

  function persistDoneBundles() {
    writeGameOnboardingDoneBundles(doneBundles.value);
  }

  function isBundleDone(bundleId: string): boolean {
    return (
      BUNDLE_ID_SET.has(bundleId) && doneBundles.value.includes(bundleId as GameOnboardingBundleId)
    );
  }

  /** Готово on last step — mark entire bundle done (SC-GAMEON-13). */
  function markBundleDone(bundleId: string) {
    if (!BUNDLE_ID_SET.has(bundleId)) {
      return;
    }
    const id = bundleId as GameOnboardingBundleId;
    if (!doneBundles.value.includes(id)) {
      doneBundles.value = normalizeDoneBundles([...doneBundles.value, id]);
      persistDoneBundles();
    }
  }

  /** Already know / Complete — mark every catalog bundle done. */
  function markAllDone() {
    doneBundles.value = allCatalogBundleIds();
    activeBundleId.value = null;
    persistDoneBundles();
  }

  function setActiveBundleId(bundleId: GameOnboardingBundleId | null) {
    activeBundleId.value = bundleId;
  }

  /**
   * Abort leave Game / mid-dismiss: clear session active before Driver
   * destroy so onTourDestroyed does not treat abort as Готово (design D2).
   */
  function clearActiveBundleId() {
    activeBundleId.value = null;
  }

  /** Repeat training — clear all bundle progress. */
  function clear() {
    doneBundles.value = [];
    activeBundleId.value = null;
    clearGameOnboardingStored();
  }

  /**
   * Driver `onDestroyed` after mid-bundle dismiss — MUST NOT mark done
   * (design D2; unlike lobby per-hint mark).
   */
  function onTourDestroyed() {
    clearActiveBundleId();
  }

  return {
    doneBundles,
    activeBundleId,
    isFullyComplete,
    isBundleDone,
    markBundleDone,
    markAllDone,
    setActiveBundleId,
    clearActiveBundleId,
    clear,
    onTourDestroyed,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useGameOnboardingStore, import.meta.hot));
}
