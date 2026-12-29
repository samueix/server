import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  ShieldCheck, 
  AlertTriangle, 
  RefreshCw, 
  Terminal, 
  Globe, 
  User, 
  Server, 
  Ban, 
  CheckCircle2, 
  Radio, 
  Copy, 
  Check, 
  Activity,
  Filter,
  Flame,
  Lock,
  Layers,
  Clock,
  ShieldX,
  MapPinned,
  LayoutDashboard
} from 'lucide-react';
import { getAuthHeaders } from '../../services/authService';
import { SecurityAccessMap } from './SecurityAccessMap';

interface AttackSource {
  ip: string;
  count: number;
  lastAttempt: string;
  targetUser: string;
  service: string;
  status: 'detectado' | 'bloqueado' | 'investigando';
  ipType?: 'local' | 'tailscale' | 'public' | 'docker' | 'loopback';
  ipTypeLabel?: string;
  country?: string;
  city?: string;
  isp?: string;
  flag?: string;
  failureReason?: 'senha_incorreta' | 'usuario_inexistente' | 'conexao_abortada' | 'scan_http' | 'outro';
  failureReasonLabel?: string;
}

interface SecurityIncident {
  id?: string;
  timestamp: string;
  hora?: string;
  service: string;
  sourceIp: string;
  targetUser?: string;
  failureReason?: 'senha_incorreta' | 'usuario_inexistente' | 'conexao_abortada' | 'scan_http' | 'outro';
  failureReasonLabel?: string;
  location?: string;
  country?: string;
  city?: string;
  isp?: string;
  flag?: string;
  detail: string;
  severity: 'baixa' | 'media' | 'alta';
}

interface UfwRule {
  number: number;
  to: string;
  action: string;
  from: string;
  comment?: string;
}

interface SecurityStatusResponse {
  threatLevel: 'NORMAL' | 'MODERADO' | 'SOB ATAQUE';
  isUnderAttack: boolean;
  totalFailedAttempts24h: number;
  failedAttemptsLastHour: number;
  totalScansDetected: number;
  sshStatus: 'ativo' | 'alerta' | 'normal';
  nginxStatus: 'normal' | 'scans_detectados';
  attackSources: AttackSource[];
  targetAccounts: { user: string; attempts: number }[];
  recentIncidents: SecurityIncident[];
  hourlyDistribution?: { hour: string; count: number }[];
  blockedIpsInUfw?: string[];
  ufwRules?: UfwRule[];
  ufwActive?: boolean;
  externalThreatsCount?: number;
  lanAttemptsCount?: number;
  lastChecked: string;
}

