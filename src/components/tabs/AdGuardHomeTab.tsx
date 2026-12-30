import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  RefreshCw, 
  Search, 
  Clock, 
  Server, 
  Activity, 
  Users, 
  Globe, 
  Ban, 
  CheckCircle2, 
  AlertCircle,
  Trash2,
  Terminal,
  Copy,
  Check
} from 'lucide-react';
import { 
  adguardService, 
  AdGuardStatus, 
  AdGuardStats, 
  AdGuardQueryLogItem 
} from '../../services/adguardService';
import { getStoredAuth } from '../../services/authService';
import { DualQueryChart } from '../DualQueryChart';

interface AdGuardHomeTabProps {
  userRole?: 'admin' | 'user';
}

export const AdGuardHomeTab: React.FC<AdGuardHomeTabProps> = ({ userRole }) => {
  const effectiveRole = userRole || getStoredAuth()?.role || 'admin';
  const isAdmin = effectiveRole === 'admin';
  const [status, setStatus] = useState<AdGuardStatus | null>(null);
  const [stats, setStats] = useState<AdGuardStats | null>(null);
  const [queryLogs, setQueryLogs] = useState<AdGuardQueryLogItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('--:--:--');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'queries' | 'blocked' | 'clients' | 'upstreams'>('overview');
  const [showClearModal, setShowClearModal] = useState<boolean>(false);
  const [clearShellCmd, setClearShellCmd] = useState<string>('');
  const [isClearing, setIsClearing] = useState<boolean>(false);
  const [clearMessage, setClearMessage] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const [showAdGuardPanel, setShowAdGuardPanel] = useState<boolean>(false);
  const [domainInput, setDomainInput] = useState<string>('');
  const [userRules, setUserRules] = useState<string[]>([]);
  const [domainActionBusy, setDomainActionBusy] = useState<string | null>(null);
  const [domainActionMsg, setDomainActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const adguardPanelUrl = (() => {
    if (typeof window === 'undefined') return ':8081/#';
    const host = window.location.hostname || '127.0.0.1';
    const formattedHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
    return `${window.location.protocol}//${formattedHost}:8081/#`;
  })();

  const openClearModal = async () => {
    setShowClearModal(true);
    setClearMessage(null);
    try {
      const cmd = await adguardService.getClearCommand();
      setClearShellCmd(cmd);
    } catch {
      setClearShellCmd('curl -s -X POST -u "admin:SENHA" http://127.0.0.1:8081/control/querylog_clear && curl -s -X POST -u "admin:SENHA" http://127.0.0.1:8081/control/stats_reset');
    }
  };

  const handleExecuteClear = async () => {
    setIsClearing(true);
    setClearMessage(null);
    try {
      const res = await adguardService.clearAdGuardHistory();
      setClearMessage(res.message || 'Histórico zerado com sucesso!');
      if (res.shellCommand) {
        setClearShellCmd(res.shellCommand);
      }
      await fetchAdGuardData(true);
    } catch (err: any) {
      setClearMessage(`Erro ao executar limpeza: ${err.message}`);
    } finally {
      setIsClearing(false);
    }
  };

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const copyClearCmd = () => {
    if (!clearShellCmd) return;
    void copyTextSafe(clearShellCmd);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const abortControllerRef = useRef<AbortController | null>(null);
  const isPollingBusyRef = useRef<boolean>(false);

  const loadFilteringStatus = async () => {
    try {
      const st = await adguardService.getFilteringStatus();
      setUserRules(Array.isArray(st?.user_rules) ? st.user_rules.filter(Boolean) : []);
    } catch {
    }
  };

  const isDomainBlockedByUserRule = (domain: string): boolean => {
    if (!domain) return false;
    const esc = domain.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const blockRe = new RegExp(`^\\|\\|${esc}\\^`, 'i');
    const allowRe = new RegExp(`^@@\\|\\|${esc}\\^`, 'i');
    const hasAllow = userRules.some(r => allowRe.test(String(r).trim()));
    if (hasAllow) return false;
    return userRules.some(r => blockRe.test(String(r).trim()));
  };

  const handleDomainAction = async (domain: string, blocked: boolean) => {
    const d = domain.trim();
    if (!d) return;
    setDomainActionBusy(`${blocked ? 'block' : 'allow'}:${d}`);
    setDomainActionMsg(null);
    try {
      const res = await adguardService.setDomainBlocked(d, blocked);
      setDomainActionMsg({ type: 'ok', text: res.message || (blocked ? 'Domínio bloqueado.' : 'Domínio desbloqueado/permitido.') });
      if (Array.isArray(res.user_rules)) setUserRules(res.user_rules.filter(Boolean));
      else await loadFilteringStatus();
      fetchAdGuardData(true);
    } catch (e: any) {
      setDomainActionMsg({ type: 'err', text: e?.message || 'Falha ao aplicar regra no AdGuard.' });
    } finally {
      setDomainActionBusy(null);
      setTimeout(() => setDomainActionMsg(null), 4500);
    }
  };

  const fetchAdGuardData = async (isManual = false) => {
    if (isPollingBusyRef.current) return;
    isPollingBusyRef.current = true;

    if (isManual) {
      setIsRefreshing(true);
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      const data = await adguardService.fetchFullAdGuard(abortControllerRef.current.signal);
      setStatus(data.status);
      setStats(data.stats);
      setQueryLogs(data.queryLogs);
      setFetchError(null);
      setLastUpdated(new Date().toLocaleTimeString('pt-BR'));
    } catch (e: any) {
      if (e?.name !== 'AbortError') {
        setFetchError(e?.message || 'Falha ao consultar API do AdGuard Home');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      isPollingBusyRef.current = false;
    }
  };

  useEffect(() => {
    let interval: any = null;
    let rulesInterval: any = null;
    const start = () => {
      if (!interval) interval = setInterval(() => { if (!document.hidden) fetchAdGuardData(false); }, 3000);
      if (!rulesInterval) rulesInterval = setInterval(() => { if (!document.hidden) loadFilteringStatus(); }, 15000);
    };
    const stop = () => {
      if (interval) { clearInterval(interval); interval = null; }
      if (rulesInterval) { clearInterval(rulesInterval); rulesInterval = null; }
    };
    const onVis = () => {
      if (document.hidden) { stop(); }
      else { fetchAdGuardData(false); loadFilteringStatus(); start(); }
    };

    fetchAdGuardData(true);
    loadFilteringStatus();
    start();
    document.addEventListener('visibilitychange', onVis);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const isOnline = Boolean(status?.online || stats?.online);

  const filteredQueriedDomains = useMemo(() => {
    if (!stats?.top_queried_domains) return [];
    if (!searchTerm) return stats.top_queried_domains;
    const term = searchTerm.toLowerCase();
    return stats.top_queried_domains.filter(d => d.domain.toLowerCase().includes(term));
  }, [stats?.top_queried_domains, searchTerm]);

  const filteredBlockedDomains = useMemo(() => {
    if (!stats?.top_blocked_domains) return [];
    if (!searchTerm) return stats.top_blocked_domains;
    const term = searchTerm.toLowerCase();
    return stats.top_blocked_domains.filter(d => d.domain.toLowerCase().includes(term));
  }, [stats?.top_blocked_domains, searchTerm]);

  const filteredClients = useMemo(() => {
    if (!stats?.top_clients) return [];
    if (!searchTerm) return stats.top_clients;
    const term = searchTerm.toLowerCase();
    return stats.top_clients.filter(c => c.ip.toLowerCase().includes(term) || (c.name && c.name.toLowerCase().includes(term)));
  }, [stats?.top_clients, searchTerm]);

  const filteredLogs = useMemo(() => {
    if (!queryLogs) return [];
    if (!searchTerm) return queryLogs;
    const term = searchTerm.toLowerCase();
    return queryLogs.filter(l => 
      l.domain.toLowerCase().includes(term) || 
      l.client.toLowerCase().includes(term) ||
      l.reason.toLowerCase().includes(term)
    );
  }, [queryLogs, searchTerm]);

  // Sem supressão de papel — isAdmin controla ações administrativas
  const cardBase = "bg-[#14171C]/90 border border-white/[0.08] rounded-xl";
  const btnBase = "h-10 sm:h-9 px-3 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-default shrink-0 cursor-pointer";
  const neutralBtn = `${btnBase} bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] hover:border-white/[0.14] text-[#C4CAD4] hover:text-white`;
  const strongBtn = `${btnBase} bg-white/[0.09] hover:bg-white/[0.14] border-white/[0.12] text-white`;
  const dangerBtn = `${btnBase} bg-[#EF4444]/10 hover:bg-[#EF4444]/15 border-[#EF4444]/25 text-[#FCA5A5]`;
  const successBtn = `${btnBase} bg-[#22C55E]/10 hover:bg-[#22C55E]/15 border-[#22C55E]/25 text-[#6EE7B7]`;
  const rowActionBtn = "px-2 py-1 rounded-md border font-mono font-medium text-[10px] disabled:opacity-45 transition-colors cursor-pointer";
  const rowAllowBtn = `${rowActionBtn} border-[#22C55E]/25 bg-[#22C55E]/10 text-[#6EE7B7] hover:bg-[#22C55E]/15`;
  const rowBlockBtn = `${rowActionBtn} border-[#EF4444]/25 bg-[#EF4444]/10 text-[#FCA5A5] hover:bg-[#EF4444]/15`;
  const tableWrap = "overflow-x-auto border border-white/[0.07] rounded-lg";
  const theadCls = "bg-white/[0.03] text-[#8B93A1] border-b border-white/[0.07] text-[11px] uppercase tracking-wider";
  const thCls = "py-2.5 px-3.5 font-medium";
  const tdCls = "py-2.5 px-3.5";
  const subTabs: Array<{ id: typeof activeSubTab; label: string }> = [
    { id: 'overview', label: 'Visão geral' },
    { id: 'queries', label: `Top domínios (${stats?.top_queried_domains.length || 0})` },
    { id: 'blocked', label: `Top bloqueados (${stats?.top_blocked_domains.length || 0})` },
    { id: 'clients', label: `Clientes (${stats?.top_clients.length || 0})` },
    { id: 'upstreams', label: 'Servidores upstream' },
  ];

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6] pb-4">
      {/* Cabeçalho do módulo */}
      <div className={`${cardBase} p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
            isOnline ? 'bg-[#22C55E]/10 border-[#22C55E]/20 text-[#6EE7B7]' : 'bg-[#EF4444]/10 border-[#EF4444]/25 text-[#FCA5A5]'
          }`}>
            {isOnline ? <ShieldCheck className="w-5 h-5" strokeWidth={1.8} /> : <ShieldAlert className="w-5 h-5" strokeWidth={1.8} />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold text-[#F3F4F6]">AdGuard Home</h2>
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#22C55E]/10 border border-[#22C55E]/20 text-[#6EE7B7]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                  Proteção ativa
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#FCA5A5]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F87171]" />
                  AdGuard Home offline
                </span>
              )}
            </div>
            <p className="text-xs text-[#8B93A1] mt-0.5">
              Monitoramento DNS, bloqueio de anúncios e telemetria de rede via proxy Nginx (/adguard-api/)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdGuardPanel(v => !v)}
            className={showAdGuardPanel ? successBtn : neutralBtn}
            title="Abrir/fechar painel nativo do AdGuard Home integrado"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{showAdGuardPanel ? 'Ocultar Painel' : 'Painel AdGuard'}</span>
          </button>

          <div className="hidden sm:flex flex-col items-end mr-1 leading-tight">
            <span className="text-[10px] uppercase tracking-wider text-[#7F8794]">Atualizado</span>
            <span className="text-xs text-[#C4CAD4] font-mono tabular-nums">{lastUpdated}</span>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={openClearModal}
              className={dangerBtn}
              title="Limpar histórico de consultas e resetar estatísticas no AdGuard"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar Histórico</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fetchAdGuardData(true)}
            disabled={isRefreshing}
            className={strongBtn}
            title="Atualizar dados agora"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* Painel nativo do AdGuard integrado */}
      {showAdGuardPanel && (
        <div className={`${cardBase} overflow-hidden`}>
          <div className="flex items-center justify-between flex-wrap gap-2 px-4 py-2.5 border-b border-white/[0.07] bg-white/[0.02]">
            <span className="text-[11px] font-mono text-[#A1A7B3]">Painel nativo do AdGuard Home — edite filtros, listas, clientes, DNS e demais rotas aqui</span>
            <a href={adguardPanelUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-[11px] font-mono font-medium text-[#93C5FD] hover:underline shrink-0">Abrir em nova aba</a>
          </div>
          <iframe src={adguardPanelUrl} title="AdGuard Home" className="w-full bg-white h-[65vh] sm:h-[75vh] min-h-[420px] sm:min-h-[680px]" style={{ border: '0' }} />
        </div>
      )}

      {/* Banner offline */}
      {!isOnline && !isLoading && (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-4 text-[#F3F4F6] text-xs flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-[#FCA5A5] text-sm">AdGuard Home offline ou sem conexão</div>
            <p className="text-[#C4CAD4] leading-relaxed">
              Tentando conexão com <code className="bg-white/[0.05] px-1.5 py-px rounded border border-white/[0.07] text-white font-mono">/adguard-api/</code>.
              Verifique no terminal se o serviço está ativo com <code className="bg-white/[0.05] px-1.5 py-px rounded border border-white/[0.07] text-white font-mono">sudo systemctl status AdGuardHome</code> e se o Nginx está encaminhando para a porta 8081.
            </p>
          </div>
        </div>
      )}

      {/* Aviso de dados desatualizados */}
      {stats?.isStale && (
        <div className="bg-[#F59E0B]/10 border border-[#F59E0B]/25 rounded-xl p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#FBBF24] font-mono">[Aviso]</span>
            <span className="text-[#E5E7EB]">
              Dados desatualizados ({stats.staleAgeSeconds && stats.staleAgeSeconds >= 0 ? `coletados há ${stats.staleAgeSeconds}s` : 'horário anterior'}). Conexão em tempo real indisponível.
            </span>
          </div>
          <span className="text-[11px] font-mono text-[#FBBF24] shrink-0">
            Último sync: {stats.last_updated}
          </span>
        </div>
      )}

      {/* Carregando / erro */}
      {isLoading && !stats && (
        <div className={`${cardBase} p-6 flex items-center justify-center gap-2.5 text-xs font-mono text-[#8B93A1]`}>
          <RefreshCw className="w-4 h-4 animate-spin text-[#A1A7B3]" />
          <span>Carregando estatísticas e registros do AdGuard Home...</span>
        </div>
      )}

      {fetchError && !isLoading && (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-3.5 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => fetchAdGuardData(true)}
            className="px-3 h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-white font-medium border border-white/[0.1] cursor-pointer shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Indicadores principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={`${cardBase} p-4`}>
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider text-[#8B93A1]">
            <span>Status DNS</span>
            <Server className="w-4 h-4 text-[#7F8794]" strokeWidth={1.8} />
          </div>
          <div className={`mt-2.5 text-2xl font-semibold tracking-tight ${isOnline ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>
            {isOnline ? 'Online' : 'Desconectado'}
          </div>
          <div className="text-[11px] text-[#8B93A1] mt-1.5 flex items-center gap-1.5 font-mono">
            {isOnline ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                <span>Porta DNS {status?.dns_port || 53} • v{status?.version || 'N/D'}</span>
              </>
            ) : (
              <span className="text-[#FCA5A5]">Sem conexão com a porta 8081</span>
            )}
          </div>
        </div>

        <div className={`${cardBase} p-4`}>
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider text-[#8B93A1]">
            <span>Consultas DNS (acumulado)</span>
            <Globe className="w-4 h-4 text-[#93C5FD]" strokeWidth={1.8} />
          </div>
          <div className="mt-2.5 text-2xl font-semibold text-[#F3F4F6] tracking-tight font-mono tabular-nums">
            {isOnline && stats ? stats.num_dns_queries.toLocaleString('pt-BR') : '--'}
          </div>
          <div className="text-[11px] text-[#8B93A1] mt-1.5 font-mono">
            {isOnline && stats ? 'Total acumulado na janela do AdGuard' : 'Desconectado'}
          </div>
        </div>

        <div className={`${cardBase} p-4`}>
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider text-[#8B93A1]">
            <span>Bloqueadas (acumulado)</span>
            <Ban className="w-4 h-4 text-[#F87171]" strokeWidth={1.8} />
          </div>
          <div className="mt-2.5 text-2xl font-semibold text-[#F87171] tracking-tight flex items-baseline gap-2 font-mono">
            <span className="tabular-nums">{isOnline && stats ? stats.num_blocked_filtering.toLocaleString('pt-BR') : '--'}</span>
            {isOnline && stats && (
              <span className="text-xs font-medium text-[#FCA5A5] tabular-nums">
                {stats.blocked_percentage}%
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#8B93A1] mt-1.5 font-mono">
            {isOnline && stats ? 'Total filtrado no acumulado global' : 'Desconectado'}
          </div>
        </div>

        <div className={`${cardBase} p-4`}>
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider text-[#8B93A1]">
            <span>Clientes ativos</span>
            <Users className="w-4 h-4 text-[#A1A7B3]" strokeWidth={1.8} />
          </div>
          <div className="mt-2.5 text-2xl font-semibold text-[#F3F4F6] tracking-tight font-mono tabular-nums">
            {isOnline && stats ? stats.top_clients.length : '--'}
          </div>
          <div className="text-[11px] text-[#8B93A1] mt-1.5 font-mono">
            {isOnline && stats ? `Latência média: ${stats.avg_processing_time_ms} ms` : 'Desconectado'}
          </div>
        </div>
      </div>

      {/* Histórico temporal */}
      {isOnline && stats && (
        <div className={`${cardBase} p-4 sm:p-5`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-white/[0.07]">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#8B93A1]" strokeWidth={1.8} />
              <h3 className="text-sm font-semibold text-[#F3F4F6]">Histórico de consultas DNS</h3>
            </div>
            <span className="text-[11px] font-mono text-[#7F8794]">
              Série coletada pelo painel • 1h a 7d
            </span>
          </div>
          <DualQueryChart height={250} />
        </div>
      )}

      {/* Controle rápido: bloquear/desbloquear domínio */}
      <div className={`${cardBase} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Ban className="w-4 h-4 text-[#F87171]" strokeWidth={1.8} />
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Bloquear / Desbloquear domínio</h3>
            <span className="text-[10px] font-mono text-[#7F8794] px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.06]">User rules (DNS)</span>
          </div>
          <span className="text-[11px] font-mono text-[#7F8794]">Regras personalizadas: {userRules.length}</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            placeholder="ex.: ads.exemplo.com"
            className="flex-1 min-h-[42px] sm:min-h-[36px] px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-lg text-base sm:text-xs text-[#F3F4F6] placeholder-[#7F8794] focus:outline-none focus:border-white/[0.22] focus:bg-white/[0.05] font-mono"
          />
          <div className="flex gap-2 flex-wrap w-full sm:w-auto">
            <button
              type="button"
              onClick={() => handleDomainAction(domainInput, true)}
              disabled={!isAdmin || !isOnline || !domainInput.trim() || domainActionBusy !== null}
              className={`flex-1 sm:flex-initial ${dangerBtn}`}
              title={!isAdmin ? 'Disponível apenas para administradores' : 'Adicionar regra de bloqueio (||dominio^$important)'}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{domainActionBusy === `block:${domainInput.trim()}` ? 'Aplicando...' : 'Bloquear'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleDomainAction(domainInput, false)}
              disabled={!isAdmin || !isOnline || !domainInput.trim() || domainActionBusy !== null}
              className={`flex-1 sm:flex-initial ${successBtn}`}
              title={!isAdmin ? 'Disponível apenas para administradores' : 'Adicionar regra de permissão/whitelist (@@||dominio^$important)'}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{domainActionBusy === `allow:${domainInput.trim()}` ? 'Aplicando...' : 'Desbloquear/Permitir'}</span>
            </button>
          </div>
        </div>
        <p className="text-[11px] text-[#8B93A1] leading-relaxed">
          Bloquear cria regra <code className="font-mono bg-white/[0.05] px-1 py-px rounded border border-white/[0.07] text-[#D1D5DB]">||domínio^$important</code>. Desbloquear/permitir cria exceção <code className="font-mono bg-white/[0.05] px-1 py-px rounded border border-white/[0.07] text-[#D1D5DB]">@@||domínio^$important</code> nas regras do usuário do AdGuard.
        </p>
        {domainActionMsg && (
          <div className={`text-[11px] font-mono p-2.5 rounded-lg border ${
            domainActionMsg.type === 'ok'
              ? 'bg-[#22C55E]/10 border-[#22C55E]/25 text-[#6EE7B7]'
              : 'bg-[#EF4444]/10 border-[#EF4444]/25 text-[#FCA5A5]'
          }`}>
            {domainActionMsg.text}
          </div>
        )}
      </div>

      {/* Sub-abas + filtro */}
      <div className={`${cardBase} flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3`}>
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07] overflow-x-auto max-w-full">
          {subTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`shrink-0 whitespace-nowrap h-8 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                activeSubTab === tab.id
                  ? 'bg-white/[0.09] text-white'
                  : 'text-[#8B93A1] hover:text-[#E5E7EB] hover:bg-white/[0.04]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-[#7F8794] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar domínio, cliente ou regra..."
            className="w-full h-10 sm:h-9 pl-8 pr-3 bg-white/[0.04] border border-white/[0.08] rounded-lg text-base sm:text-xs text-[#F3F4F6] placeholder-[#7F8794] focus:outline-none focus:border-white/[0.22] font-mono"
          />
        </div>
      </div>

      {/* Visão geral */}
      {activeSubTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`${cardBase} p-4 sm:p-5 flex flex-col`}>
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-[#EF4444]/10 border border-[#EF4444]/20 flex items-center justify-center">
                  <Ban className="w-3.5 h-3.5 text-[#F87171]" />
                </div>
                <h3 className="text-xs font-semibold text-[#F3F4F6] uppercase tracking-wider">Domínios mais bloqueados</h3>
              </div>
              <span className="text-[11px] text-[#7F8794] font-mono tabular-nums">
                {filteredBlockedDomains.length} itens
              </span>
            </div>

            <div className="divide-y divide-white/[0.05] mt-2 flex-1 overflow-y-auto max-h-96">
              {filteredBlockedDomains.length === 0 ? (
                <div className="py-10 text-center text-[11px] text-[#7F8794] font-mono">
                  {isOnline ? 'Nenhum bloqueio registrado com este filtro' : 'AdGuard Home offline'}
                </div>
              ) : (
                filteredBlockedDomains.slice(0, 15).map((item, idx) => {
                  const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                  return (
                    <div key={item.domain + idx} className="py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-white/[0.025] transition-colors px-1.5 rounded-md">
                      <div className="flex items-center gap-2.5 min-w-0 pr-2 flex-1">
                        <span className="w-5 text-right font-mono text-[11px] text-[#7F8794]">{idx + 1}.</span>
                        <span className="font-mono text-[#E5E7EB] truncate" title={item.domain}>{item.domain}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-14 bg-white/[0.05] rounded-full h-1.5 hidden sm:block overflow-hidden">
                          <div className="bg-[#F87171]/80 h-full rounded-full" style={{ width: `${Math.min(100, item.percentage)}%` }} />
                        </div>
                        <span className="font-mono text-[#F87171] font-semibold w-10 text-right tabular-nums">{item.count}</span>
                        <button
                          type="button"
                          onClick={() => handleDomainAction(item.domain, false)}
                          disabled={!isOnline || busy}
                          className={rowAllowBtn}
                          title="Permitir/desbloquear este domínio"
                        >{busy ? '...' : 'Permitir'}</button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className={`${cardBase} p-4 sm:p-5 flex flex-col`}>
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-white/[0.04] border border-white/[0.07] flex items-center justify-center">
                  <Globe className="w-3.5 h-3.5 text-[#93C5FD]" />
                </div>
                <h3 className="text-xs font-semibold text-[#F3F4F6] uppercase tracking-wider">Domínios mais consultados</h3>
              </div>
              <span className="text-[11px] text-[#7F8794] font-mono tabular-nums">
                {filteredQueriedDomains.length} itens
              </span>
            </div>

            <div className="divide-y divide-white/[0.05] mt-2 flex-1 overflow-y-auto max-h-96">
              {filteredQueriedDomains.length === 0 ? (
                <div className="py-10 text-center text-[11px] text-[#7F8794] font-mono">
                  {isOnline ? 'Nenhuma consulta registrada com este filtro' : 'AdGuard Home offline'}
                </div>
              ) : (
                filteredQueriedDomains.slice(0, 15).map((item, idx) => {
                  const blockedByRule = isDomainBlockedByUserRule(item.domain);
                  const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                  return (
                    <div key={item.domain + idx} className="py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-white/[0.025] transition-colors px-1.5 rounded-md">
                      <div className="flex items-center gap-2.5 min-w-0 pr-2 flex-1">
                        <span className="w-5 text-right font-mono text-[11px] text-[#7F8794]">{idx + 1}.</span>
                        <span className="font-mono text-[#E5E7EB] truncate" title={item.domain}>{item.domain}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[#E5E7EB] font-semibold w-10 text-right tabular-nums">{item.count}</span>
                        <button
                          type="button"
                          onClick={() => handleDomainAction(item.domain, !blockedByRule)}
                          disabled={!isOnline || busy}
                          className={blockedByRule ? rowAllowBtn : rowBlockBtn}
                          title={blockedByRule ? 'Remover bloqueio/permitir domínio' : 'Bloquear domínio'}
                        >{busy ? '...' : blockedByRule ? 'Permitir' : 'Bloquear'}</button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Todos os domínios consultados */}
      {activeSubTab === 'queries' && (
        <div className={`${cardBase} p-4 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.07] mb-3">
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Todos os domínios consultados</h3>
            <span className="text-[11px] font-mono text-[#7F8794] tabular-nums">{filteredQueriedDomains.length} domínios</span>
          </div>

          <div className={tableWrap}>
            <table className="w-full min-w-[540px] text-left text-xs font-mono text-[#D1D5DB]">
              <thead className={theadCls}>
                <tr>
                  <th className={`${thCls} w-12`}>#</th>
                  <th className={thCls}>Domínio</th>
                  <th className={`${thCls} text-right`}>Consultas</th>
                  <th className={`${thCls} text-right`}>% do total</th>
                  <th className={`${thCls} text-right`}>Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredQueriedDomains.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#7F8794]">
                      {isOnline ? 'Nenhum domínio encontrado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  filteredQueriedDomains.map((item, idx) => {
                    const blockedByRule = isDomainBlockedByUserRule(item.domain);
                    const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                    return (
                      <tr key={item.domain + idx} className="hover:bg-white/[0.025] transition-colors">
                        <td className={`${tdCls} text-[#7F8794]`}>{idx + 1}</td>
                        <td className={`${tdCls} text-[#E5E7EB]`}>{item.domain}</td>
                        <td className={`${tdCls} text-right text-[#E5E7EB] tabular-nums`}>{item.count.toLocaleString('pt-BR')}</td>
                        <td className={`${tdCls} text-right text-[#8B93A1] tabular-nums`}>{item.percentage}%</td>
                        <td className={`${tdCls} text-right`}>
                          <button type="button" onClick={() => handleDomainAction(item.domain, !blockedByRule)} disabled={!isOnline || busy} className={blockedByRule ? rowAllowBtn : rowBlockBtn}>
                            {busy ? '...' : blockedByRule ? 'Permitir' : 'Bloquear'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Todos os domínios bloqueados */}
      {activeSubTab === 'blocked' && (
        <div className={`${cardBase} p-4 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.07] mb-3">
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Todos os domínios bloqueados</h3>
            <span className="text-[11px] font-mono text-[#7F8794] tabular-nums">{filteredBlockedDomains.length} domínios</span>
          </div>

          <div className={tableWrap}>
            <table className="w-full min-w-[540px] text-left text-xs font-mono text-[#D1D5DB]">
              <thead className={theadCls}>
                <tr>
                  <th className={`${thCls} w-12`}>#</th>
                  <th className={thCls}>Domínio bloqueado</th>
                  <th className={`${thCls} text-right`}>Bloqueios</th>
                  <th className={`${thCls} text-right`}>% dos bloqueios</th>
                  <th className={`${thCls} text-right`}>Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredBlockedDomains.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#7F8794]">
                      {isOnline ? 'Nenhum domínio bloqueado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  filteredBlockedDomains.map((item, idx) => {
                    const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                    return (
                      <tr key={item.domain + idx} className="hover:bg-white/[0.025] transition-colors">
                        <td className={`${tdCls} text-[#7F8794]`}>{idx + 1}</td>
                        <td className={`${tdCls} text-[#E5E7EB]`}>{item.domain}</td>
                        <td className={`${tdCls} text-right text-[#F87171] tabular-nums`}>{item.count.toLocaleString('pt-BR')}</td>
                        <td className={`${tdCls} text-right text-[#8B93A1] tabular-nums`}>{item.percentage}%</td>
                        <td className={`${tdCls} text-right`}>
                          <button type="button" onClick={() => handleDomainAction(item.domain, false)} disabled={!isOnline || busy} className={rowAllowBtn}>{busy ? '...' : 'Permitir'}</button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Clientes DNS */}
      {activeSubTab === 'clients' && (
        <div className={`${cardBase} p-4 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.07] mb-3">
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Dispositivos / clientes DNS</h3>
            <span className="text-[11px] font-mono text-[#7F8794] tabular-nums">{filteredClients.length} dispositivos</span>
          </div>

          <div className={tableWrap}>
            <table className="w-full min-w-[460px] text-left text-xs font-mono text-[#D1D5DB]">
              <thead className={theadCls}>
                <tr>
                  <th className={`${thCls} w-12`}>#</th>
                  <th className={thCls}>Endereço IP</th>
                  <th className={`${thCls} text-right`}>Consultas</th>
                  <th className={`${thCls} text-right`}>% do tráfego</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#7F8794]">
                      {isOnline ? 'Nenhum cliente registrado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((item, idx) => (
                    <tr key={item.ip + idx} className="hover:bg-white/[0.025] transition-colors">
                      <td className={`${tdCls} text-[#7F8794]`}>{idx + 1}</td>
                      <td className={`${tdCls} text-[#93C5FD] tabular-nums`}>{item.ip}</td>
                      <td className={`${tdCls} text-right text-[#E5E7EB] tabular-nums`}>{item.count.toLocaleString('pt-BR')}</td>
                      <td className={`${tdCls} text-right text-[#8B93A1] tabular-nums`}>{item.percentage}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Servidores upstream */}
      {activeSubTab === 'upstreams' && (
        <div className={`${cardBase} p-4 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.07] mb-3">
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Servidores DNS upstream configurados</h3>
            <span className="text-[11px] font-mono text-[#7F8794] tabular-nums">{stats?.top_upstreams.length || 0} servidores</span>
          </div>

          <div className={tableWrap}>
            <table className="w-full min-w-[480px] text-left text-xs font-mono text-[#D1D5DB]">
              <thead className={theadCls}>
                <tr>
                  <th className={`${thCls} w-12`}>#</th>
                  <th className={thCls}>Servidor upstream</th>
                  <th className={`${thCls} text-right`}>Respostas recebidas</th>
                  <th className={`${thCls} text-right`}>Tempo médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {!stats || stats.top_upstreams.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#7F8794]">
                      {isOnline ? 'Nenhum servidor upstream registrado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  stats.top_upstreams.map((item, idx) => (
                    <tr key={item.server + idx} className="hover:bg-white/[0.025] transition-colors">
                      <td className={`${tdCls} text-[#7F8794]`}>{idx + 1}</td>
                      <td className={`${tdCls} text-[#E5E7EB]`}>{item.server}</td>
                      <td className={`${tdCls} text-right text-[#E5E7EB] tabular-nums`}>{item.count.toLocaleString('pt-BR')}</td>
                      <td className={`${tdCls} text-right text-[#6EE7B7] tabular-nums`}>{item.avgTimeMs} ms</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Registro recente de consultas */}
      <div className={`${cardBase} p-4 sm:p-5`}>
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.07] mb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#8B93A1]" strokeWidth={1.8} />
            <h3 className="text-sm font-semibold text-[#F3F4F6]">Registro recente de consultas DNS</h3>
          </div>
          <span className="text-[11px] font-mono text-[#7F8794] tabular-nums">{filteredLogs.length} consultas</span>
        </div>

        <div className="overflow-x-auto max-h-96 border border-white/[0.07] rounded-lg">
          <table className="w-full min-w-[760px] text-left text-xs font-mono text-[#D1D5DB]">
            <thead className={`${theadCls} bg-[#171A20] sticky top-0 z-10`}>
              <tr>
                <th className={thCls}>Hora</th>
                <th className={thCls}>Domínio</th>
                <th className={thCls}>Tipo</th>
                <th className={thCls}>Cliente</th>
                <th className={thCls}>Status</th>
                <th className={thCls}>Regra / motivo</th>
                <th className={`${thCls} text-right`}>Latência</th>
                <th className={`${thCls} text-right`}>Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#7F8794]">
                    {isOnline ? 'Nenhum registro de consulta disponível no momento' : 'AdGuard Home offline'}
                  </td>
                </tr>
              ) : (
                filteredLogs.map((item, idx) => {
                  const isBlocked = item.status === 'BLOCKED';
                  const parsedTime = Date.parse(item.time);
                  const timeFormatted = Number.isFinite(parsedTime)
                    ? new Date(parsedTime).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    : item.time;

                  return (
                    <tr key={idx} className="hover:bg-white/[0.025] transition-colors">
                      <td className={`${tdCls} text-[#7F8794] tabular-nums`}>{timeFormatted}</td>
                      <td className={`${tdCls} text-[#E5E7EB] max-w-xs truncate`} title={item.domain}>
                        {item.domain}
                      </td>
                      <td className={`${tdCls} text-[#8B93A1]`}>{item.dns_type || 'A'}</td>
                      <td className={`${tdCls} text-[#C4CAD4] tabular-nums`}>{item.client}</td>
                      <td className={tdCls}>
                        {isBlocked ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] bg-[#EF4444]/10 text-[#FCA5A5] border border-[#EF4444]/20 font-medium">
                            Bloqueado
                          </span>
                        ) : item.status === 'REWRITTEN' ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] bg-[#F59E0B]/10 text-[#FDE68A] border border-[#F59E0B]/20 font-medium">
                            Reescrito
                          </span>
                        ) : item.status === 'WHITELISTED' || item.isWhitelisted ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] bg-white/[0.05] text-[#D1D5DB] border border-white/[0.08] font-medium" title="Permitido por regra de exceção (Whitelist)">
                            Whitelist
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] bg-[#22C55E]/10 text-[#6EE7B7] border border-[#22C55E]/20 font-medium">
                            Processado
                          </span>
                        )}
                      </td>
                      <td className={`${tdCls} text-[#8B93A1] max-w-xs truncate`} title={item.rule || item.reason}>
                        {item.rule || item.reason}
                      </td>
                      <td className={`${tdCls} text-right text-[#D1D5DB] tabular-nums`}>
                        <div className="flex items-center justify-end gap-1.5">
                          {item.cached && (
                            <span className="px-1 py-px bg-white/[0.05] text-[#8B93A1] border border-white/[0.07] rounded text-[9px] uppercase">
                              cache
                            </span>
                          )}
                          <span title={item.upstream ? `Upstream: ${item.upstream}` : undefined}>
                            {item.elapsed_ms} ms
                          </span>
                        </div>
                      </td>
                      <td className={`${tdCls} text-right`}>
                        {(() => {
                          const blockedByRule = isDomainBlockedByUserRule(item.domain);
                          const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                          return (
                            <button
                              type="button"
                              onClick={() => handleDomainAction(item.domain, !blockedByRule)}
                              disabled={!isOnline || busy}
                              className={blockedByRule ? rowAllowBtn : rowBlockBtn}
                              title={blockedByRule ? 'Permitir domínio' : 'Bloquear domínio'}
                            >{busy ? '...' : blockedByRule ? 'Permitir' : 'Bloquear'}</button>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de limpeza do histórico */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop-enter">
          <div className="bg-[#14171C] border border-white/[0.1] shadow-[0_16px_40px_rgba(0,0,0,0.45)] rounded-t-2xl sm:rounded-xl max-w-lg w-full p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto text-[#F3F4F6] glass-modal-enter">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1 mb-1" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/20 flex items-center justify-center text-[#FCA5A5] shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#F3F4F6]">Limpar Histórico do AdGuard</h3>
                  <span className="text-[11px] font-mono text-[#7F8794]">Query Log & Estatísticas DNS</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="min-w-[40px] min-h-[40px] sm:w-8 sm:h-8 sm:min-w-0 sm:min-h-0 shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] flex items-center justify-center text-xs font-medium text-[#A1A7B3] hover:text-white transition-colors cursor-pointer"
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#C4CAD4] leading-relaxed">
              Esta ação zera o registro de consultas (<code className="bg-white/[0.05] px-1 py-px rounded border border-white/[0.07] text-white font-mono">querylog_clear</code>) e reseta o histórico de domínios bloqueados (<code className="bg-white/[0.05] px-1 py-px rounded border border-white/[0.07] text-white font-mono">stats_reset</code>) no servidor Ubuntu.
            </p>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-mono text-[11px] text-[#8B93A1]">
                  <Terminal className="w-3.5 h-3.5 text-[#A1A7B3]" />
                  Comando Shell Gerado (Ubuntu):
                </span>
                <button
                  type="button"
                  onClick={copyClearCmd}
                  className="flex items-center gap-1 text-[11px] font-mono text-[#C4CAD4] hover:text-white font-medium py-1 cursor-pointer"
                >
                  {copiedCmd ? <Check className="w-3 h-3 text-[#34D399]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCmd ? 'Copiado!' : 'Copiar Comando'}</span>
                </button>
              </div>

              <div className="p-3 bg-[#0F1115] text-[#C4CAD4] rounded-lg border border-white/[0.07] font-mono text-[11px] overflow-x-auto leading-relaxed break-all">
                {clearShellCmd || 'Carregando comando do AdGuard...'}
              </div>
            </div>

            {clearMessage && (
              <div className={`p-3 rounded-lg border text-[11px] font-mono ${
                clearMessage.includes('Erro')
                  ? 'bg-[#EF4444]/10 border-[#EF4444]/25 text-[#FCA5A5]'
                  : 'bg-[#22C55E]/10 border-[#22C55E]/25 text-[#6EE7B7]'
              }`}>
                {clearMessage}
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-3 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className={neutralBtn}
              >
                Fechar
              </button>

              <button
                type="button"
                onClick={handleExecuteClear}
                disabled={isClearing}
                className={`${dangerBtn} justify-center`}
              >
                {isClearing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Limpando...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpar Agora no Servidor</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
