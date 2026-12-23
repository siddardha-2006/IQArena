import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().trim().min(2).max(64),
  password: z.string().min(4).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;
