import { create } from 'zustand';
import type { AuthUserDTO } from '@cdc/shared';
import { apiFetch } from '../lib/api';
import { disconnectSocket } from '../lib/socket';

interface AuthState {
  user: AuthUserDTO | null;
  loading: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  error: null,
  hydrate: async () => {
    try {
      const data = await apiFetch<{ user: AuthUserDTO }>('/auth/me');
      set({ user: data.user, loading: false, error: null });
    } catch {
      set({ user: null, loading: false });
    }
  },
  login: async (username, password) => {
    set({ error: null });
    try {
      const data = await apiFetch<{ user: AuthUserDTO }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      set({ user: data.user, error: null });
    } catch (err) {
      set({ error: (err as Error).message });
      throw err;
    }
  },
  logout: async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      disconnectSocket();
      set({ user: null, error: null });
    }
  },
  clearError: () => set({ error: null }),
}));
