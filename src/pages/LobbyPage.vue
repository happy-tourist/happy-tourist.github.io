<template>
  <q-page class="q-pa-md">
    <!-- SC-BRAND-15: section nav / account / logout live in App header — no duplicate toolbar -->
    <div class="q-mb-md">
      <div class="text-h5">Лобби</div>
      <div class="row items-center q-gutter-sm flex-wrap">
        <div class="text-subtitle2 text-muted">Привет, {{ auth.displayName }}</div>
        <q-btn
          v-if="!gameOnboarding.isFullyComplete"
          flat
          dense
          no-caps
          color="primary"
          data-test-id="lobby-onboarding-complete"
          :label="$t('lobby.onboarding.complete')"
          @click="onCompleteTraining"
        />
        <q-btn
          v-else
          flat
          dense
          no-caps
          color="primary"
          data-test-id="lobby-onboarding-repeat"
          :label="$t('lobby.onboarding.repeat')"
          @click="onRepeatOnboarding"
        />
      </div>
    </div>

    <div class="row q-col-gutter-md q-mb-lg">
      <div class="col-12 col-sm-auto">
        <q-btn
          color="primary"
          icon="add"
          data-test-id="lobby-create-open"
          :label="$t('lobby.create')"
          :loading="creating"
          @click="openCreateModal"
        />
      </div>
    </div>

    <q-banner v-if="game.error" class="bg-negative text-white q-mb-md" dense rounded>
      {{ game.error }}
    </q-banner>
    <q-banner v-if="maps.error" class="bg-negative text-white q-mb-md" dense rounded>
      {{ mapsErrorLabel }}
      <template #action>
        <q-btn flat dense label="OK" @click="maps.error = null" />
      </template>
    </q-banner>
    <q-banner v-if="content.error" class="bg-negative text-white q-mb-md" dense rounded>
      {{ contentErrorLabel }}
      <template #action>
        <q-btn flat dense label="OK" @click="content.error = null" />
      </template>
    </q-banner>

    <!-- SC-ONBOARD-07: stable host for rooms hint (loading / empty / grid). -->
    <div data-test-id="lobby-available-games">
      <div class="text-subtitle1 q-mb-sm">Доступные игры</div>

      <div v-if="game.listing" class="text-muted">Загрузка списка комнат…</div>
      <div v-else-if="!game.rooms.length" class="text-muted">Пока нет открытых комнат</div>
      <div
        v-else
        class="pack-card-grid"
        data-test-id="lobby-rooms-grid"
        data-testid="lobby-rooms-grid"
      >
        <LobbyRoomCardTile
          v-for="room in game.rooms"
          :key="room.roomId"
          :grid="room.metadata?.mapGrid ? String(room.metadata.mapGrid) : ''"
          :seats="room.metadata?.seats ?? 0"
          :max-seats="room.metadata?.maxSeats ?? '—'"
          :tourists-per-player="room.metadata?.touristsPerPlayer ?? null"
          :pack-title="room.metadata?.packTitle || ''"
          :task-set-labels="room.metadata?.taskSetLabels ?? []"
          :preview-aria="$t('maps.previewAria')"
          :clickable="!joining"
          :disabled="joining"
          :test-id="`lobby-room-${room.roomId}`"
          @open="onJoin(room.roomId)"
        >
          <template v-if="roomCardStatusLabel(room)" #status>
            <q-badge
              dense
              class="lobby-room-status-badge"
              :class="roomCardStatusToneClass(room)"
              :data-test-id="`lobby-room-status-${room.roomId}`"
            >
              {{ roomCardStatusLabel(room) }}
            </q-badge>
          </template>
          <template #actions>
            <q-btn
              outline
              dense
              no-caps
              class="full-width"
              :label="$t('lobby.join')"
              :loading="joining"
              :disable="joining"
              data-test-id="lobby-room-join-btn"
              data-testid="lobby-room-join-btn"
              @click.stop="onJoin(room.roomId)"
            />
          </template>
        </LobbyRoomCardTile>
      </div>
    </div>

    <q-dialog v-model="welcomeOpen" persistent data-test-id="lobby-onboarding-welcome">
      <q-card style="min-width: 280px; max-width: 420px; width: 92vw">
        <q-card-section>
          <div class="text-h6">{{ $t('lobby.onboarding.welcomeTitle') }}</div>
          <div class="q-mt-sm">{{ $t('lobby.onboarding.welcomeBody') }}</div>
        </q-card-section>
        <q-card-actions align="right" class="q-gutter-sm">
          <q-btn
            flat
            no-caps
            data-test-id="lobby-onboarding-already-know"
            :label="$t('lobby.onboarding.alreadyKnow')"
            @click="onAlreadyKnow"
          />
          <q-btn
            color="primary"
            no-caps
            data-test-id="lobby-onboarding-explain"
            :label="$t('lobby.onboarding.explain')"
            @click="onExplainRules"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- People create/join gate while game training incomplete (SC-LOBBY-60…63 / D4). -->
    <q-dialog v-model="peopleOnlyOpen" persistent data-test-id="lobby-training-people-only">
      <q-card style="min-width: 280px; max-width: 420px; width: 92vw">
        <q-card-section>
          <div>{{ $t('lobby.onboarding.trainingPeopleOnlyBody') }}</div>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn
            color="primary"
            no-caps
            data-test-id="lobby-training-people-only-ok"
            :label="$t('lobby.onboarding.trainingPeopleOnlyOk')"
            @click="peopleOnlyOpen = false"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="createModalOpen" persistent>
      <q-card style="min-width: 320px; max-width: 480px; width: 92vw">
        <q-card-section>
          <div class="text-h6">{{ $t('lobby.createTitle') }}</div>
        </q-card-section>

        <q-card-section v-if="maps.error || content.error" class="q-pt-none">
          <q-banner
            v-if="maps.error"
            dense
            rounded
            class="bg-negative text-white q-mb-sm"
            data-test-id="lobby-create-maps-error"
          >
            {{ mapsErrorLabel }}
          </q-banner>
          <q-banner
            v-if="content.error"
            dense
            rounded
            class="bg-negative text-white"
            data-test-id="lobby-create-content-error"
          >
            {{ contentErrorLabel }}
          </q-banner>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <!-- Full-width highlight anchor (SC-ONBOARD highlight size; data-test-id on wrapper). -->
          <div
            class="lobby-onboarding-highlight"
            data-test-id="lobby-create-map"
            :data-disable="creating || createHintsLocked ? '1' : '0'"
          >
            <q-select
              v-model="createMapId"
              :options="mapOptions"
              emit-value
              map-options
              outlined
              dense
              class="full-width"
              :loading="pickersLoading"
              :label="$t('lobby.map')"
              :disable="creating || createHintsLocked"
              @update:model-value="onMapSelected"
            >
              <template #option="scope">
                <q-item v-bind="scope.itemProps" :data-test-id="`lobby-map-opt-${scope.opt.value}`">
                  <q-item-section avatar>
                    <MapGridPreview :grid="scope.opt.grid" :size="40" />
                  </q-item-section>
                  <q-item-section>
                    <q-item-label>{{ scope.opt.label }}</q-item-label>
                    <q-item-label caption>
                      {{
                        $t('lobby.mapCapacity', {
                          players: scope.opt.players,
                          tourists: scope.opt.touristsPerPlayer,
                        })
                      }}
                    </q-item-label>
                  </q-item-section>
                </q-item>
              </template>
              <template #selected-item="scope">
                <div
                  v-if="scope.opt"
                  class="row items-center no-wrap q-gutter-x-sm"
                  data-test-id="lobby-create-map-selected"
                >
                  <MapGridPreview
                    :grid="scope.opt.grid"
                    :size="32"
                    data-test-id="lobby-create-map-selected-preview"
                  />
                  <span data-test-id="lobby-create-map-selected-label">{{ scope.opt.label }}</span>
                </div>
              </template>
              <template #no-option>
                <q-item>
                  <q-item-section class="text-muted">{{ $t('lobby.emptyMaps') }}</q-item-section>
                </q-item>
              </template>
            </q-select>
          </div>
        </q-card-section>

        <q-card-section v-if="selectedMap" class="q-pt-none">
          <div
            class="lobby-onboarding-highlight"
            data-test-id="lobby-create-max-seats"
            :data-disable="creating || createHintsLocked ? '1' : '0'"
          >
            <div class="text-subtitle2 q-mb-sm">{{ $t('lobby.maxSeats') }}</div>
            <q-option-group
              v-model="createMaxSeats"
              type="radio"
              color="primary"
              :options="maxSeatsOptions"
              inline
              :disable="creating || createHintsLocked"
            />
          </div>
        </q-card-section>

        <q-card-section v-if="selectedMap" class="q-pt-none">
          <div
            class="lobby-onboarding-highlight"
            data-test-id="lobby-create-opponent-mode"
            :data-disable="creating || createHintsLocked ? '1' : '0'"
          >
            <div class="text-subtitle2 q-mb-sm">{{ $t('lobby.opponentMode') }}</div>
            <!--
              QOptionGroup does not map options[].icon — render Material icons via
              #label (SC-LOBBY-50 / D2: person / smart_toy).
            -->
            <q-option-group
              v-model="createOpponentMode"
              type="radio"
              color="primary"
              :options="opponentModeOptions"
              inline
              :disable="creating || createHintsLocked"
            >
              <template #label="opt">
                <span class="row items-center no-wrap q-gutter-xs">
                  <q-icon :name="opt.icon" size="sm" :data-icon="opt.icon" />
                  <span>{{ opt.label }}</span>
                </span>
              </template>
            </q-option-group>
          </div>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <div
            class="lobby-onboarding-highlight"
            data-test-id="lobby-create-pack"
            :data-disable="creating || createHintsLocked ? '1' : '0'"
          >
            <q-select
              v-model="createPackId"
              :options="packOptions"
              emit-value
              map-options
              outlined
              dense
              class="full-width"
              :loading="pickersLoading || packDetailLoading"
              :label="$t('lobby.pack')"
              :disable="creating || createHintsLocked"
              @update:model-value="onPackSelected"
            >
              <template #option="scope">
                <q-item v-bind="scope.itemProps">
                  <q-item-section>
                    <q-item-label>{{ scope.opt.title }}</q-item-label>
                    <q-item-label v-if="scope.opt.description" caption>
                      {{ scope.opt.description }}
                    </q-item-label>
                  </q-item-section>
                </q-item>
              </template>
              <template #selected-item="scope">
                <span>{{ scope.opt?.title ?? scope.opt?.label ?? '' }}</span>
              </template>
              <template #no-option>
                <q-item>
                  <q-item-section class="text-muted">{{ $t('lobby.emptyPacks') }}</q-item-section>
                </q-item>
              </template>
            </q-select>
          </div>
        </q-card-section>

        <q-card-section v-if="createPackId" class="q-pt-none">
          <div
            class="lobby-onboarding-highlight"
            data-test-id="lobby-create-task-sets"
            :data-disable="creating || createHintsLocked ? '1' : '0'"
          >
            <div class="row items-center q-mb-sm">
              <div class="text-subtitle2 col">{{ $t('lobby.taskSets') }}</div>
              <q-btn
                v-if="publishedTaskSets.length"
                flat
                dense
                color="primary"
                data-test-id="lobby-create-select-all-sets"
                :label="$t('lobby.selectAllTaskSets')"
                :disable="creating || createHintsLocked"
                @click="selectAllTaskSets"
              />
            </div>
            <div v-if="packDetailLoading" class="text-muted text-caption">…</div>
            <div v-else-if="!publishedTaskSets.length" class="text-muted text-caption">
              {{ $t('lobby.emptyTaskSets') }}
            </div>
            <q-option-group
              v-else
              v-model="createTaskSetIds"
              type="checkbox"
              color="primary"
              :options="taskSetOptions"
              :disable="creating || createHintsLocked"
            />
          </div>
        </q-card-section>

        <q-card-actions align="right">
          <q-btn
            flat
            data-test-id="lobby-create-cancel"
            :label="$t('lobby.createCancel')"
            :disable="creating"
            @click="closeCreateModal"
          />
          <q-btn
            color="primary"
            data-test-id="lobby-create-confirm"
            :label="$t('lobby.createConfirm')"
            :loading="creating"
            :disable="!canConfirmCreate"
            @click="onConfirmCreate"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!--
      Multi-step Driver segments (D3): one drive() for remaining ids in the segment
      so Назад works; hosts remount via driveSegmentKey; highlight via target().
    -->
    <span
      v-for="(hintId, index) in driveSegmentIds"
      :key="`${driveSegmentKey}-${hintId}`"
      v-driver-step="activeDriverSteps[index]"
      class="lobby-onboarding-step-host"
      aria-hidden="true"
      data-test-id="lobby-onboarding-step-host"
      :data-hint-id="hintId"
    />
  </q-page>
