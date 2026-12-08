import { describe, expect, it } from 'vitest';

import { buildFinishBundleSteps, stepsForBundle } from '@/lib/gameOnboardingSteps';
import enUS from '@/i18n/en-US';
import { GAME_ONBOARDING_BUNDLE_IDS } from '@/stores/gameOnboarding';

describe('gameOnboardingSteps (SC-GAMEON-02…14 / D6)', () => {
  it('SC-GAMEON-11 / D6: finish skips standings when maxSeats === 1', () => {
    const solo = buildFinishBundleSteps(1);
    const multi = buildFinishBundleSteps(2);
    expect(solo.map((s) => s.stepId)).not.toContain('standings');
    expect(multi.map((s) => s.stepId)).toContain('standings');
    expect(solo).toHaveLength(multi.length - 1);
  });

  it('SC-GAMEON-12: every bundle has a first step (Back disabled by index 0)', () => {
    for (const id of GAME_ONBOARDING_BUNDLE_IDS) {
      const steps = stepsForBundle(id, { maxSeats: 2 });
      expect(steps.length).toBeGreaterThan(0);
      expect(steps[0]!.stepId).toBeTruthy();
    }
  });

  it('SC-GAMEON-14: step copy keys resolve to canon strings in i18n', () => {
    for (const id of GAME_ONBOARDING_BUNDLE_IDS) {
      const steps = stepsForBundle(id, { maxSeats: 2 });
      for (const step of steps) {
        const parts = step.copyKey.split('.');
        expect(parts[0]).toBe('game');
        expect(parts[1]).toBe('onboarding');
        // Drill into en-US catalog.
        let node: unknown = enUS;
        for (const part of parts) {
          expect(node && typeof node === 'object').toBe(true);
          node = (node as Record<string, unknown>)[part];
        }
        expect(typeof node).toBe('string');
        expect(String(node).length).toBeGreaterThan(0);
      }
    }
  });

  it('SC-GAMEON-06/07: correct/wrong toast + cell targets', () => {
    const correct = stepsForBundle('correct');
    const wrong = stepsForBundle('wrong');
    expect(correct[0]!.target).toContain('game-status');
    expect(correct[1]!.target).toContain('game-onboarding-correct-empty-cell');
    expect(correct[2]!.target).toContain('game-onboarding-own-knowledge');
    expect(wrong[0]!.target).toContain('game-status');
    expect(wrong[1]!.target).toContain('game-onboarding-wrong-cell');
  });

  it('SC-GAMEON-03: moves timer targets own outer turn ring', () => {
    const moves = stepsForBundle('moves');
    expect(moves[1]!.target).toContain('game-onboarding-own-turn-ring');
  });

  it('SC-GAMEON-10: catapult is a single static cell step', () => {
    const steps = stepsForBundle('catapult');
    expect(steps).toHaveLength(1);
    expect(steps[0]!.target).toContain('game-onboarding-catapult-cell');
  });
});
