/**
 * Pure standings order from public knowledge fields (D2 / SC-MOVE-132…134).
 * Input order MUST be seats Map / room join order (same sequence as server turnOrder).
 */

export type KnowledgeStandingSeat = {
  sessionId: string;
  deliveredKnowledge: number;
  deliveredAt: number;
};

/**
 * Compare two seats for standings:
 * delivered desc → earlier deliveredAt (when both > 0) → preserve join index.
 */
export function compareKnowledgeStandings(
  a: KnowledgeStandingSeat,
  b: KnowledgeStandingSeat,
  indexA: number,
  indexB: number,
): number {
  if (a.deliveredKnowledge !== b.deliveredKnowledge) {
    return b.deliveredKnowledge - a.deliveredKnowledge;
  }
  if (a.deliveredAt > 0 && b.deliveredAt > 0 && a.deliveredAt !== b.deliveredAt) {
    return a.deliveredAt - b.deliveredAt;
  }
  return indexA - indexB;
}

/** Sort seated players for the standings table (stable on join/Map order). */
export function orderKnowledgeStandings<T extends KnowledgeStandingSeat>(seats: readonly T[]): T[] {
  return seats
    .map((seat, index) => ({ seat, index }))
    .sort((a, b) => compareKnowledgeStandings(a.seat, b.seat, a.index, b.index))
    .map(({ seat }) => seat);
}
