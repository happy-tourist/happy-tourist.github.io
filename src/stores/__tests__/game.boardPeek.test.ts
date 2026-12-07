import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useGameStore } from '@/stores/game';

function makeRoom() {
  const listeners: Record<string, Array<(msg: unknown) => void>> = {};
  const send = vi.fn();
  return {
    roomId: 'r1',
    sessionId: 's1',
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

describe('game store board/peek/pieces (SC-BOARD-42/46, SC-PIECE-51/52)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
  });

  it('mirrors grid, touristsPerPlayer, flippedCells, answerCards from state', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);

    const flipped = new Map([['3,3', { taskId: 't1', difficulty: 2 }]]);
    const answers = [
      { id: 'a1', content: 'Ответ A', description: '' },
      { id: 'a2', content: 'Ответ B', description: '' },
    ];
    const pieces = new Map([
      ['0', { row: 1, col: 1, finished: false, trapped: false }],
      ['1', { row: 2, col: 2, finished: false, trapped: false }],
    ]);
    const seats = new Map([
      [
        's1',
        {
          touristId: 1,
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 0,
          timeExpired: false,
          isBot: false,
          pieces,
        },
      ],
    ]);

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 2,
      packTitle: 'Пак',
      flippedCells: flipped,
      answerCards: answers,
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: false,
    });

    expect(game.grid).toHaveLength(100);
    expect(game.touristsPerPlayer).toBe(2);
    expect(game.flippedCells).toEqual([{ key: '3,3', taskId: 't1', difficulty: 2 }]);
    expect(game.answerCards).toHaveLength(2);
    expect(game.mySeat?.pieces.map((p) => p.pieceId)).toEqual(['0', '1']);
    expect(game.mySeat?.pieces.every((p) => !('side' in p))).toBe(true);
  });

  it('SC-BOARD-46: shared peekOpen / peekPlace / peekClose for all clients', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);
    game.sessionId = 'spectator';

    room._emit('peekOpen', {
      sessionId: 'peeker',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Сколько будет 2+2?',
      difficulty: 2,
      reward: 2,
      placements: [],
    });

    expect(game.openPeek?.question).toBe('Сколько будет 2+2?');
    expect(game.openPeek?.placements).toEqual([]);
    expect(game.openPeek?.poolOrder).toEqual([]);
    expect(game.isPeekOwner).toBe(false);

    room._emit('peekPlace', {
      sessionId: 'peeker',
      slotIndex: 0,
      answerCardId: 'a1',
    });
    expect(game.openPeek?.placements).toEqual(['a1']);

    room._emit('peekClose', { sessionId: 'peeker', correct: false });
    expect(game.openPeek).toBeNull();
  });

  it('SC-BOARD-92: peekOpen without poolOrder keeps schema-mirrored order', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);
    game.openPeek = {
      sessionId: 'peeker',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Q',
      difficulty: 2,
      reward: 2,
      placements: [],
      poolOrder: ['a3', 'a1', 'a2'],
    };

    room._emit('peekOpen', {
      sessionId: 'peeker',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Q',
      difficulty: 2,
      reward: 2,
      placements: [],
    });

    expect(game.openPeek?.poolOrder).toEqual(['a3', 'a1', 'a2']);
  });

  it('SC-BOARD-90: peekPlace broadcast appends / splices dense strip', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);
    game.openPeek = {
      sessionId: 'peeker',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Q',
      difficulty: 1,
      reward: 1,
      placements: ['a', 'b', 'c'],
      poolOrder: ['a', 'b', 'c'],
    };

    room._emit('peekPlace', { sessionId: 'peeker', slotIndex: 3, answerCardId: 'd' });
    expect(game.openPeek?.placements).toEqual(['a', 'b', 'c', 'd']);

    room._emit('peekPlace', { sessionId: 'peeker', slotIndex: 1, answerCardId: '' });
    expect(game.openPeek?.placements).toEqual(['a', 'c', 'd']);

    // Mid-overwrite retired — denseness stays put until schema mirror.
    room._emit('peekPlace', { sessionId: 'peeker', slotIndex: 1, answerCardId: 'x' });
    expect(game.openPeek?.placements).toEqual(['a', 'c', 'd']);
  });

  it('SC-BOARD-92: mirrors peekPoolOrder from schema without pack-order invent', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);

    const answers = [
      { id: 'a1', content: 'A', description: '' },
      { id: 'a2', content: 'B', description: '' },
      { id: 'a3', content: 'C', description: '' },
    ];
    const seats = new Map([
      [
        's1',
        {
          touristId: 1,
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 0,
          timeExpired: false,
          isBot: false,
          pieces: new Map([['0', { row: 1, col: 1, finished: false, trapped: false }]]),
        },
      ],
    ]);

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 2,
      packTitle: 'Пак',
      flippedCells: new Map(),
      answerCards: answers,
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: [],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: true,
      peekSessionId: 'peeker',
      peekPieceId: '0',
      peekRow: 3,
      peekCol: 3,
      peekTaskId: 't1',
      peekQuestion: 'Q?',
      peekDifficulty: 2,
      peekPlacements: [],
      peekPoolOrder: ['a3', 'a1', 'a2'],
    });

    expect(game.openPeek?.placements).toEqual([]);
    expect(game.openPeek?.poolOrder).toEqual(['a3', 'a1', 'a2']);
    expect(game.answerCards.map((c) => c.id)).toEqual(['a1', 'a2', 'a3']);
  });

  it('SC-BOARD-84: sendPeek is no-op; peekPlace append omits slotIndex', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);
    game.phase = 'playing';
    game.sessionId = 's1';
    game.currentTurnSessionId = 's1';
    game.seats = [
      {
        sessionId: 's1',
        touristId: 1,
        pieces: [{ pieceId: '0', row: 3, col: 3, finished: false, trapped: false }],
        connected: true,
        reconnectUntil: 0,
        ready: false,
        finishPlace: 0,
        timeExpired: false,
        isBot: false,
      },
    ];
    game.openPeek = {
      sessionId: 's1',
      pieceId: '0',
      row: 3,
      col: 3,
      taskId: 't1',
      question: 'Q',
      difficulty: 1,
      reward: 1,
      placements: [],
      poolOrder: ['a1'],
    };

    // Client peek retired — open-on-land only (D4).
    expect(game.sendPeek('0')).toBe(false);
    expect(room.send).not.toHaveBeenCalledWith('peek', expect.anything());

    expect(game.sendPeekPlace({ answerCardId: 'a1' })).toBe(true);
    expect(room.send).toHaveBeenCalledWith('peekPlace', { answerCardId: 'a1' });

    // Indexed + non-empty is mid-overwrite — client gate no-ops (D2).
    expect(game.sendPeekPlace({ slotIndex: 0, answerCardId: 'a1' })).toBe(false);

    expect(game.sendPeekPlace({ slotIndex: 0, answerCardId: '' })).toBe(true);
    expect(room.send).toHaveBeenCalledWith('peekPlace', {
      slotIndex: 0,
      answerCardId: '',
    });

    expect(game.sendPeekSubmit()).toBe(true);
    expect(room.send).toHaveBeenCalledWith('peekSubmit', {});
  });

  it('SC-BOARD-85: mirrors public remainingTurns; knowledge message fills pieces', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);

    const pieces = new Map([
      ['0', { row: 1, col: 1, finished: false, trapped: true, remainingTurns: 3 }],
      ['1', { row: 2, col: 2, finished: false, trapped: false, remainingTurns: 0 }],
    ]);
    const seats = new Map([
      [
        's1',
        {
          touristId: 1,
          connected: true,
          reconnectUntil: 0,
          ready: false,
          finishPlace: 0,
          timeExpired: false,
          isBot: false,
          pieces,
        },
      ],
    ]);

    game._mirrorRoomState(room as never, {
      phase: 'playing',
      maxSeats: 2,
      grid: '1'.repeat(100),
      touristsPerPlayer: 2,
      packTitle: 'Пак',
      flippedCells: new Map(),
      answerCards: [],
      seats,
      removedTaskKeys: [],
      holdingGrilleKeys: ['1,1'],
      revealingCatapultKeys: [],
      brokenCatapultKeys: [],
      peekActive: false,
    });

    expect(game.mySeat?.pieces[0]?.remainingTurns).toBe(3);
    expect(game.mySeat?.pieces[0]?.trapped).toBe(true);
    expect(game.unfinishedBoardPieces[0]?.remainingTurns).toBe(3);
    // Own seat schema mirror arms knowledgeSynced (scores authoritative — D7).
    expect(game.knowledgeSynced).toBe(true);
    expect(game.knowledgeDelivered).toBe(0);
    expect(game.knowledgePieces).toEqual({});

    // Optional private write-through + outcome (schema still wins on next mirror).
    room._emit('knowledge', { delivered: 4, pieces: { '0': 2, '1': 0 } });
    expect(game.knowledgeDelivered).toBe(4);
    expect(game.knowledgePieces).toEqual({ '0': 2 });
    expect(game.knowledgeOutcome).toBeNull();
    expect(game.knowledgeSynced).toBe(true);

    room._emit('knowledge', {
      delivered: 6,
      pieces: {},
      outcome: 'finish',
    });
    expect(game.knowledgeOutcome).toBe('finish');
    room._emit('knowledge', { delivered: 1, pieces: {}, outcome: 'cut' });
    expect(game.knowledgeOutcome).toBe('cut');
  });

  it('sendMove addresses piece by pieceId (no side)', () => {
    const game = useGameStore();
    const room = makeRoom();
    game._attachRoom(room as never);
    game.phase = 'playing';
    game.sessionId = 's1';
    game.currentTurnSessionId = 's1';
    game.seats = [
      {
        sessionId: 's1',
        touristId: 1,
        pieces: [{ pieceId: '1', row: 3, col: 3, finished: false, trapped: false, knowledge: 0 }],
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

    expect(game.sendMove('1', 3, 4)).toBe(true);
    expect(room.send).toHaveBeenCalledWith('move', { pieceId: '1', row: 3, col: 4 });
  });
});
