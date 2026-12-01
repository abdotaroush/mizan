import { create } from "zustand";
import { DEFAULT_SETTINGS, type AppSettings } from "@/db/types";

export interface ToastState {
  /** Changes on every show so the view can restart its timer/animation. */
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
}

export type ToastInput = Omit<ToastState, "id">;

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
  /** Lightweight global snackbar (used for undo after delete). */
  toast: ToastState | null;
  showToast: (toast: ToastInput) => void;
  hideToast: () => void;
}

let toastSeq = 0;

export const useAppStore = create<AppState>((set) => ({
  revision: 0,
  bump: () => set((state) => ({ revision: state.revision + 1 })),
  settings: DEFAULT_SETTINGS,
  setSettings: (settings) => set({ settings }),
  ready: false,
  setReady: (ready) => set({ ready }),
  bootError: null,
  setBootError: (bootError) => set({ bootError }),
  toast: null,
  showToast: (toast) => set({ toast: { ...toast, id: (toastSeq += 1) } }),
  hideToast: () => set({ toast: null }),
}));

export function notifyDataChanged(): void {
  useAppStore.getState().bump();
}
