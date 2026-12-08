import { readFileSync } from 'node:fs';
import path from 'node:path';

import { flushPromises, mount } from '@vue/test-utils';
import { useDriver } from '@gfmois/vue3-driver';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import GamePage from '@/pages/GamePage.vue';
import { touristLayoutGrid } from '@/lib/boardGeometry';
import { useGameStore, type GameSeat } from '@/stores/game';
import { GAME_ONBOARDING_STORAGE_KEY, useGameOnboardingStore } from '@/stores/gameOnboarding';

const routerPush = vi.fn().mockResolvedValue(undefined);
const roomSend = vi.fn();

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

const gamePageSrc = readFileSync(path.resolve(__dirname, '../GamePage.vue'), 'utf8');
const driverBootSrc = readFileSync(path.resolve(__dirname, '../../boot/driver.ts'), 'utf8');

function seatWithPieces(count: number, overrides: Partial<GameSeat> = {}): GameSeat {
  return {
    sessionId: 's1',
    touristId: 1,
    pieces: Array.from({ length: count }, (_, i) => ({
      pieceId: String(i),
      row: 3,
      col: 3 + i,
      finished: false,
      trapped: false,
    })),
    connected: true,
    reconnectUntil: 0,
    ready: false,
    finishPlace: 0,
    timeExpired: false,
    isBot: false,
    ...overrides,
  };
}

function seedPlayingSeat(
  opts: {
    count?: number;
    maxSeats?: number;
    turnUntil?: number;
    turnBudgetSeconds?: number;
  } = {},
) {
  const game = useGameStore();
  const seat = seatWithPieces(opts.count ?? 2);
  const now = Date.now();
  game.$patch({
    room: {
      roomId: 'r1',
      send: roomSend,
      leave: vi.fn().mockResolvedValue(undefined),
    } as never,
    roomId: 'r1',
    sessionId: 's1',
    phase: 'playing',
    status: 'playing',
    started: true,
    maxSeats: opts.maxSeats ?? 2,
    currentTurnSessionId: 's1',
    turnBudgetSeconds: opts.turnBudgetSeconds ?? 60,
    turnUntil: opts.turnUntil ?? now + 60_000,
    grid: touristLayoutGrid(),
    touristsPerPlayer: opts.count ?? 2,
    packTitle: 'Пак',
    seats: [seat],
    flippedCells: [],
    answerCards: [
      { id: 'a1', content: 'Четыре', description: '' },
      { id: 'a2', content: 'Пять', description: '' },
    ],
    openPeek: null,
    removedTaskKeys: [],
    holdingGrilleKeys: [],
    revealingCatapultKeys: [],
    brokenCatapultKeys: [],
    trainingPauseActive: false,
  });
  return game;
}

const stubs = {
  QDialog: {
    template: '<div class="q-dialog-stub" v-if="modelValue !== false"><slot /></div>',
    props: ['modelValue', 'persistent'],
  },
  QCard: {
    template: '<div class="q-card-stub" :class="$attrs.class" v-bind="$attrs"><slot /></div>',
  },
  QCardSection: {
    template: '<div class="q-card-section-stub" :class="$attrs.class"><slot /></div>',
  },
  QCardActions: {
    template: '<div class="q-card-actions-stub" :class="$attrs.class"><slot /></div>',
  },
  QBtn: {
    template:
      '<button :class="$attrs.class" :disabled="disable || undefined" @click="$emit(\'click\')"><slot />{{ label }}</button>',
    props: ['label', 'flat', 'color', 'disable', 'unelevated', 'noCaps'],
  },
  QIcon: { template: '<i />', props: ['name', 'size'] },
  QBanner: { template: '<div><slot /></div>' },
  QCircularProgress: {
    template:
      '<div class="progress-stub" :data-test-id="$attrs[\'data-test-id\']" :data-track="trackColor" />',
    props: ['min', 'max', 'value', 'size', 'thickness', 'color', 'trackColor'],
  },
};

