import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  USE_MEMORY_DB: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/cdc_gaming'),
  REDIS_URL: z.string().optional().default(''),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev_cdc_iq_arena_access_secret_change_in_production_2026'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev_cdc_iq_arena_refresh_secret_change_in_production_2026'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
});

export const env = envSchema.parse(process.env);
export const AUTH_COOKIE_NAME = 'cdc_access';
export const CLIENT_ORIGINS = env.CLIENT_ORIGIN.split(',')
  .map((s) => s.trim())
  .filter(Boolean);
