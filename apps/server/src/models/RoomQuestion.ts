import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { STAGES, type Stage } from '@cdc/shared';

export interface IRoomQuestion extends Document {
  _id: Types.ObjectId;
  sessionId: Types.ObjectId;
  roomId: Types.ObjectId;
  questionId: Types.ObjectId;
  stage: Stage;
  order: number;
}

const roomQuestionSchema = new Schema<IRoomQuestion>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    stage: { type: String, enum: STAGES, required: true },
    order: { type: Number, required: true },
  },
  { timestamps: false },
);

roomQuestionSchema.index({ sessionId: 1, stage: 1, order: 1 }, { unique: true });
roomQuestionSchema.index({ sessionId: 1, questionId: 1 }, { unique: true });

export const RoomQuestionModel = mongoose.model<IRoomQuestion>('RoomQuestion', roomQuestionSchema);