async function waitForTourStart(timeoutMs = 1500) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if ((useDriver().start as ReturnType<typeof vi.fn>).mock.calls.some((c) => c[0] === 'game')) {
      return;
    }
    await flushPromises();
    await nextTick();
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe('GamePage game onboarding (SC-GAMEON-02…15 / SC-BOARD-100)', () => {
  let wrapper: ReturnType<typeof mount> | null = null;

  beforeEach(() => {
    setActivePinia(createPinia());
    roomSend.mockClear();
    localStorage.clear();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  function mountPage() {
    return mount(GamePage, { global: { stubs } });
  }

  it('contract: driver boot routes onDestroyed by activeDriverScope (D2)', () => {
    expect(driverBootSrc).toMatch(/getActiveDriverScope/);
    expect(driverBootSrc).toMatch(/setActiveDriverScope\(null\)/);
    expect(driverBootSrc).toMatch(/useGameOnboardingStore\(\)\.onTourDestroyed/);
    expect(driverBootSrc).toMatch(/runGameTourDestroyCleanup/);
    expect(driverBootSrc).toMatch(/runGameTourOverlayAdvance/);
    expect(driverBootSrc).toMatch(/overlayClickBehavior/);
    expect(driverBootSrc).toMatch(/useLobbyOnboardingStore\(\)\.onTourDestroyed/);
    expect(gamePageSrc).toMatch(/setActiveDriverScope\('game'\)/);
    expect(gamePageSrc).toMatch(/scope:\s*'game'/);
    expect(gamePageSrc).toMatch(/registerGameTourDestroyCleanup/);
    expect(gamePageSrc).toMatch(/registerGameTourOverlayAdvance/);
  });

  it('overlay advance: non-last moveNext; last completes bundle (like Далее)', async () => {
    const { runGameTourOverlayAdvance } = await import('@/lib/gameOnboardingTourBridge');
    const game = seedPlayingSeat();
    game.phase = 'countdown';
    wrapper = mountPage();
    await flushPromises();
    game.phase = 'playing';
    await waitForTourStart();

    const onboarding = useGameOnboardingStore();
    expect(onboarding.activeBundleId).toBe('intro');
    expect(onboarding.isBundleDone('intro')).toBe(false);

    const fakeDriver = {
      isLastStep: () => false,
      hasNextStep: () => true,
      moveNext: vi.fn(),
      destroy: vi.fn(),
    };
    runGameTourOverlayAdvance(fakeDriver as never);
    expect(fakeDriver.moveNext).toHaveBeenCalled();
    expect(onboarding.isBundleDone('intro')).toBe(false);

    fakeDriver.isLastStep = () => true;
    fakeDriver.moveNext.mockClear();
    runGameTourOverlayAdvance(fakeDriver as never);
    expect(fakeDriver.moveNext).not.toHaveBeenCalled();
    expect(onboarding.isBundleDone('intro')).toBe(true);
    expect(onboarding.activeBundleId).toBeNull();
  });

  it('SC-GAMEON-02: intro starts after countdown→playing with pause', async () => {
    const game = seedPlayingSeat();
    game.phase = 'countdown';
    wrapper = mountPage();
    await flushPromises();

    game.phase = 'playing';
    await waitForTourStart();

    expect(useDriver().start).toHaveBeenCalledWith('game');
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });
    expect(game.trainingPauseActive).toBe(true);
    expect(useGameOnboardingStore().activeBundleId).toBe('intro');
    expect(wrapper.findAll('[data-test-id="game-onboarding-step-host"]').length).toBeGreaterThan(0);
  });

  it('SC-GAMEON-03: moves bundle when legal cells + frozen ring while pause parks turnUntil', async () => {
    const game = seedPlayingSeat({ turnUntil: Date.now() + 45_000, turnBudgetSeconds: 60 });
    // Mark intro done so moves can claim.
    useGameOnboardingStore().markBundleDone('intro');
    wrapper = mountPage();
    await flushPromises();

    // Select own piece → legal targets.
    const piece = wrapper.find('[data-test-id="game-onboarding-own-piece"]');
    expect(piece.exists()).toBe(true);
    await piece.trigger('click');
    await waitForTourStart();

    expect(useGameOnboardingStore().activeBundleId).toBe('moves');
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });

    // Legal-move spotlight is ±1 around tourist — not the whole board.
    const legalHl = wrapper.find('[data-test-id="game-onboarding-legal-moves"]');
    expect(legalHl.exists()).toBe(true);
    expect(legalHl.classes()).toContain('legal-moves-onboarding-highlight');
    expect(wrapper.find('.tourist-board').attributes('data-test-id')).toBeUndefined();

    // Simulate server parking turnUntil=0 during pause — ring stays frozen.
    game.turnUntil = 0;
    await nextTick();
    const ring = wrapper.find('[data-test-id="game-onboarding-own-turn-ring"]');
    expect(ring.exists()).toBe(true);
    expect(ring.attributes('data-track')).toBe('grey-4');
  });

  it('SC-GAMEON-04: task bundle on own peek modal', async () => {
    const game = seedPlayingSeat();
    for (const id of [
      'intro',
      'moves',
      'answer',
      'correct',
      'wrong',
      'jail',
      'rescue',
      'catapult',
      'finish',
    ]) {
      useGameOnboardingStore().markBundleDone(id);
    }
    wrapper = mountPage();
    await flushPromises();

    game.openPeek = {
      sessionId: 's1',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Q?',
      difficulty: 2,
      reward: 2,
      placements: [],
      poolOrder: ['a1', 'a2'],
    };
    await waitForTourStart();
    expect(useGameOnboardingStore().activeBundleId).toBe('task');
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });
  });

  it('SC-GAMEON-05: answer bundle after first card placement', async () => {
    const game = seedPlayingSeat();
    for (const id of [
      'intro',
      'moves',
      'task',
      'correct',
      'wrong',
      'jail',
      'rescue',
      'catapult',
      'finish',
    ]) {
      useGameOnboardingStore().markBundleDone(id);
    }
    wrapper = mountPage();
    await flushPromises();

    game.openPeek = {
      sessionId: 's1',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Q?',
      difficulty: 2,
      reward: 2,
      placements: ['a1'],
      poolOrder: ['a1', 'a2'],
    };
    await waitForTourStart();
    expect(useGameOnboardingStore().activeBundleId).toBe('answer');
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });
  });

  it('SC-GAMEON-06/07: correct/wrong target game-status; timeout does not start wrong', async () => {
    const game = seedPlayingSeat();
    for (const id of ['intro', 'moves', 'task', 'answer', 'jail', 'rescue', 'catapult', 'finish']) {
      useGameOnboardingStore().markBundleDone(id);
    }
    wrapper = mountPage();
    await flushPromises();

    game.peekStatusFlash = { kind: 'timeout', until: Date.now() + 10000 };
    await flushPromises();
    await nextTick();
    expect(useGameOnboardingStore().activeBundleId).not.toBe('wrong');

    // Own peek before correct — emptyCell = last peek land; knowledge = TL badge.
    game.openPeek = {
      sessionId: 's1',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Q?',
      difficulty: 2,
      reward: 2,
      placements: [],
      poolOrder: ['a1'],
    };
    await nextTick();
    game.openPeek = null;
    game.removedTaskKeys = ['3,3'];
    game.peekStatusFlash = { kind: 'correct', until: Date.now() + 10000 };
    await waitForTourStart();
    expect(useGameOnboardingStore().activeBundleId).toBe('correct');
    const emptyCell = wrapper.find('[data-test-id="game-onboarding-correct-empty-cell"]');
    expect(emptyCell.exists()).toBe(true);
    const knowledgeHl = wrapper.find('[data-test-id="game-onboarding-own-knowledge"]');
    expect(knowledgeHl.exists()).toBe(true);
    expect(knowledgeHl.classes()).toContain('knowledge-onboarding-highlight');
    expect(knowledgeHl.text()).toMatch(/2/);
    // Correct/wrong step 1 highlights App header game-status (not Notify DOM).
    expect(gamePageSrc).toMatch(/peekStatusFlash/);
    const stepsSrc = readFileSync(
      path.resolve(__dirname, '../../lib/gameOnboardingSteps.ts'),
      'utf8',
    );
    expect(stepsSrc).toMatch(/data-test-id=game-status/);
    expect(stepsSrc).toMatch(/game-onboarding-correct-empty-cell/);
    expect(stepsSrc).toMatch(/game-onboarding-own-knowledge/);
  });

  it('SC-GAMEON-08/09: jail on trap + rescue on affordance', async () => {
    const game = seedPlayingSeat({ count: 2 });
    for (const id of [
      'intro',
      'moves',
      'task',
      'answer',
      'correct',
      'wrong',
      'catapult',
      'finish',
    ]) {
      useGameOnboardingStore().markBundleDone(id);
    }
    wrapper = mountPage();
    await flushPromises();

    const seat = game.seats[0]!;
    seat.pieces = [
      { pieceId: '0', row: 3, col: 3, finished: false, trapped: true, remainingTurns: 3 },
      { pieceId: '1', row: 3, col: 4, finished: false, trapped: false },
    ];
    game.holdingGrilleKeys = ['3,3'];
    game.seats = [{ ...seat }];
    await waitForTourStart();
    expect(useGameOnboardingStore().activeBundleId).toBe('jail');
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });
    // Jail outranks own-cell so Driver can find the grille cell (SC-GAMEON-08).
    expect(wrapper.find('[data-test-id="game-onboarding-jail-cell"]').exists()).toBe(true);
  });

  it('SC-GAMEON-10 / SC-BOARD-100: catapult static hold until bundle done; no fling overlay fade', async () => {
    const game = seedPlayingSeat();
    for (const id of [
      'intro',
      'moves',
      'task',
      'answer',
      'correct',
      'wrong',
      'jail',
      'rescue',
      'finish',
    ]) {
      useGameOnboardingStore().markBundleDone(id);
    }
    wrapper = mountPage();
    await flushPromises();

    // Own piece on a non-center catapult cell; reveal key (center would be finish-cell).
    const seat = game.seats[0]!;
    seat.pieces = [
      { pieceId: '0', row: 2, col: 2, finished: false, trapped: false },
      { pieceId: '1', row: 3, col: 3, finished: false, trapped: false },
    ];
    game.seats = [{ ...seat }];
    await nextTick();

    game.revealingCatapultKeys = ['2,2'];
    await waitForTourStart();

    expect(useGameOnboardingStore().activeBundleId).toBe('catapult');
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });
    // Catapult outranks own-cell so Driver can find the trap cell (SC-GAMEON-10).
    expect(wrapper.find('[data-test-id="game-onboarding-catapult-cell"]').exists()).toBe(true);
    // Static intact — not fade/reveal animation class.
    const overlay = wrapper.find('.catapult-overlay');
    expect(overlay.exists()).toBe(true);
    expect(overlay.classes()).toContain('catapult-overlay--intact');
    expect(overlay.classes()).not.toContain('catapult-overlay--reveal');
  });

  it('SC-GAMEON-11: finish skips standings step when maxSeats === 1', async () => {
    const game = seedPlayingSeat({ maxSeats: 1, count: 2 });
    for (const id of [
      'intro',
      'moves',
      'task',
      'answer',
      'correct',
      'wrong',
      'jail',
      'rescue',
      'catapult',
    ]) {
      useGameOnboardingStore().markBundleDone(id);
    }
    wrapper = mountPage();
    await flushPromises();

    const seat = game.seats[0]!;
    seat.pieces = [
      { pieceId: '0', row: 4, col: 4, finished: true, trapped: false },
      { pieceId: '1', row: 3, col: 3, finished: false, trapped: false },
    ];
    game.seats = [{ ...seat }];
    await waitForTourStart();

    expect(useGameOnboardingStore().activeBundleId).toBe('finish');
    const hosts = wrapper.findAll('[data-test-id="game-onboarding-step-host"]');
    const stepIds = hosts.map((h) => h.attributes('data-step-id'));
    expect(stepIds).not.toContain('standings');
    expect(stepIds).toContain('strip');
    expect(stepIds).toContain('return');
    // Return chrome visible for Driver even when canReturn is false mid-tour.
    expect(wrapper.find('[data-test-id="game-onboarding-return"]').exists()).toBe(true);
  });

  it('SC-GAMEON-12/13: Back disabled on first step; Готово marks whole bundle', async () => {
    expect(gamePageSrc).toMatch(/disableButtons:\s*index === 0 \? \(\['previous'\]/);
    expect(gamePageSrc).toMatch(/markBundleDone\(bundleId\)/);
    expect(gamePageSrc).toMatch(/completeBundleAndDestroy/);

    const game = seedPlayingSeat();
    game.phase = 'countdown';
    wrapper = mountPage();
    await flushPromises();
    game.phase = 'playing';
    await waitForTourStart();

    const onboarding = useGameOnboardingStore();
    expect(onboarding.activeBundleId).toBe('intro');
    expect(onboarding.isBundleDone('intro')).toBe(false);

    // Simulate Готово: mark + clear like completeBundleAndDestroy.
    onboarding.markBundleDone('intro');
    onboarding.clearActiveBundleId();
    expect(onboarding.isBundleDone('intro')).toBe(true);
    expect(JSON.parse(localStorage.getItem(GAME_ONBOARDING_STORAGE_KEY)!).doneBundles).toContain(
      'intro',
    );
  });

  it('SC-GAMEON-13 inverse / D2: mid-dismiss onTourDestroyed does not mark', () => {
    const onboarding = useGameOnboardingStore();
    onboarding.setActiveBundleId('moves');
    onboarding.onTourDestroyed();
    expect(onboarding.isBundleDone('moves')).toBe(false);
    expect(onboarding.activeBundleId).toBeNull();
  });

  it('match end (finishPlace 0→1) marks all remaining game bundles done', async () => {
    const game = seedPlayingSeat({ count: 2 });
    // Leave most bundles incomplete.
    useGameOnboardingStore().markBundleDone('intro');
    wrapper = mountPage();
    await flushPromises();

    const onboarding = useGameOnboardingStore();
    expect(onboarding.isFullyComplete).toBe(false);
    expect(onboarding.isBundleDone('jail')).toBe(false);

    const seat = game.seats[0]!;
    game.seats = [{ ...seat, finishPlace: 1 }];
    await flushPromises();
    await nextTick();

    expect(onboarding.isFullyComplete).toBe(true);
    expect(onboarding.isBundleDone('jail')).toBe(true);
    expect(onboarding.isBundleDone('catapult')).toBe(true);
    expect(onboarding.isBundleDone('wrong')).toBe(true);
  });

  it('SC-GAMEON-15: overlay/Esc onDestroyed ends pause without marking (no onCloseClick)', async () => {
    const { setActiveDriverScope } = await import('@/lib/activeDriverScope');
    const { runGameTourDestroyCleanup } = await import('@/lib/gameOnboardingTourBridge');
    const game = seedPlayingSeat();
    game.phase = 'countdown';
    wrapper = mountPage();
    await flushPromises();
    game.phase = 'playing';
    await waitForTourStart();
    expect(game.trainingPauseActive).toBe(true);
    expect(useGameOnboardingStore().activeBundleId).toBe('intro');
    roomSend.mockClear();

    // Simulate boot onDestroyed after overlay click: scope game → store clear + bridge.
    setActiveDriverScope('game');
    setActiveDriverScope(null);
    useGameOnboardingStore().onTourDestroyed();
    runGameTourDestroyCleanup();
    await flushPromises();

    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: false });
    expect(game.trainingPauseActive).toBe(false);
    expect(useGameOnboardingStore().isBundleDone('intro')).toBe(false);
    expect(useGameOnboardingStore().activeBundleId).toBeNull();
  });

  it('SC-GAMEON-15: unmount ends training pause without marking', async () => {
    const game = seedPlayingSeat();
    game.phase = 'countdown';
    wrapper = mountPage();
    await flushPromises();
    game.phase = 'playing';
    await waitForTourStart();
    expect(game.trainingPauseActive).toBe(true);
    roomSend.mockClear();

    const onboarding = useGameOnboardingStore();
    expect(onboarding.activeBundleId).toBe('intro');
    wrapper.unmount();
    wrapper = null;
    await flushPromises();

    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: false });
    expect(onboarding.isBundleDone('intro')).toBe(false);
  });

  it('reload/idle attach clears stale trainingPause when no tour is open', async () => {
    const game = seedPlayingSeat();
    // No bundles left to offer — otherwise intro would re-pause after clear.
    useGameOnboardingStore().markAllDone();
    // Simulate server still paused after F5 while client has no local tour.
    game.trainingPauseActive = true;
    roomSend.mockClear();
    wrapper = mountPage();
    await flushPromises();
    await nextTick();

    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: false });
    expect(game.trainingPauseActive).toBe(false);
  });

  it('SC-GAMEON-15: soft-drop reattach re-asserts trainingPause while bundle open', async () => {
    const game = seedPlayingSeat();
    game.phase = 'countdown';
    wrapper = mountPage();
    await flushPromises();
    game.phase = 'playing';
    await waitForTourStart();
    expect(game.trainingPauseActive).toBe(true);
    expect(useGameOnboardingStore().activeBundleId).toBe('intro');

    // Soft-drop: room gone + local flag cleared (onLeave → _resetRoomState).
    const prevRoom = game.room;
    game.room = null;
    game.trainingPauseActive = false;
    await flushPromises();
    roomSend.mockClear();

    // Reattach same soft-drop recovery — GamePage re-sends pause for open bundle.
    game.room = prevRoom;
    await flushPromises();
    await nextTick();

    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });
    expect(game.trainingPauseActive).toBe(true);
  });
});
