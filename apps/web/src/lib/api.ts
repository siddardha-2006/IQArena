import { extractGoogleDriveFileId } from '@cdc/shared';

export const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '/api').replace(/\/+$/, '');

// Origin used when resolving backend-hosted media paths like /api/uploads/audio/...
const API_ORIGIN = /^https?:\/\//i.test(API_BASE)
  ? API_BASE.replace(/\/api\/?$/i, '')
  : '';

export function resolveMediaUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/api/') && API_ORIGIN) {
    return `${API_ORIGIN}${url}`;
  }
  return url;
}

export function resolveImageUrl(url?: string): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed) return undefined;
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return resolveMediaUrl(`/api/uploads/drive-image/${encodeURIComponent(driveId)}`);
  }
  return resolveMediaUrl(trimmed);
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
    ...init,
  });

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `Request failed (${res.status})`, data?.code);
  }
  return data as T;
}

export function getExportUrl(type: 'teams' | 'answers' | 'transactions'): string {
  return `${API_BASE}/admin/export/${type}`;
}
