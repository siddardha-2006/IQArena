import { z } from 'zod';
import { DEFAULT_GAME_RULES, LIFELINE_TYPES } from '../constants/game.js';

export const purchaseQuestionSchema = z.object({
  questionId: z.string().min(1),
  purchaseAmount: z.number().int().min(1),
  idempotencyKey: z.string().trim().min(4).max(128),
});

export const activateLifelineSchema = z
  .object({
    type: z.enum(LIFELINE_TYPES),
    extraSeconds: z
      .number()
      .int()
      .min(DEFAULT_GAME_RULES.minExtraTimeSeconds)
      .max(DEFAULT_GAME_RULES.maxExtraTimeSeconds)
      .optional(),
    idempotencyKey: z.string().trim().min(4).max(128),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'EXTRA_TIME' && (val.extraSeconds === undefined || val.extraSeconds === null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'extraSeconds (0–100) is required for EXTRA_TIME lifeline',
        path: ['extraSeconds'],
      });
    }
  });

export const submitAnswerSchema = z.object({
  answer: z.string().trim().min(1, 'Answer cannot be empty').max(2000),
  idempotencyKey: z.string().trim().min(4).max(128),
});

export const manualEvaluateSchema = z.object({
  isCorrect: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

export const selectTurnTeamSchema = z.object({
  teamId: z.string().min(1).nullable(),
});

export const socketPurchaseSchema = purchaseQuestionSchema;
export const socketLifelineSchema = z.object({
  attemptId: z.string().min(1),
  type: z.enum(LIFELINE_TYPES),
  extraSeconds: z
    .number()
    .int()
    .min(DEFAULT_GAME_RULES.minExtraTimeSeconds)
    .max(DEFAULT_GAME_RULES.maxExtraTimeSeconds)
    .optional(),
  idempotencyKey: z.string().trim().min(4).max(128),
});
export const socketAnswerSchema = submitAnswerSchema.extend({
  attemptId: z.string().min(1),
});

export type PurchaseQuestionInput = z.infer<typeof purchaseQuestionSchema>;
export type ActivateLifelineInput = z.infer<typeof activateLifelineSchema>;
export type SubmitAnswerInput = z.infer<typeof submitAnswerSchema>;
export type ManualEvaluateInput = z.infer<typeof manualEvaluateSchema>;
