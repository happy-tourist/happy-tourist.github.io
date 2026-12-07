import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useGameStore } from '@/stores/game';

function makeRoom(sessionId = 's1') {
  const listeners: Record<string, Array<(msg: unknown) => void>> = {};
  const send = vi.fn();
  return {
    roomId: 'r1',
    sessionId,
    reconnectionToken: 'tok',
    state: null,
    send,
    leave: vi.fn().mockResolvedValue(undefined),
    onStateChange: vi.fn(),
    onMessage: vi.fn((type: string, cb: (msg: unknown) => void) => {
      (listeners[type] ??= []).push(cb);
    }),
    onError: vi.fn(),
    onLeave: vi.fn(),
    _emit(type: string, msg: unknown) {
      for (const cb of listeners[type] ?? []) {
        cb(msg);
      }
    },
  };
}

function piece(
  row: number,
  col: number,
  extras: {
    knowledge?: number;
    finished?: boolean;
    trapped?: boolean;
    remainingTurns?: number;
  } = {},
) {
  return {
    row,
    col,
    finished: extras.finished ?? false,
    trapped: extras.trapped ?? false,
    remainingTurns: extras.remainingTurns ?? 0,
    knowledge: extras.knowledge ?? 0,
  };
}

describe('game store public knowledge / standings (SC-MOVE-130…134)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
  });

  // SC-MOVE-130: schema mirrors carried + delivered for every client
  it('SC-MOVE-130: mirrors public carried/delivered and refreshes own HUD from schema', () => {
    const game = useGameStore();
    const room = makeRoom('spectator');
    game._attachRoom(room as never);

    const seats = new Map([
      [
        'A',
        {
          touristId: 1,
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 0,
          timeExpired: false,
          isBot: false,
          deliveredKnowledge: 0,
          deliveredAt: 0,
          pieces: new Map([['0', piece(1, 1, { knowledge: 2 })]]),
        },
      ],
      [
        'B',
        {
          touristId: 2,
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 0,
          timeExpired: false,
          isBot: false,
          deliveredKnowledge: 0,
          deliveredAt: 0,
          pieces: new Map([['0', piece(2, 2)]]),
        },
      ],
    ]);

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 1,
      packTitle: 'Пак',
      flippedCells: new Map(),
      answerCards: [],
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: false,
    });

    expect(game.seats[0]?.pieces[0]?.knowledge).toBe(2);
    expect(game.seats[0]?.deliveredKnowledge).toBe(0);
    expect(game.unfinishedBoardPieces[0]?.knowledge).toBe(2);
    // Spectator has no own seat — HUD mirrors stay baseline.
    expect(game.knowledgeDelivered).toBe(0);
    expect(game.knowledgeSynced).toBe(false);

    // After finish transfer: carried 0, delivered 2 (every client sees schema).
    seats.set('A', {
      touristId: 1,
      connected: true,
      reconnectUntil: 0,
      ready: false,
      finishPlace: 0,
      timeExpired: false,
      isBot: false,
      deliveredKnowledge: 2,
      deliveredAt: 1_700_000_000_000,
      pieces: new Map([['0', piece(5, 5, { knowledge: 0, finished: true })]]),
    });

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 1,
      packTitle: 'Пак',
      flippedCells: new Map(),
      answerCards: [],
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: false,
    });

    expect(game.seats[0]?.pieces[0]?.knowledge).toBe(0);
    expect(game.seats[0]?.deliveredKnowledge).toBe(2);
    expect(game.seats[0]?.deliveredAt).toBe(1_700_000_000_000);
  });

  // SC-MOVE-131: deliveredAt advances when banked; own HUD from schema
  it('SC-MOVE-131: deliveredAt advances on bank; schema overwrites private write-through', () => {
    const game = useGameStore();
    const room = makeRoom('A');
    game._attachRoom(room as never);

    // Optional private write-through before schema (outcome ± scores).
    room._emit('knowledge', { delivered: 4, pieces: { '0': 1 } });
    expect(game.knowledgeDelivered).toBe(4);
    expect(game.knowledgePieces).toEqual({ '0': 1 });
    expect(game.knowledgeSynced).toBe(true);

    const seats = new Map([
      [
        'A',
        {
          touristId: 1,
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 0,
          timeExpired: false,
          isBot: false,
          deliveredKnowledge: 4,
          deliveredAt: 1_700_000_000_000,
          pieces: new Map([['0', piece(1, 1, { knowledge: 2 })]]),
        },
      ],
    ]);

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 1,
      packTitle: 'Пак',
      flippedCells: new Map(),
      answerCards: [],
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: false,
    });

    expect(game.mySeat?.deliveredKnowledge).toBe(4);
    expect(game.mySeat?.deliveredAt).toBe(1_700_000_000_000);
    expect(game.knowledgeDelivered).toBe(4);
    expect(game.knowledgePieces).toEqual({ '0': 2 });

    const t0 = game.mySeat!.deliveredAt;
    seats.set('A', {
      touristId: 1,
      connected: true,
      reconnectUntil: 0,
      ready: false,
      finishPlace: 0,
      timeExpired: false,
      isBot: false,
      deliveredKnowledge: 6,
      deliveredAt: 1_700_000_000_500,
      pieces: new Map([['0', piece(5, 5, { knowledge: 0, finished: true })]]),
    });

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 1,
      packTitle: 'Пак',
      flippedCells: new Map(),
      answerCards: [],
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: false,
    });

    expect(game.mySeat?.deliveredKnowledge).toBe(6);
    expect(game.mySeat!.deliveredAt ?? 0).toBeGreaterThan(t0 ?? 0);
    expect(game.knowledgeDelivered).toBe(6);
    expect(game.knowledgePieces).toEqual({});
  });

  it('SC-MOVE-132…134: knowledgeStandings getter follows D2 order', () => {
    const game = useGameStore();
    game.seats = [
      {
        sessionId: 'A',
        touristId: 1,
        pieces: [{ pieceId: '0', row: 1, col: 1, finished: false, trapped: false, knowledge: 9 }],
        connected: true,
        reconnectUntil: 0,
        ready: false,
        finishPlace: 1,
        timeExpired: false,
        isBot: false,
        deliveredKnowledge: 10,
        deliveredAt: 100,
      },
      {
        sessionId: 'B',
        touristId: 2,
        pieces: [{ pieceId: '0', row: 2, col: 2, finished: false, trapped: false, knowledge: 0 }],
        connected: true,
        reconnectUntil: 0,
        ready: false,
        finishPlace: 0,
        timeExpired: false,
        isBot: true,
        deliveredKnowledge: 8,
        deliveredAt: 50,
      },
    ];

    expect(game.knowledgeStandings.map((s) => s.sessionId)).toEqual(['A', 'B']);

    game.seats[1]!.deliveredKnowledge = 11;
    game.seats[1]!.deliveredAt = 300;
    expect(game.knowledgeStandings.map((s) => s.sessionId)).toEqual(['B', 'A']);

    game.seats = [
      {
        sessionId: 'A',
        touristId: 1,
        pieces: [],
        connected: true,
        reconnectUntil: 0,
        ready: false,
        finishPlace: 0,
        timeExpired: false,
        isBot: false,
        deliveredKnowledge: 0,
        deliveredAt: 0,
      },
      {
        sessionId: 'B',
        touristId: 2,
        pieces: [],
        connected: true,
        reconnectUntil: 0,
        ready: false,
        finishPlace: 0,
        timeExpired: false,
        isBot: false,
        deliveredKnowledge: 0,
        deliveredAt: 0,
      },
    ];
    expect(game.knowledgeStandings.map((s) => s.sessionId)).toEqual(['A', 'B']);
  });

  it('private knowledge outcome-only leaves scores from schema', () => {
    const game = useGameStore();
    const room = makeRoom('A');
    game._attachRoom(room as never);

    const seats = new Map([
      [
        'A',
        {
          touristId: 1,
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 1,
          timeExpired: false,
          isBot: false,
          deliveredKnowledge: 6,
          deliveredAt: 100,
          pieces: new Map([['0', piece(5, 5, { finished: true })]]),
        },
      ],
    ]);

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 1,
      packTitle: 'Пак',
      flippedCells: new Map(),
      answerCards: [],
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: false,
    });

    expect(game.knowledgeDelivered).toBe(6);
    room._emit('knowledge', { outcome: 'finish' });
    expect(game.knowledgeOutcome).toBe('finish');
    expect(game.knowledgeDelivered).toBe(6);
    expect(game.knowledgePieces).toEqual({});
  });
});
