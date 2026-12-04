import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  Terminal, 
  ExternalLink, 
  Copy, 
  Check, 
  Eye, 
  EyeOff, 
  Globe, 
  ArrowUpRight, 
  ChevronDown, 
  ChevronUp, 
  Lock, 
  Unlock, 
  Key 
} from 'lucide-react';
import { SERVER_IPV6 } from '../config';
import { AdGuardStatsCard } from './AdGuardStatsCard';
import { useSecurityVault } from '../context/SecurityVaultContext';
import { getStoredAuth } from '../services/authService';
import { getAdGuardStats, getAdGuardStatus, AdGuardStats, AdGuardStatus } from '../services/adguardService';

interface QuickAccessCardProps {
  serverIp?: string;
  serverIpv6?: string;
  showAdGuardStatsDefault?: boolean;
}

export const QuickAccessCard: React.FC<QuickAccessCardProps> = ({
  serverIp = '192.168.100.23',
  serverIpv6,
  showAdGuardStatsDefault = true
}) => {
  const { isUnlocked, lock, requestUnlock, sshUser, sshPassword } = useSecurityVault();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showSshPass, setShowSshPass] = useState<boolean>(false);
  const [selectedSshVersion, setSelectedSshVersion] = useState<'ipv6' | 'ipv4'>('ipv6');
  const [showDetailedAdGuardStats, setShowDetailedAdGuardStats] = useState<boolean>(showAdGuardStatsDefault);

  const [adguardStats, setAdguardStats] = useState<AdGuardStats | null>(null);
  const [adguardStatus, setAdguardStatus] = useState<AdGuardStatus | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchStats = async () => {
      try {
        const [statsData, statusData] = await Promise.all([
          getAdGuardStats(),
          getAdGuardStatus()
        ]);
        if (isMounted) {
          setAdguardStats(statsData);
          setAdguardStatus(statusData);
        }
      } catch {
        if (isMounted) {
          setAdguardStats(null);
          setAdguardStatus(null);
        }
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 4000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const isAdguardOnline = Boolean(adguardStatus?.online || adguardStats?.online);

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const copyToClipboard = (text: string, key: string) => {
    void copyTextSafe(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const adguardUrl = `http://${serverIp}:8081/#`;
  const authSession = getStoredAuth();
  const isAdmin = authSession?.role === 'admin' || (authSession?.user || '').trim().toLowerCase() === 'admin';

  const effectiveUser = isUnlocked && isAdmin && sshUser ? sshUser : null;
  const displayUser = isUnlocked 
    ? (isAdmin ? (sshUser || 'não configurado') : 'Disponível apenas para administradores') 
    : '••••••••';
  const displayPassword = isUnlocked 
    ? (isAdmin ? (showSshPass ? (sshPassword || 'não configurado') : '••••••••••••') : 'Disponível apenas para administradores')
    : '••••••••••••';

  const userForCmd = effectiveUser || 'user';
  const targetIpv6 = serverIpv6 || SERVER_IPV6;
  const ipv4SshCmd = `ssh ${userForCmd}@${serverIp}`;
  const ipv6SshCmd = `ssh ${userForCmd}@[${targetIpv6}]`;
  const currentSshCmd = selectedSshVersion === 'ipv6' ? ipv6SshCmd : ipv4SshCmd;

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Security Vault Banner */}
      <div className={`p-3.5 px-4 rounded-2xl border backdrop-blur-md shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] flex flex-wrap items-center justify-between gap-3 transition-colors ${
        isUnlocked 
          ? 'bg-[#22C55E]/10 border-[#22C55E]/30 text-[#F3F4F6]' 
          : 'bg-[#181B20]/72 border-white/[0.12] text-[#F3F4F6]'
      }`}>
        <div className="flex items-center gap-2.5">
          {isUnlocked ? <Unlock className="w-5 h-5 text-[#6EE7B7] shrink-0" /> : <Lock className="w-5 h-5 text-[#FDE68A] shrink-0" />}
          <div>
            <span className="text-xs font-bold font-title block text-[#F3F4F6]">
              {isUnlocked ? 'Cofre de segurança desbloqueado' : 'Credenciais e senhas protegidas'}
            </span>
            <span className="text-xs text-[#A1A7B3] font-mono">
              {isUnlocked 
                ? 'Acesso de administrador ativo. As senhas estão visíveis.' 
                : 'As senhas de infraestrutura estão ocultas. Digite a senha mestre para revelar.'}
            </span>
          </div>
        </div>

        <div>
          {isUnlocked ? (
            <button
              onClick={lock}
              className="px-3.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Bloquear agora</span>
            </button>
          ) : (
            <button
              onClick={() => requestUnlock('Acesso às senhas do servidor')}
              className="px-3.5 py-1.5 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white text-xs font-bold transition-colors flex items-center gap-1.5 border border-white/[0.24] cursor-pointer"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Desbloquear senhas</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: AdGuard Home */}
        <div className="rounded-2xl p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-[#7DD3FC] shrink-0" />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold font-title text-[#F3F4F6]">AdGuard Home</h3>
                    {isAdguardOnline && adguardStats ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                        {adguardStats.blocked_percentage}% bloqueado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
                        Offline
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#A1A7B3] mt-0.5">
                    {isAdguardOnline 
                      ? 'Painel de bloqueio de anúncios e proteção DNS (/adguard-api/)' 
                      : 'Serviço offline ou aguardando proxy Nginx'}
                  </p>
                </div>
              </div>

              <a
                href={adguardUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="p-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] transition-colors cursor-pointer"
                title="Abrir AdGuard Home em nova aba"
              >
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mb-3 p-2 sm:p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] font-mono text-center">
              <div className="min-w-0">
                <span className="text-[11px] text-[#A1A7B3] block font-sans font-semibold">Bloqueio</span>
                <span className={`text-xs sm:text-sm font-bold tabular-nums truncate block ${isAdguardOnline && adguardStats ? 'text-[#6EE7B7]' : 'text-[#9CA3AF]'}`}>
                  {isAdguardOnline && adguardStats ? `${adguardStats.blocked_percentage}%` : 'N/D'}
                </span>
              </div>
              <div className="border-x border-white/[0.1] min-w-0 px-1">
                <span className="text-[11px] text-[#A1A7B3] block font-sans font-semibold">Consultas</span>
                <span className={`text-xs sm:text-sm font-bold tabular-nums truncate block ${isAdguardOnline && adguardStats ? 'text-[#F3F4F6]' : 'text-[#9CA3AF]'}`}>
                  {isAdguardOnline && adguardStats ? adguardStats.num_dns_queries.toLocaleString('pt-BR') : 'N/D'}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-[11px] text-[#A1A7B3] block font-sans font-semibold">Barrados</span>
                <span className={`text-xs sm:text-sm font-bold tabular-nums truncate block ${isAdguardOnline && adguardStats ? 'text-[#FCA5A5]' : 'text-[#9CA3AF]'}`}>
                  {isAdguardOnline && adguardStats ? adguardStats.num_blocked_filtering.toLocaleString('pt-BR') : 'N/D'}
                </span>
              </div>
            </div>

            {/* Credentials Grid */}
            <div className="space-y-2 font-mono text-xs">
              {/* URL */}
              <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 overflow-hidden">
                  <Globe className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                  <span className="text-[#A1A7B3] font-sans font-semibold">URL:</span>
                  <a
                    href={adguardUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-[#7DD3FC] font-bold hover:underline truncate"
                  >
                    {adguardUrl}
                  </a>
                </div>
                <button
                  onClick={() => copyToClipboard(adguardUrl, 'adguard-url')}
                  className="p-1.5 rounded-lg bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] transition-colors cursor-pointer"
                  title="Copiar link"
                >
                  {copiedKey === 'adguard-url' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Autenticação Segura no Servidor */}
              <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 overflow-hidden">
                  <span className="text-[#A1A7B3] font-sans font-semibold">Autenticação:</span>
                  <span className="text-[#6EE7B7] font-bold text-xs font-mono truncate">
                    Injetada pelo Nginx
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.08] text-[#E5E7EB] border border-white/[0.14] font-bold">
                  Nível servidor
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={() => setShowDetailedAdGuardStats(!showDetailedAdGuardStats)}
              className="min-h-[40px] py-2 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>{showDetailedAdGuardStats ? 'Recolher estatísticas' : 'Ver domínios e DNS'}</span>
              {showDetailedAdGuardStats ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            <a
              href={adguardUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="min-h-[40px] py-2 px-3 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 border border-white/[0.24] cursor-pointer"
            >
              <span>Abrir AdGuard</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Card 2: SSH do Ubuntu Server */}
        <div className="rounded-2xl p-4 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between flex-wrap gap-2 mb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Terminal className="w-5 h-5 text-[#E5E7EB] shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold font-title text-[#F3F4F6]">SSH do Ubuntu Server</h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-white/[0.08] text-[#E5E7EB] border border-white/[0.14]">
                      Porta 22
                    </span>
                  </div>
                  <p className="text-xs text-[#A1A7B3] mt-0.5">
                    Terminal remoto seguro (OpenSSH) do samuelserver
                  </p>
                </div>
              </div>

              {/* Seletor IPv6 / IPv4 */}
              <div className="flex items-center p-1 rounded-xl bg-white/[0.05] border border-white/[0.12] text-xs font-mono shrink-0">
                <button
                  onClick={() => setSelectedSshVersion('ipv6')}
                  className={`px-2.5 py-0.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    selectedSshVersion === 'ipv6'
                      ? 'bg-white/[0.18] text-white border border-white/[0.24]'
                      : 'text-[#A1A7B3] hover:text-white border border-transparent'
                  }`}
                  title="Acesso SSH via IPv6"
                >
                  IPv6
                </button>
                <button
                  onClick={() => setSelectedSshVersion('ipv4')}
                  className={`px-2.5 py-0.5 rounded-lg font-bold transition-colors cursor-pointer ${
                    selectedSshVersion === 'ipv4'
                      ? 'bg-white/[0.18] text-white border border-white/[0.24]'
                      : 'text-[#A1A7B3] hover:text-white border border-transparent'
                  }`}
                  title="Acesso SSH via IPv4"
                >
                  IPv4
                </button>
              </div>
            </div>

            {/* Credentials Grid */}
            <div className="space-y-2 font-mono text-xs">
              {/* IPv6 SSH Command */}
              <div className={`p-2.5 rounded-xl border transition-colors ${
                selectedSshVersion === 'ipv6' 
                  ? 'bg-white/[0.07] border-white/[0.2]' 
                  : 'bg-white/[0.03] border-white/[0.08] opacity-60'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 text-xs font-sans text-[#A1A7B3] font-semibold min-w-0 flex-1">
                    <span className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[#F3F4F6] border border-white/[0.14] font-bold shrink-0">IPv6</span>
                    <span className="truncate">ssh {userForCmd}@[{targetIpv6}]</span>
                  </div>
                  <button
                    onClick={() => copyToClipboard(ipv6SshCmd, 'ssh-ipv6')}
                    className="p-1.5 rounded-lg bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] transition-colors cursor-pointer shrink-0"
                    title="Copiar comando SSH IPv6"
                  >
                    {copiedKey === 'ssh-ipv6' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <code className="text-[#F3F4F6] font-bold text-xs block truncate select-all">
                  {ipv6SshCmd}
                </code>
              </div>

              {/* IPv4 SSH Command */}
              <div className={`p-2.5 rounded-xl border transition-colors ${
                selectedSshVersion === 'ipv4' 
                  ? 'bg-white/[0.07] border-white/[0.2]' 
                  : 'bg-white/[0.03] border-white/[0.08] opacity-60'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 text-xs font-sans text-[#A1A7B3] font-semibold min-w-0 flex-1">
                    <span className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[#F3F4F6] border border-white/[0.14] font-bold shrink-0">IPv4</span>
                    <span className="truncate">ssh {userForCmd}@{serverIp}</span>
                  </div>
                  <button
                    onClick={() => copyToClipboard(ipv4SshCmd, 'ssh-ipv4')}
                    className="p-1.5 rounded-lg bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] transition-colors cursor-pointer shrink-0"
                    title="Copiar comando SSH IPv4"
                  >
                    {copiedKey === 'ssh-ipv4' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <code className="text-[#F3F4F6] font-bold text-xs block truncate select-all">
                  {ipv4SshCmd}
                </code>
              </div>

              {/* User & Password Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                {/* User */}
                <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-[#A1A7B3] font-sans font-semibold">Login:</span>
                    <span className={`font-bold truncate ${isUnlocked && (!isAdmin || !sshUser) ? 'text-[#9CA3AF] italic font-normal text-xs' : 'text-[#F3F4F6]'}`}>
                      {displayUser}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      if (!isUnlocked) {
                        requestUnlock('Acesso às credenciais SSH');
                      } else if (isAdmin && sshUser) {
                        copyToClipboard(sshUser, 'ssh-user');
                      }
                    }}
                    className="p-1 rounded-lg bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                    title={!isUnlocked ? 'Desbloquear cofre' : (isAdmin ? (sshUser ? 'Copiar login' : 'Não configurado') : 'Disponível apenas para administradores')}
                    disabled={isUnlocked && (!isAdmin || !sshUser)}
                  >
                    {!isUnlocked ? (
                      <Lock className="w-3.5 h-3.5 text-[#FDE68A]" />
                    ) : copiedKey === 'ssh-user' ? (
                      <Check className="w-3.5 h-3.5 text-[#6EE7B7]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Password */}
                <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-[#A1A7B3] font-sans font-semibold">Senha:</span>
                    <span className={`font-mono text-xs truncate ${isUnlocked && (!isAdmin || (showSshPass && !sshPassword)) ? 'text-[#9CA3AF] italic font-sans font-normal' : 'text-[#F3F4F6] font-bold'}`}>
                      {displayPassword}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => {
                        if (!isUnlocked) {
                          requestUnlock('Visualizar senha SSH do servidor', () => setShowSshPass(true));
                        } else if (isAdmin) {
                          setShowSshPass(!showSshPass);
                        }
                      }}
                      className="p-1 rounded-lg bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] transition-colors cursor-pointer disabled:opacity-40"
                      title={!isUnlocked ? 'Desbloquear com senha mestre' : (isAdmin ? (showSshPass ? 'Ocultar senha' : 'Ver senha') : 'Disponível apenas para administradores')}
                      disabled={isUnlocked && !isAdmin}
                    >
                      {!isUnlocked ? (
                        <Lock className="w-3.5 h-3.5 text-[#FDE68A]" />
                      ) : showSshPass ? (
                        <EyeOff className="w-3.5 h-3.5 text-[#6EE7B7]" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        if (!isUnlocked) {
                          requestUnlock('Copiar senha SSH');
                        } else if (isAdmin && sshPassword) {
                          copyToClipboard(sshPassword, 'ssh-pass');
                        }
                      }}
                      className="p-1 rounded-lg bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] transition-colors cursor-pointer disabled:opacity-40"
                      title={!isUnlocked ? 'Desbloquear cofre' : (isAdmin ? (sshPassword ? 'Copiar senha' : 'Não configurado') : 'Disponível apenas para administradores')}
                      disabled={isUnlocked && (!isAdmin || !sshPassword)}
                    >
                      {copiedKey === 'ssh-pass' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Button */}
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={() => copyToClipboard(currentSshCmd, 'ssh-btn-main')}
              className="w-full py-2.5 px-3 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.24] text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedKey === 'ssh-btn-main' ? (
                <>
                  <Check className="w-4 h-4 text-[#6EE7B7]" />
                  <span className="text-[#6EE7B7] font-bold">
                    {selectedSshVersion === 'ipv6' ? 'Comando SSH IPv6 copiado' : 'Comando SSH IPv4 copiado'}
                  </span>
                </>
              ) : (
                <>
                  <Terminal className="w-4 h-4 text-white" />
                  <span>
                    Copiar comando SSH ({selectedSshVersion.toUpperCase()})
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Estatísticas Detalhadas do AdGuard Home (Expansível / Padrão Aberto) */}
      {showDetailedAdGuardStats && (
        <AdGuardStatsCard />
      )}
    </div>
  );
};

