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

  // Safe allowlisted proxy for public Google Drive images so /view, /open, and /uc links preview & display reliably
  app.get('/api/uploads/drive-image/:fileId', async (req, res) => {
    const fileId = String(req.params.fileId || '').trim();
    if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
      res.status(400).json({ error: 'Invalid Google Drive file ID', code: 'INVALID_DRIVE_ID' });
      return;
    }

    const isAllowedGoogleHost = (host: string) => {
      const h = host.toLowerCase();
      return (
        h === 'drive.google.com' ||
        h === 'drive.usercontent.google.com' ||
        h.endsWith('.googleusercontent.com')
      );
    };

    const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
    const candidates = [
      `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
      `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1600`,
    ];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      for (const startUrl of candidates) {
        let currentUrl = startUrl;
        let response: Response | null = null;

        for (let hop = 0; hop <= 5; hop++) {
          let parsed: URL;
          try {
            parsed = new URL(currentUrl);
          } catch {
            response = null;
            break;
          }
          if (parsed.protocol !== 'https:' || !isAllowedGoogleHost(parsed.hostname)) {
            response = null;
            break;
          }

          response = await fetch(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'IQArena-ImageProxy/1.0',
              Accept: 'image/*,*/*;q=0.8',
            },
          });

          if (response.status >= 300 && response.status < 400) {
            const loc = response.headers.get('location');
            if (!loc || hop === 5) {
              response = null;
              break;
            }
            currentUrl = new URL(loc, currentUrl).toString();
            continue;
          }
          break;
        }

        if (!response || !response.ok || !response.body) continue;

        const rawContentType = (response.headers.get('content-type') ?? '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        if (!rawContentType.startsWith('image/')) continue;

        const declaredLength = Number(response.headers.get('content-length') ?? 0);
        if (declaredLength > MAX_IMAGE_BYTES) {
          res.status(413).json({ error: 'Image exceeds 15 MB limit', code: 'IMAGE_TOO_LARGE' });
          return;
        }

        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        let tooLarge = false;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          total += value.byteLength;
          if (total > MAX_IMAGE_BYTES) {
            tooLarge = true;
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
        }
        if (tooLarge) {
          res.status(413).json({ error: 'Image exceeds 15 MB limit', code: 'IMAGE_TOO_LARGE' });
          return;
        }
        if (total === 0) continue;

        const payload = Buffer.concat(chunks.map((c) => Buffer.from(c)));
        res.setHeader('Content-Type', rawContentType);
        res.setHeader('Content-Length', String(payload.byteLength));
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', 'sandbox');
        res.status(200).send(payload);
        return;
      }

      res.status(400).json({
        error:
          'Could not load image from Google Drive. Make sure sharing is set to "Anyone with the link" (Viewer) and the file is an image.',
        code: 'DRIVE_IMAGE_UNAVAILABLE',
      });
    } catch (err) {
      if (!res.headersSent) {
        if ((err as Error).name === 'AbortError') {
          res.status(504).json({ error: 'Timed out loading Google Drive image', code: 'TIMEOUT' });
        } else {
          res.status(502).json({ error: 'Failed to load Google Drive image', code: 'DRIVE_IMAGE_ERROR' });
        }
      }
    } finally {
      clearTimeout(timeout);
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
