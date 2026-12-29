import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { OfflineBanner } from './components/OfflineBanner';
import { AlertBanner, ActiveAlert } from './components/AlertBanner';
import { SettingsModal } from './components/SettingsModal';
import { FloatingAiChat } from './components/FloatingAiChat';
import { CodeViewerModal } from './components/CodeViewerModal';
import { SecurityVaultProvider } from './context/SecurityVaultContext';
import { SecurityUnlockModal } from './components/SecurityUnlockModal';

import { OverviewTab } from './components/tabs/OverviewTab';
const MonitoringTab = React.lazy(() => import('./components/tabs/MonitoringTab').then(m => ({ default: m.MonitoringTab })));
const ProcessesTab = React.lazy(() => import('./components/tabs/ProcessesTab').then(m => ({ default: m.ProcessesTab })));
const ServicesTab = React.lazy(() => import('./components/tabs/ServicesTab').then(m => ({ default: m.ServicesTab })));
const NetworkTab = React.lazy(() => import('./components/tabs/NetworkTab').then(m => ({ default: m.NetworkTab })));
const CommandsTab = React.lazy(() => import('./components/tabs/CommandsTab').then(m => ({ default: m.CommandsTab })));
const SystemTab = React.lazy(() => import('./components/tabs/SystemTab').then(m => ({ default: m.SystemTab })));
const AdGuardHomeTab = React.lazy(() => import('./components/tabs/AdGuardHomeTab').then(m => ({ default: m.AdGuardHomeTab })));
const DocumentationTab = React.lazy(() => import('./components/tabs/DocumentationTab').then(m => ({ default: m.DocumentationTab })));
const PingTab = React.lazy(() => import('./components/tabs/PingTab').then(m => ({ default: m.PingTab })));
const LogsTab = React.lazy(() => import('./components/tabs/LogsTab').then(m => ({ default: m.LogsTab })));
const N8nTab = React.lazy(() => import('./components/tabs/N8nTab').then(m => ({ default: m.N8nTab })));
const FilesTab = React.lazy(() => import('./components/tabs/FilesTab').then(m => ({ default: m.FilesTab })));
const SecurityTab = React.lazy(() => import('./components/tabs/SecurityTab').then(m => ({ default: m.SecurityTab })));
const CredentialsTab = React.lazy(() => import('./components/tabs/CredentialsTab').then(m => ({ default: m.CredentialsTab })));

const CamerasTab = React.lazy(() => import('./components/tabs/CamerasTab').then(m => ({ default: m.CamerasTab })));
const MikroTikTab = React.lazy(() => import('./components/tabs/MikroTikTab').then(m => ({ default: m.MikroTikTab })));
const BillsTab = React.lazy(() => import('./components/tabs/BillsTab').then(m => ({ default: m.BillsTab })));
const MoviesTab = React.lazy(() => import('./components/tabs/MoviesTab').then(m => ({ default: m.MoviesTab })));

import { LoginScreen } from './components/LoginScreen';
import { LogoutModal } from './components/LogoutModal';
import { getStoredAuth, saveAuthSession, clearAuthSession, touchAuthSession, setSessionLocked, AuthSession } from './services/authService';

import { 
  NavigationTab, 
  ConnectionStatus, 
  ApiServerResponse, 
  ApiStatusResponse, 
  ApiTemperatureResponse,
  ProcessItem, 
  ServiceItem, 
  HistoryPoint,
  AlertHistoryItem
} from './types';
import { apiService, NetworkTelemetry } from './services/api';
import { loadConfig, SERVER_IPV4 } from './config';

