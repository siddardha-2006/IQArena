import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { getDbMode, isTransactionsSupported } from './config/db.js';
import { CLIENT_ORIGINS, env } from './config/env.js';
import {
  AUDIO_UPLOAD_DIR,
  ensureAudioUploadDir,
  findAudioInGridFS,
  getAudioBucket,
  MIME_BY_EXT,
} from './config/uploads.js';
import { errorHandler } from './middleware/error.js';
import { adminRouter } from './routes/admin.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { handlerRouter } from './routes/handler.routes.js';
import { teamRouter } from './routes/team.routes.js';

export function createApp() {
  ensureAudioUploadDir();
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: CLIENT_ORIGINS,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      env: env.NODE_ENV,
      dbMode: getDbMode(),
      transactionsSupported: isTransactionsSupported(),
      redisConfigured: Boolean(env.REDIS_URL),
      serverTime: new Date().toISOString(),
    });
  });

  // Stream uploaded audio files from MongoDB GridFS (with local disk fallback for legacy/sample files)
  // Full HTTP 206 byte-range support ensures smooth <audio controls> seeking on all browsers.
  app.get('/api/uploads/audio/:filename', async (req, res) => {
    try {
      const filename = path.basename(String(req.params.filename || ''));
      if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
        res.status(400).json({ error: 'Invalid filename', code: 'INVALID_FILENAME' });
        return;
      }

      const ext = path.extname(filename).toLowerCase();
      const fallbackMime = MIME_BY_EXT[ext] ?? 'application/octet-stream';
      const range = req.headers.range;

      // 1. Primary source: MongoDB GridFS (persists permanently across Render redeploys/restarts)
      const gridFile = await findAudioInGridFS(filename);
      if (gridFile) {
        const totalSize = gridFile.length;
        const contentType = gridFile.metadata?.contentType || fallbackMime;
        const bucket = getAudioBucket();

        if (range) {
          const parts = range.replace(/bytes=/, '').split('-');
          const start = parseInt(parts[0], 10);
          const end = parts[1] ? Math.min(totalSize - 1, parseInt(parts[1], 10)) : totalSize - 1;
          if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
            res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
            return;
          }
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=31536000, immutable',
          });
          // GridFS `end` offset is exclusive whereas HTTP Range `end` is inclusive
          const stream = bucket.openDownloadStream(gridFile._id, { start, end: end + 1 });
          stream.on('error', () => {
            if (!res.headersSent) res.status(500).end();
            else res.end();
          });
          stream.pipe(res);
          return;
        }

        res.writeHead(200, {
          'Content-Length': totalSize,
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        const stream = bucket.openDownloadStream(gridFile._id);
        stream.on('error', () => {
          if (!res.headersSent) res.status(500).end();
          else res.end();
        });
        stream.pipe(res);
        return;
      }

      // 2. Fallback: local disk (e.g. bundled sample-chime.wav)
      const filePath = path.join(AUDIO_UPLOAD_DIR, filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Audio file not found', code: 'NOT_FOUND' });
        return;
      }

      const stat = fs.statSync(filePath);
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? Math.min(stat.size - 1, parseInt(parts[1], 10)) : stat.size - 1;
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
          res.status(416).setHeader('Content-Range', `bytes */${stat.size}`).end();
          return;
        }
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': fallbackMime,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }

      res.writeHead(200, {
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes',
        'Content-Type': fallbackMime,
      });
      fs.createReadStream(filePath).pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream audio file', code: 'AUDIO_STREAM_ERROR' });
      }
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/handler', handlerRouter);
  app.use('/api/team', teamRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);
  return app;
}
