import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IAnswer extends Document {
  _id: Types.ObjectId;
  attemptId: Types.ObjectId;
  sessionId: Types.ObjectId;
  roomId: Types.ObjectId;
  teamId: Types.ObjectId;
  questionId: Types.ObjectId;
  submittedAnswer: string;
  evaluationType: 'AUTO' | 'MANUAL';
  evaluatedBy?: Types.ObjectId | null;
  isCorrect?: boolean | null;
  note?: string | null;
  submittedAt: Date;
  evaluatedAt?: Date | null;
}

const answerSchema = new Schema<IAnswer>(
  {
    attemptId: { type: Schema.Types.ObjectId, ref: 'QuestionPurchase', required: true, unique: true },
    sessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', required: true },
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    submittedAnswer: { type: String, required: true },
    evaluationType: { type: String, enum: ['AUTO', 'MANUAL'], default: 'AUTO' },
    evaluatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    isCorrect: { type: Boolean, default: null },
    note: { type: String, default: null },
    submittedAt: { type: Date, required: true },
    evaluatedAt: { type: Date, default: null },
  },
  { timestamps: false },
);

export const AnswerModel = mongoose.model<IAnswer>('Answer', answerSchema);
