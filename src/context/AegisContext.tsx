import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { UI_TRANSLATIONS, type UiStrings } from '../i18n/translations';
import { idbStore } from '../services/idbStore';
import { getMember2Service } from '../services/member2Bridge';
import { registerServiceWorker, requestBackgroundSync, type SwStatus } from '../services/swRegistration';
import type { Incident, LanguageCode, SyncBatchResult, SyncQueueItem } from '../shared/contracts';

interface AegisContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: UiStrings;
  isOnline: boolean;
  lowPowerMode: boolean;
  toggleLowPowerMode: () => void;
  incidents: Incident[];
  activeIncident: Incident | undefined;
  syncQueue: SyncQueueItem[];
  swStatus: SwStatus;
  lastSyncResult: SyncBatchResult | null;
  flushSyncNow: () => Promise<SyncBatchResult>;
  refreshData: () => Promise<void>;
}

const AegisContext = createContext<AegisContextValue | null>(null);

export const AegisProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [lowPowerMode, setLowPowerMode] = useState<boolean>(false);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [lastSyncResult, setLastSyncResult] = useState<SyncBatchResult | null>(null);
  const [swStatus, setSwStatus] = useState<SwStatus>({
    supported: false,
    registered: false,
    offlineReady: false,
    updateAvailable: false
  });

  const refreshData = useCallback(async () => {
    const svc = getMember2Service();
    const [incList, queueList] = await Promise.all([svc.listIncidents(), svc.getSyncQueue()]);
    setIncidents(incList);
    setSyncQueue(queueList);
  }, []);

  const flushSyncNow = useCallback(async (): Promise<SyncBatchResult> => {
    const svc = getMember2Service();
    const result = await svc.flushSyncQueue();
    setLastSyncResult(result);
    if (result.offlineBlocked) {
      await requestBackgroundSync();
    }
    await refreshData();
    return result;
  }, [refreshData]);

  useEffect(() => {
    void (async () => {
      const [savedLang, savedPower] = await Promise.all([
        idbStore.getMeta<LanguageCode>('language'),
        idbStore.getMeta<boolean>('lowPowerMode')
      ]);
      if (savedLang === 'en' || savedLang === 'hi' || savedLang === 'mr') {
        setLanguageState(savedLang);
      }
      if (typeof savedPower === 'boolean') {
        setLowPowerMode(savedPower);
      }
      await refreshData();
    })();

    const svc = getMember2Service();
    const unsubscribe = svc.subscribeToIncidents((updated) => {
      setIncidents(updated);
      void svc.getSyncQueue().then(setSyncQueue);
    });

    void registerServiceWorker(
      () => {
        void flushSyncNow();
      },
      (status) => setSwStatus(status)
    );

    const handleOnline = () => {
      setIsOnline(true);
      void flushSyncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushSyncNow, refreshData]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    void idbStore.setMeta('language', lang);
  }, []);

  const toggleLowPowerMode = useCallback(() => {
    setLowPowerMode((prev) => {
      const next = !prev;
      void idbStore.setMeta('lowPowerMode', next);
      return next;
    });
  }, []);

  const activeIncident = useMemo(
    () => incidents.find((i) => i.rescueStatus !== 'resolved') ?? incidents[0],
    [incidents]
  );

  const value = useMemo<AegisContextValue>(
    () => ({
      language,
      setLanguage,
      t: UI_TRANSLATIONS[language],
      isOnline,
      lowPowerMode,
      toggleLowPowerMode,
      incidents,
      activeIncident,
      syncQueue,
      swStatus,
      lastSyncResult,
      flushSyncNow,
      refreshData
    }),
    [
      language,
      setLanguage,
      isOnline,
      lowPowerMode,
      toggleLowPowerMode,
      incidents,
      activeIncident,
      syncQueue,
      swStatus,
      lastSyncResult,
      flushSyncNow,
      refreshData
    ]
  );

  return <AegisContext.Provider value={value}>{children}</AegisContext.Provider>;
};

export function useAegis(): AegisContextValue {
  const ctx = useContext(AegisContext);
  if (!ctx) {
    throw new Error('useAegis must be used inside AegisProvider');
  }
  return ctx;
}
