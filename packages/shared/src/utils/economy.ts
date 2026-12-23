import { DEFAULT_GAME_RULES, STAGE_CONFIG, type Stage } from '../constants/game.js';

export interface PayoutCalculationInput {
  purchaseAmount: number;
  usedFiftyFifty: boolean;
  extraTimeSeconds: number;
}

export interface PayoutCalculationResult {
  purchaseAmount: number;
  normalProfit: number;
  profitMultiplier: number;
  potentialProfit: number;
  potentialReturn: number;
  netGainIfCorrect: number;
}

/**
 * Computes the server-authoritative payout for a correct answer.
 *
 * Rules (from README + docs/game-rules.md):
 * - Normal return = W + W = 2*W (profit = W).
 * - 50-50 multiplies profit by 0.5 (purchase W is still returned).
 * - Extra Time (x in [0, 100]) multiplies profit by (1 - x/100).
 * - Combining 50-50 + Extra Time multiplies both profit factors together.
 */
export function calculateCorrectPayout(input: PayoutCalculationInput): PayoutCalculationResult {
  const W = Math.max(0, Math.round(input.purchaseAmount));
  const clampedExtra = Math.min(
    DEFAULT_GAME_RULES.maxExtraTimeSeconds,
    Math.max(DEFAULT_GAME_RULES.minExtraTimeSeconds, Math.round(input.extraTimeSeconds || 0)),
  );

  const normalProfit = Math.round(W * DEFAULT_GAME_RULES.profitMultiplier);
  let profitMultiplier = 1;

  if (input.usedFiftyFifty) {
    profitMultiplier *= DEFAULT_GAME_RULES.fiftyFiftyProfitFactor;
  }

  if (clampedExtra > 0) {
    profitMultiplier *= 1 - clampedExtra / 100;
  }

  const potentialProfit = Math.round(normalProfit * profitMultiplier);
  const potentialReturn = W + potentialProfit;

  return {
    purchaseAmount: W,
    normalProfit,
    profitMultiplier,
    potentialProfit,
    potentialReturn,
    netGainIfCorrect: potentialProfit,
  };
}

/**
 * Calculates settlement return for an attempt outcome.
 */
export function calculateSettlementReturn(
  outcome: 'CORRECT' | 'WRONG' | 'SKIP' | 'EXPIRED',
  input: PayoutCalculationInput,
): { returnAmount: number; netChange: number } {
  const W = Math.max(0, Math.round(input.purchaseAmount));

  if (outcome === 'CORRECT') {
    const payout = calculateCorrectPayout(input);
    return { returnAmount: payout.potentialReturn, netChange: payout.potentialReturn - W };
  }

  if (outcome === 'SKIP') {
    return { returnAmount: W, netChange: 0 };
  }

  // WRONG or EXPIRED -> 0 returned, purchase lost
  return { returnAmount: 0, netChange: -W };
}

/**
 * Returns the authoritative duration for a question in seconds.
 */
export function resolveQuestionDuration(stage: Stage, customDurationSeconds?: number | null): number {
  if (stage === 'TRICK_OR_TREAT' && customDurationSeconds && customDurationSeconds >= 5) {
    return Math.round(customDurationSeconds);
  }
  if (customDurationSeconds && customDurationSeconds >= 5) {
    return Math.round(customDurationSeconds);
  }
  return STAGE_CONFIG[stage].defaultDurationSeconds;
}

/**
 * Returns the allowed [min, max] stake range for buying a question in a given stage.
 * A `max` of `null` means no upper limit (teams may go all in up to their wallet balance).
 */
export function getStageStakeRange(stage: Stage): { min: number; max: number | null } {
  const cfg = STAGE_CONFIG[stage];
  return { min: cfg.minPurchaseAmount, max: cfg.maxPurchaseAmount };
}

/**
 * Validates that a player-chosen purchase amount falls cleanly inside the stage range.
 */
export function isValidPurchaseAmount(stage: Stage, amount: number): boolean {
  if (!Number.isInteger(amount)) return false;
  const { min, max } = getStageStakeRange(stage);
  if (max === null) return amount >= min;
  return amount >= min && amount <= max;
}
