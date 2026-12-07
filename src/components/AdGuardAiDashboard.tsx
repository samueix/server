import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  Sparkles, 
  RefreshCw, 
  Search, 
  Filter, 
  ExternalLink, 
  Clock, 
  Server, 
  Radio, 
  AlertTriangle, 
  CheckCircle2, 
  Building2, 
  Database, 
  Layers, 
  Users, 
  Activity, 
  SlidersHorizontal,
  ChevronRight,
  TrendingDown,
  Info,
  Lock,
  Wifi,
  WifiOff,
  Settings,
  Key,
  Check,
  X
} from 'lucide-react';
import { DomainAnalysisResult, AdGuardQueryItem, AdGuardDirectStatus } from '../types';
import { adguardAiService, AdGuardStatsResponse, AdGuardStatusResponse } from '../services/adguardAiApi';
import { adguardDirectClient } from '../services/adguardDirectClient';
import { DomainDetailModal } from './DomainDetailModal';

type FilterCategory = 
  | 'TODOS' 
  | 'PUBLICIDADE' 
  | 'RASTREAMENTO' 
  | 'TELEMETRIA' 
  | 'ANALYTICS' 
  | 'MALWARE' 
  | 'PHISHING' 
  | 'OUTROS';

export const AdGuardAiDashboard: React.FC = () => {
  // Direct client status (CONNECTED, CONNECTING, OFFLINE)
  const [directStatus, setDirectStatus] = useState<AdGuardDirectStatus>(adguardDirectClient.getStatus());

  // Data states
  const [stats, setStats] = useState<AdGuardStatsResponse>(adguardDirectClient.getStats());
  const [status, setStatus] = useState<AdGuardStatusResponse | null>(null);
  const [domains, setDomains] = useState<DomainAnalysisResult[]>([]);
  const [queryLogs, setQueryLogs] = useState<AdGuardQueryItem[]>(adguardDirectClient.getQueryLogs());
  const [activeTabSubView, setActiveTabSubView] = useState<'blocked_domains' | 'query_stream'>('blocked_domains');

  // Loading & Polling states
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isAnalyzingBatch, setIsAnalyzingBatch] = useState<boolean>(false);
  const [analyzingDomains, setAnalyzingDomains] = useState<Record<string, boolean>>({});
  const [aiAnalysisWarning, setAiAnalysisWarning] = useState<boolean>(false);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(1);
  const [lastUpdated, setLastUpdated] = useState<string>('--:--:--');
  const [prevQueriesCount, setPrevQueriesCount] = useState<number>(stats?.num_dns_queries || 0);
  const [hasNewQueryPing, setHasNewQueryPing] = useState<boolean>(false);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<FilterCategory>('TODOS');
  const [selectedDomainForDetail, setSelectedDomainForDetail] = useState<DomainAnalysisResult | null>(null);

  // Settings / Diagnostics Drawer
  const [showConfigModal, setShowConfigModal] = useState<boolean>(false);
  const [customEndpoint, setCustomEndpoint] = useState<string>(directStatus.endpoint);
  const [authUsername, setAuthUsername] = useState<string>(adguardDirectClient.getSavedUsername());
  const [authPassword, setAuthPassword] = useState<string>('');
  const [configSavedToast, setConfigSavedToast] = useState<boolean>(false);

  useEffect(() => {
    adguardDirectClient.startPolling();

    const unsubStatus = adguardDirectClient.subscribeStatus((st) => {
      setDirectStatus(st);
    });

    const unsubStats = adguardDirectClient.subscribeStats((newStats) => {
      setStats(prev => {
        if (newStats.num_dns_queries > (prev?.num_dns_queries || 0)) {
          setHasNewQueryPing(true);
          setTimeout(() => setHasNewQueryPing(false), 800);
        }
        return newStats;
      });
      setLastUpdated(new Date().toLocaleTimeString('pt-BR'));
    });

    const unsubLogs = adguardDirectClient.subscribeQueryLogs((logs) => {
      setQueryLogs(logs);
    });

    adguardAiService.getDomains().then(doms => {
      if (doms && doms.length > 0) setDomains(doms);
    });

    return () => {
      unsubStatus();
      unsubStats();
      unsubLogs();
      adguardDirectClient.stopPolling();
    };
  }, []);

  useEffect(() => {
    if (stats?.num_dns_queries && stats.num_dns_queries !== prevQueriesCount) {
      setPrevQueriesCount(stats.num_dns_queries);
    }
  }, [stats?.num_dns_queries, prevQueriesCount]);

  const loadDashboardData = useCallback(async (isSilent: boolean = false) => {
    if (!isSilent) setIsRefreshing(true);
    try {
      await adguardDirectClient.checkConnection();
      const domainList = await adguardAiService.getDomains();
      if (domainList && domainList.length > 0) {
        setDomains(domainList);
      }
      setLastUpdated(new Date().toLocaleTimeString('pt-BR'));
    } catch (err) {
      console.error('Erro ao atualizar dashboard AdGuard AI:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const handleReanalyzeDomain = async (domainName: string) => {
    try {
      const res = await adguardAiService.analyzeDomain(domainName, true);
      if (res && res.analysis) {
        setDomains(prev => prev.map(d => d.domain === domainName ? res.analysis : d));
        if (selectedDomainForDetail && selectedDomainForDetail.domain === domainName) {
          setSelectedDomainForDetail(res.analysis);
        }
        if (res.analysis.explanation?.includes('opencode') || res.analysis.organization?.includes('indisponível')) {
          setAiAnalysisWarning(true);
        }
      }
    } catch (err) {
      console.error('Erro ao reanalisar:', err);
    }
  };

  const handleAnalyzeSingleDomain = async (domainName: string) => {
    setAnalyzingDomains(prev => ({ ...prev, [domainName]: true }));
    try {
      const res = await adguardAiService.analyzeDomain(domainName, true);
      if (res && res.analysis) {
        setDomains(prev => prev.map(d => d.domain === domainName ? res.analysis : d));
        if (selectedDomainForDetail && selectedDomainForDetail.domain === domainName) {
          setSelectedDomainForDetail(res.analysis);
        }
        if (res.analysis.explanation?.includes('opencode') || res.analysis.organization?.includes('indisponível')) {
          setAiAnalysisWarning(true);
        }
      }
    } catch (err) {
      console.error('Erro ao analisar domínio com IA:', err);
    } finally {
      setAnalyzingDomains(prev => ({ ...prev, [domainName]: false }));
    }
  };

  const handleAnalyzePendingBatch = async () => {
    try {
      setIsAnalyzingBatch(true);
      const batchRes = await adguardAiService.analyzeBatch(undefined, 6);
      const domainList = await adguardAiService.getDomains();
      setDomains(domainList);
      if (batchRes && Array.isArray(batchRes.results)) {
        const hasMissingKey = batchRes.results.some((r: any) => 
          r.explanation?.includes('opencode') || r.organization?.includes('indisponível')
        );
        if (hasMissingKey) setAiAnalysisWarning(true);
      }
    } catch (err) {
      console.error('Erro na análise em lote:', err);
    } finally {
      setIsAnalyzingBatch(false);
    }
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    adguardDirectClient.setEndpoint(customEndpoint);
    if (authUsername || authPassword) {
      adguardDirectClient.setCredentials(authUsername, authPassword);
    } else {
      adguardDirectClient.clearCredentials();
    }
    setConfigSavedToast(true);
    setTimeout(() => {
      setConfigSavedToast(false);
      setShowConfigModal(false);
    }, 1200);
  };

  const filteredDomains = useMemo(() => {
    return domains.filter(item => {
      if (selectedCategory !== 'TODOS') {
        const cat = (item.category || '').toUpperCase();
        if (selectedCategory === 'PUBLICIDADE') {
          if (!item.tracker && cat !== 'PUBLICIDADE' && !cat.includes('PUBLICIDADE') && !cat.includes('ADS')) {
            return false;
          }
        } else if (selectedCategory === 'RASTREAMENTO') {
          if (!item.tracker && !cat.includes('RASTREAMENTO') && !cat.includes('TRACKER')) return false;
        } else if (selectedCategory === 'TELEMETRIA') {
          if (!item.telemetry && !cat.includes('TELEMETRIA')) return false;
        } else if (selectedCategory === 'ANALYTICS') {
          if (!item.analytics && !cat.includes('ANALYTICS')) return false;
        } else if (selectedCategory === 'MALWARE') {
          if (!item.malware && !cat.includes('MALWARE')) return false;
        } else if (selectedCategory === 'PHISHING') {
          if (!item.phishing && !cat.includes('PHISHING')) return false;
        } else if (selectedCategory === 'OUTROS') {
          if (item.tracker || item.telemetry || item.analytics || item.malware || item.phishing) return false;
        }
      }

      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const matchesDomain = item.domain.toLowerCase().includes(query);
        const matchesOrg = (item.organization || '').toLowerCase().includes(query);
        const matchesCat = (item.category || '').toLowerCase().includes(query);
        const matchesExpl = (item.explanation || '').toLowerCase().includes(query);
        return matchesDomain || matchesOrg || matchesCat || matchesExpl;
      }

      return true;
    });
  }, [domains, selectedCategory, searchQuery]);

  const totalQueries = stats?.num_dns_queries ?? 0;
  const blockedQueries = stats?.num_blocked_filtering ?? 0;
  const blockRate = totalQueries > 0
    ? Number(((blockedQueries / totalQueries) * 100).toFixed(1))
    : (stats?.blocked_percentage ?? 0);
  
  const trackersCount = domains.filter(d => d.tracker).length;
  const telemetryCount = domains.filter(d => d.telemetry).length;
  const highRiskCount = domains.filter(d => d.risk === 'alto' || d.risk === 'crítico').length;

  const categoryCounts = useMemo(() => {
    let ads = 0, track = 0, telem = 0, analytics = 0, cdn = 0, other = 0;
    domains.forEach(d => {
      const cat = (d.category || '').toUpperCase();
      if (d.tracker || cat.includes('PUBLICIDADE') || cat.includes('ADS')) ads++;
      else if (cat.includes('RASTREAMENTO') || cat.includes('TRACK')) track++;
      else if (d.telemetry || cat.includes('TELEMETRIA')) telem++;
      else if (d.analytics || cat.includes('ANALYTICS')) analytics++;
      else if (d.cdn || cat.includes('CDN')) cdn++;
      else other++;
    });
    const total = domains.length || 1;
    return [
      { label: 'Publicidade', count: ads, pct: Math.round((ads / total) * 100), color: 'bg-[#FBBF24]' },
      { label: 'Rastreamento', count: track, pct: Math.round((track / total) * 100), color: 'bg-[#60A5FA]' },
      { label: 'Telemetria', count: telem, pct: Math.round((telem / total) * 100), color: 'bg-[#94A3B8]' },
      { label: 'Analytics', count: analytics, pct: Math.round((analytics / total) * 100), color: 'bg-[#D1D5DB]' },
      { label: 'Outros / CDN', count: cdn + other, pct: Math.round(((cdn + other) / total) * 100), color: 'bg-[#64748B]' },
    ];
  }, [domains]);

  const cardBase = "rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]";

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Top NOC Header & Control Bar */}
      <div className={`${cardBase} p-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className={`w-5 h-5 shrink-0 ${
              directStatus.state === 'CONNECTED'
                ? 'text-[#34D399]'
                : directStatus.state === 'CONNECTING'
                ? 'text-[#FBBF24]'
                : 'text-[#F87171]'
            }`} />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold font-title text-[#F3F4F6]">AdGuard Home & IA Intelligence Hub</h2>
                
                {directStatus.state === 'CONNECTED' && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                    <span>AdGuard local conectado · Ao vivo</span>
                  </span>
                )}

                {directStatus.state === 'CONNECTING' && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 text-[#FBBF24] animate-spin" />
                    <span>Conectando ao AdGuard...</span>
                  </span>
                )}

                {directStatus.state === 'OFFLINE' && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35 flex items-center gap-1.5">
                    <WifiOff className="w-3.5 h-3.5 text-[#F87171]" />
                    <span>AdGuard local offline</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#A1A7B3] mt-0.5 flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[#F3F4F6] font-bold">{directStatus.endpoint}</span>
                <span className="text-white/25">·</span>
                <span className="text-[#60A5FA] font-semibold">Camada direta frontend</span>
                <span className="text-white/25">·</span>
                <span className="text-[#E5E7EB] font-semibold">IA Opencode & cache local</span>
              </p>
            </div>
          </div>

          {/* Quick controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowConfigModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] border border-white/[0.14] text-xs font-mono font-bold transition-colors cursor-pointer"
              title="Configurar endpoint e credenciais locais do AdGuard"
            >
              <Settings className="w-3.5 h-3.5 text-[#D1D5DB]" />
              <span>Conexão</span>
            </button>

            <button
              onClick={handleAnalyzePendingBatch}
              disabled={isAnalyzingBatch}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] border border-white/[0.18] text-xs font-mono font-bold transition-colors disabled:opacity-50 cursor-pointer"
              title="Analisa domínios pendentes com IA"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isAnalyzingBatch ? 'animate-spin' : ''}`} />
              <span>{isAnalyzingBatch ? 'Analisando...' : 'Analisar pendentes (IA)'}</span>
            </button>

            <button
              onClick={() => loadDashboardData(false)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white text-xs font-mono font-bold border border-white/[0.26] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Atualizar agora</span>
            </button>

            <div className="text-xs font-mono text-[#A1A7B3] pl-1 font-semibold">
              Sincronização: <span className="text-[#F3F4F6] font-bold tabular-nums">{lastUpdated}</span>
            </div>
          </div>
        </div>

        {/* Diagnóstico transparente quando não conectado */}
        {directStatus.state === 'OFFLINE' && (
          <div className="mt-3 p-3.5 rounded-xl bg-white/[0.05] border border-white/[0.12] text-xs text-[#F3F4F6] space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[#FBBF24] shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold text-[#F3F4F6]">
                    {directStatus.diagnostic === 'MIXED_CONTENT'
                      ? 'Diagnóstico: Bloqueio de Conteúdo Misto (Mixed Content) pelo Navegador'
                      : directStatus.diagnostic === 'CORS'
                      ? 'Diagnóstico: Bloqueio de Política CORS (Access-Control-Allow-Origin)'
                      : directStatus.diagnostic === 'AUTH_REQUIRED'
                      ? 'Diagnóstico: Autenticação Necessária (HTTP 401)'
                      : 'Diagnóstico: O dispositivo não conseguiu acessar o AdGuard nessa rede'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-[10px] font-mono text-[#FBBF24] border border-[#F59E0B]/35 font-bold shrink-0">
                    {directStatus.diagnostic}
                  </span>
                </div>
                <p className="leading-relaxed text-[#A1A7B3]">
                  {directStatus.message}
                </p>
              </div>
            </div>

            {directStatus.diagnostic === 'MIXED_CONTENT' && (
              <div className="p-3 bg-white/[0.04] rounded-xl border border-white/[0.1] space-y-2 text-xs">
                <div className="font-bold text-[#F3F4F6] flex items-center gap-1.5 font-mono">
                  Como desbloquear a transmissão direta no Chrome/Edge:
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[#A1A7B3] pl-1">
                  <li>Clique no ícone de <strong className="text-[#F3F4F6]">configurações do site / cadeado</strong> à esquerda do endereço no navegador.</li>
                  <li>Clique em <strong className="text-[#F3F4F6]">"Configurações do site"</strong>.</li>
                  <li>Procure a permissão <strong className="text-[#F3F4F6]">"Conteúdo não seguro"</strong> e selecione <strong className="text-[#F3F4F6]">"Permitir"</strong>.</li>
                  <li>Volte nesta aba e aperte <strong className="text-[#F3F4F6]">F5</strong>.</li>
                </ol>
                <div className="pt-2 flex items-center gap-2">
                  <button
                    onClick={() => adguardDirectClient.reconnect()}
                    className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] font-bold border border-white/[0.14] transition-colors text-xs font-mono cursor-pointer"
                  >
                    Re-testar conexão direta
                  </button>
                  <button
                    onClick={() => setShowConfigModal(true)}
                    className="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] font-bold border border-white/[0.14] transition-colors text-xs font-mono cursor-pointer"
                  >
                    Alterar endereço / porta
                  </button>
                </div>
              </div>
            )}

            {directStatus.diagnostic === 'AUTH_REQUIRED' && (
              <div className="p-3 bg-white/[0.04] rounded-xl border border-white/[0.1] space-y-2 text-xs">
                <span className="font-bold text-[#F3F4F6] block">
                  Informe o usuário e senha do AdGuard Home (salvo exclusivamente na sessão do seu navegador):
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Usuário (ex: samuel)"
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/[0.14] text-base sm:text-xs text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
                  />
                  <input
                    type="password"
                    placeholder="Senha do AdGuard"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.06] border border-white/[0.14] text-base sm:text-xs text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
                  />
                  <button
                    onClick={() => {
                      adguardDirectClient.setCredentials(authUsername, authPassword);
                    }}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#22C55E]/80 hover:bg-[#22C55E] text-white font-bold border border-[#22C55E]/50 text-xs font-mono cursor-pointer glass-press"
                  >
                    Salvar & conectar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stale Data Warning Banner */}
      {directStatus.isStale && (
        <div className="p-3.5 rounded-2xl bg-[#F59E0B]/14 backdrop-blur-md border border-[#F59E0B]/35 text-xs text-[#F3F4F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <div>
              <span className="font-bold text-[#FDE68A]">Dados em Cache Desatualizados (Stale Data):</span>{' '}
              <span className="text-[#D1D5DB]">
                {directStatus.staleWarning || `Exibindo última sincronização válida de ${directStatus.lastSuccessfulSync || '--:--:--'}. O serviço AdGuard Home não respondeu na última verificação.`}
              </span>
            </div>
          </div>
          <button
            onClick={() => adguardDirectClient.reconnect()}
            className="px-3 py-1.5 bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] text-xs font-mono font-bold rounded-xl border border-white/[0.16] shrink-0 transition-colors cursor-pointer"
          >
            Tentar reconectar
          </button>
        </div>
      )}

      {/* Aviso amigável caso a OPENCODE_BIN não esteja configurada */}
      {aiAnalysisWarning && (
        <div className="p-3.5 rounded-2xl bg-[#3B82F6]/12 backdrop-blur-md border border-[#3B82F6]/30 text-xs text-[#F3F4F6] flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-[#93C5FD] block font-title">
                IA Opencode · análise indisponível
              </span>
              <p className="text-[#D1D5DB] leading-relaxed">
                A variável <code className="font-mono bg-white/[0.1] px-1.5 py-0.5 rounded border border-white/[0.14] text-white font-bold">OPENCODE_BIN</code> não foi inserida no arquivo <code className="font-mono bg-white/[0.1] px-1.5 py-0.5 rounded border border-white/[0.14] text-white font-bold">.env</code> do seu Ubuntu Server. O painel continua funcionando perfeitamente com todas as regras locais e o cache do banco SQLite, mas para habilitar a geração de novos dossiês inteligentes com IA para domínios desconhecidos, adicione as variáveis OPENCODE_BIN e OPENCODE_MODEL no seu <code className="font-mono">.env</code>.
              </p>
            </div>
          </div>
          <button
            onClick={() => setAiAnalysisWarning(false)}
            className="p-1 rounded-lg text-[#A1A7B3] hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
            title="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Total Queries */}
        <div className={`p-3.5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border flex flex-col justify-between transition-colors duration-200 shadow-[0_8px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] ${
          hasNewQueryPing ? 'border-[#34D399]/50' : 'border-white/[0.12]'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#A1A7B3] font-bold">Total acumulado</span>
            {directStatus.state === 'CONNECTED' && (
              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 font-bold">
                Ao vivo
              </span>
            )}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-[#F3F4F6]">
              {totalQueries.toLocaleString('pt-BR')}
            </span>
            <span className="text-[10px] font-mono text-[#A1A7B3] font-bold">
              {stats?.time_units === 'days' ? 'dias' : 'global'}
            </span>
          </div>
          <span className="text-xs text-[#60A5FA] mt-1 flex items-center gap-1 font-mono font-bold">
            <Activity className="w-3.5 h-3.5 text-[#60A5FA]" />
            {typeof stats?.avg_processing_time === 'number' && stats.avg_processing_time > 0 ? `${(stats.avg_processing_time * 1000).toFixed(1)}ms` : '--'}
          </span>
        </div>

        {/* Blocked Queries */}
        <div className={`${cardBase} p-3.5 flex flex-col justify-between`}>
          <span className="text-xs text-[#A1A7B3] font-bold">Bloqueadas</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-[#F87171]">{blockedQueries.toLocaleString()}</span>
            <span className="text-[10px] font-mono text-[#FCA5A5] font-bold">{blockRate}%</span>
          </div>
          <span className="text-xs text-[#F87171] mt-1 flex items-center gap-1 font-mono font-bold">
            <ShieldAlert className="w-3.5 h-3.5 text-[#F87171]" />
            DNS filtering
          </span>
        </div>

        {/* Block Rate */}
        <div className={`${cardBase} p-3.5 flex flex-col justify-between`}>
          <span className="text-xs text-[#A1A7B3] font-bold">Taxa bloqueio</span>
          <div className="mt-2">
            <span className="text-xl font-bold font-mono tabular-nums text-[#E5E7EB]">{blockRate}%</span>
            <div className="w-full bg-white/[0.08] h-2 rounded-full mt-2 overflow-hidden border border-white/[0.12]">
              <div 
                className="bg-[#E5E7EB] h-full rounded-full transition-all duration-300" 
                style={{ width: `${Math.min(blockRate, 100)}%` }}
              />
            </div>
          </div>
          <span className="text-xs text-[#A1A7B3] mt-1 font-mono font-bold">Eficiência</span>
        </div>

        {/* Cataloged Domains */}
        <div className={`${cardBase} p-3.5 flex flex-col justify-between`}>
          <span className="text-xs text-[#A1A7B3] font-bold">Catalogados</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-[#F3F4F6]">{domains.length}</span>
            <span className="text-[10px] font-mono text-[#60A5FA] font-bold">Cache</span>
          </div>
          <span className="text-xs text-[#60A5FA] mt-1 flex items-center gap-1 font-mono font-bold">
            <Database className="w-3.5 h-3.5" />
            Zero cota por query
          </span>
        </div>

        {/* Trackers & Telemetry */}
        <div className={`${cardBase} p-3.5 flex flex-col justify-between`}>
          <span className="text-xs text-[#A1A7B3] font-bold">Rastreadores</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-[#FBBF24]">{trackersCount + telemetryCount}</span>
            <span className="text-[10px] font-mono text-[#A1A7B3] font-bold">{trackersCount} ads</span>
          </div>
          <span className="text-xs text-[#FBBF24] mt-1 flex items-center gap-1 font-mono font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            Identificados por IA
          </span>
        </div>

        {/* High Risk / Threats */}
        <div className={`${cardBase} p-3.5 flex flex-col justify-between`}>
          <span className="text-xs text-[#A1A7B3] font-bold">Ameaças</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-[#34D399]">{highRiskCount}</span>
            <span className="text-[10px] font-mono text-[#34D399] font-bold">Seguro</span>
          </div>
          <span className="text-xs text-[#34D399] mt-1 flex items-center gap-1 font-mono font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            0 malware detectado
          </span>
        </div>
      </div>

      {/* Visual Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Timeline Chart */}
        <div className={`${cardBase} lg:col-span-2 p-3.5 sm:p-4`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-xs font-bold font-title text-[#F3F4F6]">
                Linha do tempo de consultas DNS ({stats?.dns_queries?.length || 0} {stats?.time_units === 'days' ? 'dias' : 'horas'})
              </h3>
              <p className="text-xs text-[#A1A7B3]">Série da janela vs acumulado total ({totalQueries.toLocaleString('pt-BR')})</p>
            </div>
            <div className="flex items-center flex-wrap gap-3 text-xs font-mono">
              <span className="flex items-center gap-1.5 text-[#60A5FA] font-bold">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#60A5FA]" />
                Série ({(stats?.dns_queries || []).reduce((a, b) => a + b, 0).toLocaleString('pt-BR')})
              </span>
              <span className="flex items-center gap-1.5 text-[#F87171] font-bold">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F87171]" />
                Bloqueados ({(stats?.blocked_filtering || []).reduce((a, b) => a + b, 0).toLocaleString('pt-BR')})
              </span>
            </div>
          </div>

          {stats?.dns_queries && stats.dns_queries.length > 0 ? (
            <div className="h-40 flex items-end gap-1.5 pt-4 pb-1 px-2 border-b border-white/[0.14] overflow-x-auto bg-white/[0.03] rounded-t-xl">
              {stats.dns_queries.map((val, idx) => {
                const len = stats.dns_queries!.length;
                const offset = len - 1 - idx;
                const bucketDate = stats.time_units === 'days'
                  ? new Date(Date.now() - offset * 86400 * 1000)
                  : new Date(Date.now() - offset * 3600 * 1000);
                const bucketLabel = stats.time_units === 'days'
                  ? bucketDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
                  : `${String(bucketDate.getHours()).padStart(2, '0')}h`;
                const blockedVal = (stats?.blocked_filtering?.[idx] ?? 0);
                const maxVal = Math.max(...stats.dns_queries!, 1);
                const heightPct = Math.round((val / maxVal) * 100);
                const blockedHeightPct = Math.round((blockedVal / maxVal) * 100);

                return (
                  <div key={idx} className="flex-1 min-w-[14px] flex flex-col items-center gap-1 h-full justify-end group relative">
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-8 px-2 py-0.5 rounded-lg bg-[#181B21]/95 border border-white/[0.16] shadow-lg text-[10px] font-mono font-bold text-[#F3F4F6] whitespace-nowrap z-10 pointer-events-none tabular-nums">
                      {bucketLabel}: {val} ({blockedVal} bloq)
                    </div>

                    <div className="w-full flex items-end gap-0.5 h-full">
                      <div 
                        className="w-1/2 rounded-t-sm bg-[#60A5FA]/50 hover:bg-[#60A5FA] transition-colors"
                        style={{ height: `${val > 0 ? Math.max(heightPct, 6) : 0}%` }}
                      />
                      <div 
                        className="w-1/2 rounded-t-sm bg-[#F87171]/70 hover:bg-[#F87171] transition-colors"
                        style={{ height: `${blockedVal > 0 ? Math.max(blockedHeightPct, 3) : 0}%` }}
                      />
                    </div>
                    <span className="text-[9px] font-mono font-bold text-[#9CA3AF]">{bucketLabel}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="h-40 flex items-center justify-center border-b border-white/[0.14] bg-white/[0.03] rounded-t-xl text-xs font-mono font-bold text-[#A1A7B3]">
              Sem série horária do AdGuard disponível no momento
            </div>
          )}
        </div>

        {/* Category Breakdown & Top Clients */}
        <div className={`${cardBase} p-4 flex flex-col justify-between`}>
          <div>
            <h3 className="text-xs font-bold font-title text-[#F3F4F6]">Distribuição por categoria</h3>
            <p className="text-xs text-[#A1A7B3] mb-3">Classificação gerada pela IA e cache local</p>

            <div className="space-y-2.5">
              {categoryCounts.map((cat, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#F3F4F6] font-bold">{cat.label}</span>
                    <span className="font-mono text-[#A1A7B3] font-bold tabular-nums">{cat.count} ({cat.pct}%)</span>
                  </div>
                  <div className="w-full bg-white/[0.08] h-2 rounded-full overflow-hidden border border-white/[0.1]">
                    <div 
                      className={`h-full rounded-full ${cat.color} transition-all duration-300`}
                      style={{ width: `${Math.max(cat.pct, 4)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 mt-3 border-t border-white/[0.1]">
            <span className="text-xs text-[#A1A7B3] font-bold block mb-1.5 font-mono">
              Dispositivos mais ativos (LAN)
            </span>
            <div className="space-y-1.5">
              {(stats?.top_clients && stats.top_clients.length > 0) ? (
                stats.top_clients.slice(0, 3).map((item, idx) => {
                  const ip = Object.keys(item)[0];
                  const count = item[ip];
                  return (
                    <div key={idx} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1]">
                      <span className="font-mono font-bold text-[#F3F4F6]">{ip}</span>
                      <span className="font-mono text-[#60A5FA] tabular-nums font-bold">{count} queries</span>
                    </div>
                  );
                })
              ) : (
                <div className="text-xs font-mono text-[#9CA3AF] py-2 text-center bg-white/[0.03] border border-dashed border-white/[0.12] rounded-lg">
                  Nenhum cliente registrado no período.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Intelligence Center: Filter Bar, Blocked Table & Query Stream */}
      <div className={`${cardBase} overflow-hidden`}>
        {/* Tabs Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between px-3 sm:px-4 py-3 border-b border-white/[0.1] bg-white/[0.04] gap-3">
          <div className="flex items-center flex-wrap sm:flex-nowrap gap-1.5">
            <button
              onClick={() => setActiveTabSubView('blocked_domains')}
              className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-mono transition-colors border cursor-pointer ${
                activeTabSubView === 'blocked_domains'
                  ? 'bg-white/[0.2] text-white border-white/[0.32] font-bold'
                  : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12] hover:text-white font-semibold'
              }`}
            >
              Domínios bloqueados ({domains.length})
            </button>
            <button
              onClick={() => setActiveTabSubView('query_stream')}
              className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-mono transition-colors flex items-center gap-1.5 border cursor-pointer ${
                activeTabSubView === 'query_stream'
                  ? 'bg-white/[0.2] text-white border-white/[0.32] font-bold'
                  : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12] hover:text-white font-semibold'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Feed de consultas recentes ({queryLogs.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por domínio, empresa..."
              className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-3 py-1.5 text-base sm:text-xs bg-white/[0.06] border border-white/[0.14] rounded-xl text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
            />
          </div>
        </div>

        {/* Filter Bar */}
        {activeTabSubView === 'blocked_domains' && (
          <div className="flex items-center gap-1.5 p-2.5 px-4 overflow-x-auto border-b border-white/[0.1] bg-white/[0.02]">
            <span className="text-xs text-[#A1A7B3] mr-1 flex items-center gap-1 shrink-0 font-mono font-bold">
              <Filter className="w-3.5 h-3.5" />
              Filtro:
            </span>
            {(['TODOS', 'PUBLICIDADE', 'RASTREAMENTO', 'TELEMETRIA', 'ANALYTICS', 'MALWARE', 'PHISHING', 'OUTROS'] as FilterCategory[]).map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-xs transition-colors shrink-0 font-mono border cursor-pointer ${
                    isSelected
                      ? 'bg-white/[0.2] text-white border-white/[0.32] font-bold'
                      : 'bg-white/[0.05] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12] hover:text-white font-semibold'
                  }`}
                >
                  {cat === 'TODOS' ? 'Todos os bloqueados' : cat.charAt(0) + cat.slice(1).toLowerCase()}
                </button>
              );
            })}
          </div>
        )}

        {/* View 1: Blocked Domains Table */}
        {activeTabSubView === 'blocked_domains' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs text-[#F3F4F6]">
              <thead className="text-xs text-[#E5E7EB] bg-white/[0.06] border-b border-white/[0.1] font-mono font-bold">
                <tr>
                  <th className="py-2.5 px-4 font-bold">Domínio bloqueado</th>
                  <th className="py-2.5 px-3 font-bold">Empresa / organização</th>
                  <th className="py-2.5 px-3 font-bold">Categoria & finalidade</th>
                  <th className="py-2.5 px-3 font-bold text-center">Risco</th>
                  <th className="py-2.5 px-3 font-bold text-center">Tags</th>
                  <th className="py-2.5 px-3 font-bold text-center">Bloqueios</th>
                  <th className="py-2.5 px-4 font-bold text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08] font-mono">
                {filteredDomains.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#9CA3AF]">
                      Nenhum domínio encontrado com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredDomains.map((item) => {
                    return (
                      <tr 
                        key={item.domain}
                        onClick={() => setSelectedDomainForDetail(item)}
                        className="hover:bg-white/[0.04] cursor-pointer transition-colors group"
                      >
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-[#F87171] shrink-0" />
                            <span className="font-mono font-bold text-[#F3F4F6] group-hover:text-white transition-colors">
                              {item.domain}
                            </span>
                          </div>
                        </td>

                        <td className="py-2.5 px-3 font-sans text-[#A1A7B3]">
                          <span className="flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                            <span className="truncate max-w-[170px] text-[#F3F4F6] font-semibold">{item.organization || 'Desconhecida'}</span>
                          </span>
                        </td>

                        <td className="py-2.5 px-3 font-sans">
                          <div className="flex flex-col">
                            <span className="font-bold text-[#F3F4F6]">
                              {item.category || 'Outros'}
                            </span>
                            <span className="text-[11px] text-[#A1A7B3] truncate max-w-xs">
                              {item.purpose || item.explanation || 'Finalidade não especificada'}
                            </span>
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          {item.risk === 'baixo' ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35">
                              Baixo
                            </span>
                          ) : item.risk === 'médio' ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                              Médio
                            </span>
                          ) : item.risk === 'alto' || item.risk === 'crítico' ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35">
                              Alto
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.08] text-[#A1A7B3] border border-white/[0.14]">
                              Baixo
                            </span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {item.tracker && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35" title="Tracker / Rastreamento">
                                AD/TRK
                              </span>
                            )}
                            {item.telemetry && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/35" title="Telemetria">
                                TELEM
                              </span>
                            )}
                            {item.analytics && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-white/[0.1] text-[#E5E7EB] border border-white/[0.2]" title="Analytics">
                                STAT
                              </span>
                            )}
                            {!item.tracker && !item.telemetry && !item.analytics && (
                              <span className="text-[10px] text-[#9CA3AF]">-</span>
                            )}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-center font-mono font-bold text-[#F3F4F6] tabular-nums">
                          {item.block_count || 1}
                        </td>

                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAnalyzeSingleDomain(item.domain);
                              }}
                              disabled={analyzingDomains[item.domain]}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs bg-white/[0.08] hover:bg-white/[0.16] text-[#F3F4F6] border border-white/[0.14] transition-colors font-mono font-bold disabled:opacity-50 cursor-pointer"
                              title="Analisar heurística e classificação com Opencode"
                            >
                              <Sparkles className={`w-3.5 h-3.5 text-[#E5E7EB] ${analyzingDomains[item.domain] ? 'animate-spin' : ''}`} />
                              <span>{analyzingDomains[item.domain] ? 'Analisando...' : 'Analisar com IA'}</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDomainForDetail(item);
                              }}
                              className="px-2.5 py-1 rounded-lg text-xs bg-white/[0.12] hover:bg-white/[0.2] text-white border border-white/[0.2] transition-colors font-sans font-bold cursor-pointer"
                            >
                              Ver dossiê
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* View 2: Real-time Query Log Stream */}
        {activeTabSubView === 'query_stream' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs text-[#F3F4F6]">
              <thead className="text-xs text-[#E5E7EB] bg-white/[0.06] border-b border-white/[0.1] font-mono font-bold">
                <tr>
                  <th className="py-2.5 px-4 font-bold">Horário</th>
                  <th className="py-2.5 px-3 font-bold">Status</th>
                  <th className="py-2.5 px-4 font-bold">Domínio solicitado</th>
                  <th className="py-2.5 px-3 font-bold">Dispositivo cliente</th>
                  <th className="py-2.5 px-3 font-bold text-center">Tipo</th>
                  <th className="py-2.5 px-3 font-bold">Motivo / regra</th>
                  <th className="py-2.5 px-4 font-bold text-right">Latência</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08] font-mono">
                {queryLogs.map((log, idx) => {
                  const isBlocked = log.status === 'BLOCKED';
                  const isRewritten = log.status === 'REWRITTEN';
                  const isWhitelisted = log.isWhitelisted;
                  const cachedAnalysis = log.analysis || adguardDirectClient.getDomainAnalysis(log.domain);

                  return (
                    <tr key={idx} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2 px-4 text-[#9CA3AF] text-xs font-semibold tabular-nums">
                        {new Date(log.time).toLocaleTimeString('pt-BR')}
                      </td>
                      <td className="py-2 px-3">
                        {isBlocked ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35">
                            Bloqueado
                          </span>
                        ) : isRewritten ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                            Reescrito
                          </span>
                        ) : isWhitelisted ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/[0.1] text-[#E5E7EB] border border-white/[0.2]" title="Permitido por regra de exceção (Whitelist)">
                            Whitelist
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35">
                            Permitido
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#F3F4F6]">{log.domain}</span>
                          {cachedAnalysis && (
                            <span className="px-2 py-0.2 rounded text-[10px] font-mono font-bold bg-white/[0.1] text-[#E5E7EB] border border-white/[0.16]">
                              {cachedAnalysis.category}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-[#D1D5DB] font-bold tabular-nums">
                        {log.client}
                      </td>
                      <td className="py-2 px-3 text-center text-xs text-[#A1A7B3] font-bold">
                        {log.dns_type || 'A'}
                      </td>
                      <td className="py-2 px-3 text-xs text-[#A1A7B3] truncate max-w-xs font-mono" title={log.rule || log.reason || '-'}>
                        {log.rule || log.reason || '-'}
                      </td>
                      <td className="py-2 px-4 text-right text-[#F3F4F6] font-bold tabular-nums">
                        <div className="flex items-center justify-end gap-1.5">
                          {log.cached && (
                            <span className="px-1.5 py-0.2 bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 rounded text-[9px] font-mono uppercase">
                              cache
                            </span>
                          )}
                          <span title={log.upstream ? `Upstream: ${log.upstream}` : undefined}>
                            {log.elapsed_ms}ms
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Settings / Connection Drawer Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop-enter">
          <div className="relative bg-[#191C22]/95 backdrop-blur-md border border-white/[0.14] w-full max-w-md rounded-t-2xl sm:rounded-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] max-h-[90dvh] overflow-y-auto text-[#F3F4F6] glass-modal-enter">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto -mt-1 mb-2" aria-hidden="true" />
            <button
              onClick={() => setShowConfigModal(false)}
              className="absolute top-3.5 right-3.5 min-w-[40px] min-h-[40px] sm:w-8 sm:h-8 sm:min-w-0 sm:min-h-0 flex items-center justify-center bg-white/[0.08] text-[#F3F4F6] hover:bg-[#EF4444]/80 hover:text-white p-1.5 rounded-xl border border-white/[0.14] transition-colors cursor-pointer glass-press"
              aria-label="Fechar configuração"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 mb-4 pr-12">
              <Settings className="w-5 h-5 text-[#E5E7EB] shrink-0" />
              <div>
                <h3 className="text-sm font-bold font-title text-[#F3F4F6]">Configuração da conexão direta</h3>
                <p className="text-xs text-[#A1A7B3]">AdGuard Home local (Ubuntu Server)</p>
              </div>
            </div>

            <form onSubmit={handleSaveConfig} className="space-y-3.5 text-xs font-sans">
              <div>
                <label className="block text-[#F3F4F6] font-bold mb-1 font-mono">
                  Endpoint base do AdGuard Home:
                </label>
                <input
                  type="text"
                  value={customEndpoint}
                  onChange={(e) => setCustomEndpoint(e.target.value)}
                  placeholder="/adguard-api ou http://localhost:8081"
                  className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs text-[#F3F4F6] font-mono focus:outline-none focus:ring-2 focus:ring-white/25"
                />
                <span className="text-[10px] text-[#A1A7B3] mt-1 block">
                  Padrão recomendado: /adguard-api (proxy Nginx automático sem restrição de IP)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[#F3F4F6] font-bold mb-1 font-mono">
                    Usuário (opcional):
                  </label>
                  <input
                    type="text"
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    placeholder="samuel"
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[#F3F4F6] font-bold mb-1 font-mono">
                    Senha (opcional):
                  </label>
                  <input
                    type="password"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-white/[0.05] rounded-xl border border-white/[0.1] text-xs text-[#A1A7B3] space-y-1">
                <div className="font-bold text-[#F3F4F6] flex items-center gap-1.5 font-mono">
                  <Lock className="w-4 h-4 text-[#E5E7EB]" />
                  <span>Segurança das credenciais:</span>
                </div>
                <p>
                  As credenciais são armazenadas exclusivamente no <code className="text-white font-mono font-bold bg-white/[0.1] px-1 rounded border border-white/[0.14]">localStorage</code> do seu navegador. Elas nunca são enviadas a servidores externos.
                </p>
              </div>

              {configSavedToast && (
                <div className="p-2.5 rounded-xl bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 text-center font-bold font-mono">
                  Configuração salva! Reconectando ao AdGuard...
                </div>
              )}

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-[#F3F4F6] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] transition-colors font-mono font-bold cursor-pointer glass-press"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl bg-white/[0.18] hover:bg-white/[0.26] text-white font-bold transition-colors font-mono border border-white/[0.26] cursor-pointer glass-press"
                >
                  Salvar e reconectar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Domain Dossier Modal */}
      <DomainDetailModal
        domain={selectedDomainForDetail}
        isOpen={selectedDomainForDetail !== null}
        onClose={() => setSelectedDomainForDetail(null)}
        onReanalyze={handleReanalyzeDomain}
      />
    </div>
  );
};
