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

  const cardBase = "bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl";

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Top Header NOC Style */}
      <div className={`${cardBase} p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4`}>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
            isOnline ? 'bg-[#22C55E]/15 border-[#22C55E]/35' : 'bg-[#EF4444]/15 border-[#EF4444]/35'
          }`}>
            {isOnline ? <ShieldCheck className="w-5 h-5 text-[#34D399]" /> : <ShieldAlert className="w-5 h-5 text-[#F87171]" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black text-[#F3F4F6] font-title">AdGuard Home</h2>
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7] font-bold font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#34D399]" />
                  Proteção ativa
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#FCA5A5] font-bold font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#F87171]" />
                  AdGuard Home offline
                </span>
              )}
            </div>
            <p className="text-xs text-[#A1A7B3] font-medium mt-0.5">
              Monitoramento DNS, bloqueio de anúncios e telemetria de rede via proxy Nginx (/adguard-api/)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <button
            onClick={() => setShowAdGuardPanel(v => !v)}
            className={`min-h-[38px] flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer ${
              showAdGuardPanel
                ? 'bg-[#22C55E]/18 text-[#A7F3D0] border-[#22C55E]/40'
                : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] border-white/[0.15]'
            }`}
            title="Abrir/fechar painel nativo do AdGuard Home integrado"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
            <span>{showAdGuardPanel ? 'Ocultar Painel' : 'Painel AdGuard'}</span>
          </button>

          <div className="text-right hidden sm:block">
            <span className="text-[10px] text-[#9CA3AF] font-mono font-bold block">Atualização</span>
            <span className="text-xs text-[#F3F4F6] font-mono font-bold tabular-nums">{lastUpdated}</span>
          </div>
          {isAdmin && (
            <button
              onClick={openClearModal}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-2 bg-[#EF4444]/12 hover:bg-[#EF4444]/22 border border-[#EF4444]/35 rounded-xl text-xs font-mono font-bold text-[#FCA5A5] transition-colors cursor-pointer"
              title="Limpar histórico de consultas e resetar estatísticas no AdGuard"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#FCA5A5]" />
              <span>Limpar Histórico</span>
            </button>
          )}

          <button
            onClick={() => fetchAdGuardData(true)}
            disabled={isRefreshing}
            className="min-h-[38px] flex items-center gap-1.5 px-3.5 py-2 bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.26] rounded-xl text-xs font-mono font-bold text-white transition-colors disabled:opacity-50 cursor-pointer"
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
          <div className="flex items-center justify-between flex-wrap gap-2 px-3.5 sm:px-4 py-2.5 border-b border-white/[0.1] bg-white/[0.04]">
            <span className="text-xs font-mono font-black text-[#F3F4F6]">Painel nativo do AdGuard Home integrado — edite filtros, listas, clientes, DNS e todas as rotas aqui</span>
            <a href={adguardPanelUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-[11px] font-mono font-bold text-[#E5E7EB] hover:underline shrink-0">Abrir em nova aba</a>
          </div>
          <iframe src={adguardPanelUrl} title="AdGuard Home" className="w-full bg-white h-[65vh] sm:h-[75vh] min-h-[420px] sm:min-h-[680px]" style={{ border: '0' }} />
        </div>
      )}

      {/* Offline Alert Banner */}
      {!isOnline && !isLoading && (
        <div className="bg-[#EF4444]/14 backdrop-blur-md border border-[#EF4444]/35 rounded-2xl p-4 text-[#F3F4F6] text-xs flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-black text-[#FCA5A5] text-sm font-title">AdGuard Home offline ou sem conexão</div>
            <p className="text-[#D1D5DB] font-medium leading-relaxed">
              Tentando conexão com <code className="bg-white/[0.1] px-1.5 py-0.5 rounded border border-white/[0.15] text-white font-mono font-bold">/adguard-api/</code>.
              Verifique no terminal se o serviço está ativo com <code className="bg-white/[0.1] px-1.5 py-0.5 rounded border border-white/[0.15] text-white font-mono font-bold">sudo systemctl status AdGuardHome</code> e se o Nginx está encaminhando para a porta 8081.
            </p>
          </div>
        </div>
      )}

      {/* Stale Data Warning Banner */}
      {stats?.isStale && (
        <div className="bg-[#F59E0B]/14 backdrop-blur-md border border-[#F59E0B]/35 rounded-2xl p-3.5 text-[#F3F4F6] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#FBBF24] font-mono">[Aviso]</span>
            <span className="font-medium text-[#F3F4F6]">
              Dados desatualizados ({stats.staleAgeSeconds && stats.staleAgeSeconds >= 0 ? `coletados há ${stats.staleAgeSeconds}s` : 'horário anterior'}). Conexão em tempo real indisponível.
            </span>
          </div>
          <span className="text-xs font-mono font-bold text-[#FBBF24] shrink-0">
            Último sync: {stats.last_updated}
          </span>
        </div>
      )}

      {/* Loading / Erro de conexão */}
      {isLoading && !stats && (
        <div className={`${cardBase} p-6 flex items-center justify-center gap-2.5 text-xs font-mono text-[#A1A7B3]`}>
          <RefreshCw className="w-4 h-4 animate-spin text-[#E5E7EB]" />
          <span>Carregando estatísticas e registros do AdGuard Home...</span>
        </div>
      )}

      {fetchError && !isLoading && (
        <div className="bg-[#EF4444]/14 backdrop-blur-md border border-[#EF4444]/35 rounded-2xl p-3.5 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => fetchAdGuardData(true)}
            className="px-3 py-1 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] text-white font-mono font-bold border border-white/[0.16] cursor-pointer shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* KPI Cards Grid (Acumulado Global do AdGuard) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${cardBase} p-4 flex flex-col justify-between`}>
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Status DNS</span>
            <Server className="w-4 h-4 text-[#9CA3AF]" />
          </div>
          <div className="mt-3">
            <div className={`text-2xl font-black tracking-tight font-title ${isOnline ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
              {isOnline ? 'Online' : 'Desconectado'}
            </div>
            <div className="text-xs text-[#A1A7B3] mt-1 flex items-center gap-1.5 font-mono font-bold">
              {isOnline ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>Porta DNS {status?.dns_port || 53} | v{status?.version || 'N/D'}</span>
                </>
              ) : (
                <span className="text-[#F87171]">Sem conexão com a porta 8081</span>
              )}
            </div>
          </div>
        </div>

        <div className={`${cardBase} p-4 flex flex-col justify-between`}>
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Consultas DNS (acumulado)</span>
            <Globe className="w-4 h-4 text-[#D1D5DB]" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-[#F3F4F6] tracking-tight font-mono tabular-nums">
              {isOnline && stats ? stats.num_dns_queries.toLocaleString('pt-BR') : '--'}
            </div>
            <div className="text-xs text-[#A1A7B3] mt-1 font-mono font-medium">
              {isOnline && stats ? 'Total acumulado na janela do AdGuard' : 'Desconectado'}
            </div>
          </div>
        </div>

        <div className={`${cardBase} p-4 flex flex-col justify-between`}>
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Bloqueadas (acumulado)</span>
            <Ban className="w-4 h-4 text-[#F87171]" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-[#F87171] tracking-tight flex items-baseline gap-2 font-mono">
              <span className="tabular-nums">{isOnline && stats ? stats.num_blocked_filtering.toLocaleString('pt-BR') : '--'}</span>
              {isOnline && stats && (
                <span className="text-xs font-black text-[#FCA5A5] tabular-nums">
                  ({stats.blocked_percentage}%)
                </span>
              )}
            </div>
            <div className="text-xs text-[#A1A7B3] mt-1 font-mono font-medium">
              {isOnline && stats ? 'Total filtrado no acumulado global' : 'Desconectado'}
            </div>
          </div>
        </div>

        <div className={`${cardBase} p-4 flex flex-col justify-between`}>
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Clientes ativos</span>
            <Users className="w-4 h-4 text-[#9CA3AF]" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-[#F3F4F6] tracking-tight font-mono tabular-nums">
              {isOnline && stats ? stats.top_clients.length : '--'}
            </div>
            <div className="text-xs text-[#A1A7B3] mt-1 font-mono font-medium">
              {isOnline && stats ? `Latência média: ${stats.avg_processing_time_ms} ms` : 'Desconectado'}
            </div>
          </div>
        </div>
      </div>

      {/* Histórico Temporal de Consultas & Bloqueios */}
      {isOnline && stats && (
        <div className={`${cardBase} p-3.5 sm:p-5 space-y-3`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/[0.1]">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#34D399]" />
              <h3 className="text-sm font-black text-[#F3F4F6] font-title">Histórico de consultas DNS (intervalo selecionado)</h3>
            </div>
            <div className="text-xs font-mono font-medium text-[#A1A7B3]">
              Série coletada pelo painel • 1h a 7d
            </div>
          </div>

          <DualQueryChart height={240} />
        </div>
      )}

      {/* Controle rápido: bloquear/desbloquear domínio */}
      <div className={`${cardBase} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ban className="w-4 h-4 text-[#F87171]" />
            <h3 className="text-sm font-black text-[#F3F4F6] font-title">Bloquear / Desbloquear domínio no AdGuard</h3>
            <span className="text-[11px] font-mono font-bold text-[#9CA3AF]">User rules (DNS)</span>
          </div>
          <span className="text-[11px] font-mono text-[#A1A7B3]">Regras personalizadas: {userRules.length}</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            placeholder="ex.: ads.exemplo.com"
            className="flex-1 min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs text-[#F3F4F6] font-bold placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
          />
          <div className="flex gap-2 flex-wrap w-full sm:w-auto">
            <button
              onClick={() => handleDomainAction(domainInput, true)}
              disabled={!isAdmin || !isOnline || !domainInput.trim() || domainActionBusy !== null}
              className="flex-1 sm:flex-initial justify-center min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-[#EF4444]/85 hover:bg-[#EF4444] disabled:opacity-50 border border-[#EF4444]/50 rounded-xl text-xs font-mono font-bold text-white transition-colors flex items-center gap-1.5 cursor-pointer glass-press"
              title={!isAdmin ? 'Disponível apenas para administradores' : 'Adicionar regra de bloqueio (||dominio^$important)'}
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{domainActionBusy === `block:${domainInput.trim()}` ? 'Aplicando...' : 'Bloquear'}</span>
            </button>
            <button
              onClick={() => handleDomainAction(domainInput, false)}
              disabled={!isAdmin || !isOnline || !domainInput.trim() || domainActionBusy !== null}
              className="flex-1 sm:flex-initial justify-center min-h-[44px] sm:min-h-[38px] px-3 py-2 bg-[#22C55E]/80 hover:bg-[#22C55E] disabled:opacity-50 border border-[#22C55E]/50 rounded-xl text-xs font-mono font-bold text-white transition-colors flex items-center gap-1.5 cursor-pointer glass-press"
              title={!isAdmin ? 'Disponível apenas para administradores' : 'Adicionar regra de permissão/whitelist (@@||dominio^$important)'}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{domainActionBusy === `allow:${domainInput.trim()}` ? 'Aplicando...' : 'Desbloquear/Permitir'}</span>
            </button>
          </div>
        </div>
        <p className="text-[11px] text-[#A1A7B3]">
          Bloquear cria regra <code className="font-mono bg-white/[0.08] px-1 rounded border border-white/[0.14]">||domínio^$important</code>. Desbloquear/permitir cria exceção <code className="font-mono bg-white/[0.08] px-1 rounded border border-white/[0.14]">@@||domínio^$important</code> nas regras do usuário do AdGuard.
        </p>
        {domainActionMsg && (
          <div className={`text-xs font-mono font-bold p-2.5 rounded-xl border ${
            domainActionMsg.type === 'ok'
              ? 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#6EE7B7]'
              : 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#FCA5A5]'
          }`}>
            {domainActionMsg.text}
          </div>
        )}
      </div>

      {/* Navigation Sub-Tabs & Search Filter */}
      <div className={`${cardBase} flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 sm:p-3.5`}>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'overview', label: 'Visão geral' },
            { id: 'queries', label: `Top domínios (${stats?.top_queried_domains.length || 0})` },
            { id: 'blocked', label: `Top bloqueados (${stats?.top_blocked_domains.length || 0})` },
            { id: 'clients', label: `Clientes (${stats?.top_clients.length || 0})` },
            { id: 'upstreams', label: 'Servidores upstream' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1.5 rounded-full text-xs font-mono font-bold border transition-colors cursor-pointer ${
                activeSubTab === tab.id
                  ? 'bg-white/[0.2] text-white border-white/[0.32]'
                  : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.14] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar domínio, cliente ou regra..."
            className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-3 py-2 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs text-[#F3F4F6] font-bold placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
          />
        </div>
      </div>

      {/* Tab 1: Overview */}
      {activeSubTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top Domínios Bloqueados */}
          <div className={`${cardBase} p-3.5 sm:p-5 flex flex-col`}>
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#EF4444]/18 border border-[#EF4444]/35 flex items-center justify-center">
                  <Ban className="w-3.5 h-3.5 text-[#F87171]" />
                </div>
                <h3 className="text-xs font-black text-[#F3F4F6] font-title uppercase tracking-wider">Domínios mais bloqueados</h3>
              </div>
              <span className="text-xs text-[#A1A7B3] font-mono font-bold tabular-nums">
                {filteredBlockedDomains.length} itens
              </span>
            </div>

            <div className="divide-y divide-white/[0.08] mt-2 flex-1 overflow-y-auto max-h-96">
              {filteredBlockedDomains.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#9CA3AF] font-mono font-bold">
                  {isOnline ? 'Nenhum bloqueio registrado com este filtro' : 'AdGuard Home offline'}
                </div>
              ) : (
                filteredBlockedDomains.slice(0, 15).map((item, idx) => {
                  const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                  return (
                  <div key={item.domain + idx} className="py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-white/[0.04] transition-colors px-1 rounded">
                    <div className="flex items-center gap-2.5 min-w-0 pr-2 flex-1">
                      <span className="w-5 text-right font-mono font-bold text-[#9CA3AF]">{idx + 1}.</span>
                      <span className="font-mono font-bold text-[#F3F4F6] truncate" title={item.domain}>{item.domain}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-14 bg-white/[0.08] border border-white/[0.12] rounded h-2 hidden sm:block overflow-hidden">
                        <div className="bg-[#F87171] h-full" style={{ width: `${Math.min(100, item.percentage)}%` }} />
                      </div>
                      <span className="font-mono text-[#F87171] font-black w-10 text-right tabular-nums">{item.count}</span>
                      <button
                        onClick={() => handleDomainAction(item.domain, false)}
                        disabled={!isOnline || busy}
                        className="px-2 py-1 rounded border border-[#22C55E]/35 bg-[#22C55E]/15 text-[#6EE7B7] font-mono font-bold text-[10px] hover:bg-[#22C55E]/25 disabled:opacity-50 cursor-pointer"
                        title="Permitir/desbloquear este domínio"
                      >{busy ? '...' : 'Permitir'}</button>
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Top Domínios Consultados */}
          <div className={`${cardBase} p-3.5 sm:p-5 flex flex-col`}>
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-white/[0.1] border border-white/[0.2] flex items-center justify-center">
                  <Globe className="w-3.5 h-3.5 text-[#E5E7EB]" />
                </div>
                <h3 className="text-xs font-black text-[#F3F4F6] font-title uppercase tracking-wider">Domínios mais consultados</h3>
              </div>
              <span className="text-xs text-[#A1A7B3] font-mono font-bold tabular-nums">
                {filteredQueriedDomains.length} itens
              </span>
            </div>

            <div className="divide-y divide-white/[0.08] mt-2 flex-1 overflow-y-auto max-h-96">
              {filteredQueriedDomains.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#9CA3AF] font-mono font-bold">
                  {isOnline ? 'Nenhuma consulta registrada com este filtro' : 'AdGuard Home offline'}
                </div>
              ) : (
                filteredQueriedDomains.slice(0, 15).map((item, idx) => {
                  const blockedByRule = isDomainBlockedByUserRule(item.domain);
                  const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                  return (
                  <div key={item.domain + idx} className="py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-white/[0.04] transition-colors px-1 rounded">
                    <div className="flex items-center gap-2.5 min-w-0 pr-2 flex-1">
                      <span className="w-5 text-right font-mono font-bold text-[#9CA3AF]">{idx + 1}.</span>
                      <span className="font-mono font-bold text-[#F3F4F6] truncate" title={item.domain}>{item.domain}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[#E5E7EB] font-black w-10 text-right tabular-nums">{item.count}</span>
                      <button
                        onClick={() => handleDomainAction(item.domain, !blockedByRule)}
                        disabled={!isOnline || busy}
                        className={`px-2 py-1 rounded border font-mono font-bold text-[10px] disabled:opacity-50 cursor-pointer ${
                          blockedByRule
                            ? 'border-[#22C55E]/35 bg-[#22C55E]/15 text-[#6EE7B7] hover:bg-[#22C55E]/25'
                            : 'border-[#EF4444]/35 bg-[#EF4444]/15 text-[#FCA5A5] hover:bg-[#EF4444]/25'
                        }`}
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

      {/* Tab 2: Full Top Queried Domains */}
      {activeSubTab === 'queries' && (
        <div className={`${cardBase} p-3.5 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1] mb-3">
            <h3 className="text-sm font-black text-[#F3F4F6] font-title">Todos os domínios consultados</h3>
            <span className="text-xs font-mono font-bold text-[#A1A7B3] tabular-nums">{filteredQueriedDomains.length} domínios</span>
          </div>

          <div className="overflow-x-auto border border-white/[0.12] rounded-xl">
            <table className="w-full min-w-[540px] text-left text-xs font-mono text-[#F3F4F6]">
              <thead className="bg-white/[0.06] text-[#E5E7EB] border-b border-white/[0.1] text-xs font-black">
                <tr>
                  <th className="py-2.5 px-3.5 w-12">#</th>
                  <th className="py-2.5 px-3.5">Domínio</th>
                  <th className="py-2.5 px-3.5 text-right">Consultas</th>
                  <th className="py-2.5 px-3.5 text-right">% do total</th>
                  <th className="py-2.5 px-3.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {filteredQueriedDomains.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#9CA3AF] font-bold">
                      {isOnline ? 'Nenhum domínio encontrado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  filteredQueriedDomains.map((item, idx) => {
                    const blockedByRule = isDomainBlockedByUserRule(item.domain);
                    const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                    return (
                    <tr key={item.domain + idx} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-3.5 text-[#9CA3AF] font-bold">{idx + 1}</td>
                      <td className="py-2.5 px-3.5 text-[#F3F4F6] font-black">{item.domain}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#E5E7EB] font-black tabular-nums">{item.count.toLocaleString('pt-BR')}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#A1A7B3] font-bold tabular-nums">{item.percentage}%</td>
                      <td className="py-2.5 px-3.5 text-right">
                        <button onClick={() => handleDomainAction(item.domain, !blockedByRule)} disabled={!isOnline || busy} className={`px-2.5 py-1 rounded border font-mono font-bold text-[11px] disabled:opacity-50 cursor-pointer ${
                          blockedByRule
                            ? 'border-[#22C55E]/35 bg-[#22C55E]/15 text-[#6EE7B7]'
                            : 'border-[#EF4444]/35 bg-[#EF4444]/15 text-[#FCA5A5]'
                        }`}>{busy ? '...' : blockedByRule ? 'Permitir' : 'Bloquear'}</button>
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

      {/* Tab 3: Full Top Blocked Domains */}
      {activeSubTab === 'blocked' && (
        <div className={`${cardBase} p-3.5 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1] mb-3">
            <h3 className="text-sm font-black text-[#F3F4F6] font-title">Todos os domínios bloqueados</h3>
            <span className="text-xs font-mono font-bold text-[#A1A7B3] tabular-nums">{filteredBlockedDomains.length} domínios</span>
          </div>

          <div className="overflow-x-auto border border-white/[0.12] rounded-xl">
            <table className="w-full min-w-[540px] text-left text-xs font-mono text-[#F3F4F6]">
              <thead className="bg-white/[0.06] text-[#E5E7EB] border-b border-white/[0.1] text-xs font-black">
                <tr>
                  <th className="py-2.5 px-3.5 w-12">#</th>
                  <th className="py-2.5 px-3.5">Domínio bloqueado</th>
                  <th className="py-2.5 px-3.5 text-right">Bloqueios</th>
                  <th className="py-2.5 px-3.5 text-right">% dos bloqueios</th>
                  <th className="py-2.5 px-3.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {filteredBlockedDomains.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#9CA3AF] font-bold">
                      {isOnline ? 'Nenhum domínio bloqueado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  filteredBlockedDomains.map((item, idx) => {
                    const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                    return (
                    <tr key={item.domain + idx} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-3.5 text-[#9CA3AF] font-bold">{idx + 1}</td>
                      <td className="py-2.5 px-3.5 text-[#F3F4F6] font-black">{item.domain}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#F87171] font-black tabular-nums">{item.count.toLocaleString('pt-BR')}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#A1A7B3] font-bold tabular-nums">{item.percentage}%</td>
                      <td className="py-2.5 px-3.5 text-right">
                        <button onClick={() => handleDomainAction(item.domain, false)} disabled={!isOnline || busy} className="px-2.5 py-1 rounded border border-[#22C55E]/35 bg-[#22C55E]/15 text-[#6EE7B7] font-mono font-bold text-[11px] hover:bg-[#22C55E]/25 disabled:opacity-50 cursor-pointer">{busy ? '...' : 'Permitir'}</button>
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

      {/* Tab 4: Clients */}
      {activeSubTab === 'clients' && (
        <div className={`${cardBase} p-3.5 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1] mb-3">
            <h3 className="text-sm font-black text-[#F3F4F6] font-title">Dispositivos / clientes DNS</h3>
            <span className="text-xs font-mono font-bold text-[#A1A7B3] tabular-nums">{filteredClients.length} dispositivos</span>
          </div>

          <div className="overflow-x-auto border border-white/[0.12] rounded-xl">
            <table className="w-full min-w-[460px] text-left text-xs font-mono text-[#F3F4F6]">
              <thead className="bg-white/[0.06] text-[#E5E7EB] border-b border-white/[0.1] text-xs font-black">
                <tr>
                  <th className="py-2.5 px-3.5 w-12">#</th>
                  <th className="py-2.5 px-3.5">Endereço IP</th>
                  <th className="py-2.5 px-3.5 text-right">Consultas</th>
                  <th className="py-2.5 px-3.5 text-right">% do tráfego</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#9CA3AF] font-bold">
                      {isOnline ? 'Nenhum cliente registrado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((item, idx) => (
                    <tr key={item.ip + idx} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-3.5 text-[#9CA3AF] font-bold">{idx + 1}</td>
                      <td className="py-2.5 px-3.5 text-[#34D399] font-black tabular-nums">{item.ip}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#F3F4F6] font-black tabular-nums">{item.count.toLocaleString('pt-BR')}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#A1A7B3] font-bold tabular-nums">{item.percentage}%</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: DNS Upstreams */}
      {activeSubTab === 'upstreams' && (
        <div className={`${cardBase} p-3.5 sm:p-5`}>
          <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1] mb-3">
            <h3 className="text-sm font-black text-[#F3F4F6] font-title">Servidores DNS upstream configurados</h3>
            <span className="text-xs font-mono font-bold text-[#A1A7B3] tabular-nums">{stats?.top_upstreams.length || 0} servidores</span>
          </div>

          <div className="overflow-x-auto border border-white/[0.12] rounded-xl">
            <table className="w-full min-w-[480px] text-left text-xs font-mono text-[#F3F4F6]">
              <thead className="bg-white/[0.06] text-[#E5E7EB] border-b border-white/[0.1] text-xs font-black">
                <tr>
                  <th className="py-2.5 px-3.5 w-12">#</th>
                  <th className="py-2.5 px-3.5">Servidor upstream</th>
                  <th className="py-2.5 px-3.5 text-right">Respostas recebidas</th>
                  <th className="py-2.5 px-3.5 text-right">Tempo médio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {!stats || stats.top_upstreams.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#9CA3AF] font-bold">
                      {isOnline ? 'Nenhum servidor upstream registrado' : 'AdGuard Home offline'}
                    </td>
                  </tr>
                ) : (
                  stats.top_upstreams.map((item, idx) => (
                    <tr key={item.server + idx} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-3.5 text-[#9CA3AF] font-bold">{idx + 1}</td>
                      <td className="py-2.5 px-3.5 text-[#E5E7EB] font-black">{item.server}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#F3F4F6] font-black tabular-nums">{item.count.toLocaleString('pt-BR')}</td>
                      <td className="py-2.5 px-3.5 text-right text-[#34D399] font-black tabular-nums">{item.avgTimeMs} ms</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Histórico Recente de Consultas (Query Log) */}
      <div className={`${cardBase} p-3.5 sm:p-5`}>
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1] mb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#9CA3AF]" />
            <h3 className="text-sm font-black text-[#F3F4F6] font-title">Registro recente de consultas DNS (query log)</h3>
          </div>
          <span className="text-xs font-mono font-bold text-[#A1A7B3] tabular-nums">{filteredLogs.length} consultas</span>
        </div>

          <div className="overflow-x-auto max-h-96 border border-white/[0.12] rounded-xl">
            <table className="w-full min-w-[760px] text-left text-xs font-mono text-[#F3F4F6]">
              <thead className="bg-[#191C22]/95 text-[#E5E7EB] border-b border-white/[0.1] sticky top-0 text-xs font-black">
                <tr>
                  <th className="py-2.5 px-3.5">Hora</th>
                  <th className="py-2.5 px-3.5">Domínio</th>
                  <th className="py-2.5 px-3.5">Tipo</th>
                  <th className="py-2.5 px-3.5">Cliente</th>
                  <th className="py-2.5 px-3.5">Status</th>
                  <th className="py-2.5 px-3.5">Regra / motivo</th>
                  <th className="py-2.5 px-3.5 text-right">Latência</th>
                  <th className="py-2.5 px-3.5 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-[#9CA3AF] font-bold">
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
                      <tr key={idx} className="hover:bg-white/[0.04] transition-colors">
                        <td className="py-2.5 px-3.5 text-[#9CA3AF] tabular-nums font-bold">{timeFormatted}</td>
                        <td className="py-2.5 px-3.5 text-[#F3F4F6] font-black max-w-xs truncate" title={item.domain}>
                          {item.domain}
                        </td>
                        <td className="py-2.5 px-3.5 text-[#A1A7B3] font-bold">{item.dns_type || 'A'}</td>
                        <td className="py-2.5 px-3.5 text-[#E5E7EB] font-bold tabular-nums">{item.client}</td>
                        <td className="py-2.5 px-3.5">
                          {isBlocked ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35 font-mono font-bold">
                              Bloqueado
                            </span>
                          ) : item.status === 'REWRITTEN' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35 font-mono font-bold">
                              Reescrito
                            </span>
                          ) : item.status === 'WHITELISTED' || item.isWhitelisted ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-white/[0.1] text-[#E5E7EB] border border-white/[0.2] font-mono font-bold" title="Permitido por regra de exceção (Whitelist)">
                              Whitelist
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 font-mono font-bold">
                              Processado
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-[#A1A7B3] font-medium max-w-xs truncate" title={item.rule || item.reason}>
                          {item.rule || item.reason}
                        </td>
                        <td className="py-2.5 px-3.5 text-right text-[#F3F4F6] font-mono font-bold tabular-nums">
                          <div className="flex items-center justify-end gap-1.5">
                            {item.cached && (
                              <span className="px-1.5 py-0.2 bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 rounded text-[9px] font-mono uppercase">
                                cache
                              </span>
                            )}
                            <span title={item.upstream ? `Upstream: ${item.upstream}` : undefined}>
                              {item.elapsed_ms} ms
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 text-right">
                          {(() => {
                            const blockedByRule = isDomainBlockedByUserRule(item.domain);
                            const busy = domainActionBusy === `allow:${item.domain}` || domainActionBusy === `block:${item.domain}`;
                            return (
                              <button
                                onClick={() => handleDomainAction(item.domain, !blockedByRule)}
                                disabled={!isOnline || busy}
                                className={`px-2 py-1 rounded border font-mono font-bold text-[10px] disabled:opacity-50 cursor-pointer ${
                                  blockedByRule
                                    ? 'border-[#22C55E]/35 bg-[#22C55E]/15 text-[#6EE7B7]'
                                    : 'border-[#EF4444]/35 bg-[#EF4444]/15 text-[#FCA5A5]'
                                }`}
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

      {/* MODAL DE LIMPEZA DO HISTÓRICO ADGUARD */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop-enter">
          <div className="bg-[#191C22]/94 backdrop-blur-md border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] rounded-t-2xl sm:rounded-2xl max-w-lg w-full p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto text-[#F3F4F6] glass-modal-enter">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto -mt-1 mb-1" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#EF4444]/18 border border-[#EF4444]/35 flex items-center justify-center text-[#FCA5A5] shrink-0">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-[#F3F4F6] font-title">Limpar Histórico do AdGuard</h3>
                  <span className="text-[11px] font-mono text-[#A1A7B3] font-bold">Query Log & Estatísticas DNS</span>
                </div>
              </div>

              <button
                onClick={() => setShowClearModal(false)}
                className="min-w-[40px] min-h-[40px] sm:w-8 sm:h-8 sm:min-w-0 sm:min-h-0 shrink-0 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-xs font-bold font-mono transition-colors cursor-pointer glass-press"
                aria-label="Fechar modal"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-[#D1D5DB] leading-relaxed">
              Esta ação zera o registro de consultas (<code className="bg-white/[0.1] px-1 py-0.5 rounded border border-white/[0.14] text-white font-mono font-bold">querylog_clear</code>) e reseta o histórico de domínios bloqueados (<code className="bg-white/[0.1] px-1 py-0.5 rounded border border-white/[0.14] text-white font-mono font-bold">stats_reset</code>) no servidor Ubuntu.
            </p>

            {/* COMANDO GERADO NO SHELL */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between flex-wrap gap-2 text-xs font-bold text-[#F3F4F6]">
                <span className="flex items-center gap-1.5 font-mono text-[11px] text-[#A1A7B3]">
                  <Terminal className="w-3.5 h-3.5 text-[#E5E7EB]" />
                  Comando Shell Gerado (Ubuntu):
                </span>
                <button
                  onClick={copyClearCmd}
                  className="flex items-center gap-1 text-[11px] font-mono text-[#E5E7EB] hover:underline font-bold py-1 cursor-pointer"
                >
                  {copiedCmd ? <Check className="w-3 h-3 text-[#34D399]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCmd ? 'Copiado!' : 'Copiar Comando'}</span>
                </button>
              </div>

              <div className="p-3 bg-black/45 text-[#E5E7EB] rounded-xl border border-white/[0.1] font-mono text-xs overflow-x-auto leading-relaxed shadow-inner break-all">
                {clearShellCmd || 'Carregando comando do AdGuard...'}
              </div>
            </div>

            {clearMessage && (
              <div className={`p-3 rounded-xl border text-xs font-mono font-bold ${
                clearMessage.includes('Erro')
                  ? 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#FCA5A5]'
                  : 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#6EE7B7]'
              }`}>
                {clearMessage}
              </div>
            )}

            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-white/[0.1]">
              <button
                onClick={() => setShowClearModal(false)}
                className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer glass-press"
              >
                Fechar
              </button>

              <button
                onClick={handleExecuteClear}
                disabled={isClearing}
                className="min-h-[44px] sm:min-h-[38px] flex items-center justify-center gap-1.5 px-4 py-2 bg-[#EF4444]/85 hover:bg-[#EF4444] disabled:opacity-50 border border-[#EF4444]/50 rounded-xl text-xs font-mono font-bold text-white transition-colors cursor-pointer glass-press"
              >
                {isClearing ? (
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Limpando...</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpar Agora no Servidor</span>
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
