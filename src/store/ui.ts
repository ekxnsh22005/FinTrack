import { create } from 'zustand';

export type Tab = 'log' | 'accounts' | 'owed' | 'insights';

/** Sync status shown in the unobtrusive indicator. */
export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error';

interface UIState {
  tab: Tab;
  setTab: (tab: Tab) => void;

  syncPhase: SyncPhase;
  lastSyncedAt: string | null;
  syncError: string | null;
  setSyncPhase: (phase: SyncPhase) => void;
  setLastSyncedAt: (ts: string) => void;
  setSyncError: (msg: string | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  tab: 'log',
  setTab: (tab) => set({ tab }),

  syncPhase: 'idle',
  lastSyncedAt: null,
  syncError: null,
  setSyncPhase: (syncPhase) =>
    set((s) => ({ syncPhase, syncError: syncPhase === 'error' ? s.syncError : null })),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
  setSyncError: (syncError) => set({ syncError }),
}));
