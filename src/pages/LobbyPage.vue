<template>
  <q-page class="q-pa-md">
    <!-- SC-BRAND-15: section nav / account / logout live in App header — no duplicate toolbar -->
    <div class="q-mb-md">
      <div class="text-h5">Лобби</div>
      <div class="row items-center q-gutter-sm flex-wrap">
        <div class="text-subtitle2 text-muted">Привет, {{ auth.displayName }}</div>
        <q-btn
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
          v-driver-step="createDriverStep"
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
    <div v-driver-step="roomsDriverStep" data-test-id="lobby-available-games">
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
          <q-select
            v-model="createMapId"
            data-test-id="lobby-create-map"
            :options="mapOptions"
            emit-value
            map-options
            outlined
            dense
            :loading="pickersLoading"
            :label="$t('lobby.map')"
            :disable="creating"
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
        </q-card-section>

        <q-card-section v-if="selectedMap" class="q-pt-none">
          <div class="text-subtitle2 q-mb-sm">{{ $t('lobby.maxSeats') }}</div>
          <q-option-group
            v-model="createMaxSeats"
            type="radio"
            color="primary"
            data-test-id="lobby-create-max-seats"
            :options="maxSeatsOptions"
            inline
            :disable="creating"
          />
        </q-card-section>

        <q-card-section v-if="selectedMap" class="q-pt-none">
          <div class="text-subtitle2 q-mb-sm">{{ $t('lobby.opponentMode') }}</div>
          <!--
            QOptionGroup does not map options[].icon — render Material icons via
            #label (SC-LOBBY-50 / D2: person / smart_toy).
          -->
          <q-option-group
            v-model="createOpponentMode"
            type="radio"
            color="primary"
            data-test-id="lobby-create-opponent-mode"
            :options="opponentModeOptions"
            inline
            :disable="creating"
          >
            <template #label="opt">
              <span class="row items-center no-wrap q-gutter-xs">
                <q-icon :name="opt.icon" size="sm" :data-icon="opt.icon" />
                <span>{{ opt.label }}</span>
              </span>
            </template>
          </q-option-group>
        </q-card-section>

        <q-card-section class="q-pt-none">
          <q-select
            v-model="createPackId"
            data-test-id="lobby-create-pack"
            :options="packOptions"
            emit-value
            map-options
            outlined
            dense
            :loading="pickersLoading || packDetailLoading"
            :label="$t('lobby.pack')"
            :disable="creating"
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
        </q-card-section>

        <q-card-section v-if="createPackId" class="q-pt-none">
          <div class="row items-center q-mb-sm">
            <div class="text-subtitle2 col">{{ $t('lobby.taskSets') }}</div>
            <q-btn
              v-if="publishedTaskSets.length"
              flat
              dense
              color="primary"
              data-test-id="lobby-create-select-all-sets"
              :label="$t('lobby.selectAllTaskSets')"
              :disable="creating"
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
            data-test-id="lobby-create-task-sets"
            :options="taskSetOptions"
            :disable="creating"
          />
        </q-card-section>

        <q-card-actions align="right">
          <q-btn
            flat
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
  </q-page>
</template>

<script setup lang="ts">
import { useDriver } from '@gfmois/vue3-driver';
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import type { RoomAvailable } from '@colyseus/sdk';

import LobbyRoomCardTile from '@/components/LobbyRoomCardTile.vue';
import MapGridPreview from '@/components/MapGridPreview.vue';
import { useAuthStore } from '@/stores/auth';
import { useContentStore, contentErrorI18nKey, type TaskSet } from '@/stores/content';
import { useGameStore, type GameRoomMeta, type OpponentMode } from '@/stores/game';
import { useLobbyOnboardingStore } from '@/stores/lobbyOnboarding';
import { mapsErrorI18nKey, useMapsStore } from '@/stores/maps';

const auth = useAuthStore();
const game = useGameStore();
const content = useContentStore();
const maps = useMapsStore();
const onboarding = useLobbyOnboardingStore();
const driver = useDriver();
const router = useRouter();
const { t } = useI18n();

/** Persistent welcome fork — only Explain / Already know (SC-ONBOARD-01). */
const welcomeOpen = ref(false);

const createDriverStep = computed(() => ({
  scope: 'lobby' as const,
  index: 0,
  // Quasar q-btn host → real DOM via selector (design D3).
  target: '[data-test-id=lobby-create-open]',
  popover: { description: t('lobby.onboarding.createHint') },
}));

const roomsDriverStep = computed(() => ({
  scope: 'lobby' as const,
  index: 1,
  popover: { description: t('lobby.onboarding.roomsHint') },
}));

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

onMounted(() => {
  void game.subscribeLobby();
  if (!onboarding.lobbyCompleted) {
    welcomeOpen.value = true;
  }
});

onUnmounted(() => {
  void game.unsubscribeLobby();
  // Mid-tour leave / page teardown → same as tour abort (SC-ONBOARD-04).
  // vue3-driver does not expose destroy(); onDestroyed may not run on route change.
  if (onboarding.tourStarted) {
    onboarding.onTourDestroyed();
  }
});

function onExplainRules() {
  welcomeOpen.value = false;
  if (onboarding.tourStarted) {
    return;
  }
  onboarding.markTourStarted();
  // Register steps first, then start after paint (design D2 / D3).
  void nextTick(() => {
    requestAnimationFrame(() => {
      driver.start('lobby');
    });
  });
}

function onAlreadyKnow() {
  welcomeOpen.value = false;
  onboarding.markCompleted();
}

function onRepeatOnboarding() {
  onboarding.reset();
  welcomeOpen.value = true;
}

function resetCreateForm() {
  createMapId.value = null;
  createPackId.value = null;
  createTaskSetIds.value = [];
  createMaxSeats.value = 2;
  createOpponentMode.value = 'people';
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
}

function closeCreateModal() {
  if (creating.value) {
    return;
  }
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
  creating.value = true;
  try {
    const room = await game.createGame({
      mapId: createMapId.value,
      packId: createPackId.value,
      taskSetIds: [...createTaskSetIds.value],
      maxSeats: createMaxSeats.value,
      opponentMode: createOpponentMode.value,
    });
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