</template>

<script setup lang="ts">
import { useDriver } from '@gfmois/vue3-driver';
import type { Driver, DriveStep, HookOpts } from 'driver.js';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import type { RoomAvailable } from '@colyseus/sdk';

import { setActiveDriverScope } from '@/lib/activeDriverScope';
import LobbyRoomCardTile from '@/components/LobbyRoomCardTile.vue';
import MapGridPreview from '@/components/MapGridPreview.vue';
import { useAuthStore } from '@/stores/auth';
import { useContentStore, contentErrorI18nKey, type TaskSet } from '@/stores/content';
import { useGameStore, type GameRoomMeta, type OpponentMode } from '@/stores/game';
import { useGameOnboardingStore } from '@/stores/gameOnboarding';
import {
  LOBBY_ONBOARDING_HINT_IDS,
  useLobbyOnboardingStore,
  type LobbyOnboardingHintId,
} from '@/stores/lobbyOnboarding';
import { mapsErrorI18nKey, useMapsStore } from '@/stores/maps';

const SURFACE_HINT_IDS: LobbyOnboardingHintId[] = ['createBtn', 'rooms'];
const CREATE_INTRO_HINT_IDS: LobbyOnboardingHintId[] = ['map', 'pack'];
const SELECTION_MAP_HINT_IDS: LobbyOnboardingHintId[] = ['seats', 'opponent'];
const SELECTION_PACK_HINT_IDS: LobbyOnboardingHintId[] = ['taskSets'];
const CREATE_MODAL_HINT_IDS: LobbyOnboardingHintId[] = [
  'map',
  'pack',
  'seats',
  'opponent',
  'taskSets',
];