export const SecurityTab: React.FC = () => {
  const [subTab, setSubTab] = useState<'dashboard' | 'map'>('dashboard');
  const [data, setData] = useState<SecurityStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [clearing, setClearing] = useState<boolean>(false);
  const [managingIp, setManagingIp] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  const fetchSecurityStatus = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const candidates = ['/api/security/attack-monitor', '/api/security', '/api/security/status'];
      let res: Response | null = null;
      let lastStatus: number | null = null;

      for (const endpoint of candidates) {
        try {
          const attempt = await fetch(endpoint, {
            headers: {
              'Accept': 'application/json',
              ...getAuthHeaders()
            },
            signal: AbortSignal.timeout(4000)
          });
          if (attempt.ok) {
            res = attempt;
            break;
          }
          lastStatus = attempt.status;
        } catch {
          // Continua tentando os outros endpoints
        }
      }

      if (!res) {
        if (lastStatus === 404) {
          throw new Error('O monitor de segurança (/api/security/attack-monitor) requer que o serviço seja reiniciado no servidor. Execute: sudo systemctl restart server-panel');
        }
        throw new Error(lastStatus ? `Falha ao obter status de segurança: HTTP ${lastStatus}` : 'Servidor de segurança offline ou inacessível.');
      }

      const json: SecurityStatusResponse = await res.json();
      setData(json);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Erro ao comunicar com o monitor de segurança.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleClearHistory = async () => {
    setClearing(true);
    try {
      const res = await fetch('/api/security/clear-history', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        }
      });
      const json = await res.json();
      setActionNotice(json.message || 'Histórico limpo com sucesso!');
      setTimeout(() => setActionNotice(null), 3500);
      fetchSecurityStatus(true);
    } catch (err: any) {
      setActionNotice(`Erro ao limpar: ${err.message}`);
      setTimeout(() => setActionNotice(null), 4000);
    } finally {
      setClearing(false);
    }
  };

  const handleToggleBlockUfw = async (ip: string, isBlocked: boolean) => {
    setManagingIp(ip);
    try {
      const endpoint = isBlocked ? '/api/security/unblock-ip' : '/api/security/block-ip';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ ip })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro na operação do UFW');
      setActionNotice(json.message || (isBlocked ? `IP ${ip} desbloqueado!` : `IP ${ip} bloqueado no UFW!`));
      setTimeout(() => setActionNotice(null), 3500);
      fetchSecurityStatus(true);
    } catch (err: any) {
      setActionNotice(`Erro: ${err.message}`);
      setTimeout(() => setActionNotice(null), 4000);
    } finally {
      setManagingIp(null);
    }
  };

  useEffect(() => {
    fetchSecurityStatus();
    if (!autoRefresh) return;
    let interval: any = null;
    const start = () => { if (!interval) interval = setInterval(() => { if (!document.hidden) fetchSecurityStatus(); }, 6000); };
    const stop = () => { if (interval) { clearInterval(interval); interval = null; } };
    const onVis = () => { if (document.hidden) stop(); else { fetchSecurityStatus(); start(); } };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [autoRefresh]);

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const copyIp = (ip: string) => {
    void copyTextSafe(ip);
    setCopiedIp(ip);
    setTimeout(() => setCopiedIp(null), 2000);
  };


  const isUnderAttack = data?.isUnderAttack || data?.threatLevel === 'SOB ATAQUE';
  const isModerate = data?.threatLevel === 'MODERADO';


  const hourlyList = data?.hourlyDistribution || [];
  const trueMaxHourlyCount = Math.max(0, ...hourlyList.map(h => h.count));
  const maxHourlyCount = Math.max(1, trueMaxHourlyCount);

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      <div className="flex items-center gap-1.5 p-1 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.1)] w-full sm:w-fit flex-wrap">
        <button onClick={() => setSubTab('dashboard')} className={`flex-1 sm:flex-initial justify-center px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-mono font-bold flex items-center gap-2 border transition-colors cursor-pointer ${subTab==='dashboard'?'bg-white/[0.16] text-white border-white/[0.24] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]':'bg-transparent text-[#A1A7B3] border-transparent hover:bg-white/[0.06] hover:text-white'}`}><LayoutDashboard className="w-4 h-4" />Visão Geral</button>
        <button onClick={() => setSubTab('map')} className={`flex-1 sm:flex-initial justify-center px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-mono font-bold flex items-center gap-2 border transition-colors cursor-pointer ${subTab==='map'?'bg-white/[0.16] text-white border-white/[0.24] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]':'bg-transparent text-[#A1A7B3] border-transparent hover:bg-white/[0.06] hover:text-white'}`}><MapPinned className="w-4 h-4" />Mapa de Acessos</button>
      </div>
      {subTab === 'map' && <SecurityAccessMap />} 
      {subTab === 'dashboard' && (<>

      {/* Banner Principal de Status de Ameaça */}
      <div className={`p-4 sm:p-6 rounded-2xl backdrop-blur-md border transition-colors shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] ${
        error
          ? 'bg-[#181B20]/75 border-white/[0.14]'
          : isUnderAttack 
          ? 'bg-[#EF4444]/12 border-[#EF4444]/35' 
          : isModerate 
          ? 'bg-[#F59E0B]/12 border-[#F59E0B]/35' 
          : 'bg-[#22C55E]/10 border-[#22C55E]/30'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0">
            <div className={`w-11 h-11 sm:w-14 sm:h-14 rounded-xl border flex items-center justify-center shrink-0 ${
              error
                ? 'bg-white/[0.08] border-white/[0.16] text-[#FCA5A5]'
                : isUnderAttack 
                ? 'bg-[#EF4444]/25 border-[#EF4444]/45 text-[#FCA5A5]' 
                : isModerate 
                ? 'bg-[#F59E0B]/20 border-[#F59E0B]/40 text-[#FDE68A]' 
                : 'bg-[#22C55E]/20 border-[#22C55E]/40 text-[#6EE7B7]'
            }`}>
              {error ? (
                <AlertTriangle className="w-7 h-7 text-[#FCA5A5]" />
              ) : isUnderAttack ? (
                <Flame className="w-8 h-8 text-[#FCA5A5]" />
              ) : isModerate ? (
                <ShieldAlert className="w-8 h-8 text-[#FDE68A]" />
              ) : (
                <ShieldCheck className="w-8 h-8 text-[#6EE7B7]" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border border-white/[0.16] bg-white/[0.08] text-[#E5E7EB]">
                  Auditor de Segurança & Ataques
                </span>
                <span className="text-xs font-mono text-[#A1A7B3]">
                  Última checagem: {data?.lastChecked || (error ? 'falha na consulta' : '--')}
                </span>
              </div>
              <h1 className="text-xl md:text-2xl font-black font-title text-white mt-1.5">
                {error
                  ? 'Monitor de Segurança em Diagnóstico'
                  : isUnderAttack
                  ? '⚠️ ALERTA: Host sob Ataque de Força Bruta!'
                  : isModerate
                  ? '⚠️ Nível Moderado de Varreduras Detectado'
                  : '🛡️ Sistema Seguro: Nenhuma Ameaça Crítica'}
              </h1>
              <p className="text-xs text-[#D1D5DB] font-medium mt-1">
                Análise em tempo real de logs de autenticação do OpenSSH (Porta 22), varreduras Web Nginx (Porta 80/443) e regras do firewall UFW.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-start md:justify-end shrink-0 flex-wrap">
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-mono font-bold border transition-colors cursor-pointer ${
                autoRefresh ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' : 'bg-white/[0.06] text-[#9CA3AF] border-white/[0.12]'
              }`}
              title="Alternar atualização automática a cada 6s"
            >
              <Radio className={`w-3.5 h-3.5 inline mr-1.5 ${autoRefresh ? 'text-[#6EE7B7]' : ''}`} />
              Auto {autoRefresh ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={handleClearHistory}
              disabled={clearing}
              className="px-3 py-2 min-h-[40px] bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] text-xs font-mono font-bold rounded-xl border border-white/[0.14] transition-colors disabled:opacity-50 cursor-pointer"
              title="Zerar e limpar histórico de falhas e auditoria"
            >
              {clearing ? 'Limpando...' : 'Limpar Histórico'}
            </button>

            <button
              onClick={() => fetchSecurityStatus(true)}
              disabled={refreshing}
              className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] bg-white/[0.16] hover:bg-white/[0.24] text-white text-xs font-mono font-bold rounded-xl border border-white/[0.24] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Verificar Agora</span>
            </button>
          </div>
        </div>
      </div>

      {/* Caixa de Comando para Limpar Histórico de Ataques e Logs no Shell */}
      <div className="p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#E5E7EB]" />
            <span className="font-title font-bold text-sm text-white">Comando Shell para Limpar Histórico de Tentativas no Servidor</span>
          </div>
          <span className="text-[11px] font-mono font-semibold text-[#A1A7B3]">
            Execução via SSH ou aba Terminal & Shell
          </span>
        </div>
        <p className="text-xs text-[#A1A7B3]">
          Para truncar os logs de autenticação do Linux (/var/log/auth.log e /var/log/btmp) e resetar os contadores de ataques e auditoria:
        </p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[#0D0F13]/85 p-2.5 rounded-xl border border-white/[0.1]">
          <code className="text-xs font-mono font-bold text-[#E5E7EB] select-all flex-1 break-all">
            sudo truncate -s 0 /var/log/auth.log && sudo truncate -s 0 /var/log/btmp && sudo systemctl restart ssh
          </code>
          <button
            onClick={() => {
              void copyTextSafe('sudo truncate -s 0 /var/log/auth.log && sudo truncate -s 0 /var/log/btmp && sudo systemctl restart ssh');
            }}
            className="px-3 py-2 min-h-[40px] bg-white/[0.14] hover:bg-white/[0.22] text-white text-xs font-mono font-bold rounded-xl border border-white/[0.2] transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-white" />
            <span>Copiar Comando</span>
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3 bg-[#22C55E]/15 border border-[#22C55E]/35 rounded-xl text-[#6EE7B7] font-bold text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#6EE7B7]" />
            <span>{actionNotice}</span>
          </div>
          <button onClick={() => setActionNotice(null)} className="text-xs font-mono underline hover:text-white cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-[#EF4444]/15 border border-[#EF4444]/35 rounded-xl text-[#F3F4F6] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2">
            <span className="font-mono font-bold text-[#FCA5A5]">[Aviso]</span>
            <span className="font-medium">{error}</span>
          </div>
          <button 
            onClick={() => fetchSecurityStatus(true)} 
            className="px-3 py-1.5 bg-white/[0.1] hover:bg-white/[0.18] border border-[#EF4444]/40 text-[#FCA5A5] font-mono font-bold rounded-lg text-xs self-start sm:self-auto shrink-0 cursor-pointer transition-colors"
          >
            Tentar de novo
          </button>
        </div>
      )}

      {/* Métricas Rápidas de Segurança */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#A1A7B3]">Tentativas de SSH & Login (24h)</span>
            <Lock className="w-4 h-4 text-[#E5E7EB]" />
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-black font-title text-white">
              {data ? data.totalFailedAttempts24h : '--'}
            </span>
            <span className="text-[11px] font-mono font-bold text-[#9CA3AF]">{data ? 'falhas' : 'sem dados'}</span>
          </div>
          <span className="text-[11px] text-[#A1A7B3] mt-1 font-mono font-bold block">
            Rede Local: {data?.lanAttemptsCount || 0} | Externa: {data?.externalThreatsCount || 0}
          </span>
        </div>

        <div className="p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#A1A7B3]">Scans de Bots Web</span>
            <Globe className="w-4 h-4 text-[#7DD3FC]" />
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-black font-title text-[#7DD3FC]">
              {data ? data.totalScansDetected : '--'}
            </span>
            <span className="text-[11px] font-mono font-bold text-[#9CA3AF]">{data ? 'varreduras' : 'sem dados'}</span>
          </div>
          <span className="text-[11px] text-[#A1A7B3] mt-1 font-mono font-bold block">
            Nginx (.env, wp-login, etc)
          </span>
        </div>

        <div className="p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#A1A7B3]">Ameaças Externas WAN</span>
            <Ban className="w-4 h-4 text-[#FCA5A5]" />
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-black font-title text-[#FCA5A5]">
              {data ? (data.externalThreatsCount || 0) : '--'}
            </span>
            <span className="text-[11px] font-mono font-bold text-[#9CA3AF]">{data ? 'ataques' : 'sem dados'}</span>
          </div>
          <span className="text-[11px] text-[#A1A7B3] mt-1 font-mono font-bold block">
            {data?.blockedIpsInUfw?.length || 0} bloqueados no UFW
          </span>
        </div>

        <div className="p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#A1A7B3]">Firewall UFW do Ubuntu</span>
            <ShieldCheck className={`w-4 h-4 ${data?.ufwActive ? 'text-[#6EE7B7]' : data ? 'text-[#FCA5A5]' : 'text-[#9CA3AF]'}`} />
          </div>
          <div className="flex items-center gap-2 mt-2">
            <span className={`w-2.5 h-2.5 rounded-full ${data?.ufwActive ? 'bg-[#22C55E]' : data ? 'bg-[#EF4444]' : 'bg-[#F59E0B]'}`} />
            <span className="text-sm font-black font-title text-white">
              {!data ? (error ? 'UFW: indisponível (erro na consulta)' : 'Verificando UFW...') : data.ufwActive ? 'UFW Ativo & Protegido' : 'UFW Inativo / Verificar'}
            </span>
          </div>
          <span className="text-[11px] text-[#A1A7B3] mt-1 font-mono font-bold block">
            {data?.ufwRules?.length || 0} regras ativas no sistema
          </span>
        </div>
      </div>

      {/* Gráfico Upgraded de Distribuição Temporal dos Ataques (Últimas 12 Horas) */}
      <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.1] pb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#E5E7EB] shrink-0" />
            <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
              Gráfico Temporal de Tentativas de Invasão & Ataques (Por Hora)
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[#A1A7B3] font-bold">
            Pico no período: {trueMaxHourlyCount} tentativas/hora
          </span>
        </div>

        {/* Bar Chart Container */}
        <div className="pt-4 pb-2 overflow-x-auto">
          <div className="min-w-[380px] sm:min-w-0">
            <div className="h-44 w-full flex items-end gap-2 sm:gap-3 px-2 border-b border-white/[0.14]">
              {hourlyList.map((slot, idx) => {
                const hasAttacks = slot.count > 0;
                const heightPercent = hasAttacks ? Math.max(10, Math.round((slot.count / maxHourlyCount) * 100)) : 0;

                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1 group relative h-full justify-end">
                    {/* Tooltip Hover */}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-10 bg-[#111317] border border-white/[0.18] text-white px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold pointer-events-none whitespace-nowrap z-20 shadow-lg">
                      {slot.hour}: {slot.count} tentativa(s)
                    </div>

                    <span className="text-[10px] font-mono font-bold text-[#E5E7EB] mb-1">
                      {slot.count > 0 ? slot.count : ''}
                    </span>

                    <div
                      style={{ height: hasAttacks ? `${heightPercent}%` : '4px' }}
                      className={`w-full rounded-t-md border transition-all duration-300 ${
                        slot.count >= 10
                          ? 'bg-[#EF4444]/85 border-[#EF4444]'
                          : slot.count >= 4
                          ? 'bg-[#F59E0B]/85 border-[#F59E0B]'
                          : hasAttacks
                          ? 'bg-[#38BDF8]/80 border-[#38BDF8]'
                          : 'bg-white/[0.06] border-white/[0.12]'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {/* Horários no eixo X */}
            <div className="flex items-center justify-between gap-1 px-2 pt-2 text-[10px] font-mono font-bold text-[#9CA3AF]">
              {hourlyList.map((slot, idx) => (
                <span key={idx} className="flex-1 text-center truncate">
                  {slot.hour}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Legenda do Gráfico */}
        <div className="flex items-center gap-4 text-[11px] font-mono font-bold text-[#A1A7B3] pt-2.5 flex-wrap border-t border-white/[0.1]">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-white/[0.08] border border-white/[0.2]" />
            <span>0 falhas</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#38BDF8]/80 border border-[#38BDF8]" />
            <span>1-3 tentativas (Baixo)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#F59E0B]/85 border border-[#F59E0B]" />
            <span>4-9 tentativas (Moderado)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#EF4444]/85 border border-[#EF4444]" />
            <span>10+ tentativas (Ataque Força Bruta)</span>
          </div>
        </div>
      </div>

      {/* Grid: Tabela Detalhada de IPs Atacantes + Alvos Mais Buscados */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Tabela de IPs de Origem de Ataque */}
        <div className="lg:col-span-8 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl overflow-hidden">
          <div className="p-4 bg-white/[0.04] border-b border-white/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Ban className="w-4 h-4 text-[#FCA5A5]" />
              <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
                IPs hostis e tentativas de invasão
              </h2>
            </div>
          </div>

          <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs font-mono text-[#E5E7EB]">
                <thead className="bg-white/[0.06] border-b border-white/[0.1] font-bold text-xs text-[#D1D5DB]">
                  <tr>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Origem & Localidade (GeoIP)</th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Horário</th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Usuário Alvo</th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Diagnóstico da Falha</th>
                    <th className="py-2.5 px-3.5 whitespace-nowrap">Tentativas</th>
                    <th className="py-2.5 px-3.5 text-center whitespace-nowrap">Status UFW</th>
                    <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Ação Rápida</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08]">
                  {(data?.attackSources || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#A1A7B3]">
                        <ShieldCheck className="w-8 h-8 text-[#6EE7B7] mx-auto mb-2" />
                        <span className="font-bold block text-sm text-white">Nenhum IP hostil correspondente ao filtro!</span>
                        <span className="text-xs">O firewall e o sistema de autenticação estão estáveis.</span>
                      </td>
                    </tr>
                  ) : (
                    (data?.attackSources || []).map((item, idx) => {
                      const isBlocked = item.status === 'bloqueado';
                      const locLabel = item.city && item.city !== 'Desconhecida' && item.city !== 'WAN'
                        ? `${item.city}, ${item.country}`
                        : item.country || item.ipTypeLabel || 'Acesso Externo';

                      return (
                        <tr key={idx} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-2.5 px-3.5">
                            <div className="flex items-center gap-2 font-bold">
                              <span className="text-sm">{item.flag || '🌐'}</span>
                              <span className="tabular-nums font-black text-white">{item.ip}</span>
                              <button
                                onClick={() => copyIp(item.ip)}
                                className="p-1 hover:bg-white/[0.1] rounded border border-transparent hover:border-white/[0.16] transition-colors cursor-pointer"
                                title="Copiar IP"
                              >
                                {copiedIp === item.ip ? <Check className="w-3 h-3 text-[#6EE7B7]" /> : <Copy className="w-3 h-3 text-[#9CA3AF]" />}
                              </button>
                            </div>
                            <span className="text-[10px] text-[#A1A7B3] font-bold block mt-0.5">
                              {locLabel} {item.isp && item.isp !== 'Externo' && `• ${item.isp}`}
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5 font-bold tabular-nums text-[#E5E7EB] whitespace-nowrap">
                            <span className="bg-white/[0.06] px-2 py-0.5 rounded border border-white/[0.12] text-[11px]">
                              {item.lastAttempt || '--:--:--'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5 font-bold text-[#FCA5A5]">
                            <span className="bg-[#EF4444]/15 px-2 py-0.5 rounded border border-[#EF4444]/35">
                              {item.targetUser || 'root'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-block whitespace-nowrap ${
                              item.failureReason === 'senha_incorreta'
                                ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
                                : item.failureReason === 'usuario_inexistente'
                                ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35'
                                : item.failureReason === 'scan_http'
                                ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/35'
                                : 'bg-white/[0.08] text-[#E5E7EB] border-white/[0.14]'
                            }`}>
                              {item.failureReasonLabel || (item.failureReason === 'senha_incorreta' ? 'Senha Incorreta' : item.failureReason === 'usuario_inexistente' ? 'Usuário Inexistente' : 'Falha Autenticação')}
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5">
                            <span className={`px-2 py-0.5 rounded-full font-black text-[11px] border ${
                              item.count >= 10 
                                ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35' 
                                : item.count >= 4
                                ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35'
                                : 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/35'
                            }`}>
                              {item.count} tentativa(s)
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5 text-center">
                            <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                              isBlocked
                                ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'
                                : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
                            }`}>
                              {isBlocked ? 'BLOQUEADO' : 'ATIVO / DETECTADO'}
                            </span>
                          </td>

                          <td className="py-2.5 px-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={managingIp === item.ip}
                                onClick={() => handleToggleBlockUfw(item.ip, isBlocked)}
                                className={`px-2.5 py-1.5 min-h-[34px] whitespace-nowrap text-white rounded-lg text-[10px] font-mono font-bold border transition-colors disabled:opacity-50 cursor-pointer ${
                                  isBlocked ? 'bg-[#22C55E]/80 hover:bg-[#22C55E] border-[#22C55E]/50' : 'bg-[#EF4444]/85 hover:bg-[#EF4444] border-[#EF4444]/50'
                                }`}
                                title={isBlocked ? 'Desbloquear este IP no firewall UFW' : 'Banir este IP imediatamente no firewall UFW'}
                              >
                                {managingIp === item.ip ? 'Aplicando...' : isBlocked ? 'Desbloquear' : 'Banir no UFW'}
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
        </div>

        {/* Coluna Lateral: Contas Mais Visadas & Recomendações */}
        <div className="lg:col-span-4 space-y-4">
          {/* Usuários Mais Atacados */}
          <div className="p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.1]">
              <User className="w-4 h-4 text-[#E5E7EB]" />
              <h3 className="text-xs font-black text-white font-title uppercase tracking-wider">
                Usuários Alvo Mais Visados
              </h3>
            </div>

            <div className="space-y-2">
              {(!data?.targetAccounts || data.targetAccounts.length === 0) ? (
                <p className="text-xs text-[#9CA3AF] py-2 text-center">Nenhum ataque a usuários registrado.</p>
              ) : (
                data.targetAccounts.map((acc, i) => (
                  <div key={i} className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] text-xs font-mono">
                    <span className="font-bold text-white">{acc.user}</span>
                    <span className="text-[#FCA5A5] font-black">{acc.attempts} tentativas</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Dicas e Ações de Blindagem */}
          <div className="p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-2 text-xs">
            <div className="flex items-center gap-2 text-white font-bold">
              <ShieldCheck className="w-4 h-4 text-[#6EE7B7]" />
              <span>Como Banir IPs no Ubuntu:</span>
            </div>
            <p className="text-[#A1A7B3] text-xs leading-relaxed">
              O botão <strong>"Banir no UFW"</strong> copia a regra exata para você colar na aba Terminal:
            </p>
            <code className="block p-2.5 rounded-xl bg-[#0D0F13]/85 border border-white/[0.12] font-mono text-[11px] font-bold text-[#E5E7EB] select-all">
              sudo ufw insert 1 deny from [IP_DO_ATACANTE]
            </code>
          </div>
        </div>
      </div>

      {/* CASO DE ATAQUE - ATENÇÃO MÁXIMA (DETALHADO) */}
      <div className="p-3.5 sm:p-5 bg-[#EF4444]/10 backdrop-blur-md border border-[#EF4444]/30 shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)] rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#EF4444]/25 pb-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EF4444]/25 border border-[#EF4444]/40 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-[#FCA5A5]" />
            </div>
            <div>
              <h2 className="text-sm font-black font-title text-white uppercase tracking-wide">Atenção: análise detalhada de caso de ataque/intrusão</h2>
              <p className="text-xs text-[#D1D5DB] mt-0.5">Consolidado técnico para triagem, contenção e auditoria. Validar origem antes de qualquer bloqueio para evitar impacto em acessos legítimos.</p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold border ${data?.isUnderAttack || data?.threatLevel === 'SOB ATAQUE' ? 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40' : data?.threatLevel === 'MODERADO' ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35' : 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'}`}>
            {data?.threatLevel || 'NORMAL'} · {data?.isUnderAttack ? 'ação recomendada agora' : 'monitoramento contínuo'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 bg-[#181B20]/75 border border-white/[0.12] rounded-xl"><div className="text-[11px] font-mono font-bold text-[#9CA3AF]">Janela temporal</div><div className="text-lg font-black text-white mt-1">{data?.totalFailedAttempts24h ?? 0} falhas / 24h</div><div className="text-[11px] text-[#A1A7B3] mt-1">{data?.failedAttemptsLastHour ?? 0} na última hora · pico: {trueMaxHourlyCount}/h · SSH/painel: {data?.sshStatus || 'n/d'} · Nginx: {data?.nginxStatus || 'n/d'}</div></div>
          <div className="p-3.5 bg-[#181B20]/75 border border-white/[0.12] rounded-xl"><div className="text-[11px] font-mono font-bold text-[#9CA3AF]">Origem e superfície</div><div className="text-lg font-black text-white mt-1">{data?.externalThreatsCount ?? 0} externas</div><div className="text-[11px] text-[#A1A7B3] mt-1">{data?.lanAttemptsCount ?? 0} LAN/Tailscale · {data?.attackSources?.length ?? 0} fontes únicas · scans web: {data?.totalScansDetected ?? 0}</div></div>
          <div className="p-3.5 bg-[#181B20]/75 border border-white/[0.12] rounded-xl"><div className="text-[11px] font-mono font-bold text-[#9CA3AF]">Contenção (UFW)</div><div className="text-lg font-black text-white mt-1">{data?.blockedIpsInUfw?.length ?? 0} IPs bloqueados</div><div className="text-[11px] text-[#A1A7B3] mt-1">Regras ativas: {data?.ufwRules?.length ?? 0} · Firewall: {data?.ufwActive ? 'ativo' : 'verificar estado'} · ação por origem disponível na tabela</div></div>
          <div className="p-3.5 bg-[#181B20]/75 border border-white/[0.12] rounded-xl"><div className="text-[11px] font-mono font-bold text-[#9CA3AF]">Contexto de verificação</div><div className="text-sm font-black text-white mt-1 break-words">{data?.lastChecked ? new Date(data.lastChecked).toLocaleString('pt-BR') : '--'}</div><div className="text-[11px] text-[#A1A7B3] mt-1">Usuários alvo: {(data?.targetAccounts || []).map(a=>`${a.user} (${a.attempts})`).join(', ') || 'sem recorrência'}</div></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="p-3.5 bg-[#181B20]/75 border border-white/[0.12] rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-black font-title text-white uppercase"><AlertTriangle className="w-4 h-4 text-[#FCA5A5]" /> Vetores, indícios e impacto potencial</div>
            <ul className="text-xs text-[#D1D5DB] space-y-1.5 list-disc pl-4">
              <li><strong>Força bruta / autenticação:</strong> tentativas repetidas contra SSH/painel por IP e usuário; risco de comprometimento por credencial fraca ou vazada.</li>
              <li><strong>Motivos observados:</strong> senha incorreta, usuário inexistente, conexão abortada; cada motivo ajuda a separar erro humano de ataque automatizado.</li>
              <li><strong>Varredura web:</strong> {data?.totalScansDetected ?? 0} evento(s) buscando rotas sensíveis (.env, wp-login, endpoints administrativos); indica reconhecimento de superfície.</li>
              <li><strong>Distribuição temporal:</strong> pico de {trueMaxHourlyCount} tentativa(s)/hora nas últimas 12h — correlacionar com janelas de manutenção, deploys ou acessos legítimos.</li>
              <li><strong>Origem crítica atual:</strong> {data?.attackSources?.[0] ? `${data.attackSources[0].flag || ''} ${data.attackSources[0].ip} (${data.attackSources[0].ipTypeLabel || 'origem'}) · ${data.attackSources[0].count} tentativas · ${data.attackSources[0].service} · usuário ${data.attackSources[0].targetUser} · ${data.attackSources[0].failureReasonLabel || data.attackSources[0].status}` : 'nenhuma origem crítica identificada no momento'}.</li>
              <li><strong>Risco:</strong> acesso não autorizado, escalonamento pós-comprometimento, exfiltração/alteração de dados e indisponibilidade de serviços.</li>
            </ul>
          </div>
          <div className="p-3.5 bg-[#181B20]/75 border border-white/[0.12] rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-black font-title text-white uppercase"><ShieldCheck className="w-4 h-4 text-[#6EE7B7]" /> Resposta, contenção e endurecimento (prioridade)</div>
            <ol className="text-xs text-[#D1D5DB] space-y-1.5 list-decimal pl-4">
              <li><strong>Validação imediata:</strong> confirmar se IP/geolocalização/horário pertencem a acesso legítimo (LAN, Tailscale, seu provedor); nunca bloquear IP administrativo por engano.</li>
              <li><strong>Contenção:</strong> banir no UFW origens externas maliciosas/reincidentes e verificar regra efetiva; reavaliar bloqueios existentes ({data?.blockedIpsInUfw?.length ?? 0}).</li>
              <li><strong>Erradicação/endurecimento:</strong> usar chaves SSH, desabilitar login por senha/root quando viável, senhas fortes/únicas no painel e serviços, manter UFW ativo e expor apenas portas necessárias.</li>
              <li><strong>Monitoramento contínuo:</strong> acompanhar reincidência, novos usuários alvo, mudanças de padrão e scans; repetir triagem após alterações de rede/firewall.</li>
              <li><strong>Evidências para auditoria:</strong> registrar IP, país/cidade/ASN, serviço, usuário alvo, motivo, contagem, timestamps e ação tomada (bloqueio/desbloqueio).</li>
              <li><strong>Escalonamento:</strong> se houver sucesso de login suspeito, alteração não autorizada ou persistência, isolar acesso, rotacionar credenciais/chaves e revisar integridade do host.</li>
            </ol>
          </div>
        </div>

        <div className="p-3.5 bg-[#181B20]/75 border border-white/[0.12] rounded-xl text-xs text-[#F3F4F6]">
          <div className="font-black font-mono mb-1.5">Contenção rápida (UFW) — aplicar com cautela</div>
          <code className="block p-2.5 rounded-lg bg-[#0D0F13]/90 border border-white/[0.12] font-mono text-[11px] text-[#E5E7EB] select-all break-all">sudo ufw insert 1 deny from &lt;IP_ATACANTE&gt; comment 'ataque detectado no painel'</code>
          <div className="text-[11px] text-[#A1A7B3] mt-1.5">Reverter se necessário: <code className="font-mono break-all text-[#E5E7EB]">sudo ufw delete deny from &lt;IP_ATACANTE&gt;</code>. Sempre confirmar que a origem não é confiável antes de aplicar.</div>
        </div>
      </div>

      {/* 5. Linha do Tempo de Incidentes e Auditoria Detalhada */}
      <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1]">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-[#E5E7EB] shrink-0" />
            <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">
              Auditoria em Tempo Real: Últimas Tentativas Registradas no Servidor
            </h2>
          </div>
          <span className="text-[11px] font-mono font-bold text-[#A1A7B3] shrink-0">
            {data?.recentIncidents?.length || 0} incidentes catalogados
          </span>
        </div>

        {(!data?.recentIncidents || data.recentIncidents.length === 0) ? (
          <div className="py-6 text-center text-xs font-mono text-[#9CA3AF]">
            Nenhum incidente de segurança recente registrado nas últimas horas.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {data.recentIncidents.slice(0, 10).map((inc, i) => (
              <div key={i} className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1] flex flex-col justify-between gap-1.5 text-xs font-mono">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-white">
                    <span>{inc.flag || '🌐'}</span>
                    <span className="tabular-nums">{inc.sourceIp}</span>
                  </div>
                  <span className="text-[10px] font-bold text-[#D1D5DB] bg-white/[0.08] px-2 py-0.5 rounded border border-white/[0.12]">
                    {inc.timestamp}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#A1A7B3] truncate">{inc.location || 'WAN Externa'}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                    inc.failureReason === 'senha_incorreta'
                      ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
                      : inc.failureReason === 'usuario_inexistente'
                      ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35'
                      : 'bg-white/[0.08] text-[#E5E7EB] border-white/[0.14]'
                  }`}>
                    {inc.failureReasonLabel || inc.detail}
                  </span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] pt-1.5 border-t border-white/[0.08] flex items-center justify-between">
                  <span>Alvo: <strong className="text-white">{inc.targetUser || 'root'}</strong></span>
                  <span>Serviço: <strong className="text-white">{inc.service}</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </>)}
    </div>
  );
};
