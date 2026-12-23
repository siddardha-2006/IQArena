import { describe, expect, it } from 'vitest';
import {
  calculateCorrectPayout,
  calculateSettlementReturn,
  compareLeaderboardEntries,
  evaluateAnswer,
  getStageStakeRange,
  isValidPurchaseAmount,
  resolveQuestionDuration,
  selectFiftyFiftyRemovals,
} from '@cdc/shared';

describe('IQ Arena Economy & Game Rules', () => {
  it('computes 2x normal return without lifelines', () => {
    const payout = calculateCorrectPayout({
      purchaseAmount: 500,
      usedFiftyFifty: false,
      extraTimeSeconds: 0,
    });
    expect(payout.potentialProfit).toBe(500);
    expect(payout.potentialReturn).toBe(1000);
    expect(payout.netGainIfCorrect).toBe(500);
  });

  it('applies 50-50 profit reduction while preserving returned purchase', () => {
    const payout = calculateCorrectPayout({
      purchaseAmount: 500,
      usedFiftyFifty: true,
      extraTimeSeconds: 0,
    });
    expect(payout.potentialProfit).toBe(250);
    expect(payout.potentialReturn).toBe(750);
    expect(payout.netGainIfCorrect).toBe(250);
  });

  it('applies Extra Time 1% profit penalty per second (0..100)', () => {
    const cases: Array<[number, number]> = [
      [0, 1000],
      [10, 950],
      [25, 875],
      [50, 750],
      [75, 625],
      [100, 500],
    ];
    for (const [extra, expectedReturn] of cases) {
      const payout = calculateCorrectPayout({
        purchaseAmount: 500,
        usedFiftyFifty: false,
        extraTimeSeconds: extra,
      });
      expect(payout.potentialReturn).toBe(expectedReturn);
    }
  });

  it('combines 50-50 and Extra Time multiplicatively on profit only', () => {
    const payout = calculateCorrectPayout({
      purchaseAmount: 500,
      usedFiftyFifty: true,
      extraTimeSeconds: 20,
    });
    // Profit = 500 * 0.5 * 0.8 = 200; Return = 500 + 200 = 700
    expect(payout.potentialProfit).toBe(200);
    expect(payout.potentialReturn).toBe(700);
  });

  it('settles SKIP, WRONG, and EXPIRED accurately', () => {
    expect(
      calculateSettlementReturn('SKIP', {
        purchaseAmount: 500,
        usedFiftyFifty: true,
        extraTimeSeconds: 50,
      }),
    ).toEqual({ returnAmount: 500, netChange: 0 });

    expect(
      calculateSettlementReturn('WRONG', {
        purchaseAmount: 500,
        usedFiftyFifty: false,
        extraTimeSeconds: 0,
      }),
    ).toEqual({ returnAmount: 0, netChange: -500 });

    expect(
      calculateSettlementReturn('EXPIRED', {
        purchaseAmount: 500,
        usedFiftyFifty: false,
        extraTimeSeconds: 0,
      }),
    ).toEqual({ returnAmount: 0, netChange: -500 });
  });

  it('resolves stage durations and Trick or Treat overrides', () => {
    expect(resolveQuestionDuration('EASY')).toBe(45);
    expect(resolveQuestionDuration('MEDIUM')).toBe(60);
    expect(resolveQuestionDuration('HARD')).toBe(75);
    expect(resolveQuestionDuration('VERY_HARD')).toBe(90);
    expect(resolveQuestionDuration('TRICK_OR_TREAT', 25)).toBe(25);
  });

  it('evaluates MCQ, audio, image, and fill-in-the-blank answers', () => {
    expect(
      evaluateAnswer({
        type: 'MCQ',
        submittedAnswer: '  stack ',
        correctAnswer: 'Stack',
      }),
    ).toBe('CORRECT');

    expect(
      evaluateAnswer({
        type: 'AUDIO_BASED',
        submittedAnswer: 'Major Triad',
        correctAnswer: 'Major Triad',
      }),
    ).toBe('CORRECT');

    expect(
      evaluateAnswer({
        type: 'IMAGE_BASED',
        submittedAnswer: 'Wrong Crest',
        correctAnswer: 'Esports Crest',
      }),
    ).toBe('WRONG');

    expect(
      evaluateAnswer({
        type: 'FILL_IN_BLANK',
        submittedAnswer: '  single   responsibility ',
        correctAnswer: 'Single Responsibility',
      }),
    ).toBe('CORRECT');

    expect(
      evaluateAnswer({
        type: 'FILL_IN_BLANK',
        submittedAnswer: 'Wrong guess',
        correctAnswer: 'Single Responsibility',
      }),
    ).toBe('WRONG');
  });

  it('removes exactly two incorrect options for 50-50 lifeline', () => {
    const options = ['A', 'B', 'C', 'D'];
    const removed = selectFiftyFiftyRemovals(options, 'B');
    expect(removed).toHaveLength(2);
    expect(removed).not.toContain('B');
  });

  it('validates stage stake purchase ranges including unlimited Trick or Treat', () => {
    expect(getStageStakeRange('EASY')).toEqual({ min: 750, max: 5000 });
    expect(getStageStakeRange('MEDIUM')).toEqual({ min: 1500, max: 10000 });
    expect(getStageStakeRange('HARD')).toEqual({ min: 3000, max: 20000 });
    expect(getStageStakeRange('VERY_HARD')).toEqual({ min: 5000, max: 40000 });
    expect(getStageStakeRange('TRICK_OR_TREAT')).toEqual({ min: 1, max: null });

    expect(isValidPurchaseAmount('EASY', 749)).toBe(false);
    expect(isValidPurchaseAmount('EASY', 750)).toBe(true);
    expect(isValidPurchaseAmount('EASY', 5000)).toBe(true);
    expect(isValidPurchaseAmount('EASY', 5001)).toBe(false);
    expect(isValidPurchaseAmount('EASY', 1500.5)).toBe(false);

    expect(isValidPurchaseAmount('MEDIUM', 1499)).toBe(false);
    expect(isValidPurchaseAmount('MEDIUM', 1500)).toBe(true);
    expect(isValidPurchaseAmount('MEDIUM', 10000)).toBe(true);
    expect(isValidPurchaseAmount('MEDIUM', 10001)).toBe(false);

    expect(isValidPurchaseAmount('HARD', 2999)).toBe(false);
    expect(isValidPurchaseAmount('HARD', 3000)).toBe(true);
    expect(isValidPurchaseAmount('HARD', 20000)).toBe(true);
    expect(isValidPurchaseAmount('HARD', 20001)).toBe(false);

    expect(isValidPurchaseAmount('VERY_HARD', 4999)).toBe(false);
    expect(isValidPurchaseAmount('VERY_HARD', 5000)).toBe(true);
    expect(isValidPurchaseAmount('VERY_HARD', 40000)).toBe(true);
    expect(isValidPurchaseAmount('VERY_HARD', 40001)).toBe(false);

    expect(isValidPurchaseAmount('TRICK_OR_TREAT', 0)).toBe(false);
    expect(isValidPurchaseAmount('TRICK_OR_TREAT', 1)).toBe(true);
    expect(isValidPurchaseAmount('TRICK_OR_TREAT', 100000)).toBe(true);
    expect(isValidPurchaseAmount('TRICK_OR_TREAT', 250000)).toBe(true);
  });

  it('sorts leaderboard by highest balance, fewer lifelines, then fewer wrong answers', () => {
    const ranked = [
      {
        teamId: '1',
        teamName: 'B',
        roomId: 'r',
        roomName: 'R',
        roomCode: 'R',
        balance: 5000,
        lifelinesUsed: 2,
        attempted: 4,
        correct: 2,
        wrong: 1,
        skipped: 0,
        expired: 0,
        pending: 0,
        accuracy: 67,
      },
      {
        teamId: '2',
        teamName: 'A',
        roomId: 'r',
        roomName: 'R',
        roomCode: 'R',
        balance: 5000,
        lifelinesUsed: 1,
        attempted: 4,
        correct: 2,
        wrong: 3,
        skipped: 0,
        expired: 0,
        pending: 0,
        accuracy: 40,
      },
      {
        teamId: '4',
        teamName: 'D',
        roomId: 'r',
        roomName: 'R',
        roomCode: 'R',
        balance: 5000,
        lifelinesUsed: 1,
        attempted: 4,
        correct: 2,
        wrong: 1,
        skipped: 0,
        expired: 0,
        pending: 0,
        accuracy: 67,
      },
      {
        teamId: '3',
        teamName: 'C',
        roomId: 'r',
        roomName: 'R',
        roomCode: 'R',
        balance: 5600,
        lifelinesUsed: 5,
        attempted: 2,
        correct: 2,
        wrong: 4,
        skipped: 0,
        expired: 0,
        pending: 0,
        accuracy: 33,
      },
    ].sort(compareLeaderboardEntries);

    expect(ranked.map((r) => r.teamId)).toEqual(['3', '4', '2', '1']);
  });
});
