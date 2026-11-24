import { create } from "zustand";
import { DEFAULT_SETTINGS, type AppSettings } from "@/db/types";

interface AppState {
  /** Bumped after every successful write so query hooks re-run. */
  revision: number;
  bump: () => void;
  settings: AppSettings;
  setSettings: (settings: AppSettings) => void;
  /** True once the database is open, migrated and seeded. */
  ready: boolean;
  setReady: (ready: boolean) => void;
  bootError: string | null;
  setBootError: (message: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  revision: 0,
  bump: () => set((state) => ({ revision: state.revision + 1 })),
  settings: DEFAULT_SETTINGS,
  setSettings: (settings) => set({ settings }),
  ready: false,
  setReady: (ready) => set({ ready }),
  bootError: null,
  setBootError: (bootError) => set({ bootError }),
}));

export function notifyDataChanged(): void {
  useAppStore.getState().bump();
}
