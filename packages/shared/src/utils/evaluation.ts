import type { QuestionType } from '../constants/game.js';
import type { LeaderboardEntryDTO } from '../types/index.js';

export function normalizeTextAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Returns the option letter ("A".."D") matching correctAnswer for option-based questions,
 * or undefined for questions without options (e.g. Fill in the Blank).
 */
export function getCorrectOptionLetter(
  options: readonly string[] | undefined,
  correctAnswer: string,
): string | undefined {
  if (!options || options.length === 0) return undefined;
  const target = normalizeTextAnswer(correctAnswer);
  if (!target) return undefined;
  const idx = options.findIndex((opt) => normalizeTextAnswer(opt) === target);
  return idx >= 0 ? String.fromCharCode(65 + idx) : undefined;
}

export interface EvaluationInput {
  type: QuestionType;
  submittedAnswer: string;
  correctAnswer: string;
  acceptedAnswers?: string[];
  options?: string[];
  requiresManualReview?: boolean;
}

export type EvaluationOutcome = 'CORRECT' | 'WRONG' | 'PENDING_REVIEW';

/**
 * Evaluates a submitted answer against the question definition.
 * - Objective types auto-evaluate deterministically.
 * - Short/descriptive answers match accepted answers if exact, otherwise go to handler PENDING_REVIEW.
 */
export function evaluateAnswer(input: EvaluationInput): EvaluationOutcome {
  const raw = input.submittedAnswer ?? '';
  if (!raw.trim()) return 'WRONG';

  if (input.requiresManualReview) {
    return 'PENDING_REVIEW';
  }

  const candidates = [input.correctAnswer, ...(input.acceptedAnswers ?? [])]
    .map(normalizeTextAnswer)
    .filter(Boolean);

  const normalized = normalizeTextAnswer(raw);
  if (candidates.includes(normalized)) {
    return 'CORRECT';
  }

  return 'WRONG';
}

/**
 * Picks two wrong options deterministically/randomly for 50-50 lifeline.
 * Never removes the correct answer.
 */
export function selectFiftyFiftyRemovals(
  options: string[],
  correctAnswer: string,
  rng: () => number = Math.random,
): string[] {
  const correctNorm = normalizeTextAnswer(correctAnswer);
  const wrongOptions = options.filter((opt) => normalizeTextAnswer(opt) !== correctNorm);
  if (wrongOptions.length < 2) {
    throw new Error('Not enough incorrect options to apply 50-50 lifeline');
  }

  const pool = [...wrongOptions];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 2);
}

/**
 * Leaderboard ranking comparator:
 * 1. Highest wallet amount (`balance` DESC)
 * 2. Fewer lifelines used (`lifelinesUsed` ASC)
 * 3. Fewer wrong answers (`wrong` ASC)
 * 4. More correct answers (`correct` DESC), earlier last settlement (`lastSettledAt` ASC), name
 */
export function compareLeaderboardEntries(
  a: Omit<LeaderboardEntryDTO, 'rank'>,
  b: Omit<LeaderboardEntryDTO, 'rank'>,
): number {
  if (b.balance !== a.balance) return b.balance - a.balance;
  if (a.lifelinesUsed !== b.lifelinesUsed) return a.lifelinesUsed - b.lifelinesUsed;
  if (a.wrong !== b.wrong) return a.wrong - b.wrong;
  if (b.correct !== a.correct) return b.correct - a.correct;
  const aTime = a.lastSettledAt ? new Date(a.lastSettledAt).getTime() : Number.MAX_SAFE_INTEGER;
  const bTime = b.lastSettledAt ? new Date(b.lastSettledAt).getTime() : Number.MAX_SAFE_INTEGER;
  if (aTime !== bTime) return aTime - bTime;
  return a.teamName.localeCompare(b.teamName);
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
