import { create } from 'zustand';
import type { AuthUserDTO } from '@cdc/shared';
import { apiFetch } from '../lib/api';
import { disconnectSocket } from '../lib/socket';

interface AuthState {
  user: AuthUserDTO | null;
  loading: boolean;
  error: string | null;
  justLoggedIn: boolean;
  hydrate: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearLoginReveal: () => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  error: null,
  justLoggedIn: false,
  hydrate: async () => {
    try {
      const data = await apiFetch<{ user: AuthUserDTO }>('/auth/me');
      // Refreshing an existing session skips the login reveal intro
      set({ user: data.user, loading: false, error: null, justLoggedIn: false });
    } catch {
      set({ user: null, loading: false, justLoggedIn: false });
    }
  },
  login: async (username, password) => {
    set({ error: null });
    try {
      const data = await apiFetch<{ user: AuthUserDTO }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      // Trigger Coding Club logo reveal video before unveiling Admin, Handler, or Team page
      set({ user: data.user, error: null, justLoggedIn: true });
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
      set({ user: null, error: null, justLoggedIn: false });
    }
  },
  clearLoginReveal: () => set({ justLoggedIn: false }),
  clearError: () => set({ error: null }),
}));
