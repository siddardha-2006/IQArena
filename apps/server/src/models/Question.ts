import mongoose, { Schema, type Document, type Types } from 'mongoose';
import {
  FILL_IN_BLANK_MODES,
  QUESTION_TYPES,
  STAGES,
  type FillInBlankMode,
  type QuestionType,
  type Stage,
} from '@cdc/shared';

export interface IQuestion extends Document {
  _id: Types.ObjectId;
  stage: Stage;
  type: QuestionType;
  mediaMode?: FillInBlankMode;
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  options: string[];
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation?: string;
  purchaseAmount: number;
  durationSeconds?: number | null;
  requiresManualReview: boolean;
  lifelines: {
    fiftyFifty: boolean;
    extraTime: boolean;
    skip: boolean;
  };
  version: number;
  isActive: boolean;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const questionSchema = new Schema<IQuestion>(
  {
    stage: { type: String, enum: STAGES, required: true, index: true },
    type: { type: String, enum: QUESTION_TYPES, required: true },
    mediaMode: { type: String, enum: FILL_IN_BLANK_MODES, default: undefined },
    text: { type: String, required: true, trim: true },
    imageUrl: { type: String, trim: true },
    audioUrl: { type: String, trim: true },
    options: { type: [String], default: [] },
    correctAnswer: { type: String, required: true, select: false },
    acceptedAnswers: { type: [String], default: [], select: false },
    explanation: { type: String, default: '', select: false },
    purchaseAmount: { type: Number, required: true, min: 1 },
    durationSeconds: { type: Number, default: null },
    requiresManualReview: { type: Boolean, default: false },
    lifelines: {
      fiftyFifty: { type: Boolean, default: true },
      extraTime: { type: Boolean, default: true },
      skip: { type: Boolean, default: true },
    },
    version: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true, index: true },
    isPublished: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

export const QuestionModel = mongoose.model<IQuestion>('Question', questionSchema);
