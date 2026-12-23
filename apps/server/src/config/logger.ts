import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: ['req.headers.cookie', 'password', 'passwordHash', 'token', 'accessToken'],
    censor: '[REDACTED]',
  },
});
