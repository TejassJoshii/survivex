import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { UI_TRANSLATIONS, type UiStrings } from '../i18n/translations';
import { getSharedBackendMode, getSharedDatabaseService, type SharedBackendMode } from '../member2';
import { shelterGridService } from '../member3';
import { setSimulatedOfflineMode } from '../services/deviceContext';
import { idbStore } from '../services/idbStore';
import { getMember2Service } from '../services/member2Bridge';
import { registerServiceWorker, requestBackgroundSync, type SwStatus } from '../services/swRegistration';
import { DEMO_ROLE_USERS } from '../shared/auth';
import type {
  AppUser,
  AuthRole,
  CommandDataService,
  EmergencyBroadcast,
  HazardZone,
  Incident,
  LanguageCode,
  ResourceUnit,
  ResponderMessage,
  RoadGraph,
  ShelterDetail,
  ShelterGridService,
  SyncBatchResult,
  SyncQueueItem
} from '../shared/contracts';

interface AegisContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: UiStrings;
  isOnline: boolean;
  simulatedBlackout: boolean;
  setSimulatedBlackout: (enabled: boolean) => void;
  lowPowerMode: boolean;
  toggleLowPowerMode: () => void;
  currentUser: AppUser;
  setUserRole: (role: AuthRole) => void;
  backendMode: SharedBackendMode;
  commandService: CommandDataService;
  gridService: ShelterGridService;
  incidents: Incident[];
  activeIncident: Incident | undefined;
  resources: ResourceUnit[];
  messages: ResponderMessage[];
  broadcasts: EmergencyBroadcast[];
  shelters: ShelterDetail[];
  hazards: HazardZone[];
  roadGraph: RoadGraph | null;
  syncQueue: SyncQueueItem[];
  swStatus: SwStatus;
  lastSyncResult: SyncBatchResult | null;
  flushSyncNow: () => Promise<SyncBatchResult>;
  refreshData: () => Promise<void>;
}

const AegisContext = createContext<AegisContextValue | null>(null);

export const AegisProvider: React.FC<{
  children: React.ReactNode;
  initialRole?: AuthRole;
}> = ({ children, initialRole = 'citizen' }) => {
  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [simulatedBlackout, setSimulatedBlackoutState] = useState<boolean>(false);
  const [lowPowerMode, setLowPowerMode] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<AppUser>(DEMO_ROLE_USERS[initialRole]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [resources, setResources] = useState<ResourceUnit[]>([]);
  const [messages, setMessages] = useState<ResponderMessage[]>([]);
  const [broadcasts, setBroadcasts] = useState<EmergencyBroadcast[]>([]);
  const [shelters, setShelters] = useState<ShelterDetail[]>([]);
  const [hazards, setHazards] = useState<HazardZone[]>([]);
  const [roadGraph, setRoadGraph] = useState<RoadGraph | null>(null);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [lastSyncResult, setLastSyncResult] = useState<SyncBatchResult | null>(null);
  const [swStatus, setSwStatus] = useState<SwStatus>({
    supported: false,
    registered: false,
    offlineReady: false,
    updateAvailable: false
  });

  const commandService = useMemo(() => getSharedDatabaseService(), []);
  const gridService = useMemo(() => shelterGridService, []);
  const backendMode = useMemo(() => getSharedBackendMode(), []);
  const incidentsEpochRef = useRef(0);

  const isOnline = browserOnline && !simulatedBlackout;

  const setSimulatedBlackout = useCallback((enabled: boolean) => {
    setSimulatedOfflineMode(enabled);
    setSimulatedBlackoutState(enabled);
  }, []);

  const refreshData = useCallback(async () => {
    const svc = getMember2Service();
    const startEpoch = incidentsEpochRef.current;
    const [incList, queueList, resList, msgList, bcList, shlList, hazList, graph] =
      await Promise.all([
        svc.listIncidents(),
        svc.getSyncQueue(),
        commandService.listResources(),
        commandService.listMessages(),
        commandService.listBroadcasts(),
        gridService.listShelters(),
        gridService.listHazards(),
        gridService.getRoadGraph()
      ]);
    if (incidentsEpochRef.current === startEpoch) {
      setIncidents(incList);
      setSyncQueue(queueList);
    }
    setResources(resList);
    setMessages(msgList);
    setBroadcasts(bcList);
    setShelters(shlList);
    setHazards(hazList);
    setRoadGraph(graph);
  }, [commandService, gridService]);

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
    const unsubIncidents = svc.subscribeToIncidents((updated) => {
      incidentsEpochRef.current += 1;
      setIncidents(updated);
      void svc.getSyncQueue().then(setSyncQueue);
    });
    const unsubResources = commandService.subscribeToResources(setResources);
    const unsubMessages = commandService.subscribeToMessages(setMessages);
    const unsubBroadcasts = commandService.subscribeToBroadcasts(setBroadcasts);
    const unsubShelters = gridService.subscribeToShelters(setShelters);
    const unsubHazards = gridService.subscribeToHazards(setHazards);
    const unsubGraph = gridService.subscribeToRoadGraph(setRoadGraph);

    void registerServiceWorker(
      () => {
        void flushSyncNow();
      },
      (status) => setSwStatus(status)
    );

    const handleOnline = () => {
      setBrowserOnline(true);
      void flushSyncNow();
    };
    const handleOffline = () => {
      setBrowserOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubIncidents();
      unsubResources();
      unsubMessages();
      unsubBroadcasts();
      unsubShelters();
      unsubHazards();
      unsubGraph();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [commandService, flushSyncNow, gridService, refreshData]);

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

  const setUserRole = useCallback((role: AuthRole) => {
    setCurrentUser(DEMO_ROLE_USERS[role]);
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
      simulatedBlackout,
      setSimulatedBlackout,
      lowPowerMode,
      toggleLowPowerMode,
      currentUser,
      setUserRole,
      backendMode,
      commandService,
      gridService,
      incidents,
      activeIncident,
      resources,
      messages,
      broadcasts,
      shelters,
      hazards,
      roadGraph,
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
      simulatedBlackout,
      setSimulatedBlackout,
      lowPowerMode,
      toggleLowPowerMode,
      currentUser,
      setUserRole,
      backendMode,
      commandService,
      gridService,
      incidents,
      activeIncident,
      resources,
      messages,
      broadcasts,
      shelters,
      hazards,
      roadGraph,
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
