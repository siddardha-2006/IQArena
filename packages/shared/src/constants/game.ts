export const STAGES = [
  'EASY',
  'MEDIUM',
  'HARD',
  'VERY_HARD',
  'TRICK_OR_TREAT',
] as const;

export type Stage = (typeof STAGES)[number];

export interface StageConfig {
  key: Stage;
  label: string;
  order: number;
  defaultDurationSeconds: number;
  defaultPurchaseAmount: number;
  minPurchaseAmount: number;
  maxPurchaseAmount: number | null;
  questionCount: number;
  accentColor: string;
  description: string;
}

export const STAGE_CONFIG: Record<Stage, StageConfig> = {
  EASY: {
    key: 'EASY',
    label: 'Easy',
    order: 1,
    defaultDurationSeconds: 45,
    defaultPurchaseAmount: 750,
    minPurchaseAmount: 750,
    maxPurchaseAmount: 5000,
    questionCount: 30,
    accentColor: '#22C55E',
    description: 'Fast warm-up rounds to build your initial bankroll.',
  },
  MEDIUM: {
    key: 'MEDIUM',
    label: 'Medium',
    order: 2,
    defaultDurationSeconds: 60,
    defaultPurchaseAmount: 1500,
    minPurchaseAmount: 1500,
    maxPurchaseAmount: 10000,
    questionCount: 30,
    accentColor: '#22D3EE',
    description: 'Balanced stakes with higher payouts and trickier concepts.',
  },
  HARD: {
    key: 'HARD',
    label: 'Hard',
    order: 3,
    defaultDurationSeconds: 75,
    defaultPurchaseAmount: 3000,
    minPurchaseAmount: 3000,
    maxPurchaseAmount: 20000,
    questionCount: 30,
    accentColor: '#2563EB',
    description: 'High-stakes tactical questions requiring deep focus.',
  },
  VERY_HARD: {
    key: 'VERY_HARD',
    label: 'Very Hard',
    order: 4,
    defaultDurationSeconds: 90,
    defaultPurchaseAmount: 5000,
    minPurchaseAmount: 5000,
    maxPurchaseAmount: 40000,
    questionCount: 30,
    accentColor: '#800020',
    description: 'Championship-grade problems with massive profit swings.',
  },
  TRICK_OR_TREAT: {
    key: 'TRICK_OR_TREAT',
    label: 'Trick or Treat',
    order: 5,
    defaultDurationSeconds: 60,
    defaultPurchaseAmount: 5000,
    minPurchaseAmount: 1,
    maxPurchaseAmount: null,
    questionCount: 30,
    accentColor: '#F59E0B',
    description: 'Wildcard finale — no stake limit, teams can go all in!',
  },
};

export const ROLES = ['ADMIN', 'HANDLER', 'TEAM'] as const;
export type Role = (typeof ROLES)[number];

export const ROOM_STATUSES = ['CREATED', 'READY', 'RUNNING', 'PAUSED', 'COMPLETED'] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const QUESTION_TYPES = [
  'MCQ',
  'AUDIO_BASED',
  'IMAGE_BASED',
  'FILL_IN_BLANK',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  MCQ: 'MCQ',
  AUDIO_BASED: 'Audio Based',
  IMAGE_BASED: 'Image Based',
  FILL_IN_BLANK: 'Fill in the Blank',
};

export const FILL_IN_BLANK_MODES = ['TEXT', 'IMAGE', 'AUDIO'] as const;
export type FillInBlankMode = (typeof FILL_IN_BLANK_MODES)[number];

export const LIFELINE_TYPES = ['FIFTY_FIFTY', 'EXTRA_TIME', 'SKIP'] as const;
export type LifelineType = (typeof LIFELINE_TYPES)[number];

export const ATTEMPT_STATUSES = [
  'ACTIVE',
  'PENDING_REVIEW',
  'ANSWERED_CORRECT',
  'ANSWERED_WRONG',
  'SKIPPED',
  'EXPIRED',
] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const TRANSACTION_TYPES = [
  'INITIAL_DEPOSIT',
  'PURCHASE',
  'REFUND',
  'REWARD',
  'LOSS',
  'ADMIN_ADJUSTMENT',
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const DEFAULT_GAME_RULES = {
  maxRooms: 5,
  maxTeamsPerRoom: 30,
  questionsPerStage: 30,
  defaultWalletBalance: 100000,
  profitMultiplier: 1, // Normal profit = 1 * W => total return = 2 * W
  fiftyFiftyProfitFactor: 0.5,
  maxExtraTimeSeconds: 100,
  minExtraTimeSeconds: 0,
  lifelinesPerStage: 1,
  maxLifelinesPerGame: 3,
  allowLifelineCombination: false,
  allowHandlerPause: true,
  independentTeamPurchase: false,
  allowMultipleActiveAttempts: false,
  oneActiveTeamPerRoom: true,
  requireHandlerTeamSelection: true,
} as const;