const HINT_COPY_KEY: Record<LobbyOnboardingHintId, string> = {
  createBtn: 'lobby.onboarding.createHint',
  rooms: 'lobby.onboarding.roomsHint',
  map: 'lobby.onboarding.mapHint',
  pack: 'lobby.onboarding.packHint',
  seats: 'lobby.onboarding.seatsHint',
  opponent: 'lobby.onboarding.opponentHint',
  taskSets: 'lobby.onboarding.taskSetsHint',
};

const HINT_TARGET: Record<LobbyOnboardingHintId, string> = {
  createBtn: '[data-test-id=lobby-create-open]',
  rooms: '[data-test-id=lobby-available-games]',
  map: '[data-test-id=lobby-create-map]',
  pack: '[data-test-id=lobby-create-pack]',
  seats: '[data-test-id=lobby-create-max-seats]',
  opponent: '[data-test-id=lobby-create-opponent-mode]',
  taskSets: '[data-test-id=lobby-create-task-sets]',
};

/** Canon delay after map/pack selection before seats/taskSets hints (D3). */
const SELECTION_HINT_DELAY_MS = 500;

const auth = useAuthStore();
const game = useGameStore();
const content = useContentStore();
const maps = useMapsStore();
const onboarding = useLobbyOnboardingStore();
const gameOnboarding = useGameOnboardingStore();
const driver = useDriver();
const router = useRouter();
const { t } = useI18n();

