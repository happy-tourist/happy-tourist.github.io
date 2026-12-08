import { readFileSync } from 'node:fs';
import path from 'node:path';

import { flushPromises, mount } from '@vue/test-utils';
import { useDriver } from '@gfmois/vue3-driver';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import enUS from '@/i18n/en-US';
import LobbyPage from '@/pages/LobbyPage.vue';
import { LOBBY_ONBOARDING_STORAGE_KEY, useLobbyOnboardingStore } from '@/stores/lobbyOnboarding';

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
      completed: true,
    });
  });

  it('SC-ONBOARD-04: tour dismiss marks complete', async () => {
    wrapper = getWrapper();
    await flushPromises();

    await wrapper.find('[data-test-id="lobby-onboarding-explain"]').trigger('click');
    await waitForTourStart();
    expect(useDriver().start).toHaveBeenCalledWith('lobby');

    // Simulate Driver.js onDestroyed (wired in boot/driver.ts → store.onTourDestroyed).
    useLobbyOnboardingStore().onTourDestroyed();
    await flushPromises();

    expect(useLobbyOnboardingStore().lobbyCompleted).toBe(true);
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

  it('SC-ONBOARD-07: lobby-available-games host present when list is empty', async () => {
    gameState.rooms = [];
    gameState.listing = false;
    wrapper = getWrapper();
    await flushPromises();

    const host = wrapper.find('[data-test-id="lobby-available-games"]');
    expect(host.exists()).toBe(true);
    expect(host.text()).toContain('Пока нет открытых комнат');
  });

  it('repeat control is always visible next to greeting when incomplete', async () => {
    wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.find('[data-test-id="lobby-onboarding-repeat"]').exists()).toBe(true);
  });

  it('SC-ONBOARD-04: leave Lobby mid-tour marks complete on unmount', async () => {
    wrapper = getWrapper();
    await flushPromises();

    await wrapper.find('[data-test-id="lobby-onboarding-explain"]').trigger('click');
    await waitForTourStart();
    expect(useLobbyOnboardingStore().tourStarted).toBe(true);

    wrapper.unmount();
    wrapper = null;
    await flushPromises();

    expect(useLobbyOnboardingStore().lobbyCompleted).toBe(true);
  });

  it('SC-ONBOARD-10: welcome body includes journey sentence', async () => {
    // setup.ts stubs $t → key; assert catalog copy + LobbyPage wiring (no live i18n).
    expect(enUS.lobby.onboarding.welcomeBody.startsWith(
      'В нашем путешествии ты узнаешь много нового!',
    )).toBe(true);
    expect(enUS.lobby.onboarding.welcomeBody).toContain('как начать партию в лобби');
    expect(enUS.lobby.onboarding.roomsHint).toBe(
      'Или войдите в одну из уже созданных игр.',
    );
    expect(lobbyPageSrc).toMatch(/\$t\(['"]lobby\.onboarding\.welcomeBody['"]\)/);

    wrapper = getWrapper();
    await flushPromises();
    expect(wrapper.find('[data-test-id="lobby-onboarding-welcome"]').exists()).toBe(true);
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
});
