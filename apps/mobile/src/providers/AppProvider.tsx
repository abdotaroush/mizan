import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { localDateFromDate } from '@mizan/shared';
import { createDataLayer } from '../data';
import type { DataLayer } from '../data';
import { openExpoDatabase } from '../data/expoDatabase';
import { runMigrations } from '../data/migrations';
import { DEFAULT_SETTINGS } from '../data/repositories/settings';
import type { AppSettings } from '../data/types';

type Status = 'loading' | 'ready' | 'error';

interface AppContextValue {
  data: DataLayer;
  settings: AppSettings;
  reloadSettings: () => Promise<void>;
  updateSettings: (values: Partial<AppSettings>) => Promise<void>;
}

interface AppState {
  status: Status;
  message: string;
  retry: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);
const StateContext = createContext<AppState>({ status: 'loading', message: '', retry: () => {} });

// Open the database and run migrations at most once per JS runtime. React can
// mount the provider more than once (StrictMode, fast refresh, router remounts)
// and concurrent migration attempts would race on the same SQLite file.
let preparation: Promise<DataLayer> | null = null;

function prepareDataLayer(): Promise<DataLayer> {
  preparation ??= openAndPrepare().catch((error: unknown) => {
    preparation = null;
    throw error;
  });
  return preparation;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState('');
  const [data, setData] = useState<DataLayer | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    prepareDataLayer()
      .then(async (layer) => {
        const loaded = await layer.settings.getAll();
        if (cancelled) return;
        setData(layer);
        setSettings(loaded);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setMessage(error instanceof Error ? error.message : 'unknown error');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reloadSettings = useCallback(async () => {
    if (data) setSettings(await data.settings.getAll());
  }, [data]);

  const updateSettings = useCallback(
    async (values: Partial<AppSettings>) => {
      if (!data) return;
      await data.settings.setMany(values);
      setSettings(await data.settings.getAll());
    },
    [data],
  );

  const appValue = useMemo(
    () => (data ? { data, settings, reloadSettings, updateSettings } : null),
    [data, settings, reloadSettings, updateSettings],
  );
  const stateValue = useMemo(
    () => ({ status, message, retry: () => setAttempt((count) => count + 1) }),
    [status, message],
  );

  return (
    <StateContext.Provider value={stateValue}>
      <AppContext.Provider value={appValue}>{children}</AppContext.Provider>
    </StateContext.Provider>
  );
}

export function useAppState(): AppState {
  return useContext(StateContext);
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used after the database is ready');
  return value;
}

export function useAppSettings(): AppSettings {
  return useContext(AppContext)?.settings ?? DEFAULT_SETTINGS;
}

async function openAndPrepare(): Promise<DataLayer> {
  const database = await openExpoDatabase();
  await runMigrations(database);
  return createDataLayer(database, {
    newId: () => randomUUID(),
    now: () => Date.now(),
    today: () => localDateFromDate(new Date()),
  });
}