class TabErrorBoundary extends React.Component<
  { tabName: string; children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { tabName: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`Erro na aba ${this.props.tabName}:`, error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 rounded-2xl bg-[#1C1F24]/80 backdrop-blur-md border border-white/[0.12] shadow-[0_14px_36px_rgba(0,0,0,0.45)] text-[#F3F4F6] space-y-3 font-sans">
          <div className="flex items-center gap-2 text-[#FCA5A5] font-bold">
            <span className="w-3 h-3 rounded-full bg-[#F87171]" />
            <span className="text-base font-title">Falha ao exibir o módulo {this.props.tabName}</span>
          </div>
          <p className="text-xs text-[#D1D5DB] font-mono bg-white/[0.05] p-3 rounded-xl border border-white/[0.1]">
            {this.state.error?.message || 'Erro inesperado durante a renderização.'}
          </p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-4 py-2 rounded-xl bg-white/[0.16] text-white font-bold text-xs border border-white/[0.25] hover:bg-white/[0.24] transition-colors"
          >
            Recarregar aba
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const TabLoadingFallback: React.FC = () => (
  <div className="space-y-4 animate-pulse">
    <div className="h-24 rounded-2xl bg-white/[0.06] border border-white/[0.1]" />
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="h-20 rounded-2xl bg-white/[0.06] border border-white/[0.08]" />
      <div className="h-20 rounded-2xl bg-white/[0.06] border border-white/[0.08]" />
      <div className="h-20 rounded-2xl bg-white/[0.06] border border-white/[0.08]" />
      <div className="h-20 rounded-2xl bg-white/[0.06] border border-white/[0.08]" />
    </div>
    <div className="h-64 rounded-2xl bg-white/[0.06] border border-white/[0.08]" />
  </div>
);


const TAB_PATHS: Record<NavigationTab, string> = {
  overview: '/visao-geral',
  monitoring: '/monitoramento',
  cameras: '/cameras',
  mikrotik: '/mikrotik',
  files: '/arquivos',
  security: '/seguranca',
  credentials: '/credenciais',
  processes: '/processos',
  services: '/servicos',
  network: '/rede',
  adguard: '/adguard',
  ping: '/ping',
  logs: '/logs',
  n8n: '/n8n',
  commands: '/terminal',
  system: '/sistema',
  documentation: '/documentacao',
  bills: '/contas',
  movies: '/filmes',
};
const PATH_TO_TAB: Record<string, NavigationTab> = Object.entries(TAB_PATHS).reduce((acc, [k,v]) => { acc[v]=k as NavigationTab; return acc; }, {} as Record<string,NavigationTab>);
function tabFromPath(pathname: string): NavigationTab | null {
  const p = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_TAB[p] || null;
}
const INTENDED_PATH_KEY = 'server_panel_intended_path_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavigationTab>(() => tabFromPath(window.location.pathname) || 'overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isCodeViewerOpen, setIsCodeViewerOpen] = useState<boolean>(false);

  // Authentication Session State (Sessão salva no localStorage / autenticada via /api/auth/verify)
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => getStoredAuth());
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState<boolean>(false);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);

  const navigateToTab = useCallback((tab: NavigationTab) => {
    setActiveTab(tab);
    const target = TAB_PATHS[tab] || '/visao-geral';
    if (window.location.pathname !== target) {
      window.history.pushState({ tab }, '', target);
    }
  }, []);

  // Keep tab in sync with browser back/forward and direct URL
  useEffect(() => {
    const onPop = () => {
      const t = tabFromPath(window.location.pathname);
      if (t) {
        setActiveTab(t);
      } else if (authSession?.authenticated) {
        // rota manual inválida enquanto autenticado -> visão geral
        navigateToTab('overview');
      } else {
        // não autenticado em rota qualquer -> login
        if (window.location.pathname !== '/login') {
          window.history.replaceState({ auth: 'login' }, '', '/login');
        }
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [authSession?.authenticated, navigateToTab]);


  // Connection & Telemetry State
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [isStaleData, setIsStaleData] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);
  const [isInitialLoad, setIsInitialLoad] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Telemetry Data (100% Real from API)
  const [serverData, setServerData] = useState<ApiServerResponse | null>(null);
  const [statusData, setStatusData] = useState<ApiStatusResponse | null>(null);
  const [temperatureData, setTemperatureData] = useState<ApiTemperatureResponse>({ disponivel: false, sensores: [] });
  const [processesData, setProcessesData] = useState<ProcessItem[]>([]);
  const [servicesData, setServicesData] = useState<ServiceItem[]>([]);
  const [networkData, setNetworkData] = useState<NetworkTelemetry | null>(null);

  // Histórico em memória de até 120 pontos persistido em sessionStorage (sobrevive ao F5)
  const [history, setHistory] = useState<HistoryPoint[]>(() => {
    try {
      const raw = sessionStorage.getItem('server_panel_history_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Histórico das últimas 20 ocorrências de alertas na sessão
  const [alertHistory, setAlertHistory] = useState<AlertHistoryItem[]>(() => {
    try {
      const raw = sessionStorage.getItem('server_panel_alerts_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Polling control refs
  const isPollingBusyRef = useRef<boolean>(false);
  const pollTimerRef = useRef<any>(null);
  const hasReceivedDataRef = useRef<boolean>(false);
  const consecutiveFailuresRef = useRef<number>(0);
  const consecutiveAuthFailuresRef = useRef<number>(0);
  const [serverTimeOffsetMs, setServerTimeOffsetMs] = useState<number>(0);
  const serverTimeOffsetRef = useRef<number>(0);
  const [currentConfig, setCurrentConfig] = useState(loadConfig());
  const [dismissedAlerts, setDismissedAlerts] = useState<Record<string, number>>({});

  // Reload config when settings are modified
  const handleConfigSaved = () => {
    setCurrentConfig(loadConfig());
  };

  // Compute active alerts for CPU, RAM, and Temperature based on configured thresholds
  const activeAlerts: ActiveAlert[] = React.useMemo(() => {
    if (connectionStatus !== 'connected' || !serverData) return [];

    const alerts: ActiveAlert[] = [];
    const cpuThresh = currentConfig.cpuThreshold ?? 80;
    const ramThresh = currentConfig.ramThreshold ?? 85;
    const tempThresh = currentConfig.tempThreshold ?? 75;

    const cpuVal = serverData?.cpu?.uso_percentual ?? 0;
    const ramVal = serverData?.memoria?.uso_percentual ?? 0;
    
    // Resolve temperature from dedicated endpoint or server object
    const tempSensor = (temperatureData?.disponivel && temperatureData?.sensores?.[0]) 
      ? temperatureData.sensores[0]
      : (serverData?.temperatura?.disponivel && serverData?.temperatura?.sensores?.[0])
      ? serverData.temperatura.sensores[0]
      : null;
    const tempVal = tempSensor ? tempSensor.temperatura_c : null;

    // CPU Alert
    if (cpuVal >= cpuThresh && (!dismissedAlerts['cpu'] || Date.now() - dismissedAlerts['cpu'] > 60000)) {
      alerts.push({
        id: 'cpu',
        level: cpuVal >= 90 ? 'critical' : 'warning',
        title: 'Alto Consumo de Processador (CPU)',
        message: `A carga de processamento atingiu ${cpuVal.toFixed(1)}%, ultrapassando o limite de ${cpuThresh}%.`,
        value: `${cpuVal.toFixed(1)}%`,
        threshold: `${cpuThresh}%`,
        tabTarget: 'processes'
      });
    }

    // RAM Alert
    if (ramVal >= ramThresh && (!dismissedAlerts['ram'] || Date.now() - dismissedAlerts['ram'] > 60000)) {
      alerts.push({
        id: 'ram',
        level: ramVal >= 92 ? 'critical' : 'warning',
        title: 'Memória RAM Elevada',
        message: `O uso de memória RAM está em ${ramVal.toFixed(1)}% (${(serverData?.memoria?.usada_gb ?? 0).toFixed(1)} GB usados de ${(serverData?.memoria?.total_gb ?? 0).toFixed(1)} GB).`,
        value: `${ramVal.toFixed(1)}%`,
        threshold: `${ramThresh}%`,
        tabTarget: 'processes'
      });
    }

    // Temperature Alert
    if (tempVal !== null && tempVal >= tempThresh && (!dismissedAlerts['temp'] || Date.now() - dismissedAlerts['temp'] > 60000)) {
      alerts.push({
        id: 'temp',
        level: tempVal >= 85 ? 'critical' : 'warning',
        title: 'Temperatura Elevada do Servidor',
        message: `O sensor ${tempSensor?.nome || tempSensor?.sensor || 'CPU'} registrou ${tempVal.toFixed(1)}°C, acima do limiar seguro de ${tempThresh}°C.`,
        value: `${tempVal.toFixed(1)}°C`,
        threshold: `${tempThresh}°C`,
        tabTarget: 'monitoring'
      });
    }

    return alerts;
  }, [connectionStatus, serverData, temperatureData, currentConfig, dismissedAlerts]);

  // Registra novas ocorrências no histórico de alertas da sessão
  useEffect(() => {
    if (activeAlerts.length > 0) {
      setAlertHistory(prev => {
        const nowStr = new Date().toLocaleTimeString('pt-BR');
        const additions: AlertHistoryItem[] = [];
        activeAlerts.forEach(a => {
          const already = prev.find(p => p.type === a.id && p.value === a.value);
          if (!already) {
            additions.push({
              id: `${a.id}-${Date.now()}`,
              type: a.id,
              level: a.level,
              title: a.title,
              message: a.message,
              value: a.value,
              threshold: a.threshold,
              timestamp: nowStr
            });
          }
        });
        if (additions.length === 0) return prev;
        const next = [...additions, ...prev].slice(0, 20);
        try {
          sessionStorage.setItem('server_panel_alerts_v1', JSON.stringify(next));
        } catch {}
        return next;
      });
    }
  }, [activeAlerts]);

  const handleDismissAlert = (id: string) => {
    setDismissedAlerts(prev => ({ ...prev, [id]: Date.now() }));
  };

  const handleClearAlertHistory = () => {
    setAlertHistory([]);
    sessionStorage.removeItem('server_panel_alerts_v1');
  };

  // Helper to record history points (mantém até 120 pontos com horário sincronizado ao servidor)
  const recordHistory = useCallback((
    server: ApiServerResponse | null, 
    net: NetworkTelemetry | null, 
    tempResp?: ApiTemperatureResponse | null
  ) => {
    const rawTs = server?.uptime?.current_time || server?.timestamp;
    const parsedServerMs = rawTs ? Date.parse(rawTs) : NaN;
    const effectiveMs = Number.isFinite(parsedServerMs)
      ? parsedServerMs
      : Date.now() + serverTimeOffsetRef.current;

    const tz = server?.sistema?.timezone;
    let timeStr: string;
    try {
      timeStr = new Date(effectiveMs).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        ...(tz ? { timeZone: tz } : {})
      });
    } catch {
      timeStr = new Date(effectiveMs).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }

    const cpu = server?.cpu?.uso_percentual ?? 0;
    const cores = Array.isArray(server?.cpu?.nucleos_uso)
      ? server.cpu.nucleos_uso.map(v => Number(v) || 0)
      : undefined;
    const ram = server?.memoria?.uso_percentual ?? 0;
    const tempSensors = tempResp?.sensores?.length ? tempResp.sensores : (server?.temperatura?.sensores || []);
    const cpuTempSensor = tempSensors.find((s: any) => /package|tctl|tctl|cpu|core 0/i.test(String(s?.nome || s?.name || ''))) || tempSensors.find((s: any) => s?.isCore || /core/i.test(String(s?.nome || s?.name || ''))) || tempSensors[0];
    const temp = Number((cpuTempSensor as any)?.temperatura_c ?? (cpuTempSensor as any)?.temp ?? 0) || 0;
    const netDown = net?.downloadSpeedBytes ? (net.downloadSpeedBytes / 1024) : 0;
    const netUp = net?.uploadSpeedBytes ? (net.uploadSpeedBytes / 1024) : 0;

    setHistory(prev => {
      const point: HistoryPoint = {
        time: timeStr,
        timestamp: effectiveMs,
        cpu,
        ...(cores && cores.length > 0 ? { cores } : {}),
        ram,
        temp,
        diskRead: 0,
        diskWrite: 0,
        netDown,
        netUp
      };
      const updated = [...prev, point];
      const trimmed = updated.length > 120 ? updated.slice(updated.length - 120) : updated;
      try {
        sessionStorage.setItem('server_panel_history_v1', JSON.stringify(trimmed));
      } catch {
        try {
          sessionStorage.setItem('server_panel_history_v1', JSON.stringify(trimmed.slice(-60)));
        } catch {
          // Quota de armazenamento do navegador esgotada
        }
      }
      return trimmed;
    });
  }, []);

  // Centralized polling execution com proteção anti-flapping (dampening)
  const executePoll = useCallback(async () => {
    // Evita requisições concorrentes sobrepostas
    if (isPollingBusyRef.current) return;

    // Se não estiver autenticado, não faz polling
    const currentAuth = getStoredAuth();
    if (!currentAuth || !currentAuth.authenticated) {
      return;
    }

    isPollingBusyRef.current = true;

    try {
      const result = await apiService.fetchFullTelemetry();

      if (result.success) {
        hasReceivedDataRef.current = true;
        consecutiveFailuresRef.current = 0;
        consecutiveAuthFailuresRef.current = 0;

        const rawTs = result.server?.uptime?.current_time || result.server?.timestamp;
        const parsedServerMs = rawTs ? Date.parse(rawTs) : NaN;
        if (Number.isFinite(parsedServerMs)) {
          const offset = parsedServerMs - Date.now();
          serverTimeOffsetRef.current = offset;
          setServerTimeOffsetMs(offset);
        }

        setServerData(result.server);
        setStatusData(result.status);
        setTemperatureData(result.temperature);
        setProcessesData(result.processes);
        setServicesData(result.services);
        setNetworkData(result.network);

        recordHistory(result.server, result.network, result.temperature);

        setConnectionStatus('connected');
        setIsStaleData(false);
        setErrorMessage(undefined);
        setIsInitialLoad(false);
      } else {
        const isAuthError = result.errorMessage?.includes('401') || result.errorMessage?.includes('Sessão expirada');
        if (isAuthError) {
          consecutiveAuthFailuresRef.current += 1;
          if (consecutiveAuthFailuresRef.current >= 4) {
            clearAuthSession();
            setAuthSession(null);
            setLogoutNotice('Sua sessão expirou ou as credenciais foram alteradas no servidor. Por favor, autentique-se novamente.');
            return;
          }
        }

        consecutiveFailuresRef.current += 1;

        if (result.errorMessage?.includes('429')) {
          if (hasReceivedDataRef.current) {
            setIsStaleData(true);
          }
          return;
        }

        // Anti-flapping: se já tínhamos dados recebidos e falhou apenas 1 ou 2 ciclos,
        // preservamos a interface no estado conectado com aviso de dados em cache (isStaleData),
        // evitando que a tela fique caindo e voltando a cada oscilação de rede!
        if (hasReceivedDataRef.current && consecutiveFailuresRef.current < 3) {
          setIsStaleData(true);
        } else {
          setConnectionStatus('disconnected');
          setErrorMessage(result.errorMessage || 'Falha de comunicação com o servidor');
          if (hasReceivedDataRef.current) {
            setIsStaleData(true);
          } else {
            setIsInitialLoad(true);
          }
        }
      }
    } catch (err: any) {
      const isAuthError = err.statusCode === 401 || err.message?.includes('401');
      if (isAuthError) {
        consecutiveAuthFailuresRef.current += 1;
        if (consecutiveAuthFailuresRef.current >= 4) {
          clearAuthSession();
          setAuthSession(null);
          setLogoutNotice('Sessão expirada ou não autorizada. Faça login novamente.');
          return;
        }
      }

      consecutiveFailuresRef.current += 1;

      if (err.statusCode === 429 || err.message?.includes('429')) {
        if (hasReceivedDataRef.current) {
          setIsStaleData(true);
        }
        return;
      }

      // Anti-flapping: tolera até 2 falhas esporádicas mantendo dados na tela
      if (hasReceivedDataRef.current && consecutiveFailuresRef.current < 3) {
        setIsStaleData(true);
      } else {
        setConnectionStatus('disconnected');
        setErrorMessage(err.message || 'Falha de comunicação com o servidor');
        if (hasReceivedDataRef.current) {
          setIsStaleData(true);
        }
      }
    } finally {
      isPollingBusyRef.current = false;
    }
  }, [recordHistory]);

  // Login handler
  const handleLoginSuccess = (user: string, role?: 'admin' | 'user') => {
    const session = getStoredAuth();
    if (session && role) {
      session.role = role;
      saveAuthSession(session, Boolean((session as any).remember));
    }
    const s = session || getStoredAuth();
    setAuthSession(s);
    setLogoutNotice(null);
    setIsInitialLoad(true);
    try {
      const intended = sessionStorage.getItem(INTENDED_PATH_KEY);
      sessionStorage.removeItem(INTENDED_PATH_KEY);
      const intendedTab = intended ? tabFromPath(intended) : null;
      if (intendedTab) {
        setActiveTab(intendedTab);
        window.history.replaceState({ tab: intendedTab }, '', TAB_PATHS[intendedTab]);
      } else {
        // caminho desconhecido ou ausente: vai para visão geral (evita erro/página inválida)
        const targetTab = (intended && intended !== '/login') ? activeTab : 'overview';
        const safeTab = TAB_PATHS[targetTab] ? targetTab : 'overview';
        setActiveTab(safeTab);
        const target = TAB_PATHS[safeTab] || '/visao-geral';
        window.history.replaceState({ tab: safeTab }, '', target);
      }
    } catch {
      setActiveTab('overview');
      window.history.replaceState({ tab: 'overview' }, '', '/visao-geral');
    }
    setTimeout(() => { executePoll(); }, 100);
  };

  // Logout handler
  const handleConfirmLogout = () => {
    clearAuthSession();
    setAuthSession(null);
    hasReceivedDataRef.current = false;
    consecutiveFailuresRef.current = 0;
    setIsLogoutModalOpen(false);
    setServerData(null);
    setStatusData(null);
    setConnectionStatus('connecting');
    setLogoutNotice('Sessão encerrada com sucesso no servidor. Faça login para continuar.');
  };

  // Listener para evento 401 unificado (sessão expirada)
  useEffect(() => {
    const handleUnauthorized = (e: any) => {
      setAuthSession(null);
      setLogoutNotice(e.detail?.message || 'Sua sessão expirou. Por favor, autentique-se novamente.');
    };
    window.addEventListener('server-panel:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('server-panel:unauthorized', handleUnauthorized);
  }, []);


  // Auto logout por inatividade (10 minutos) - desativado se sessão travada
  useEffect(() => {
    if (!authSession?.authenticated || authSession?.locked) return;
    let timer: any = null;
    const reset = () => {
      touchAuthSession();
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        clearAuthSession();
        setAuthSession(null);
        setLogoutNotice('Sessão expirada por inatividade (10 minutos). Faça login novamente.');
      }, 10 * 60 * 1000);
    };
    const events = ['mousemove','mousedown','keydown','touchstart','scroll','click'];
    events.forEach(e => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { if (timer) clearTimeout(timer); events.forEach(e => window.removeEventListener(e, reset)); };
  }, [authSession?.authenticated, authSession?.locked]);

  // Polling com Backoff Exponencial e Pausa Inteligente em document.hidden
  const scheduleNextPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (document.hidden) return;

    let delay = Math.max(2500, (currentConfig.refreshIntervalSeconds || 3) * 1000);
    if (consecutiveFailuresRef.current > 0) {
      // 2.5s -> 5s -> 10s -> 20s -> máx 30s
      delay = Math.min(2500 * Math.pow(2, Math.min(consecutiveFailuresRef.current - 1, 4)), 30000);
    }

    pollTimerRef.current = setTimeout(async () => {
      await executePoll();
      scheduleNextPoll();
    }, delay);
  }, [currentConfig.refreshIntervalSeconds, executePoll]);

  // Ensure URL matches tab when authenticated (rota inválida/manual -> visão geral)
  useEffect(() => {
    if (authSession?.authenticated) {
      const current = tabFromPath(window.location.pathname);
      if (!current) {
        navigateToTab('overview');
        return;
      }
      const target = TAB_PATHS[activeTab] || '/visao-geral';
      if (window.location.pathname !== target) window.history.replaceState({tab:activeTab}, '', target);
    }
  }, [authSession?.authenticated, activeTab, navigateToTab]);

  // Periodic polling hook & visibilitychange listener
  useEffect(() => {
    executePoll();
    scheduleNextPoll();

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (pollTimerRef.current) {
          clearTimeout(pollTimerRef.current);
          pollTimerRef.current = null;
        }
      } else {
        // Retomou: executa atualização imediata e reativa o timer
        executePoll();
        scheduleNextPoll();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [executePoll, scheduleNextPoll]);

  // Manual refresh handler
  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await executePoll();
    scheduleNextPoll();
    setIsRefreshing(false);
  };

  // Extract friendly hostname and IP
  const hostname = serverData?.sistema?.hostname || serverData?.servidor || statusData?.servidor || 'Servidor';
  const liveIpv4 =
    networkData?.primaryIp ||
    networkData?.interfaces?.find((i) => {
      const addr = i.ipv4 || i.ip;
      return addr && !addr.startsWith('127.') && addr !== '--' && addr !== 'N/D';
    })?.ipv4;
  const serverIp = (liveIpv4 && liveIpv4 !== '--' && liveIpv4 !== 'N/D') ? liveIpv4 : SERVER_IPV4;

  // Format uptime for header
  const uptimeFormatted = serverData?.uptime 
    ? `${serverData.uptime.dias}d ${serverData.uptime.horas}h ${serverData.uptime.minutos}m`
    : statusData?.uptime 
    ? `${statusData.uptime.dias}d ${statusData.uptime.horas}h` 
    : '';

  const currentUserRole: 'admin' | 'user' = authSession?.role === 'user' ? 'user' : 'admin';

  // Se não houver sessão ativa autenticada, exibe a tela de login
  if (!authSession || !authSession.authenticated) {
    try {
      const p = window.location.pathname || '/';
      const t = tabFromPath(p);
      if (t) {
        sessionStorage.setItem(INTENDED_PATH_KEY, TAB_PATHS[t]);
      } else if (p !== '/' && p !== '/login') {
        // caminho digitado manualmente/desconhecido: guarda para tentativa pós-login
        sessionStorage.setItem(INTENDED_PATH_KEY, p);
      }
      // normaliza a barra para /login (evita exibir rotas internas/dados no path)
      if (window.location.pathname !== '/login') {
        window.history.replaceState({ auth: 'login' }, '', '/login');
      }
    } catch {}
    return (
      <LoginScreen
        onLoginSuccess={handleLoginSuccess}
        logoutNotice={logoutNotice}
      />
    );
  }

  return (
    <SecurityVaultProvider>
      <div className="h-screen bg-transparent text-[#F3F4F6] flex flex-col font-sans select-text relative overflow-hidden">

      {/* Top Header spans full screen width */}
      <Header
        connectionStatus={connectionStatus}
        isStaleData={isStaleData}
        hostname={hostname}
        serverIp={serverIp}
        uptimeFormatted={uptimeFormatted}
        isRefreshing={isRefreshing}
        onManualRefresh={handleManualRefresh}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onToggleMobileMenu={() => setMobileMenuOpen(prev => !prev)}
        currentTab={activeTab}
        errorMessage={errorMessage}
        activeAlertsCount={activeAlerts.length}
        currentUser={authSession?.user}
        onLogout={() => setIsLogoutModalOpen(true)}
        sessionLocked={Boolean(authSession?.locked)}
        onToggleLock={() => { const s = setSessionLocked(!authSession?.locked); if (s) setAuthSession({ ...s }); }}
      />

      {/* Main Layout Area: Sidebar (Left) + Content (Right) */}
      <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
        <Sidebar
          currentTab={activeTab}
          onSelectTab={(tab) => {
            navigateToTab(tab);
            setMobileMenuOpen(false);
          }}
          isOpenMobile={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          connectionStatus={connectionStatus}
          hostname={hostname}
          serverIp={serverIp}
          onOpenSettings={() => setIsSettingsOpen(true)}
          currentUser={authSession?.user}
          currentUserRole={currentUserRole}
          onLogout={() => setIsLogoutModalOpen(true)}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <main className="flex-1 min-h-0 overflow-y-auto w-full max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-3 sm:py-5 space-y-3 sm:space-y-4 pb-28">
            {/* System Resource Alerts Banner (CPU, RAM, Temp) */}
            <AlertBanner
              alerts={activeAlerts}
              alertHistory={alertHistory}
              onDismissAlert={handleDismissAlert}
              onClearAlertHistory={handleClearAlertHistory}
              onSelectTab={navigateToTab}
            />

            {/* Offline Banner when telemetry server is unreachable (only on server tabs) */}
            {connectionStatus !== 'connected' && 
             activeTab !== 'adguard' && 
             activeTab !== 'ping' &&
             activeTab !== 'files' &&
             activeTab !== 'logs' &&
             activeTab !== 'n8n' &&
             activeTab !== 'cameras' &&
             activeTab !== 'commands' && 
             activeTab !== 'documentation' &&
             activeTab !== 'bills' &&
             activeTab !== 'movies' && (
              <OfflineBanner
                serverIp={serverIp}
                apiUrl="/api/system"
                errorMessage={errorMessage}
                onRetry={handleManualRefresh}
                onOpenSettings={() => setIsSettingsOpen(true)}
                onOpenCodeViewer={() => setIsCodeViewerOpen(true)}
                isInitialLoad={false}
              />
            )}

            <div key={activeTab} className="animate-tab-enter">
            {/* Overview Tab (Initial Tab - Renderizado diretamente sem lazy) */}
            {activeTab === 'overview' && (
              <OverviewTab
                server={serverData}
                status={statusData}
                temperature={temperatureData}
                network={networkData}
                history={history}
                isConnected={connectionStatus === 'connected'}
                isStaleData={isStaleData}
                serverIp={serverIp}
                serverTimeOffsetMs={serverTimeOffsetMs}
                onSelectTab={navigateToTab}
              />
            )}

            {/* Outras abas protegidas por Suspense + ErrorBoundary independente */}
            {activeTab === 'monitoring' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Monitoramento">
                  <MonitoringTab
                    server={serverData}
                    temperature={temperatureData}
                    network={networkData}
                    history={history}
                    isConnected={connectionStatus === 'connected'}
                    isStaleData={isStaleData}
                  />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'adguard' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="AdGuard Home">
                  <AdGuardHomeTab userRole={currentUserRole} />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'ping' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Ping & Latência">
                  <PingTab />
                </TabErrorBoundary>
              </Suspense>
            )}


            {activeTab === 'cameras' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Câmeras">
                  <CamerasTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'mikrotik' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="MikroTik">
                  <MikroTikTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'files' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Arquivos">
                  <FilesTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'security' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Segurança & Ataques">
                  <SecurityTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'credentials' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Credenciais & Variáveis">
                  <CredentialsTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'processes' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Processos">
                  <ProcessesTab
                    processes={processesData}
                    isLoading={connectionStatus === 'connecting'}
                    onRefresh={handleManualRefresh}
                    isRefreshing={isRefreshing}
                    isStaleData={isStaleData}
                  />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'services' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Serviços">
                  <ServicesTab
                    services={servicesData}
                    isLoading={connectionStatus === 'connecting'}
                    onRefresh={handleManualRefresh}
                    isRefreshing={isRefreshing}
                    isStaleData={isStaleData}
                  />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'network' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Rede & MAC">
                  <NetworkTab
                    network={networkData}
                    history={history}
                    isLoading={connectionStatus === 'connecting'}
                    isStaleData={isStaleData}
                  />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'logs' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Logs do Sistema">
                  <LogsTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'n8n' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="n8n Workflows">
                  <N8nTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'commands' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Terminal & Shell">
                  <CommandsTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'system' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Sistema">
                  <SystemTab
                    server={serverData}
                    serverIp={serverIp}
                    serverTimeOffsetMs={serverTimeOffsetMs}
                    isConnected={connectionStatus === 'connected'}
                    onOpenCodeViewer={() => setIsCodeViewerOpen(true)}
                  />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'bills' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Contas a Pagar">
                  <BillsTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'movies' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Filmes">
                  <MoviesTab />
                </TabErrorBoundary>
              </Suspense>
            )}

            {activeTab === 'documentation' && (
              <Suspense fallback={<TabLoadingFallback />}>
                <TabErrorBoundary tabName="Documentação">
                  <DocumentationTab />
                </TabErrorBoundary>
              </Suspense>
            )}
            </div>
          </main>

          {/* Corporate Footer */}
          <footer className="mt-auto border-t border-white/[0.1] pt-3 pb-[max(5rem,calc(4.5rem+env(safe-area-inset-bottom)))] sm:pb-3 px-3 sm:px-4 lg:px-6 text-xs text-[#A1A7B3] font-mono bg-[#121418]/75 backdrop-blur-md">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-medium text-[#F3F4F6]">
                <span className="w-2 h-2 rounded-full bg-[#D1D5DB]" />
                samuelserver
              </span>
              <div className="flex items-center gap-3 flex-wrap justify-center">
                <button 
                  onClick={() => setIsCodeViewerOpen(true)} 
                  className="min-h-[40px] sm:min-h-0 text-[#E5E7EB] hover:underline font-semibold transition-colors py-1.5 px-2"
                >
                  Scripts da API
                </button>
                <span className="text-white/25 font-bold">|</span>
                <button 
                  onClick={() => setIsSettingsOpen(true)} 
                  className="min-h-[40px] sm:min-h-0 text-[#D1D5DB] hover:text-white font-semibold transition-colors py-1.5 px-2"
                >
                  Configurações
                </button>
              </div>
            </div>
          </footer>
        </div>
      </div>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSaved={() => {
          handleConfigSaved();
          handleManualRefresh();
        }}
      />

      {/* Code Viewer Modal */}
      <CodeViewerModal
        isOpen={isCodeViewerOpen}
        onClose={() => setIsCodeViewerOpen(false)}
        serverIp={serverIp}
      />

      {/* Security Unlock Modal for Vault Protected Passwords */}
      <SecurityUnlockModal />

      {/* Chat IA flutuante (contexto por aba) */}
      <FloatingAiChat activeTab={activeTab} onNavigate={navigateToTab} />

      {/* Logout Modal */}
      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirmLogout={handleConfirmLogout}
        session={authSession}
        serverIp={serverIp}
      />
    </div>
  </SecurityVaultProvider>
);
}