/** Persistent welcome fork — only Explain / Already know (SC-ONBOARD-01). */
const welcomeOpen = ref(false);
/** People create/join blocked while game training incomplete (SC-LOBBY-60…61). */
const peopleOnlyOpen = ref(false);

/** Remaining catalog ids registered in the current multi-step drive(). */
const driveSegmentIds = ref<LobbyOnboardingHintId[]>([]);
/** Bump to remount v-driver-step hosts when a new segment starts. */
const driveSegmentKey = ref(0);
/** Prefer :disable on create controls while a create-hint popover is active (D4). */
const createHintsLocked = ref(false);
/** Skip auto-continue when abort cleared activeHintId (leave / close create). */
const abortingTour = ref(false);
/**
 * Separate epochs per selection branch so map↔pack picks within 500ms do not
 * cancel each other (SC-ONBOARD-14). Abort / re-select still bumps the branch.
 */
let mapSelectionEpoch = 0;
let packSelectionEpoch = 0;
/** Monotonic timestamps so pack-before-map keeps taskSets ahead of seats (SC-ONBOARD-14). */
let mapSelectedAt = 0;
let packSelectedAt = 0;
/** Prevent overlapping startSegment from parallel selection watchers. */
let hintStartLocked = false;

const mapsErrorLabel = computed(() => {
  const key = mapsErrorI18nKey(maps.error);
  return key ? t(key) : (maps.error ?? '');
});

const contentErrorLabel = computed(() => {
  const key = contentErrorI18nKey(content.error);
  return key ? t(key) : (content.error ?? '');
});

const creating = ref(false);
const joining = ref(false);
const createModalOpen = ref(false);
const pickersLoading = ref(false);
const packDetailLoading = ref(false);

const createMapId = ref<string | null>(null);
const createPackId = ref<string | null>(null);
const createTaskSetIds = ref<string[]>([]);
/** Chosen seats 1…map.players; default min(2, map.players) after map select (SC-LOBBY-28). */
const createMaxSeats = ref(2);
/** People vs AI; default people on open/reset (SC-LOBBY-50); no client coerce at maxSeats=1. */
const createOpponentMode = ref<OpponentMode>('people');

function isHintDone(hintId: LobbyOnboardingHintId): boolean {
  return onboarding.doneHints.includes(hintId);
}

function remainingOf(ids: readonly LobbyOnboardingHintId[]): LobbyOnboardingHintId[] {
  return ids.filter((id) => !isHintDone(id));
}

/** Готово only when this hint is the sole remaining not-done catalog id (SC-ONBOARD-11/18). */
function isLastRemainingHint(hintId: LobbyOnboardingHintId): boolean {
  const notDone = LOBBY_ONBOARDING_HINT_IDS.filter((id) => !isHintDone(id));
  return notDone.length === 1 && notDone[0] === hintId;
}

function endSegmentAndDestroy(hintId: LobbyOnboardingHintId, driverInstance: Driver) {
  onboarding.markHintDone(hintId);
  onboarding.clearActiveHintId();
  driveSegmentIds.value = [];
  try {
    driverInstance.destroy();
  } catch {
    // mock / plugin edge
  }
}

