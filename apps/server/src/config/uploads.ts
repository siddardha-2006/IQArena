import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const AUDIO_UPLOAD_DIR = path.resolve(currentDir, '../../uploads/audio');
export const AUDIO_BUCKET_NAME = 'audioUploads';

export function ensureAudioUploadDir(): void {
  fs.mkdirSync(AUDIO_UPLOAD_DIR, { recursive: true });
}

export const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.webm': 'audio/webm',
  '.opus': 'audio/opus',
  '.wma': 'audio/x-ms-wma',
};

export function inferAudioExtension(originalName?: string, contentType?: string): string {
  const fromName = originalName ? path.extname(originalName).toLowerCase() : '';
  if (fromName && MIME_BY_EXT[fromName]) return fromName;

  const ct = (contentType ?? '').split(';')[0].trim().toLowerCase();
  const match = Object.entries(MIME_BY_EXT).find(([, mime]) => mime === ct);
  if (match) return match[0];

  if (ct === 'audio/x-m4a') return '.m4a';
  if (ct === 'audio/x-wav') return '.wav';
  if (ct === 'audio/x-flac') return '.flac';
  return '.mp3';
}

export function getAudioBucket(): mongoose.mongo.GridFSBucket {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('MongoDB connection is not initialized for GridFS audio storage');
  }
  return new mongoose.mongo.GridFSBucket(db, { bucketName: AUDIO_BUCKET_NAME });
}

export async function saveAudioToGridFS(params: {
  buffer: Buffer;
  filename: string;
  originalName: string;
  contentType: string;
}): Promise<{ id: string; filename: string; size: number }> {
  const bucket = getAudioBucket();
  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(params.filename, {
      metadata: {
        originalName: params.originalName,
        contentType: params.contentType,
      },
    });

    Readable.from(params.buffer)
      .pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => {
        resolve({
          id: uploadStream.id.toString(),
          filename: params.filename,
          size: params.buffer.length,
        });
      });
  });
}

export interface GridFSAudioFile {
  _id: mongoose.Types.ObjectId;
  filename: string;
  length: number;
  metadata?: {
    originalName?: string;
    contentType?: string;
  };
}

export async function findAudioInGridFS(filename: string): Promise<GridFSAudioFile | null> {
  const bucket = getAudioBucket();
  const files = await bucket.find({ filename }).limit(1).toArray();
  return (files[0] as GridFSAudioFile | undefined) ?? null;
}

export async function ensureAudioFileInGridFS(params: {
  buffer: Buffer;
  filename: string;
  originalName: string;
  contentType: string;
}): Promise<void> {
  const existing = await findAudioInGridFS(params.filename);
  if (!existing) {
    await saveAudioToGridFS(params);
  }
}
