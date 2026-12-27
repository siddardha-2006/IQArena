import type {
  AttemptStatus,
  FillInBlankMode,
  LifelineType,
  QuestionType,
  Role,
  RoomStatus,
  Stage,
  TransactionType,
} from '../constants/game.js';

export interface AuthUserDTO {
  id: string;
  username: string;
  displayName?: string;
  role: Role;
  teamId?: string | null;
  assignedRoomId?: string | null;
  teamName?: string | null;
  roomCode?: string | null;
  roomName?: string | null;
}

export interface RoomDTO {
  id: string;
  name: string;
  code: string;
  status: RoomStatus;
  assignedHandlerId?: string | null;
  assignedHandlerUsername?: string | null;
  defaultWalletBalance: number;
  allowHandlerPause: boolean;
  teamCount?: number;
  activeSessionId?: string | null;
  currentStage?: Stage | null;
  createdAt: string;
}

export interface TeamQuestionCardDTO {
  questionId: string;
  order: number;
  stage: Stage;
  type: QuestionType;
  purchaseAmount: number;
  minPurchaseAmount: number;
  maxPurchaseAmount: number | null;
  durationSeconds: number;
  status: 'AVAILABLE' | AttemptStatus;
  attemptId?: string;
  claimedByTeamId?: string;
  claimedByTeamName?: string;
  netChange?: number;
}

export interface RoomSpectatorAttemptDTO {
  attemptId: string;
  questionId: string;
  order?: number;
  teamId: string;
  teamName: string;
  stage: Stage;
  purchaseAmount: number;
  deadlineAt: string;
  durationSeconds: number;
  removedOptions: string[];
  question: RevealedQuestionDTO;
}

export interface RoomActiveTurnDTO {
  teamId: string;
  teamName: string;
  stage: Stage;
  phase: 'SELECTED' | 'ANSWERING';
  deadlineAt?: string;
  durationSeconds?: number;
}

export interface AnswerRevealedDTO {
  attemptId: string;
  teamId: string;
  teamName: string;
  questionText: string;
  outcome: 'ANSWERED_CORRECT' | 'ANSWERED_WRONG' | 'SKIPPED' | 'EXPIRED';
  correctOption?: string;
  correctAnswer: string;
  submittedAnswer?: string;
  netChange: number;
  serverTime: string;
}

export interface RevealedQuestionDTO {
  id: string;
  stage: Stage;
  type: QuestionType;
  mediaMode?: FillInBlankMode;
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  options: string[];
  purchaseAmount: number;
  lifelines: {
    fiftyFifty: boolean;
    extraTime: boolean;
    skip: boolean;
  };
}

export interface ActiveAttemptDTO {
  id: string;
  questionId: string;
  stage: Stage;
  purchaseAmount: number;
  status: AttemptStatus;
  startedAt: string;
  deadlineAt: string;
  durationSeconds: number;
  extraTimeSeconds: number;
  removedOptions: string[];
  lifelinesUsed: LifelineType[];
  potentialReturn: number;
  potentialProfit: number;
  question: RevealedQuestionDTO;
  submittedAnswer?: string;
  result?: {
    isCorrect?: boolean;
    returnAmount: number;
    netChange: number;
    explanation?: string;
    correctAnswer?: string;
    settledAt?: string;
  };
}

export interface TeamStateDTO {
  serverTime: string;
  room: {
    id: string;
    name: string;
    code: string;
    status: RoomStatus;
    allowHandlerPause: boolean;
  };
  session: {
    id: string;
    status: RoomStatus;
    currentStage: Stage;
    isPaused: boolean;
    pausedAt?: string | null;
  } | null;
  team: {
    id: string;
    name: string;
    members: string[];
    logoUrl?: string;
    backgroundImageUrl?: string;
  };
  wallet: {
    balance: number;
    version: number;
  };
  questions: TeamQuestionCardDTO[];
  activeAttempt: ActiveAttemptDTO | null;
  roomActiveAttempt: RoomSpectatorAttemptDTO | null;
  roomActiveTurn: RoomActiveTurnDTO | null;
  usedLifelinesInStage: LifelineType[];
  lifelineUsedInCurrentStage?: boolean;
  stageSummary: {
    attempted: number;
    correct: number;
    wrong: number;
    skipped: number;
    expired: number;
    pending: number;
  };
}

export interface LeaderboardEntryDTO {
  rank: number;
  teamId: string;
  teamName: string;
  teamLogoUrl?: string;
  teamBackgroundImageUrl?: string;
  roomId: string;
  roomName: string;
  roomCode: string;
  balance: number;
  lifelinesUsed: number;
  attempted: number;
  correct: number;
  wrong: number;
  skipped: number;
  expired: number;
  pending: number;
  accuracy: number;
  lastSettledAt?: string | null;
  isOnline?: boolean;
}

export interface TransactionDTO {
  id: string;
  type: TransactionType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  attemptId?: string | null;
  createdAt: string;
}

export interface HandlerAttemptDTO {
  id: string;
  teamId: string;
  teamName: string;
  questionId: string;
  questionText: string;
  questionType: QuestionType;
  mediaMode?: FillInBlankMode;
  imageUrl?: string;
  audioUrl?: string;
  options: string[];
  removedOptions: string[];
  stage: Stage;
  purchaseAmount: number;
  status: AttemptStatus;
  startedAt: string;
  deadlineAt: string;
  durationSeconds: number;
  extraTimeSeconds: number;
  lifelinesUsed: LifelineType[];
  potentialReturn: number;
  submittedAnswer?: string;
  correctOption?: string;
  correctAnswer?: string;
  returnAmount?: number;
  netChange?: number;
  settledAt?: string;
}

export interface HandlerRoomDTO {
  serverTime: string;
  room: RoomDTO;
  session: {
    id: string;
    status: RoomStatus;
    currentStage: Stage;
    isPaused: boolean;
    pausedAt?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
    selectedTeamId?: string | null;
    turnVersion?: number;
  } | null;
  stageQuestionStats?: {
    total: number;
    claimed: number;
    remaining: number;
  };
  teams: Array<{
    id: string;
    name: string;
    username: string;
    balance: number;
    logoUrl?: string;
    backgroundImageUrl?: string;
    isOnline: boolean;
    hasActiveAttempt: boolean;
  }>;
  activeAttempts: HandlerAttemptDTO[];
  pendingReviews: HandlerAttemptDTO[];
  recentAttempts: HandlerAttemptDTO[];
  leaderboard: LeaderboardEntryDTO[];
}