function buildDriverStep(
  hintId: LobbyOnboardingHintId,
  index: number,
  segment: readonly LobbyOnboardingHintId[],
) {
  const isLastInSegment = index === segment.length - 1;
  const primaryAdvance = isLastRemainingHint(hintId)
    ? t('lobby.onboarding.done')
    : t('lobby.onboarding.next');
  return {
    scope: 'lobby' as const,
    index,
    // Resolve full-width create wrappers (avoid 0×0 remount host as highlight).
    target: () => document.querySelector(HINT_TARGET[hintId]),
    disableActiveInteraction: true as const,
    onHighlighted: () => {
      onboarding.setActiveHintId(hintId);
    },
    popover: {
      description: t(HINT_COPY_KEY[hintId]),
      // Segment-terminal Done label overridden when catalog still open (D3 / SC-ONBOARD-11/18).
      doneBtnText: primaryAdvance,
      nextBtnText: t('lobby.onboarding.next'),
      prevBtnText: t('lobby.onboarding.prev'),
      disableButtons: index === 0 ? (['previous'] as const) : undefined,
      onNextClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        if (!isLastInSegment) {
          onboarding.markHintDone(hintId);
          opts.driver.moveNext();
          return;
        }
        endSegmentAndDestroy(hintId, opts.driver);
      },
      onPrevClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        opts.driver.movePrevious();
      },
      onCloseClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        endSegmentAndDestroy(hintId, opts.driver);
      },
      onDoneClick: (_el: Element | undefined, _step: DriveStep, opts: HookOpts) => {
        endSegmentAndDestroy(hintId, opts.driver);
      },
    },
  };
}

const activeDriverSteps = computed(() =>
  driveSegmentIds.value.map((hintId, index) =>
    buildDriverStep(hintId, index, driveSegmentIds.value),
  ),
);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForDom(predicate: () => boolean, timeoutMs = 4000): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) {
      return true;
    }
    await delay(40);
  }
  return predicate();
}

/** Start one Driver drive for all remaining ids in a segment (Prev within segment). */
async function startSegment(ids: readonly LobbyOnboardingHintId[]) {
  // Claim synchronously: parallel map/pack schedules must not overwrite each other.
  if (onboarding.isFullyComplete || hintStartLocked || driveSegmentIds.value.length > 0) {
    return;
  }
  const remaining = remainingOf(ids);
  if (remaining.length === 0) {
    return;
  }
  hintStartLocked = true;
  abortingTour.value = false;
  onboarding.markTourStarted();
  const first = remaining[0]!;
  onboarding.setActiveHintId(first);
  driveSegmentIds.value = remaining;
  driveSegmentKey.value += 1;
  if (remaining.some((id) => CREATE_MODAL_HINT_IDS.includes(id))) {
    createHintsLocked.value = true;
  }
  // Release before paint awaits so continueAfterHint can start the next segment.
  hintStartLocked = false;

  await nextTick();
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
  // Abort / superseded while waiting for paint.
  if (driveSegmentIds.value[0] !== first || onboarding.activeHintId !== first) {
    return;
  }
  // Session scope for dual onDestroyed routing (design D2).
  setActiveDriverScope('lobby');
  driver.refresh('lobby');
  driver.start('lobby');
}

function abortActiveTour() {
  mapSelectionEpoch += 1;
  packSelectionEpoch += 1;
  const hadActive = onboarding.activeHintId != null;
  // Only suppress continueAfterHint when clear will actually change activeHintId.
  abortingTour.value = hadActive;
  onboarding.clearActiveHintId();
  driveSegmentIds.value = [];
  createHintsLocked.value = false;
  try {
    driver.clear('lobby');
  } catch {
    // mock / plugin edge
  }
  setActiveDriverScope(null);
  if (!hadActive) {
    abortingTour.value = false;
  }
}

function mapBranchPending(): boolean {
  return Boolean(createMapId.value) && !(isHintDone('seats') && isHintDone('opponent'));
}

function packBranchPending(): boolean {
  return Boolean(createPackId.value) && !isHintDone('taskSets');
}

/** After a create-hint segment unlocks, resume the other branch if already selected. */
function maybeResumeSelectionHints() {
  if (!createModalOpen.value || createHintsLocked.value || driveSegmentIds.value.length > 0) {
    return;
  }
  const mapPending = mapBranchPending();
  const packPending = packBranchPending();
  if (mapPending && packPending) {
    // First selection wins display order (SC-ONBOARD-14).
    if (packSelectedAt > 0 && (mapSelectedAt === 0 || packSelectedAt <= mapSelectedAt)) {
      void scheduleTaskSetsHint();
    } else {
      void scheduleSeatsOpponentHint();
    }
    return;
  }
  if (mapPending) {
    void scheduleSeatsOpponentHint();
    return;
  }
  if (packPending) {
    void scheduleTaskSetsHint();
  }
}

