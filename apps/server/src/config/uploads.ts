import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const AUDIO_UPLOAD_DIR = path.resolve(currentDir, '../../uploads/audio');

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
