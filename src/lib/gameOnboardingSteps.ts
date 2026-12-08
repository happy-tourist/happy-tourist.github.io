import type { GameOnboardingBundleId } from '@/stores/gameOnboarding';

/** One Driver step inside a game training bundle (design D2 / game/onboarding). */
export type GameOnboardingStepDef = {
  /** Stable id within the bundle (for hosts / tests). */
  stepId: string;
  /** i18n key under game.onboarding.* */
  copyKey: string;
  /** CSS selector for Driver highlight target. */
  target: string;
};

const INTRO_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'finish',
    copyKey: 'game.onboarding.intro.finish',
    target: '[data-test-id=game-onboarding-finish-cell]',
  },
  {
    stepId: 'touristBoard',
    copyKey: 'game.onboarding.intro.touristBoard',
    target: '[data-test-id=game-onboarding-own-piece]',
  },
  {
    stepId: 'touristStrip',
    copyKey: 'game.onboarding.intro.touristStrip',
    target: '[data-test-id=game-onboarding-strip-piece]',
  },
  {
    stepId: 'focus',
    copyKey: 'game.onboarding.intro.focus',
    target: '[data-test-id=focus-actionable]',
  },
];

const MOVES_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'legal',
    copyKey: 'game.onboarding.moves.legal',
    target: '[data-test-id=game-onboarding-legal-moves]',
  },
  {
    stepId: 'timer',
    copyKey: 'game.onboarding.moves.timer',
    target: '[data-test-id=game-onboarding-own-turn-ring]',
  },
];

const TASK_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'window',
    copyKey: 'game.onboarding.task.window',
    target: '[data-test-id=game-onboarding-peek-window]',
  },
  {
    stepId: 'difficulty',
    copyKey: 'game.onboarding.task.difficulty',
    target: '[data-testid=peek-diff-header]',
  },
  {
    stepId: 'answers',
    copyKey: 'game.onboarding.task.answers',
    target: '[data-testid=peek-answer-pool]',
  },
];

const ANSWER_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'replace',
    copyKey: 'game.onboarding.answer.replace',
    target: '[data-testid=peek-slots]',
  },
  {
    stepId: 'submit',
    copyKey: 'game.onboarding.answer.submit',
    target: '[data-testid=peek-submit]',
  },
];

const CORRECT_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'toast',
    copyKey: 'game.onboarding.correct.toast',
    target: '[data-test-id=game-status]',
  },
  {
    stepId: 'emptyCell',
    copyKey: 'game.onboarding.correct.emptyCell',
    // Emptied task under the scoring tourist — not first own-cell / bare piece.
    target: '[data-test-id=game-onboarding-correct-empty-cell]',
  },
  {
    stepId: 'knowledge',
    copyKey: 'game.onboarding.correct.knowledge',
    target: '[data-test-id=game-onboarding-own-knowledge]',
  },
];

const WRONG_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'toast',
    copyKey: 'game.onboarding.wrong.toast',
    target: '[data-test-id=game-status]',
  },
  {
    stepId: 'cell',
    copyKey: 'game.onboarding.wrong.cell',
    // Flipped task under the answering tourist — not first generic own-cell.
    target: '[data-test-id=game-onboarding-wrong-cell]',
  },
];

const JAIL_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'grille',
    copyKey: 'game.onboarding.jail.grille',
    target: '[data-test-id=game-onboarding-jail-cell]',
  },
  {
    stepId: 'wait',
    copyKey: 'game.onboarding.jail.wait',
    target: '[data-testid=piece-grille-badge]',
  },
];

const RESCUE_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'icon',
    copyKey: 'game.onboarding.rescue.icon',
    target: '[data-test-id=game-onboarding-rescue]',
  },
];

const CATAPULT_STEPS: GameOnboardingStepDef[] = [
  {
    stepId: 'cell',
    copyKey: 'game.onboarding.catapult.cell',
    target: '[data-test-id=game-onboarding-catapult-cell]',
  },
];

const FINISH_STEPS_BASE: GameOnboardingStepDef[] = [
  {
    stepId: 'strip',
    copyKey: 'game.onboarding.finish.strip',
    target: '[data-test-id=game-onboarding-finish-strip]',
  },
  {
    stepId: 'knowledge',
    copyKey: 'game.onboarding.finish.knowledge',
    target: '[data-testid=knowledge-counter]',
  },
  {
    stepId: 'return',
    copyKey: 'game.onboarding.finish.return',
    target: '[data-test-id=game-onboarding-return]',
  },
  {
    stepId: 'allTourists',
    copyKey: 'game.onboarding.finish.allTourists',
    target: '[data-test-id=game-onboarding-strip]',
  },
];

const FINISH_STANDINGS_STEP: GameOnboardingStepDef = {
  stepId: 'standings',
  copyKey: 'game.onboarding.finish.standings',
  target: '[data-test-id=header-standings]',
};

/**
 * Finish bundle steps — skip standings when solo (`maxSeats === 1`, design D6 / SC-GAMEON-11).
 */
export function buildFinishBundleSteps(maxSeats: number): GameOnboardingStepDef[] {
  if (maxSeats === 1) {
    return [...FINISH_STEPS_BASE];
  }
  return [...FINISH_STEPS_BASE, FINISH_STANDINGS_STEP];
}

/** Ordered steps for a catalog bundle (SC-GAMEON-02…11). */
export function stepsForBundle(
  bundleId: GameOnboardingBundleId,
  options: { maxSeats: number } = { maxSeats: 2 },
): GameOnboardingStepDef[] {
  switch (bundleId) {
    case 'intro':
      return INTRO_STEPS;
    case 'moves':
      return MOVES_STEPS;
    case 'task':
      return TASK_STEPS;
    case 'answer':
      return ANSWER_STEPS;
    case 'correct':
      return CORRECT_STEPS;
    case 'wrong':
      return WRONG_STEPS;
    case 'jail':
      return JAIL_STEPS;
    case 'rescue':
      return RESCUE_STEPS;
    case 'catapult':
      return CATAPULT_STEPS;
    case 'finish':
      return buildFinishBundleSteps(options.maxSeats);
    default:
      return [];
  }
}
