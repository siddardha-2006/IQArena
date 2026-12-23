import { create } from 'zustand';
import type {
  ActiveAttemptDTO,
  HandlerRoomDTO,
  LeaderboardEntryDTO,
  TeamStateDTO,
} from '@cdc/shared';

interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'danger' | 'warning';
  text: string;
}

interface GameUiState {
  connected: boolean;
  clockOffsetMs: number;
  teamState: TeamStateDTO | null;
  handlerState: HandlerRoomDTO | null;
  roomLeaderboard: LeaderboardEntryDTO[];
  lastResult: ActiveAttemptDTO | null;
  supersededMessage: string | null;
  toasts: ToastMessage[];
  setConnected: (connected: boolean) => void;
  syncServerTime: (serverTimeIso?: string) => void;
  setTeamState: (state: TeamStateDTO) => void;
  setHandlerState: (state: HandlerRoomDTO) => void;
  setRoomLeaderboard: (entries: LeaderboardEntryDTO[]) => void;
  setLastResult: (attempt: ActiveAttemptDTO | null) => void;
  setSupersededMessage: (msg: string | null) => void;
  pushToast: (tone: ToastMessage['tone'], text: string) => void;
  dismissToast: (id: string) => void;
  reset: () => void;
}

export const useGameStore = create<GameUiState>((set) => ({
  connected: false,
  clockOffsetMs: 0,
  teamState: null,
  handlerState: null,
  roomLeaderboard: [],
  lastResult: null,
  supersededMessage: null,
  toasts: [],
  setConnected: (connected) => set({ connected }),
  syncServerTime: (serverTimeIso) => {
    if (!serverTimeIso) return;
    const serverMs = new Date(serverTimeIso).getTime();
    if (!Number.isNaN(serverMs)) {
      set({ clockOffsetMs: serverMs - Date.now() });
    }
  },
  setTeamState: (teamState) => {
    const serverMs = new Date(teamState.serverTime).getTime();
    set({
      teamState,
      clockOffsetMs: Number.isNaN(serverMs) ? 0 : serverMs - Date.now(),
    });
  },
  setHandlerState: (handlerState) => {
    const serverMs = new Date(handlerState.serverTime).getTime();
    set({
      handlerState,
      roomLeaderboard: handlerState.leaderboard,
      clockOffsetMs: Number.isNaN(serverMs) ? 0 : serverMs - Date.now(),
    });
  },
  setRoomLeaderboard: (roomLeaderboard) => set({ roomLeaderboard }),
  setLastResult: (lastResult) => set({ lastResult }),
  setSupersededMessage: (supersededMessage) => set({ supersededMessage }),
  pushToast: (tone, text) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, tone, text }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  reset: () =>
    set({
      teamState: null,
      handlerState: null,
      roomLeaderboard: [],
      lastResult: null,
      supersededMessage: null,
    }),
}));
