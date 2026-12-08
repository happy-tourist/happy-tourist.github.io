import { readFileSync } from 'node:fs';
import path from 'node:path';

import { flushPromises, mount } from '@vue/test-utils';
import { useDriver } from '@gfmois/vue3-driver';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import enUS from '@/i18n/en-US';
import LobbyPage from '@/pages/LobbyPage.vue';
import {
  GAME_ONBOARDING_BUNDLE_IDS,
  GAME_ONBOARDING_STORAGE_KEY,
  useGameOnboardingStore,
} from '@/stores/gameOnboarding';
import {
  LOBBY_ONBOARDING_HINT_IDS,
  LOBBY_ONBOARDING_STORAGE_KEY,
  useLobbyOnboardingStore,
} from '@/stores/lobbyOnboarding';

const driverBootSrc = readFileSync(path.resolve(__dirname, '../../boot/driver.ts'), 'utf8');
const quasarCfgSrc = readFileSync(path.resolve(__dirname, '../../../quasar.config.ts'), 'utf8');
const appScssSrc = readFileSync(path.resolve(__dirname, '../../css/app.scss'), 'utf8');
const lobbyPageSrc = readFileSync(path.resolve(__dirname, '../LobbyPage.vue'), 'utf8');

const { authState, gameState, mapsState, contentState } = vi.hoisted(() => {
  const authState = {
    displayName: 'Player',
    user: { id: 'u1', anonymous: false } as { id: string; anonymous: boolean } | null,
  };
  const gameState = {
    error: null as string | null,
    listing: false,
    rooms: [] as unknown[],
    subscribeLobby: vi.fn().mockResolvedValue(undefined),
    unsubscribeLobby: vi.fn().mockResolvedValue(undefined),
    createGame: vi.fn().mockResolvedValue({ roomId: 'room-new' }),
    joinGame: vi.fn().mockResolvedValue({ roomId: 'room-1' }),
  };
  const mapsState = {
    list: [] as unknown[],
    error: null as string | null,
    listMaps: vi.fn().mockResolvedValue(undefined),
  };
  const contentState = {
    catalog: [] as unknown[],
    pack: null as { id: string; title: string } | null,
    liveContent: null as unknown,
    error: null as string | null,
    listCatalog: vi.fn().mockResolvedValue(undefined),
    loadLivePack: vi.fn().mockResolvedValue(undefined),
  };
  return { authState, gameState, mapsState, contentState };
});

vi.mock('vue-router', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- vitest importOriginal
  const actual: any = await importOriginal();
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useRoute: () => ({ params: {}, query: {}, path: '/lobby', name: 'lobby' }),
  };
});

vi.mock('@/stores/auth', () => ({
  useAuthStore: vi.fn(() => ({
    ...authState,
    logout: vi.fn(),
  })),
}));

vi.mock('@/stores/game', () => ({
  useGameStore: vi.fn(() => gameState),
}));

vi.mock('@/stores/maps', () => ({
  useMapsStore: vi.fn(() => mapsState),
  mapsErrorI18nKey: () => null,
}));

vi.mock('@/stores/content', () => ({
  useContentStore: vi.fn(() => contentState),
  contentErrorI18nKey: () => null,
}));

const stubs = {
  'q-page': { template: '<div><slot /></div>' },
  'q-btn': {
    props: ['label', 'disable', 'loading', 'to', 'outline', 'dense', 'flat', 'color'],
    emits: ['click'],
    template:
      '<button type="button" v-bind="$attrs" :disabled="disable" @click="$emit(\'click\')">{{ label }}<slot /></button>',
  },
  'q-banner': true,
  'q-badge': true,
  'q-dialog': {
    props: {
      modelValue: { type: Boolean, default: false },
      persistent: { type: Boolean, default: false },
    },
    template:
      '<div v-if="modelValue" class="q-dialog-stub" :data-persistent="persistent ? \'1\' : \'0\'" v-bind="$attrs"><slot /></div>',
  },
  'q-card': { template: '<div><slot /></div>' },
  'q-card-section': { template: '<div><slot /></div>' },
  'q-card-actions': { template: '<div><slot /></div>' },
  'q-select': true,
  'q-option-group': true,
  'q-icon': true,
  'q-item': true,
  'q-item-section': true,
  'q-item-label': true,
  MapGridPreview: true,
  LobbyRoomCardTile: true,
};

