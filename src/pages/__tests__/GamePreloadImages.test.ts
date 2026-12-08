import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GamePage from '@/pages/GamePage.vue';
import { touristLayoutGrid } from '@/lib/boardGeometry';
import { useGameStore } from '@/stores/game';
import { useGameOnboardingStore } from '@/stores/gameOnboarding';

const { mockPreload } = vi.hoisted(() => ({
  mockPreload: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/preloadGameImages', () => ({
  preloadGameImages: mockPreload,
  STATIC_GAME_IMAGE_URLS: [],
}));

const routerPush = vi.fn().mockResolvedValue(undefined);

vi.mock('vue-router', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- vitest importOriginal
  const actual: any = await importOriginal();
  return {
    ...actual,
    useRoute: () => ({
      name: 'game',
      params: { roomId: 'r1' },
      query: {},
      path: '/game/r1',
    }),
    useRouter: () => ({ push: routerPush, replace: vi.fn() }),
  };
});

describe('GamePage static image preload (SC-BOARD-96)', () => {
  let wrapper: ReturnType<typeof mount> | null = null;

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    mockPreload.mockClear();
    mockPreload.mockResolvedValue(undefined);

    useGameOnboardingStore().markAllDone();
    const game = useGameStore();
    game.$patch({
      room: { roomId: 'r1', send: vi.fn() } as never,
      roomId: 'r1',
      sessionId: 's1',
      phase: 'playing',
      status: 'playing',
      started: true,
      maxSeats: 2,
      currentTurnSessionId: 's1',
      turnBudgetSeconds: 60,
      grid: touristLayoutGrid(),
      touristsPerPlayer: 1,
      packTitle: 'Пак',
      seats: [
        {
          sessionId: 's1',
          touristId: 1,
          pieces: [
            {
              pieceId: '0',
              row: 3,
              col: 3,
              finished: false,
              trapped: false,
            },
          ],
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 0,
          timeExpired: false,
          isBot: false,
        },
      ],
      flippedCells: [],
      answerCards: [],
      openPeek: null,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
    });
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
    vi.clearAllMocks();
  });

  const getWrapper = () =>
    mount(GamePage, {
      global: {
        stubs: {
          QDialog: {
            template: '<div class="q-dialog-stub"><slot /></div>',
            props: ['modelValue'],
          },
          QCard: { template: '<div><slot /></div>' },
          QCardSection: { template: '<div><slot /></div>' },
          QCardActions: { template: '<div><slot /></div>' },
          QBtn: {
            template: '<button @click="$emit(\'click\')"><slot /></button>',
            props: ['label', 'flat', 'color', 'disable', 'unelevated'],
          },
          QIcon: { template: '<i />', props: ['name', 'size'] },
          QBanner: { template: '<div><slot /></div>' },
          QCircularProgress: {
            template: '<div />',
            props: ['min', 'max', 'value', 'size', 'thickness', 'color', 'trackColor'],
          },
        },
      },
    });

  it('calls preloadGameImages on mount', async () => {
    wrapper = getWrapper();
    await flushPromises();
    expect(mockPreload).toHaveBeenCalledTimes(1);
  });
});