async function scheduleSeatsOpponentHint() {
  if (
    !createMapId.value ||
    !createModalOpen.value ||
    createHintsLocked.value ||
    driveSegmentIds.value.length > 0
  ) {
    return;
  }
  if (isHintDone('seats') && isHintDone('opponent')) {
    return;
  }
  const epoch = ++mapSelectionEpoch;
  await delay(SELECTION_HINT_DELAY_MS);
  if (epoch !== mapSelectionEpoch || !createModalOpen.value || createHintsLocked.value) {
    return;
  }
  // Seats/opponent mount under v-if="selectedMap" — wait for that, not document.querySelector
  // (VTU often mounts off-document; production still gets the controls once selectedMap is set).
  const ready = await waitForDom(() => Boolean(selectedMap.value));
  if (!ready || epoch !== mapSelectionEpoch || driveSegmentIds.value.length > 0) {
    return;
  }
  // Pack selected earlier (or same tick) → let taskSets claim first; resume seats after.
  if (
    packBranchPending() &&
    packSelectedAt > 0 &&
    (mapSelectedAt === 0 || packSelectedAt <= mapSelectedAt)
  ) {
    return;
  }
  await nextTick();
  await startSegment(SELECTION_MAP_HINT_IDS);
}

async function scheduleTaskSetsHint() {
  if (
    !createPackId.value ||
    !createModalOpen.value ||
    createHintsLocked.value ||
    driveSegmentIds.value.length > 0
  ) {
    return;
  }
  if (isHintDone('taskSets')) {
    return;
  }
  const epoch = ++packSelectionEpoch;
  await delay(SELECTION_HINT_DELAY_MS);
  if (epoch !== packSelectionEpoch || !createModalOpen.value || createHintsLocked.value) {
    return;
  }
  // Task-sets control mounts when pack detail loaded + published sets exist (not loading caption).
  const ready = await waitForDom(
    () => !packDetailLoading.value && publishedTaskSets.value.length > 0,
  );
  if (
    !ready ||
    epoch !== packSelectionEpoch ||
    driveSegmentIds.value.length > 0 ||
    isHintDone('taskSets')
  ) {
    return;
  }
  // Map selected earlier → let seats/opponent claim first; resume taskSets after.
  if (
    mapBranchPending() &&
    mapSelectedAt > 0 &&
    (packSelectedAt === 0 || mapSelectedAt < packSelectedAt)
  ) {
    return;
  }
  await nextTick();
  await startSegment(SELECTION_PACK_HINT_IDS);
}

/**
 * Segment-end only: after Close / last Next / Done cleared activeHintId.
 * Remaining ids in the same catalog group start a new drive (early Close);
 * mid-segment Next uses moveNext and never reaches here.
 */
async function continueAfterHint(completed: LobbyOnboardingHintId) {
  // Drop prior hosts so a follow-up startSegment is not blocked (onTourDestroyed /
  // endSegmentAndDestroy may leave or already clear this).
  driveSegmentIds.value = [];
  try {
    driver.clear('lobby');
  } catch {
    // mock / plugin edge
  }

  if (onboarding.isFullyComplete) {
    createHintsLocked.value = false;
    return;
  }

  if (completed === 'createBtn' || completed === 'rooms') {
    const rem = remainingOf(SURFACE_HINT_IDS);
    if (rem.length) {
      await startSegment(rem);
      return;
    }
    // Waiting-for-create — do not full-complete (D3).
    return;
  }

  if (completed === 'map' || completed === 'pack') {
    const rem = remainingOf(CREATE_INTRO_HINT_IDS);
    if (rem.length) {
      await startSegment(rem);
      return;
    }
    // Both intros done — unlock for selection (SC-ONBOARD-13/14).
    createHintsLocked.value = false;
    maybeResumeSelectionHints();
    return;
  }

  if (completed === 'seats' || completed === 'opponent') {
    const rem = remainingOf(SELECTION_MAP_HINT_IDS);
    if (rem.length) {
      await startSegment(rem);
      return;
    }
    createHintsLocked.value = false;
    maybeResumeSelectionHints();
    return;
  }

  if (completed === 'taskSets') {
    createHintsLocked.value = false;
    maybeResumeSelectionHints();
  }
}

async function resumeSurfaceIfNeeded() {
  if (onboarding.isFullyComplete) {
    return;
  }
  const rem = remainingOf(SURFACE_HINT_IDS);
  if (rem.length) {
    await startSegment(rem);
  }
}

async function startCreateSequenceIfNeeded() {
  if (onboarding.isFullyComplete || !createModalOpen.value) {
    return;
  }
  const rem = remainingOf(CREATE_INTRO_HINT_IDS);
  if (rem.length) {
    await startSegment(rem);
    return;
  }
  // Intros already done — unlock; resume selection-triggered hints if already picked.
  createHintsLocked.value = false;
  driveSegmentIds.value = [];
  maybeResumeSelectionHints();
}

const inCatalogMaps = computed(() =>
  (maps.list ?? []).filter((m) => m.hasLive && m.inCatalog === true),
);

const selectedMap = computed(
  () => inCatalogMaps.value.find((m) => m.id === createMapId.value) ?? null,
);

const maxSeatsOptions = computed(() => {
  const players = selectedMap.value?.players ?? 0;
  const ceiling = Math.max(1, Math.min(4, Math.floor(players)));
  return Array.from({ length: ceiling }, (_, i) => {
    const n = i + 1;
    return { label: String(n), value: n };
  });
});

