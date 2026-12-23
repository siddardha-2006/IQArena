import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  ATTEMPT_STATUSES,
  LIFELINE_TYPES,
  STAGES,
  type AttemptStatus,
  type LifelineType,
  type Stage,
} from '@cdc/shared';

export interface IQuestionPurchase extends Document {
  _id: Types.ObjectId;
  sessionId: Types.ObjectId;
  roomId: Types.ObjectId;
  teamId: Types.ObjectId;
  questionId: Types.ObjectId;
  stage: Stage;
  purchaseAmount: number;
  status: AttemptStatus;
  startedAt: Date;
  deadlineAt: Date;
  durationSeconds: number;
  extraTimeSeconds: number;
  removedOptions: string[];
  lifelinesUsed: LifelineType[];
  submittedAt?: Date | null;
  answer?: string | null;
  isCorrect?: boolean | null;
  returnAmount: number;
  netChange: number;
  idempotencyKey: string;
  settledAt?: Date | null;
  evaluationNote?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const questionPurchaseSchema = new Schema<IQuestionPurchase>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', required: true },
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    stage: { type: String, enum: STAGES, required: true },
    purchaseAmount: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ATTEMPT_STATUSES, default: 'ACTIVE' },
    startedAt: { type: Date, required: true },
    deadlineAt: { type: Date, required: true },
    durationSeconds: { type: Number, required: true },
    extraTimeSeconds: { type: Number, default: 0 },
    removedOptions: { type: [String], default: [] },
    lifelinesUsed: { type: [String], enum: LIFELINE_TYPES, default: [] },
    submittedAt: { type: Date, default: null },
    answer: { type: String, default: null },
    isCorrect: { type: Boolean, default: null },
    returnAmount: { type: Number, default: 0 },
    netChange: { type: Number, default: 0 },
    idempotencyKey: { type: String, required: true, unique: true },
    settledAt: { type: Date, default: null },
    evaluationNote: { type: String, default: null },
  },
  { timestamps: true },
);

// Strictly enforce: once ANY team in a room claims/buys a question in a session, it is locked globally for that room
questionPurchaseSchema.index({ sessionId: 1, questionId: 1 }, { unique: true });
// Strictly enforce: at most ONE team can hold an ACTIVE question in a room session at a time
questionPurchaseSchema.index(
  { sessionId: 1, roomId: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } },
);
questionPurchaseSchema.index({ teamId: 1, status: 1 });
questionPurchaseSchema.index({ status: 1, deadlineAt: 1 });

export const QuestionPurchaseModel = mongoose.model<IQuestionPurchase>(
  'QuestionPurchase',
  questionPurchaseSchema,
);
