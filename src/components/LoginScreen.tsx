import React, { useEffect, useMemo, useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Cpu,
  Layers,
  Network,
  Globe,
  Thermometer,
  Clock,
  Wifi,
  WifiOff,
  Info
} from 'lucide-react';
import { verifyCredentialsWithServer, getRememberPreference, setRememberPreference } from '../services/authService';

interface LoginScreenProps {
  onLoginSuccess: (user: string, role?: 'admin' | 'user') => void;
  logoutNotice?: string | null;
}

type Telemetry = {
  cpu_percent?: number;
  ram_percent?: number;
  temp_c?: number | null;
  uptime_human?: string;
  uptime_seconds?: number;
  ipv4?: string;
  ipv6?: string;
  primary_interface?: string;
  connection_type?: 'wifi' | 'ethernet' | 'unknown';
  link_speed_mbps?: number | null;
  wifi_signal_dbm?: number | null;
  wifi_signal_percent?: number | null;
  wifi_signal_quality?: string | null;
  os?: string;
  os_version?: string;
};

function formatUptime(seconds?: number, _human?: string) {
  if (typeof seconds !== 'number' || !isFinite(seconds) || seconds < 0) return '—';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const parts: string[] = [];
  if (d > 0) parts.push(`${d}d`);
  parts.push(`${h}h`);
  parts.push(`${m}m`);
  return parts.join(' ');
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess, logoutNotice }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberSession, setRememberSession] = useState<boolean>(() => getRememberPreference());
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [apiHealth, setApiHealth] = useState<'checking' | 'online' | 'offline'>('checking');
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchHealth = async () => {
      try {
        const res = await fetch('/api/health', {
          method: 'GET',
          cache: 'no-store',
          signal: AbortSignal.timeout(3500)
        });
        if (!isMounted) return;
        if (res.ok) {
          const data = await res.json();
          setApiHealth('online');
          if (data.telemetry) setTelemetry(data.telemetry);
        } else {
          setApiHealth('offline');
        }
      } catch {
        if (isMounted) setApiHealth('offline');
      }
    };

    fetchHealth();
    const interval = setInterval(fetchHealth, 5000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  const systemVersion = useMemo(() => {
    const os = (telemetry?.os || 'Ubuntu Server').trim();
    const ver = (telemetry?.os_version || '').trim();
    if (!ver) return os;
    if (os.includes(ver)) return os;
    return `${os} ${ver}`.trim();
  }, [telemetry]);

  const isExpiredNotice = useMemo(() => {
    const t = (logoutNotice || '').toLowerCase();
    return t.includes('expir') || t.includes('inativ') || t.includes('não autoriz') || t.includes('nao autoriz') || t.includes('alteradas');
  }, [logoutNotice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      setRememberPreference(rememberSession);
      const result = await verifyCredentialsWithServer({
        username: username.trim(),
        password,
        remember: rememberSession
      });

      if (result.success && result.user) {
        setSuccessMsg('Autenticado com sucesso. Entrando no painel...');
        setTimeout(() => onLoginSuccess(result.user as string, result.role), 450);
      } else {
        setErrorMsg(result.error || 'Credenciais inválidas. Verifique os dados digitados.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao validar credenciais com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  const cpu = typeof telemetry?.cpu_percent === 'number' ? telemetry.cpu_percent : null;
  const ram = typeof telemetry?.ram_percent === 'number' ? telemetry.ram_percent : null;
  const temp = typeof telemetry?.temp_c === 'number' ? telemetry.temp_c : null;
  const uptime = formatUptime(telemetry?.uptime_seconds, telemetry?.uptime_human);
  const iface = telemetry?.primary_interface || '—';
  const connType = telemetry?.connection_type ?? (iface !== '—' && /^wl/i.test(iface) ? 'wifi' : 'unknown');
  const isWifi = connType === 'wifi';
  const isCable = connType === 'ethernet';

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F3F4F6] flex flex-col justify-center items-center px-3 py-5 sm:p-6 font-sans relative overflow-x-hidden overflow-y-auto select-none">
      {/* Subtle neutral grid & smoky ambient lighting */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.05] -z-0"
        style={{ backgroundImage: 'radial-gradient(currentColor 1.1px, transparent 1.1px)', backgroundSize: '24px 24px' }}
      />
      <div className="absolute -top-32 right-[12%] w-[420px] h-[420px] rounded-full bg-white/[0.035] blur-3xl pointer-events-none -z-0" />
      <div className="absolute -bottom-32 left-[10%] w-[460px] h-[460px] rounded-full bg-[#9CA3AF]/[0.035] blur-3xl pointer-events-none -z-0" />

      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 md:gap-6 relative z-10 items-stretch login-enter">
        {/* Painel Esquerdo */}
        <section className="md:col-span-5 bg-[#16181D]/82 backdrop-blur-md text-white border border-white/[0.13] shadow-[0_22px_50px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.16)] rounded-2xl p-4 sm:p-6 flex flex-col justify-between relative overflow-hidden" aria-label="Status do servidor">
          <div className="absolute -right-5 -bottom-5 w-44 h-44 opacity-[0.07] pointer-events-none select-none">
            <img src="/download.gif" alt="" className="w-full h-full object-contain" />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="inline-flex items-center gap-2 bg-white/[0.1] text-[#F3F4F6] px-3 py-1 rounded-full border border-white/[0.18] font-bold text-xs">
                <span className={`w-2.5 h-2.5 rounded-full ${apiHealth === 'online' ? 'bg-[#34D399]' : apiHealth === 'offline' ? 'bg-[#F87171]' : 'bg-[#FBBF24]'}`} />
                <span>samuelserver</span>
              </div>
              <div className="text-[10px] font-mono font-bold bg-white/[0.07] border border-white/[0.12] px-2 py-1 rounded-lg max-w-[55%] truncate text-right text-[#D1D5DB]" title={systemVersion}>
                {systemVersion}
              </div>
            </div>

            <div className="flex items-start gap-3 mb-4">
              <div className="w-14 h-14 rounded-2xl bg-white/[0.1] border border-white/[0.2] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] flex items-center justify-center text-white p-2.5 shrink-0">
                <svg viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full" aria-hidden="true">
                  <path fill="currentColor" d="M2.273 9.53a2.273 2.273 0 1 0 0-4.546 2.273 2.273 0 0 0 0 4.547Zm9.467-4.984a2.273 2.273 0 1 0 0-4.546 2.273 2.273 0 0 0 0 4.546M7.4 13.108a5.54 5.54 0 0 1-3.775-2.88 3.27 3.27 0 0 1-1.944.24 7.4 7.4 0 0 0 5.328 4.465c.53.113 1.072.169 1.614.166a3.25 3.25 0 0 1-.666-1.9 6 6 0 0 1-.557-.091m3.828 2.285a2.273 2.273 0 1 0 0-4.546 2.273 2.273 0 0 0 0 4.546m3.163-3.108a7.44 7.44 0 0 0 .373-8.726 3.3 3.3 0 0 1-1.278 1.498 5.57 5.57 0 0 1-.183 5.535 3.26 3.26 0 0 1 1.088 1.693M2.098 3.998a3.3 3.3 0 0 1 1.897.486 5.54 5.54 0 0 1 4.464-2.388c.037-.67.277-1.313.69-1.843a7.47 7.47 0 0 0-7.051 3.745"/>
                </svg>
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold font-title leading-tight tracking-tight text-white">Ubuntu Server Panel</h1>
                <p className="text-xs text-[#A1A7B3] mt-1">Acesso seguro • telemetria em tempo real</p>
              </div>
            </div>

            <div className="space-y-2 font-mono text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1]">
                <div className="flex items-center gap-1.5 text-[#D1D5DB]">
                  {apiHealth === 'online' ? <Wifi className="w-3.5 h-3.5 text-[#34D399]" /> : apiHealth === 'offline' ? <WifiOff className="w-3.5 h-3.5 text-[#FBBF24]" /> : <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Conectividade API</span>
                </div>
                <span className="font-bold text-white flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-full ${apiHealth === 'online' ? 'bg-[#34D399] login-pulse' : apiHealth === 'offline' ? 'bg-[#FBBF24]' : 'bg-white/70'}`} />
                  {apiHealth === 'online' ? 'Conectado' : apiHealth === 'offline' ? 'Indisponível' : 'Verificando'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[#A1A7B3]"><Cpu className="w-3.5 h-3.5 text-[#E5E7EB]" /><span>CPU</span></div>
                  <span className="font-bold text-white tabular-nums">{cpu !== null ? `${cpu.toFixed(1)}%` : '--%'}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[#A1A7B3]"><Layers className="w-3.5 h-3.5 text-[#D1D5DB]" /><span>RAM</span></div>
                  <span className="font-bold text-white tabular-nums">{ram !== null ? `${ram.toFixed(1)}%` : '--%'}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[#A1A7B3]"><Thermometer className="w-3.5 h-3.5 text-[#FBBF24]" /><span>Temp</span></div>
                  <span className="font-bold text-white tabular-nums">{temp !== null ? `${temp.toFixed(1)}°C` : 'N/D'}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 text-[#A1A7B3] shrink-0"><Clock className="w-3.5 h-3.5 text-white" /><span>Uptime</span></div>
                  <span className="font-bold text-white tabular-nums text-[11px] sm:text-xs text-right leading-tight whitespace-nowrap">{uptime}</span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-between flex-wrap gap-1.5 sm:gap-2 min-w-0">
                <div className="flex items-center gap-1.5 text-[#A1A7B3] shrink-0">
                  {isWifi ? <Wifi className="w-3.5 h-3.5 text-[#34D399]" /> : <Network className="w-3.5 h-3.5 text-[#34D399]" />}
                  <span>Interface ativa</span>
                </div>
                <span className="font-bold text-white text-right text-[11px] sm:text-xs break-words min-w-0">
                  {isWifi ? (
                    <>
                      Wi-Fi{iface !== '—' ? ` • ${iface}` : ''}
                      {typeof telemetry?.wifi_signal_percent === 'number' ? ` • ${telemetry.wifi_signal_percent}%` : ''}
                      {typeof telemetry?.wifi_signal_dbm === 'number' ? ` (${telemetry.wifi_signal_dbm} dBm)` : ''}
                    </>
                  ) : isCable ? (
                    <>
                      Cabo{iface !== '—' ? ` • ${iface}` : ''}
                      {typeof telemetry?.link_speed_mbps === 'number' && telemetry.link_speed_mbps > 0 ? ` /${telemetry.link_speed_mbps}` : ''}
                    </>
                  ) : (
                    iface
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-white/[0.1] text-[11px] font-mono text-[#D1D5DB] space-y-1.5">
            <div className="flex items-center gap-1.5"><Globe className="w-3.5 h-3.5 text-[#D1D5DB] shrink-0" /><span className="truncate font-semibold">IPv4: {telemetry?.ipv4 || '—'}</span></div>
            <div className="text-[10px] text-[#A1A7B3] truncate font-medium pl-5">IPv6: {telemetry?.ipv6 || '—'}</div>
            <div className="h-1" />
          </div>
        </section>

        {/* Painel Direito */}
        <section className="md:col-span-7 bg-[#17191E]/82 backdrop-blur-md border border-white/[0.13] shadow-[0_22px_50px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.16)] rounded-2xl p-4 sm:p-7 flex flex-col justify-center" aria-label="Autenticação">
          <div>
            <div className="pb-3 mb-5 border-b border-white/[0.1]">
              <h2 className="text-lg sm:text-xl font-bold font-title text-[#F3F4F6]">Acesso ao Sistema</h2>
              <p className="text-xs text-[#A1A7B3] mt-0.5">Autentique-se para gerenciar o servidor Ubuntu</p>
            </div>

            {logoutNotice && (
              <div className={`mb-4 p-3 rounded-xl border flex items-start gap-2.5 text-xs font-medium login-fade ${
                isExpiredNotice
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#FDE68A]'
                  : 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#A7F3D0]'
              }`} role={isExpiredNotice ? 'alert' : 'status'} aria-live="polite">
                {isExpiredNotice ? <AlertCircle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" /> : <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />}
                <span>{logoutNotice}</span>
              </div>
            )}

            {successMsg && (
              <div className="mb-4 p-3 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#A7F3D0] flex items-start gap-2.5 text-xs font-semibold login-fade" role="status" aria-live="polite">
                <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5] flex items-start gap-2.5 text-xs font-semibold login-shake" role="alert" aria-live="assertive">
                <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-username" className="block text-xs font-bold text-[#E5E7EB]">Usuário</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="login-username"
                    name="username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Digite seu usuário"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.14] text-[#F3F4F6] placeholder-[#9CA3AF]/60 text-base sm:text-xs font-mono focus:outline-none focus:bg-white/[0.1] focus:border-white/[0.35] focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)] transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-xs font-bold text-[#E5E7EB]">Senha</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={(e) => setCapsLockOn(e.getModifierState && e.getModifierState('CapsLock'))}
                    onKeyDown={(e) => setCapsLockOn(e.getModifierState && e.getModifierState('CapsLock'))}
                    onBlur={() => setCapsLockOn(false)}
                    placeholder="••••••••"
                    required
                    autoComplete="current-password"
                    aria-describedby={capsLockOn ? 'capslock-hint' : undefined}
                    className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-12 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.14] text-[#F3F4F6] placeholder-[#9CA3AF]/60 text-base sm:text-xs font-mono focus:outline-none focus:bg-white/[0.1] focus:border-white/[0.35] focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] sm:w-9 sm:h-9 flex items-center justify-center text-[#9CA3AF] hover:text-white transition-colors rounded-lg"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showPassword}
                    title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {capsLockOn && (
                  <div id="capslock-hint" className="flex items-center gap-1.5 text-[11px] font-semibold text-[#FDE68A] bg-[#F59E0B]/15 border border-[#F59E0B]/40 rounded-md px-2 py-1 login-fade" role="status">
                    <Info className="w-3.5 h-3.5 text-[#FBBF24]" />
                    <span>Caps Lock ativado</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#D1D5DB] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberSession}
                    onChange={(e) => { setRememberSession(e.target.checked); setRememberPreference(e.target.checked); }}
                    className="w-4 h-4 rounded border border-white/30 accent-white"
                  />
                  <span>Lembrar sessão neste dispositivo</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] py-3 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white font-bold text-sm sm:text-xs border border-white/[0.28] shadow-[0_10px_28px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.3)] transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-wait mt-2 active:scale-[0.99]"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Validando com o servidor...</span>
                  </>
                ) : successMsg ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Autenticado</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Entrar no Painel</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
};
