import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useGameStore } from '@/stores/game';

const roomSend = vi.fn();

function attachFakeRoom() {
  const game = useGameStore();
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
  });
  return game;
}

describe('game.sendTrainingPause (SC-GAMEON-15 / design D3)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    roomSend.mockClear();
  });

  it('sends trainingPause { active } via Pinia and mirrors local flag', () => {
    const game = attachFakeRoom();
    expect(game.trainingPauseActive).toBe(false);

    expect(game.sendTrainingPause(true)).toBe(true);
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: true });
    expect(game.trainingPauseActive).toBe(true);

    expect(game.sendTrainingPause(false)).toBe(true);
    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: false });
    expect(game.trainingPauseActive).toBe(false);
  });

  it('returns false without room and does not throw', () => {
    const game = useGameStore();
    expect(game.sendTrainingPause(true)).toBe(false);
    expect(roomSend).not.toHaveBeenCalled();
    expect(game.trainingPauseActive).toBe(false);
  });

  it('leaveGame ends active pause before detach', async () => {
    const game = attachFakeRoom();
    game.sendTrainingPause(true);
    roomSend.mockClear();

    await game.leaveGame();

    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: false });
    expect(game.trainingPauseActive).toBe(false);
    expect(game.room).toBeNull();
  });

  it('leaveGame sends trainingPause false even if local flag was cleared (soft-drop desync)', async () => {
    const game = attachFakeRoom();
    game.sendTrainingPause(true);
    // Soft-drop path: onLeave → _resetRoomState cleared the flag while room handle still live.
    game.trainingPauseActive = false;
    roomSend.mockClear();

    await game.leaveGame();

    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: false });
    expect(game.trainingPauseActive).toBe(false);
  });

  it('_leaveTouristRoom clears pause on the live socket before detach', async () => {
    const game = attachFakeRoom();
    game.sendTrainingPause(true);
    roomSend.mockClear();

    await (game as unknown as { _leaveTouristRoom: () => Promise<void> })._leaveTouristRoom();

    expect(roomSend).toHaveBeenCalledWith('trainingPause', { active: false });
    expect(game.trainingPauseActive).toBe(false);
    expect(game.room).toBeNull();
  });
});
