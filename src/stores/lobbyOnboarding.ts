import { acceptHMRUpdate, defineStore } from 'pinia';
import { computed, ref } from 'vue';

/** Device-local lobby onboarding progress (SC-ONBOARD-09) — no HTTP sync. */
export const LOBBY_ONBOARDING_STORAGE_KEY = 'ht-lobby-onboarding';

/** Ordered training catalog (design D1). */
export const LOBBY_ONBOARDING_HINT_IDS = [
  'createBtn',
  'rooms',
  'map',
  'pack',
  'seats',
  'opponent',
  'taskSets',
] as const;

export type LobbyOnboardingHintId = (typeof LOBBY_ONBOARDING_HINT_IDS)[number];

type StoredLobbyOnboarding = {
  doneHints?: string[];
  /** Legacy binary flag — migrate to all catalog ids when true. */
  completed?: boolean;
};

const HINT_ID_SET = new Set<string>(LOBBY_ONBOARDING_HINT_IDS);

function allCatalogHintIds(): LobbyOnboardingHintId[] {
  return [...LOBBY_ONBOARDING_HINT_IDS];
}

function normalizeDoneHints(ids: unknown): LobbyOnboardingHintId[] {
  if (!Array.isArray(ids)) {
    return [];
  }
  const seen = new Set<LobbyOnboardingHintId>();
  for (const id of ids) {
    if (typeof id === 'string' && HINT_ID_SET.has(id)) {
      seen.add(id as LobbyOnboardingHintId);
    }
  }
  return LOBBY_ONBOARDING_HINT_IDS.filter((id) => seen.has(id));
}

function isFullyDoneList(ids: readonly string[]): boolean {
  return LOBBY_ONBOARDING_HINT_IDS.every((id) => ids.includes(id));
}

/** Read done hint ids from localStorage (JSON `{ doneHints }` or legacy). */
export function readLobbyOnboardingDoneHints(): LobbyOnboardingHintId[] {
  try {
    const raw = localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY);
    if (raw == null) {
      return [];
    }
    if (raw === '1') {
      return allCatalogHintIds();
    }
    if (raw === '0') {
      return [];
    }
    const parsed = JSON.parse(raw) as StoredLobbyOnboarding;
    if (Array.isArray(parsed?.doneHints)) {
      return normalizeDoneHints(parsed.doneHints);
    }
    if (parsed?.completed === true) {
      return allCatalogHintIds();
    }
    return [];
  } catch {
    return [];
  }
}

export function writeLobbyOnboardingDoneHints(doneHints: readonly string[]): void {
  try {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({
        doneHints: normalizeDoneHints(doneHints),
      } satisfies StoredLobbyOnboarding),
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
 * Lobby first-visit onboarding progress (design D2 / D6).
 * Persist only `doneHints` on device; session `activeHintId` / `tourStarted`
 * are visit-local (abort clears active before destroy — SC-ONBOARD-04).
 */
export const useLobbyOnboardingStore = defineStore('lobbyOnboarding', () => {
  const doneHints = ref<LobbyOnboardingHintId[]>(readLobbyOnboardingDoneHints());
  /** Session — current shown catalog id for dismiss → markHintDone. */
  const activeHintId = ref<LobbyOnboardingHintId | null>(null);
  /** Session-only — do not persist; gate against re-starting the tour. */
  const tourStarted = ref(false);

  const isFullyComplete = computed(() => isFullyDoneList(doneHints.value));
  /** Compat alias — same as `isFullyComplete` (older LobbyPage/tests). */
  const lobbyCompleted = computed(() => isFullyComplete.value);

  function persistDoneHints() {
    writeLobbyOnboardingDoneHints(doneHints.value);
  }

  function markHintDone(hintId: string) {
    if (!HINT_ID_SET.has(hintId)) {
      return;
    }
    const id = hintId as LobbyOnboardingHintId;
    if (!doneHints.value.includes(id)) {
      doneHints.value = normalizeDoneHints([...doneHints.value, id]);
      persistDoneHints();
    }
    // Do NOT clear activeHintId here: mid-segment Driver Next marks the step done
    // then moveNext(); clearing would fire LobbyPage continueAfterHint and restart
    // a 1-step drive (Prev stuck disabled on pack/rooms). Segment end / destroy
    // must call clearActiveHintId() explicitly.
  }

  /** Already know — mark every catalog hint done (SC-ONBOARD-03). */
  function markCompleted() {
    doneHints.value = allCatalogHintIds();
    activeHintId.value = null;
    persistDoneHints();
  }

  function setActiveHintId(hintId: LobbyOnboardingHintId | null) {
    activeHintId.value = hintId;
  }

  /**
   * Abort leave Lobby / close create: clear session active before Driver
   * destroy so onTourDestroyed does not treat abort as advance (SC-ONBOARD-04).
   */
  function clearActiveHintId() {
    activeHintId.value = null;
  }

  /** Session gate — Explain called `driver.start` (do not re-start same visit). */
  function markTourStarted() {
    tourStarted.value = true;
  }

  /** Repeat training — clear all per-hint progress (SC-ONBOARD-06). */
  function reset() {
    doneHints.value = [];
    activeHintId.value = null;
    tourStarted.value = false;
    clearLobbyOnboardingStored();
  }

  /**
   * Driver `onDestroyed` after explicit dismiss/advance (SC-ONBOARD-04).
   * Marks only `activeHintId` when still set; abort paths clear it first.
   */
  function onTourDestroyed() {
    const id = activeHintId.value;
    if (id) {
      markHintDone(id);
      clearActiveHintId();
    }
  }

  return {
    doneHints,
    activeHintId,
    tourStarted,
    isFullyComplete,
    lobbyCompleted,
    markHintDone,
    markCompleted,
    setActiveHintId,
    clearActiveHintId,
    markTourStarted,
    reset,
    onTourDestroyed,
  };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useLobbyOnboardingStore, import.meta.hot));
}