/** Material icons already in bundle: person / smart_toy (SC-LOBBY-50 / D2). */
const opponentModeOptions = computed(() => [
  { label: t('lobby.opponentPeople'), value: 'people' as const, icon: 'person' },
  { label: t('lobby.opponentAi'), value: 'ai' as const, icon: 'smart_toy' },
]);

const mapOptions = computed(() =>
  inCatalogMaps.value.map((m) => ({
    label: m.authorDisplayName || t('content.authorUser'),
    value: m.id,
    grid: m.grid,
    players: m.players,
    touristsPerPlayer: m.touristsPerPlayer,
  })),
);

const packOptions = computed(() =>
  (content.catalog ?? [])
    .filter((p) => p.inCatalog !== false && p.hasLive)
    .map((p) => ({
      label: p.title || t('content.untitled'),
      value: p.id,
      title: p.title || t('content.untitled'),
      description: p.description ?? '',
    })),
);

const selectedPackTitle = computed(() => {
  const opt = packOptions.value.find((p) => p.value === createPackId.value);
  return opt?.title ?? '';
});

function isPublishedTaskSet(ts: TaskSet): boolean {
  return ts.inCatalog !== false && ts.neverLive !== true;
}

const publishedTaskSets = computed(() => {
  const sets = content.liveContent?.taskSets ?? [];
  if (!createPackId.value || content.pack?.id !== createPackId.value) {
    return [] as TaskSet[];
  }
  return sets.filter(isPublishedTaskSet);
});

const taskSetOptions = computed(() => {
  // Ordinal n matches live/editor pack index (all sets), not filtered published-only index.
  const allSets = content.liveContent?.taskSets ?? [];
  return publishedTaskSets.value.map((ts) => {
    const packIndex = allSets.findIndex((s) => s.id === ts.id);
    const setOrdinal = packIndex >= 0 ? packIndex + 1 : 1;
    const setLabel = t('content.taskSetLabel', { n: setOrdinal });
    return {
      label: t('lobby.taskSetOption', {
        pack: selectedPackTitle.value,
        set: setLabel,
      }),
      value: ts.id,
      /** Exposed for tests / aria — pack theme + ordinal set (SC-LOBBY-24; no author). */
      packTitle: selectedPackTitle.value,
      setLabel,
      setOrdinal,
    };
  });
});

const canConfirmCreate = computed(
  () =>
    Boolean(createMapId.value) &&
    Boolean(createPackId.value) &&
    createTaskSetIds.value.length > 0 &&
    createMaxSeats.value >= 1 &&
    createMaxSeats.value <= (selectedMap.value?.players ?? 0),
);

// Explicit dismiss / segment end → store marks activeHintId; then continue chain (D3).
watch(
  () => onboarding.activeHintId,
  (id, prev) => {
    if (abortingTour.value) {
      abortingTour.value = false;
      return;
    }
    if (prev && id === null) {
      void continueAfterHint(prev);
    }
  },
);

// SC-ONBOARD-15: map select → 500ms + seats mounted → seats → opponent.
watch(createMapId, (mapId) => {
  if (!mapId) {
    mapSelectionEpoch += 1;
    mapSelectedAt = 0;
    return;
  }
  mapSelectedAt = Date.now();
  void scheduleSeatsOpponentHint();
});

// SC-ONBOARD-16: pack select → 500ms + !packDetailLoading + taskSets mounted.
watch(createPackId, (packId) => {
  if (!packId) {
    packSelectionEpoch += 1;
    packSelectedAt = 0;
    return;
  }
  packSelectedAt = Date.now();
  void scheduleTaskSetsHint();
});

onMounted(() => {
  void game.subscribeLobby();
  if (onboarding.isFullyComplete) {
    return;
  }
  // Welcome only when doneHints empty; partial → auto-resume (SC-ONBOARD-01/21).
  if (onboarding.doneHints.length === 0) {
    welcomeOpen.value = true;
    return;
  }
  void resumeSurfaceIfNeeded();
});

onUnmounted(() => {
  void game.unsubscribeLobby();
  // Abort leave Lobby: clear activeHintId BEFORE destroy (SC-ONBOARD-04) — do not mark.
  abortActiveTour();
});

function onExplainRules() {
  welcomeOpen.value = false;
  if (onboarding.tourStarted && driveSegmentIds.value.length > 0) {
    return;
  }
  void resumeSurfaceIfNeeded();
}

function onAlreadyKnow() {
  welcomeOpen.value = false;
  abortActiveTour();
  onboarding.markCompleted();
  gameOnboarding.markAllDone();
}

/** Complete training — finish lobby + game catalogs without tours (SC-ONBOARD-23). */
function onCompleteTraining() {
  abortActiveTour();
  onboarding.markCompleted();
  gameOnboarding.markAllDone();
  welcomeOpen.value = false;
}

function onRepeatOnboarding() {
  abortActiveTour();
  onboarding.reset();
  gameOnboarding.clear();
  welcomeOpen.value = true;
}

