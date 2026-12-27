import { z } from 'zod';
import { FILL_IN_BLANK_MODES, QUESTION_TYPES, ROOM_STATUSES, STAGES } from '../constants/game.js';

export const createRoomSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .transform((v) => v.toUpperCase()),
  defaultWalletBalance: z.number().int().min(0).max(100_000_000).default(100_000),
  allowHandlerPause: z.boolean().default(true),
  assignedHandlerId: z.string().optional().nullable(),
});

export const updateRoomSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  status: z.enum(ROOM_STATUSES).optional(),
  defaultWalletBalance: z.number().int().min(0).max(100_000_000).optional(),
  allowHandlerPause: z.boolean().optional(),
  assignedHandlerId: z.string().optional().nullable(),
});

export const createHandlerSchema = z.object({
  username: z.string().trim().min(3).max(64),
  displayName: z.string().trim().min(2).max(80).optional(),
  password: z.string().min(6).max(128),
  assignedRoomId: z.string().optional().nullable(),
});

export const updateHandlerSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  assignedRoomId: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).max(128).optional(),
});

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z.string().trim().min(3).max(64),
  password: z.string().min(6).max(128),
  roomId: z.string().min(1),
  members: z.array(z.string().trim().min(1).max(64)).max(10).default([]),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || v.startsWith('/') || v.startsWith('http://') || v.startsWith('https://'),
      'Logo URL must start with https://, http://, or /',
    )
    .optional()
    .or(z.literal('')),
  backgroundImageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || v.startsWith('/') || v.startsWith('http://') || v.startsWith('https://'),
      'Background image URL must start with https://, http://, or /',
    )
    .optional()
    .or(z.literal('')),
  initialBalance: z.number().int().min(0).max(1_000_000).optional(),
});

export const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  roomId: z.string().min(1).optional(),
  members: z.array(z.string().trim().min(1).max(64)).max(10).optional(),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || v.startsWith('/') || v.startsWith('http://') || v.startsWith('https://'),
      'Logo URL must start with https://, http://, or /',
    )
    .optional()
    .or(z.literal('')),
  backgroundImageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || v.startsWith('/') || v.startsWith('http://') || v.startsWith('https://'),
      'Background image URL must start with https://, http://, or /',
    )
    .optional()
    .or(z.literal('')),
  isActive: z.boolean().optional(),
});

export const adjustWalletSchema = z.object({
  teamId: z.string().min(1),
  sessionId: z.string().optional(),
  amount: z.number().int().refine((n) => n !== 0, 'Adjustment amount must be non-zero'),
  description: z.string().trim().min(3).max(200),
  idempotencyKey: z.string().trim().min(4).max(128),
});

export const questionLifelinesSchema = z.object({
  fiftyFifty: z.boolean().default(true),
  extraTime: z.boolean().default(true),
  skip: z.boolean().default(true),
});

const mediaUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (v) => !v || v.startsWith('/') || v.startsWith('http://') || v.startsWith('https://'),
    'Media URL must start with https://, http://, or /',
  );

const baseQuestionSchema = z.object({
  stage: z.enum(STAGES),
  type: z.enum(QUESTION_TYPES),
  mediaMode: z.enum(FILL_IN_BLANK_MODES).optional(),
  text: z.string().trim().min(3, 'Question prompt must be at least 3 characters').max(2000),
  imageUrl: mediaUrlSchema.optional().or(z.literal('')),
  audioUrl: mediaUrlSchema.optional().or(z.literal('')),
  options: z.array(z.string().trim().max(500)).max(4).default([]),
  correctAnswer: z.string().trim().min(1, 'Correct answer is required').max(1000),
  acceptedAnswers: z.array(z.string().trim().min(1).max(1000)).max(20).default([]),
  explanation: z.string().trim().max(2000).optional().default(''),
  purchaseAmount: z.number().int().min(1).max(100_000).optional(),
  durationSeconds: z.number().int().min(5).max(600).optional(),
  requiresManualReview: z.boolean().default(false),
  lifelines: questionLifelinesSchema.optional(),
  isActive: z.boolean().default(true),
  isPublished: z.boolean().default(true),
});

export const createQuestionSchema = baseQuestionSchema.superRefine((val, ctx) => {
  const needsFourOptions =
    val.type === 'MCQ' || val.type === 'AUDIO_BASED' || val.type === 'IMAGE_BASED';

  if (needsFourOptions) {
    const cleanOpts = val.options.map((o) => o.trim()).filter(Boolean);
    if (cleanOpts.length !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Exactly 4 non-empty options are required for this question type.',
        path: ['options'],
      });
    }
    const answerLower = val.correctAnswer.trim().toLowerCase();
    const matchesOption = cleanOpts.some((o) => o.toLowerCase() === answerLower);
    if (cleanOpts.length === 4 && !matchesOption) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Correct answer must match one of the 4 options.',
        path: ['correctAnswer'],
      });
    }
  }

  if (val.type === 'AUDIO_BASED' && !val.audioUrl?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Please upload an audio file for this Audio Based question.',
      path: ['audioUrl'],
    });
  }

  if (val.type === 'IMAGE_BASED' && !val.imageUrl?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Please enter an image URL for this Image Based question.',
      path: ['imageUrl'],
    });
  }

  if (val.type === 'FILL_IN_BLANK') {
    const mode = val.mediaMode ?? 'TEXT';
    if (mode === 'IMAGE' && !val.imageUrl?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please enter an image URL for an image-based Fill in the Blank question.',
        path: ['imageUrl'],
      });
    }
    if (mode === 'AUDIO' && !val.audioUrl?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please upload an audio file for an audio-based Fill in the Blank question.',
        path: ['audioUrl'],
      });
    }
  }
});

export const updateQuestionSchema = baseQuestionSchema.partial().extend({
  durationSeconds: z.number().int().min(5).max(600).nullable().optional(),
});

export const bulkQuestionsSchema = z.object({
  questions: z.array(createQuestionSchema).min(1).max(200),
});

export const importQuestionsUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .min(8, 'Please enter a valid Google Drive, Google Sheet, or CSV/JSON URL.')
    .max(2000)
    .refine(
      (v) => v.startsWith('https://') || v.startsWith('http://'),
      'URL must start with https:// or http://',
    ),
});

export const bulkDeleteQuestionsSchema = z
  .object({
    stage: z.enum(STAGES).optional(),
    questionIds: z.array(z.string().min(1)).max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (!val.stage && (!val.questionIds || val.questionIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a stage or at least one question ID to delete.',
      });
    }
  });

export const bulkPublishQuestionsSchema = z
  .object({
    stage: z.enum(STAGES).optional(),
    questionIds: z.array(z.string().min(1)).max(500).optional(),
    isPublished: z.boolean(),
  })
  .superRefine((val, ctx) => {
    if (!val.stage && (!val.questionIds || val.questionIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a stage or at least one question ID.',
      });
    }
  });

export const sessionControlSchema = z.object({
  action: z.enum(['START', 'PAUSE', 'RESUME', 'END', 'SET_STAGE']),
  stage: z.enum(STAGES).optional(),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type CreateHandlerInput = z.infer<typeof createHandlerSchema>;
export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type AdjustWalletInput = z.infer<typeof adjustWalletSchema>;
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type SessionControlInput = z.infer<typeof sessionControlSchema>;
