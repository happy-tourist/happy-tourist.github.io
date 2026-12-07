import { describe, expect, it } from 'vitest';

import { orderKnowledgeStandings, type KnowledgeStandingSeat } from '@/lib/knowledgeStandings';

describe('knowledgeStandings (SC-MOVE-132/133/134)', () => {
  // SC-MOVE-132: equal delivered prefers earlier deliveredAt
  it('SC-MOVE-132: equal delivered prefers earlier deliveredAt', () => {
    const seats: KnowledgeStandingSeat[] = [
      { sessionId: 'A', deliveredKnowledge: 4, deliveredAt: 100 },
      { sessionId: 'B', deliveredKnowledge: 4, deliveredAt: 200 },
    ];
    // Carried on unfinished pieces is not an input — must not reorder.
    const ordered = orderKnowledgeStandings(seats);
    expect(ordered.map((s) => s.sessionId)).toEqual(['A', 'B']);
  });

  // SC-MOVE-133: later bank can overtake a finished seat
  it('SC-MOVE-133: later bank can overtake a finished seat', () => {
    const seats: KnowledgeStandingSeat[] = [
      { sessionId: 'A', deliveredKnowledge: 10, deliveredAt: 100 },
      { sessionId: 'B', deliveredKnowledge: 8, deliveredAt: 50 },
    ];
    expect(orderKnowledgeStandings(seats).map((s) => s.sessionId)).toEqual(['A', 'B']);
    // B banks +3 → delivered 11
    seats[1]!.deliveredKnowledge = 11;
    seats[1]!.deliveredAt = 300;
    expect(orderKnowledgeStandings(seats).map((s) => s.sessionId)).toEqual(['B', 'A']);
  });

  // SC-MOVE-134: all-zero delivered uses join/Map order
  it('SC-MOVE-134: all-zero delivered uses join order', () => {
    const seats: KnowledgeStandingSeat[] = [
      { sessionId: 'A', deliveredKnowledge: 0, deliveredAt: 0 },
      { sessionId: 'B', deliveredKnowledge: 0, deliveredAt: 0 },
    ];
    const ordered = orderKnowledgeStandings(seats);
    expect(ordered.map((s) => s.sessionId)).toEqual(['A', 'B']);
    expect(ordered.every((s) => s.deliveredAt === 0)).toBe(true);
  });

  it('positive delivered ranks above zero; bots included', () => {
    const seats: KnowledgeStandingSeat[] = [
      { sessionId: 'human', deliveredKnowledge: 0, deliveredAt: 0 },
      { sessionId: 'bot:0', deliveredKnowledge: 3, deliveredAt: 10 },
      { sessionId: 'late', deliveredKnowledge: 3, deliveredAt: 20 },
    ];
    expect(orderKnowledgeStandings(seats).map((s) => s.sessionId)).toEqual([
      'bot:0',
      'late',
      'human',
    ]);
  });
});