/** Effective people multi create while game training incomplete (SC-LOBBY-60). */
function isPeopleCreateBlocked(): boolean {
  return (
    !gameOnboarding.isFullyComplete &&
    createOpponentMode.value === 'people' &&
    createMaxSeats.value >= 2
  );
}

function resetCreateForm() {
  createMapId.value = null;
  createPackId.value = null;
  createTaskSetIds.value = [];
  createMaxSeats.value = 2;
  createOpponentMode.value = 'people';
  mapSelectedAt = 0;
  packSelectedAt = 0;
}

async function openCreateModal() {
  resetCreateForm();
  maps.error = null;
  content.error = null;
  createModalOpen.value = true;
  pickersLoading.value = true;
  try {
    // Store actions set maps.error / content.error; await both even if one fails.
    await Promise.allSettled([maps.listMaps(), content.listCatalog()]);
  } finally {
    pickersLoading.value = false;
  }
  await nextTick();
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
  // Create tour starts on modal open after paint / pickers ready (D3 / D7).
  void startCreateSequenceIfNeeded();
}

function closeCreateModal() {
  if (creating.value) {
    return;
  }
  // Abort close create (even mid-hint): clear active before tear-down; same remaining
  // hint resumes (SC-ONBOARD-04 / D3). Form fields stay :disable via createHintsLocked;
  // cancel stays actionable so the player can leave the dialog.
  abortActiveTour();
  createModalOpen.value = false;
}

function onMapSelected(mapId: string | null) {
  const map = inCatalogMaps.value.find((m) => m.id === mapId);
  if (!map) {
    createMaxSeats.value = 2;
    return;
  }
  const ceiling = Math.max(1, Math.min(4, Math.floor(map.players)));
  createMaxSeats.value = Math.min(2, ceiling);
}

async function onPackSelected(packId: string | null) {
  createTaskSetIds.value = [];
  if (!packId) {
    return;
  }
  packDetailLoading.value = true;
  try {
    await content.loadLivePack(packId);
    // SC-LOBBY-30: exactly one published set → pre-check it.
    const sets = (content.liveContent?.taskSets ?? []).filter(isPublishedTaskSet);
    if (sets.length === 1 && sets[0]) {
      createTaskSetIds.value = [sets[0].id];
    }
  } catch {
    // error in store
  } finally {
    packDetailLoading.value = false;
  }
}

function selectAllTaskSets() {
  createTaskSetIds.value = publishedTaskSets.value.map((ts) => ts.id);
}

function roomCardStatusLabel(room: RoomAvailable<GameRoomMeta>): string | null {
  const status = room.metadata?.status;
  if (status === 'waiting') {
    return t('lobby.roomCardStatusWaiting');
  }
  if (status === 'playing') {
    return t('lobby.roomCardStatusPlaying');
  }
  return null;
}

function roomCardStatusToneClass(room: RoomAvailable<GameRoomMeta>): string {
  // Waiting = soft muted pill; playing = soft pending/amber (SC-LOBBY-34).
  return room.metadata?.status === 'playing'
    ? 'lobby-room-status-badge--pending'
    : 'lobby-room-status-badge--muted';
}

async function onConfirmCreate() {
  // SC-LOBBY-21 / SC-LOBBY-27: require map + ≥1 published task set before create.
  if (!canConfirmCreate.value || !createMapId.value || !createPackId.value) {
    return;
  }
  // SC-LOBBY-60: people multi blocked while game training incomplete (solo/AI OK).
  if (isPeopleCreateBlocked()) {
    peopleOnlyOpen.value = true;
    return;
  }
  creating.value = true;
  try {
    const room = await game.createGame({
      mapId: createMapId.value,
      packId: createPackId.value,
      taskSetIds: [...createTaskSetIds.value],
      maxSeats: createMaxSeats.value,
      opponentMode: createOpponentMode.value,
    });
    abortActiveTour();
    createModalOpen.value = false;
    await router.push({ name: 'game', params: { roomId: room.roomId } });
  } catch {
    // error in store
  } finally {
    creating.value = false;
  }
}

async function onJoin(roomId: string) {
  // SC-LOBBY-19: busy-lock — ignore re-entrant join while connecting.
  if (joining.value) {
    return;
  }
  // SC-LOBBY-61: listed rooms are people; block join while game training incomplete.
  if (!gameOnboarding.isFullyComplete) {
    peopleOnlyOpen.value = true;
    return;
  }
  joining.value = true;
  try {
    await game.joinGame(roomId);
    await router.push({ name: 'game', params: { roomId } });
  } catch {
    // error in store
  } finally {
    joining.value = false;
  }
}
</script>

<style scoped>
/* Registration-only host — highlight uses step `target` selectors (D3). */
.lobby-onboarding-step-host {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
}

/* Full-width create-field anchors so Driver highlights the whole control/section. */
.lobby-onboarding-highlight {
  width: 100%;
}
</style>