async function waitForTourStart() {
  await flushPromises();
  await nextTick();
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

describe('Lobby onboarding UI (SC-ONBOARD-01…08, 10…12)', () => {
  let wrapper: ReturnType<typeof mount> | null = null;

  beforeEach(() => {
    localStorage.clear();
    authState.user = { id: 'u1', anonymous: false };
    authState.displayName = 'Player';
    gameState.listing = false;
    gameState.rooms = [];
    gameState.subscribeLobby.mockClear();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    vi.clearAllMocks();
  });

  const getWrapper = () =>
    mount(LobbyPage, {
      global: {
        stubs,
      },
    });

  it('SC-ONBOARD-01: welcome modal when onboarding incomplete', async () => {
    wrapper = getWrapper();
    await flushPromises();

    const dialog = wrapper.find('[data-test-id="lobby-onboarding-welcome"]');
    expect(dialog.exists()).toBe(true);
    expect(dialog.attributes('data-persistent')).toBe('1');
    expect(wrapper.find('[data-test-id="lobby-onboarding-explain"]').exists()).toBe(true);
    expect(wrapper.find('[data-test-id="lobby-onboarding-already-know"]').exists()).toBe(true);
    // Only the two fork actions — no Esc/X dismiss control in the dialog.
    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"] button').exists()).toBe(true);
    expect(wrapper.findAll('[data-test-id="lobby-onboarding-welcome"] button').length).toBe(2);
  });

  it('SC-ONBOARD-08: guest and registered share the same incomplete gate', async () => {
    authState.user = { id: 'guest-1', anonymous: true };
    authState.displayName = 'Гость';
    wrapper = getWrapper();
    await flushPromises();

    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(true);
    expect(wrapper.find('[data-test-id="lobby-onboarding-explain"]').exists()).toBe(true);
    expect(wrapper.find('[data-test-id="lobby-onboarding-already-know"]').exists()).toBe(true);
  });

  it('SC-ONBOARD-02: explain closes welcome and starts lobby tour', async () => {
    wrapper = getWrapper();
    await flushPromises();

    await wrapper.find('[data-test-id="lobby-onboarding-explain"]').trigger('click');
    await waitForTourStart();

    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(false);
    expect(useDriver().start).toHaveBeenCalledWith('lobby');
    expect(useLobbyOnboardingStore().tourStarted).toBe(true);
  });

  it('SC-ONBOARD-03: already know marks complete without tour', async () => {
    wrapper = getWrapper();
    await flushPromises();

    await wrapper.find('[data-test-id="lobby-onboarding-already-know"]').trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(false);
    expect(useDriver().start).not.toHaveBeenCalled();
    expect(useLobbyOnboardingStore().lobbyCompleted).toBe(true);
    expect(JSON.parse(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneHints: [...LOBBY_ONBOARDING_HINT_IDS],
    });
  });

  it('SC-ONBOARD-22: already know marks game catalog done', async () => {
    wrapper = getWrapper();
    await flushPromises();
    expect(useGameOnboardingStore().isFullyComplete).toBe(false);

    await wrapper.find('[data-test-id="lobby-onboarding-already-know"]').trigger('click');
    await flushPromises();

    expect(useLobbyOnboardingStore().lobbyCompleted).toBe(true);
    expect(useGameOnboardingStore().isFullyComplete).toBe(true);
    expect(useGameOnboardingStore().doneBundles).toEqual([...GAME_ONBOARDING_BUNDLE_IDS]);
    expect(JSON.parse(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneBundles: [...GAME_ONBOARDING_BUNDLE_IDS],
    });
  });

  it('SC-ONBOARD-04: tour dismiss marks current hint done, not full complete', async () => {
    wrapper = getWrapper();
    await flushPromises();

    await wrapper.find('[data-test-id="lobby-onboarding-explain"]').trigger('click');
    await waitForTourStart();
    expect(useDriver().start).toHaveBeenCalledWith('lobby');

    const store = useLobbyOnboardingStore();
    expect(store.activeHintId).toBe('createBtn');
    // Simulate Driver.js onDestroyed (wired in boot/driver.ts → store.onTourDestroyed).
    store.onTourDestroyed();
    await flushPromises();
    await waitForTourStart();

    expect(store.doneHints).toEqual(['createBtn']);
    expect(store.lobbyCompleted).toBe(false);
    // Auto-continues to rooms (same visit) — still not full complete.
    expect(store.activeHintId).toBe('rooms');
  });

  it('SC-ONBOARD-05: completed skips auto welcome and tour', async () => {
    localStorage.setItem(LOBBY_ONBOARDING_STORAGE_KEY, JSON.stringify({ completed: true }));
    // Fresh pinia so store re-reads storage (setup already created one empty).
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());

    wrapper = getWrapper();
    await flushPromises();

    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(false);
    expect(useDriver().start).not.toHaveBeenCalled();
    expect(useLobbyOnboardingStore().lobbyCompleted).toBe(true);
  });

  it('SC-ONBOARD-06: repeat resets and reopens welcome', async () => {
    localStorage.setItem(LOBBY_ONBOARDING_STORAGE_KEY, JSON.stringify({ completed: true }));
    localStorage.setItem(
      GAME_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneBundles: [...GAME_ONBOARDING_BUNDLE_IDS] }),
    );
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());

    wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(false);

    expect(wrapper.find('[data-test-id="lobby-onboarding-repeat"]').exists()).toBe(true);
    await wrapper.find('[data-test-id="lobby-onboarding-repeat"]').trigger('click');
    await flushPromises();

    expect(useLobbyOnboardingStore().lobbyCompleted).toBe(false);
    expect(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)).toBeNull();
    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(true);
    expect(wrapper.find('[data-test-id="lobby-onboarding-explain"]').exists()).toBe(true);
    expect(wrapper.find('[data-test-id="lobby-onboarding-already-know"]').exists()).toBe(true);
  });

  it('SC-ONBOARD-23: Complete finishes lobby and game catalogs', async () => {
    wrapper = getWrapper();
    await flushPromises();

    expect(wrapper.find('[data-test-id="lobby-onboarding-complete"]').exists()).toBe(true);
    await wrapper.find('[data-test-id="lobby-onboarding-complete"]').trigger('click');
    await flushPromises();

    expect(useLobbyOnboardingStore().lobbyCompleted).toBe(true);
    expect(useGameOnboardingStore().isFullyComplete).toBe(true);
    expect(useDriver().start).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneHints: [...LOBBY_ONBOARDING_HINT_IDS],
    });
    expect(JSON.parse(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)!)).toEqual({
      doneBundles: [...GAME_ONBOARDING_BUNDLE_IDS],
    });
  });

  it('SC-ONBOARD-24: Complete replaces Repeat while game training incomplete', async () => {
    wrapper = getWrapper();
    await flushPromises();

    expect(wrapper.find('[data-test-id="lobby-onboarding-complete"]').exists()).toBe(true);
    expect(wrapper.find('[data-test-id="lobby-onboarding-complete"]').text()).toContain(
      'lobby.onboarding.complete',
    );
    expect(wrapper.find('[data-test-id="lobby-onboarding-repeat"]').exists()).toBe(false);
  });

  it('SC-ONBOARD-25: Repeat clears lobby and game progress', async () => {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneHints: [...LOBBY_ONBOARDING_HINT_IDS] }),
    );
    localStorage.setItem(
      GAME_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneBundles: [...GAME_ONBOARDING_BUNDLE_IDS] }),
    );
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());

    wrapper = getWrapper();
    await flushPromises();

    expect(wrapper.find('[data-test-id="lobby-onboarding-repeat"]').exists()).toBe(true);
    await wrapper.find('[data-test-id="lobby-onboarding-repeat"]').trigger('click');
    await flushPromises();

    expect(useLobbyOnboardingStore().doneHints).toEqual([]);
    expect(useGameOnboardingStore().doneBundles).toEqual([]);
    expect(localStorage.getItem(LOBBY_ONBOARDING_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)).toBeNull();
    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(true);
  });

  it('SC-ONBOARD-07: lobby-available-games host present when list is empty', async () => {
    gameState.rooms = [];
    gameState.listing = false;
    wrapper = getWrapper();
    await flushPromises();

    const host = wrapper.find('[data-test-id="lobby-available-games"]');
    expect(host.exists()).toBe(true);
    expect(host.text()).toContain('Пока нет открытых комнат');
  });

  it('Complete control is visible next to greeting while game training incomplete', async () => {
    wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.find('[data-test-id="lobby-onboarding-complete"]').exists()).toBe(true);
    expect(wrapper.find('[data-test-id="lobby-onboarding-repeat"]').exists()).toBe(false);
  });

  it('SC-ONBOARD-04: leave Lobby mid-tour does not mark complete on unmount', async () => {
    wrapper = getWrapper();
    await flushPromises();

    await wrapper.find('[data-test-id="lobby-onboarding-explain"]').trigger('click');
    await waitForTourStart();
    const store = useLobbyOnboardingStore();
    expect(store.tourStarted).toBe(true);
    expect(store.activeHintId).toBe('createBtn');

    // Abort leave Lobby: page clears activeHintId before tear-down (no mark).
    wrapper.unmount();
    wrapper = null;
    await flushPromises();

    expect(store.doneHints).toEqual([]);
    expect(store.lobbyCompleted).toBe(false);
    expect(store.activeHintId).toBeNull();
  });

  it('SC-ONBOARD-10: welcome body includes journey sentence', async () => {
    // setup.ts stubs $t → key; assert catalog copy + LobbyPage wiring (no live i18n).
    expect(
      enUS.lobby.onboarding.welcomeBody.startsWith('В нашем путешествии ты узнаешь много нового!'),
    ).toBe(true);
    expect(enUS.lobby.onboarding.welcomeBody).toContain('как начать партию в лобби');
    expect(enUS.lobby.onboarding.roomsHint).toBe('Или войдите в одну из уже созданных игр.');
    expect(lobbyPageSrc).toMatch(/\$t\(['"]lobby\.onboarding\.welcomeBody['"]\)/);

    wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(true);
  });

  it('SC-ONBOARD-20: create-form onboarding copy matches design D5', () => {
    expect(enUS.lobby.onboarding.mapHint).toBe(
      'Необходимо выбрать карту, на которой будут путешествовать ваши туристы.',
    );
    expect(enUS.lobby.onboarding.packHint).toBe(
      'Необходимо выбрать набор карточек с заданиями, которые нужно будет проходить во время путешествия.',
    );
    expect(enUS.lobby.onboarding.seatsHint).toBe(
      'Каждая карта рассчитана на определенное количество мест. Вы можете выбрать 1 место, и тогда будете играть один. А можете выбрать несколько, чтобы играть с друзьями или с компьютером.',
    );
    expect(enUS.lobby.onboarding.opponentHint).toBe(
      'Вы можете выбрать играть с реальными игроками или с компьютером.<br/><br/>Если выберете играть с людьми, то ваша созданная игра появится в общем списке и ваши друзья смогут к ней подключиться.<br/><br/>Если выберете играть с компьютером, то ваша игра в общем списке не появится. Все свободные места для игры займет компьютер.',
    );
    expect(enUS.lobby.onboarding.taskSetsHint).toBe(
      'У каждого набора карточек может быть несколько наборов заданий. Вы можете выбрать с каким набором играть.',
    );
  });

  it('surface segment registers createBtn+rooms in one drive (Prev available on rooms)', async () => {
    expect(lobbyPageSrc).toMatch(/startSegment/);
    expect(lobbyPageSrc).toMatch(/movePrevious/);
    expect(lobbyPageSrc).toMatch(/driveSegmentIds/);
    expect(lobbyPageSrc).toMatch(/onPrevClick/);
    // Mid-segment Next: markHintDone then moveNext (must not clearActive → continueAfterHint).
    expect(lobbyPageSrc).toMatch(/markHintDone\(hintId\);\s*\n\s*opts\.driver\.moveNext\(\)/);

    wrapper = getWrapper();
    await flushPromises();
    await wrapper.find('[data-test-id="lobby-onboarding-explain"]').trigger('click');
    await waitForTourStart();

    const hosts = wrapper.findAll('[data-test-id="lobby-onboarding-step-host"]');
    expect(hosts.length).toBe(2);
    expect(hosts.map((h) => h.attributes('data-hint-id'))).toEqual(['createBtn', 'rooms']);
    expect(useLobbyOnboardingStore().activeHintId).toBe('createBtn');
    // Second step must not disable previous (Назад on rooms).
    expect(lobbyPageSrc).toMatch(/disableButtons:\s*index\s*===\s*0\s*\?\s*\(\['previous'\]/);
  });

  it('SC-ONBOARD-11: Driver chrome uses RU Далее / Назад / Готово', () => {
    expect(enUS.lobby.onboarding.next).toBe('Далее');
    expect(enUS.lobby.onboarding.prev).toBe('Назад');
    expect(enUS.lobby.onboarding.done).toBe('Готово');
    expect(driverBootSrc).toMatch(
      /nextBtnText:\s*tChrome\(['"]lobby\.onboarding\.next['"],\s*chromeFallback\.next\)/,
    );
    expect(driverBootSrc).toMatch(
      /prevBtnText:\s*tChrome\(['"]lobby\.onboarding\.prev['"],\s*chromeFallback\.prev\)/,
    );
    expect(driverBootSrc).toMatch(
      /doneBtnText:\s*tChrome\(['"]lobby\.onboarding\.done['"],\s*chromeFallback\.done\)/,
    );
    expect(driverBootSrc).toMatch(/next:\s*['"]Далее['"]/);
    expect(driverBootSrc).toMatch(/prev:\s*['"]Назад['"]/);
    expect(driverBootSrc).toMatch(/done:\s*['"]Готово['"]/);
    // Boot order: i18n before driver so $t is available at plugin install.
    expect(quasarCfgSrc).toMatch(/boot:\s*\[[^\]]*['"]i18n['"][^\]]*['"]driver['"]/);
    // Catalog-last Готово: segment-terminal uses next until last remaining (D3).
    expect(lobbyPageSrc).toMatch(/isLastRemainingHint/);
    expect(lobbyPageSrc).toMatch(/doneBtnText:\s*primaryAdvance/);
  });

  it('SC-ONBOARD-12: dark theme Driver popover overrides under body.body--dark', () => {
    expect(appScssSrc).toMatch(/body\.body--dark\s+\.driver-popover\s*\{/);
    expect(appScssSrc).toMatch(/body\.body--dark\s+\.driver-popover-title\s*\{/);
    expect(appScssSrc).toMatch(/body\.body--dark\s+\.driver-popover-description\s*\{/);
    expect(appScssSrc).toMatch(/body\.body--dark\s+\.driver-popover-footer-btn\s*\{/);
    expect(appScssSrc).toMatch(/body\.body--dark\s+\.driver-popover-close-btn\s*\{/);
    expect(appScssSrc).toMatch(/body\.body--dark\s+\.driver-popover-arrow\s*\{/);
    // Light stays stock — no bare light-only `.driver-popover {` brand override.
    expect(appScssSrc).not.toMatch(/(?:^|\n)\.driver-popover\s*\{/m);
  });

  it('SC-ONBOARD-21: partial progress skips welcome and resumes surface hint', async () => {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneHints: ['createBtn'] }),
    );
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());

    wrapper = getWrapper();
    await waitForTourStart();

    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(false);
    expect(useDriver().start).toHaveBeenCalledWith('lobby');
    expect(useLobbyOnboardingStore().activeHintId).toBe('rooms');
  });

  it('SC-ONBOARD-21: only create-modal hints remaining skips surface tour until create opens', async () => {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneHints: ['createBtn', 'rooms'] }),
    );
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());

    wrapper = getWrapper();
    await waitForTourStart();

    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(false);
    expect(useDriver().start).not.toHaveBeenCalled();
    expect(useLobbyOnboardingStore().activeHintId).toBeNull();
  });
});

describe('Lobby create onboarding sequence (SC-ONBOARD-13…19)', () => {
  let wrapper: ReturnType<typeof mount> | null = null;

  const createStubs = {
    ...stubs,
    'q-select': {
      props: ['modelValue', 'options', 'label', 'disable'],
      emits: ['update:modelValue'],
      template: `
        <div class="q-select-stub" :data-label="label" :data-disable="disable ? '1' : '0'">
          <button
            v-for="opt in options"
            :key="String(opt.value)"
            type="button"
            :data-test-id="'opt-' + opt.value"
            :disabled="disable"
            @click="$emit('update:modelValue', opt.value)"
          >{{ opt.label || opt.title }}</button>
        </div>
      `,
    },
    'q-option-group': {
      props: ['modelValue', 'options', 'type', 'disable'],
      emits: ['update:modelValue'],
      template: `
        <div class="q-option-group-stub" v-bind="$attrs" :data-disable="disable ? '1' : '0'">
          <label v-for="opt in options" :key="String(opt.value)">
            <input
              v-if="type === 'checkbox'"
              type="checkbox"
              :value="opt.value"
              :checked="Array.isArray(modelValue) && modelValue.includes(opt.value)"
              :data-test-id="'check-' + opt.value"
              :disabled="disable"
              @change="onCheck(opt.value, $event)"
            />
            <input
              v-else
              type="radio"
              :value="opt.value"
              :checked="modelValue === opt.value"
              :data-test-id="'radio-' + opt.value"
              :disabled="disable"
              @change="$emit('update:modelValue', opt.value)"
            />
          </label>
        </div>
      `,
      methods: {
        onCheck(value: string, e: Event) {
          const self = this as unknown as {
            modelValue: unknown;
            $emit: (event: string, value: unknown) => void;
          };
          const checked = (e.target as HTMLInputElement).checked;
          const cur = Array.isArray(self.modelValue) ? [...self.modelValue] : [];
          const next = checked ? [...cur, value] : cur.filter((v: string) => v !== value);
          self.$emit('update:modelValue', next);
        },
      },
    },
  };

  beforeEach(() => {
    localStorage.clear();
    authState.user = { id: 'u1', anonymous: false };
    authState.displayName = 'Player';
    gameState.listing = false;
    gameState.rooms = [];
    mapsState.list = [
      {
        id: 'map-m',
        authorDisplayName: 'Автор',
        hasLive: true,
        inCatalog: true,
        players: 4,
        touristsPerPlayer: 2,
        grid: '1'.repeat(100),
      },
    ];
    mapsState.listMaps.mockResolvedValue(undefined);
    contentState.catalog = [{ id: 'pack-p', title: 'Математика', hasLive: true, inCatalog: true }];
    contentState.pack = null;
    contentState.liveContent = null;
    contentState.listCatalog.mockResolvedValue(undefined);
    contentState.loadLivePack.mockImplementation((packId: string) => {
      contentState.pack = { id: packId, title: 'Математика' };
      contentState.liveContent = {
        title: 'Математика',
        taskSets: [
          {
            id: 's1',
            authorUserId: 'a1',
            inCatalog: true,
            tasks: [],
            coauthorLabels: [],
          },
          {
            id: 's2',
            authorUserId: 'a2',
            inCatalog: true,
            tasks: [],
            coauthorLabels: [],
          },
        ],
      };
      return Promise.resolve(undefined);
    });
    // Surface done — create sequence under test.
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({ doneHints: ['createBtn', 'rooms'] }),
    );
    // Fresh pinia so store re-reads storage.
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  async function mountWithPartialSurfaceDone() {
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());
    wrapper = mount(LobbyPage, { global: { stubs: createStubs } });
    await flushPromises();
    return useLobbyOnboardingStore();
  }

  async function settleDriverPaint() {
    await flushPromises();
    await waitForTourStart();
    await flushPromises();
    await waitForTourStart();
    await flushPromises();
  }

  async function openCreate() {
    await wrapper!.get('[data-test-id="lobby-create-open"]').trigger('click');
    // openCreateModal → nextTick/rAF → startHint → nextTick/rAF → start
    await settleDriverPaint();
  }

  async function advanceActiveHint() {
    const store = useLobbyOnboardingStore();
    store.onTourDestroyed();
    await settleDriverPaint();
  }

  async function waitForActiveHint(hintId: string | null, timeoutMs = 2000) {
    const store = useLobbyOnboardingStore();
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (store.activeHintId === hintId) {
        return;
      }
      await settleDriverPaint();
      await new Promise<void>((r) => setTimeout(r, 40));
    }
    expect(store.activeHintId).toBe(hintId);
  }

  it('SC-ONBOARD-13/17: create open starts map+pack intros in one drive with form locked', async () => {
    const store = await mountWithPartialSurfaceDone();
    expect(useDriver().start).not.toHaveBeenCalled();

    await openCreate();
    await waitForActiveHint('map');
    expect(useDriver().start).toHaveBeenCalledWith('lobby');
    const introHosts = wrapper!.findAll('[data-test-id="lobby-onboarding-step-host"]');
    expect(introHosts.length).toBe(2);
    expect(introHosts.map((h) => h.attributes('data-hint-id'))).toEqual(['map', 'pack']);
    expect(wrapper!.find('[data-test-id="lobby-create-map"]').attributes('data-disable')).toBe('1');

    // Early segment end (Close / onDestroyed) → resume remaining pack as follow-up drive.
    await advanceActiveHint();
    await waitForActiveHint('pack');
    expect(store.doneHints).toEqual(['createBtn', 'rooms', 'map']);
    expect(wrapper!.find('[data-test-id="lobby-create-pack"]').attributes('data-disable')).toBe(
      '1',
    );

    await advanceActiveHint();
    await waitForActiveHint(null);
    expect(store.doneHints).toEqual(['createBtn', 'rooms', 'map', 'pack']);
    expect(wrapper!.find('[data-test-id="lobby-create-map"]').attributes('data-disable')).toBe('0');
  });

  it('SC-ONBOARD-15: seats then opponent after map select + 500ms', async () => {
    const store = await mountWithPartialSurfaceDone();
    // Intros already done.
    store.markHintDone('map');
    store.markHintDone('pack');
    await openCreate();
    expect(store.activeHintId).toBeNull();

    await wrapper!.get('[data-test-id="opt-map-m"]').trigger('click');
    await flushPromises();
    await waitForActiveHint('seats', 3000);
    await advanceActiveHint();
    await waitForActiveHint('opponent', 3000);
  });

  it('SC-ONBOARD-16/14: taskSets after pack select + delay; pack-first before seats', async () => {
    const store = await mountWithPartialSurfaceDone();
    store.markHintDone('map');
    store.markHintDone('pack');
    await openCreate();

    await wrapper!.get('[data-test-id="opt-pack-p"]').trigger('click');
    await flushPromises();
    await waitForActiveHint('taskSets', 3000);
    expect(store.doneHints).not.toContain('seats');

    await advanceActiveHint();
    await waitForActiveHint(null);
    expect(store.doneHints).toContain('taskSets');

    await wrapper!.get('[data-test-id="opt-map-m"]').trigger('click');
    await flushPromises();
    await waitForActiveHint('seats', 3000);
  });

  it('SC-ONBOARD-18: Готово on last remaining hint completes training', async () => {
    localStorage.setItem(
      LOBBY_ONBOARDING_STORAGE_KEY,
      JSON.stringify({
        doneHints: LOBBY_ONBOARDING_HINT_IDS.filter((id) => id !== 'taskSets'),
      }),
    );
    const { createPinia, setActivePinia } = await import('pinia');
    setActivePinia(createPinia());
    wrapper = mount(LobbyPage, { global: { stubs: createStubs } });
    await flushPromises();

    await openCreate();
    // Intros done → unlocked; select pack to trigger last hint.
    await wrapper.get('[data-test-id="opt-pack-p"]').trigger('click');
    await flushPromises();
    await waitForActiveHint('taskSets', 3000);

    const store = useLobbyOnboardingStore();
    expect(lobbyPageSrc).toMatch(/isLastRemainingHint/);

    await advanceActiveHint();
    expect(store.doneHints).toEqual([...LOBBY_ONBOARDING_HINT_IDS]);
    expect(store.lobbyCompleted).toBe(true);
  });

  it('SC-ONBOARD-19: create confirm stays gated until map+pack+taskSets', async () => {
    const store = await mountWithPartialSurfaceDone();
    store.markHintDone('map');
    store.markHintDone('pack');
    store.markHintDone('seats');
    store.markHintDone('opponent');
    store.markHintDone('taskSets');
    await openCreate();

    const confirm = wrapper!.get('[data-test-id="lobby-create-confirm"]');
    expect(confirm.attributes('disabled')).toBeDefined();

    await wrapper!.get('[data-test-id="opt-map-m"]').trigger('click');
    await flushPromises();
    expect(confirm.attributes('disabled')).toBeDefined();

    await wrapper!.get('[data-test-id="opt-pack-p"]').trigger('click');
    await flushPromises();
    // Two sets — none auto-checked; still gated.
    expect(confirm.attributes('disabled')).toBeDefined();

    await wrapper!.get('[data-test-id="check-s1"]').trigger('change');
    await flushPromises();
    expect(confirm.attributes('disabled')).toBeFalsy();
  });

  it('SC-ONBOARD-04 abort: close create clears active without marking current hint', async () => {
    const store = await mountWithPartialSurfaceDone();
    await openCreate();
    expect(store.activeHintId).toBe('map');

    // Cancel stays enabled mid-hint so close aborts without markHintDone.
    await wrapper!.get('[data-test-id="lobby-create-cancel"]').trigger('click');
    await flushPromises();

    expect(store.doneHints).toEqual(['createBtn', 'rooms']);
    expect(store.activeHintId).toBeNull();
    expect(store.doneHints).not.toContain('map');
  });

  it('SC-ONBOARD-14: rapid pack then map keeps both branches (separate epochs)', async () => {
    const store = await mountWithPartialSurfaceDone();
    store.markHintDone('map');
    store.markHintDone('pack');
    await openCreate();

    await wrapper!.get('[data-test-id="opt-pack-p"]').trigger('click');
    await wrapper!.get('[data-test-id="opt-map-m"]').trigger('click');
    await flushPromises();

    await waitForActiveHint('taskSets', 3000);
    await advanceActiveHint();
    expect(store.doneHints).toContain('taskSets');

    await waitForActiveHint('seats', 3000);
    expect(store.activeHintId).toBe('seats');
  });
});
