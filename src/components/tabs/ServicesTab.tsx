import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  ShieldCheck, 
  RefreshCw, 
  Search, 
  Globe,
  Copy,
  Check
} from 'lucide-react';
import { ServiceItem } from '../../types';
import { getServices } from '../../services/api';
import { getAuthHeaders } from '../../services/authService';

interface ServicesTabProps {
  services: ServiceItem[];
  isLoading: boolean;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  isStaleData?: boolean;
}

type FilterType = 'all' | 'active' | 'stopped' | 'enabled' | 'disabled';

interface KnownServiceMeta {
  key: string;
  aliases: string[];
  name: string;
  desc: string;
  port?: string | number;
  isFuture?: boolean;
  isExternal?: boolean;
}

const KNOWN_SERVICES_META: KnownServiceMeta[] = [
  { 
    key: 'ssh', 
    aliases: ['ssh', 'sshd', 'openssh-server', 'openssh server', 'openssh'], 
    name: 'OpenSSH Server', 
    desc: 'Serviço de acesso remoto seguro e criptografado SSH', 
    port: 22 
  },
  { 
    key: 'adguard', 
    aliases: ['adguardhome', 'adguard-home', 'adguard_home', 'adguard home', 'adguard'], 
    name: 'AdGuard Home', 
    desc: 'Servidor DNS com bloqueio de anúncios e rastreadores', 
    port: '53, 8081' 
  },
  { 
    key: 'server-panel', 
    aliases: ['server-panel', 'server-monitor', 'serverpanel', 'servermonitor', 'server panel'], 
    name: 'Server Panel', 
    desc: 'Daemon de telemetria, gerenciamento de arquivos e monitoramento do Ubuntu', 
    port: 3000 
  },
  { 
    key: 'nginx', 
    aliases: ['nginx', 'nginx web server', 'nginx-server'], 
    name: 'Nginx Web Server', 
    desc: 'Servidor web reverso HTTP e roteador de rotas /api e /adguard-api', 
    port: '80, 443' 
  },
  { 
    key: 'cron', 
    aliases: ['cron', 'crond', 'cron daemon'], 
    name: 'Cron Daemon', 
    desc: 'Agendador de tarefas periódicas automatizadas do sistema', 
    port: undefined 
  },
  { 
    key: 'systemd-resolved', 
    aliases: ['systemd-resolved', 'resolved', 'systemd resolved'], 
    name: 'systemd-resolved', 
    desc: 'Resolvedor DNS local e gerenciador de rede do Ubuntu', 
    port: 53 
  },
  { 
    key: 'ufw', 
    aliases: ['ufw', 'ufw firewall'], 
    name: 'UFW Firewall', 
    desc: 'Firewall descomplicado do Ubuntu Server', 
    port: undefined 
  },
  { 
    key: 'docker', 
    aliases: ['docker', 'dockerd', 'docker engine'], 
    name: 'Docker Engine', 
    desc: 'Mecanismo de contêineres e microsserviços', 
    port: undefined 
  },
  { 
    key: 'tailscaled', 
    aliases: ['tailscaled', 'tailscale', 'tailscale vpn'], 
    name: 'Tailscale VPN', 
    desc: 'Rede privada mesh VPN segura', 
    port: undefined 
  }
];

export const ServicesTab: React.FC<ServicesTabProps> = ({
  services: initialServices = [],
  isLoading,
  onRefresh,
  isRefreshing = false,
  isStaleData: initialStale = false
}) => {
  const [filter, setFilter] = useState<FilterType>('all');
  const [search, setSearch] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [localServices, setLocalServices] = useState<ServiceItem[]>(initialServices);
  const [isStale, setIsStale] = useState<boolean>(initialStale);
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const [router, setRouter] = useState<any>(null);
  const [routerError, setRouterError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchServices = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      const data = await getServices(abortControllerRef.current.signal);
      setLocalServices(data);
      setIsStale(false);
      setSecondsAgo(0);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setIsStale(true);
      }
    }
  }, []);

  useEffect(() => {
    if (initialServices && initialServices.length > 0) {
      setLocalServices(initialServices);
      setSecondsAgo(0);
    }
  }, [initialServices]);

  useEffect(() => {
    setIsStale(initialStale);
  }, [initialStale]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsAgo(s => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    let id: any = null;
    const loadRouter = async () => {
      try {
        const res = await fetch('/api/mikrotik/status', { headers: getAuthHeaders() });
        const j = await res.json();
        if (!alive) return;
        if (!res.ok || j?.ok === false) { setRouterError(j?.error || `HTTP ${res.status}`); setRouter(null); }
        else { setRouter(j); setRouterError(null); }
      } catch (e:any) { if (alive) { setRouterError(e?.message || 'Falha ao consultar roteador'); setRouter(null); } }
    };
    const start = () => { if (!id) id = setInterval(() => { if (!document.hidden) loadRouter(); }, 10000); };
    const stop = () => { if (id) { clearInterval(id); id = null; } };
    const onVis = () => { if (document.hidden) stop(); else { loadRouter(); start(); } };
    loadRouter(); start();
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; stop(); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  useEffect(() => {
    let interval: any = null;
    const start = () => { if (!interval) interval = setInterval(() => { if (!document.hidden) fetchServices(); }, 6000); };
    const stop = () => { if (interval) { clearInterval(interval); interval = null; } };
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchServices();
        start();
      } else {
        stop();
        if (abortControllerRef.current) abortControllerRef.current.abort();
      }
    };

    fetchServices();
    start();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchServices]);

  const services = localServices.length > 0 ? localServices : initialServices;

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const handleCopyCommand = (serviceName: string, action: 'status' | 'restart', canonicalName?: string) => {
    // Mapeamento para o nome exato da unit systemd
    const unitMap: Record<string, string> = {
      'OpenSSH Server': 'ssh',
      'AdGuard Home': 'AdGuardHome',
      'Server Panel': 'server-panel',
      'Nginx Web Server': 'nginx',
      'Docker Engine': 'docker',
      'Tailscale VPN': 'tailscaled',
      'n8n Workflow Automation': 'n8n',
      'UFW Firewall': 'ufw',
      'Cron Daemon': 'cron',
      'systemd-resolved': 'systemd-resolved'
    };

    const targetUnit = canonicalName || unitMap[serviceName] || serviceName;
    const clean = targetUnit.endsWith('.service') ? targetUnit : `${targetUnit}.service`;
    const cmd = `sudo systemctl ${action} ${clean}`;
    void copyTextSafe(cmd);
    setCopiedId(`${serviceName}-${action}`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Normaliza string para chave alfanumérica única (ex: 'OpenSSH Server' -> 'opensshserver')
  const normalizeKey = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '');

  // Mescla dados reais do sistema com os metadados sem falsos negativos
  const enrichedServices = useMemo(() => {
    const map = new Map<string, ServiceItem>();

    // Indexa os serviços que vieram do backend por múltiplos identificadores
    services.forEach(s => {
      const raw = s.nome.toLowerCase().replace('.service', '').trim();
      const norm = normalizeKey(raw);
      map.set(raw, s);
      map.set(norm, s);

      if ((s as any).canonical) {
        const can = String((s as any).canonical).toLowerCase();
        map.set(can, s);
        map.set(normalizeKey(can), s);
      }
    });

    const result: Array<ServiceItem & { desc: string; port?: string | number; isFuture?: boolean; isExternal?: boolean; installed: boolean; canonicalUnit?: string }> = [];
    const matchedServiceNames = new Set<string>();

    // Prioriza os serviços canônicos
    KNOWN_SERVICES_META.forEach(meta => {
      let found: ServiceItem | undefined = map.get(meta.key.toLowerCase()) || map.get(normalizeKey(meta.key));

      if (!found) {
        for (const alias of meta.aliases) {
          const match = map.get(alias.toLowerCase()) || map.get(normalizeKey(alias));
          if (match) {
            found = match;
            break;
          }
        }
      }

      if (!found) {
        found = map.get(meta.name.toLowerCase()) || map.get(normalizeKey(meta.name));
      }

      if (found) {
        matchedServiceNames.add(found.nome.toLowerCase());
        matchedServiceNames.add(normalizeKey(found.nome));
        const isOnline = found.status === 'ONLINE' || found.ativo === true;
        result.push({
          ...found,
          nome: meta.name,
          status: isOnline ? 'ONLINE' : found.status || 'OFFLINE',
          ativo: isOnline,
          desc: meta.desc,
          port: found.porta || meta.port,
          isFuture: false,
          isExternal: false,
          installed: isOnline || (found as any).installed !== false,
          canonicalUnit: (found as any).canonical || meta.key
        });
      } else {
        // Serviço não encontrado nos processos ativos ou unit systemd
        result.push({
          nome: meta.name,
          status: 'OFFLINE',
          ativo: false,
          habilitado_boot: false,
          pid: null,
          tempo_ativo: 'Não instalado',
          ultima_inicializacao: 'N/D',
          descricao: meta.desc,
          porta: meta.port,
          desc: meta.desc,
          port: meta.port,
          cpu: 'N/D',
          memory: 'N/D',
          uptime: 'Inativo',
          isFuture: false,
          isExternal: false,
          installed: false,
          canonicalUnit: meta.key
        });
      }
    });

    // Adiciona outros serviços retornados pelo backend, sem duplicatas
    services.forEach((s) => {
      const cleanName = s.nome.replace('.service', '').trim();
      if (!matchedServiceNames.has(cleanName.toLowerCase()) && !matchedServiceNames.has(normalizeKey(cleanName))) {
        matchedServiceNames.add(cleanName.toLowerCase());
        matchedServiceNames.add(normalizeKey(cleanName));
        result.push({
          ...s,
          nome: cleanName,
          desc: s.descricao || `Serviço do sistema ${cleanName}`,
          port: s.porta,
          installed: s.status === 'ONLINE' || (s as any).installed !== false,
          canonicalUnit: (s as any).canonical || cleanName
        });
      }
    });

    return result;
  }, [services]);

  // Contadores
  const counts = useMemo(() => {
    let active = 0;
    let stopped = 0;
    let enabled = 0;
    let disabled = 0;

    enrichedServices.forEach(s => {
      if (s.ativo || s.status === 'ONLINE') active++;
      else stopped++;

      if (s.habilitado_boot) enabled++;
      else disabled++;
    });

    return {
      total: enrichedServices.length,
      active,
      stopped,
      enabled,
      disabled
    };
  }, [enrichedServices]);

  // Filtragem e busca
  const filteredList = useMemo(() => {
    return enrichedServices.filter(s => {
      if (filter === 'active' && !(s.ativo || s.status === 'ONLINE')) return false;
      if (filter === 'stopped' && (s.ativo || s.status === 'ONLINE')) return false;
      if (filter === 'enabled' && !s.habilitado_boot) return false;
      if (filter === 'disabled' && s.habilitado_boot) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          s.nome.toLowerCase().includes(q) ||
          (s.desc || '').toLowerCase().includes(q) ||
          (s.port?.toString() || '').includes(q) ||
          (s.pid?.toString() || '').includes(q)
        );
      }

      return true;
    });
  }, [enrichedServices, filter, search]);

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* 1. Faixa de status no topo */}
      <div className="rounded-2xl bg-white/[0.08] backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] gap-px grid grid-cols-2 sm:grid-cols-4 overflow-hidden">
        <div className="p-3.5 sm:p-4 bg-[#181B20]/90">
          <span className="text-[#A1A7B3] text-xs font-bold uppercase tracking-wider block">Total de serviços</span>
          <div className="text-2xl font-black text-white mt-0.5 font-mono tabular-nums">{counts.total}</div>
          <span className="text-[11px] text-[#9CA3AF] block">Monitorados</span>
        </div>

        <div className="p-3.5 sm:p-4 bg-[#22C55E]/[0.08]">
          <span className="text-[#6EE7B7] text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
            Ativos
          </span>
          <div className="text-2xl font-black text-[#6EE7B7] mt-0.5 font-mono tabular-nums">{counts.active}</div>
          <span className="text-[11px] text-[#6EE7B7]/80 font-medium block">Online no sistema</span>
        </div>

        <div className="p-3.5 sm:p-4 bg-[#181B20]/90">
          <span className="text-[#A1A7B3] text-xs font-bold uppercase tracking-wider block">Parados</span>
          <div className="text-2xl font-black text-white mt-0.5 font-mono tabular-nums">{counts.stopped}</div>
          <span className="text-[11px] text-[#9CA3AF] block">Offline / inativos</span>
        </div>

        <div className="p-3.5 sm:p-4 bg-[#181B20]/90">
          <span className="text-[#A1A7B3] text-xs font-bold uppercase tracking-wider block">Habilitados no boot</span>
          <div className="text-2xl font-black text-white mt-0.5 font-mono tabular-nums">{counts.enabled}</div>
          <span className="text-[11px] text-[#9CA3AF] block">Iniciam com o sistema</span>
        </div>
      </div>

      {/* Roteador MikroTik (fonte externa) */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${router ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`} />
            <span className="font-black font-title text-sm text-white">MikroTik RouterOS</span>
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.14] text-[#E5E7EB]">{router?.identity?.name || 'roteador'}</span>
            {router?.resource?.['board-name'] && <span className="text-[11px] font-mono text-[#A1A7B3]">{router.resource['board-name']} · {router.resource.version}</span>}
          </div>
          <span className={`text-[11px] font-mono font-bold ${router ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>{router ? 'online via API 8728' : 'offline'}</span>
        </div>
        {router ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3 text-xs font-mono">
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="text-[10px] uppercase text-[#9CA3AF] font-bold">Uptime</div><div className="font-black text-white">{router.resource?.uptime || '—'}</div></div>
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="text-[10px] uppercase text-[#9CA3AF] font-bold">CPU</div><div className="font-black text-white">{router.resource?.['cpu-load'] || 0}%</div></div>
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="text-[10px] uppercase text-[#9CA3AF] font-bold">RAM</div><div className="font-black text-white">{(()=>{const t=Number(router.resource?.['total-memory']||0),f=Number(router.resource?.['free-memory']||0);return t?Math.round(((t-f)/t)*100):0;})()}%</div></div>
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="text-[10px] uppercase text-[#9CA3AF] font-bold">Dispositivos</div><div className="font-black text-white">{Array.isArray(router.devices) ? router.devices.length : 0}</div></div>
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="text-[10px] uppercase text-[#9CA3AF] font-bold">DNS</div><div className="font-black text-white truncate" title={router.dns?.servers || ''}>{router.dns?.servers || '—'}</div></div>
          </div>
        ) : (
          <div className="mt-2 text-xs font-mono text-[#FCA5A5]">{routerError || 'Sem resposta do roteador.'}</div>
        )}
      </div>

      {/* 2. Barra de busca e filtros */}
      <div className="p-3.5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, porta ou descrição..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl bg-white/[0.06] border border-white/[0.14] text-base sm:text-xs text-[#F3F4F6] font-bold placeholder-[#9CA3AF]/70 focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-between md:justify-end text-xs font-mono">
          <div className="flex items-center gap-1 bg-white/[0.045] p-1 rounded-xl border border-white/[0.12] overflow-x-auto max-w-full">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${filter === 'all' ? 'bg-white/[0.18] text-white' : 'text-[#A1A7B3] hover:text-white'}`}
            >
              Todos
            </button>
            <button
              onClick={() => setFilter('active')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${filter === 'active' ? 'bg-[#22C55E]/25 text-[#6EE7B7] border border-[#22C55E]/35' : 'text-[#A1A7B3] hover:text-[#6EE7B7]'}`}
            >
              Ativos
            </button>
            <button
              onClick={() => setFilter('stopped')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${filter === 'stopped' ? 'bg-[#EF4444]/25 text-[#FCA5A5] border border-[#EF4444]/35' : 'text-[#A1A7B3] hover:text-[#FCA5A5]'}`}
            >
              Parados
            </button>
            <button
              onClick={() => setFilter('enabled')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${filter === 'enabled' ? 'bg-[#38BDF8]/25 text-[#7DD3FC] border border-[#38BDF8]/35' : 'text-[#A1A7B3] hover:text-[#7DD3FC]'}`}
            >
              Habilitados
            </button>
            <button
              onClick={() => setFilter('disabled')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${filter === 'disabled' ? 'bg-white/[0.15] text-white' : 'text-[#A1A7B3] hover:text-white'}`}
            >
              Desabilitados
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isStale && (
              <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                Dado em cache / desatualizado
              </span>
            )}
            <span className="text-[#D1D5DB] font-bold font-mono text-[11px] bg-white/[0.06] px-2.5 py-1 rounded-lg border border-white/[0.12]" aria-live="polite">
              Atualizado há {secondsAgo}s
            </span>
          </div>

          <button
            onClick={() => {
              if (onRefresh) onRefresh();
              fetchServices();
            }}
            disabled={isRefreshing}
            className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white font-bold text-xs font-mono flex items-center gap-1.5 border border-white/[0.24] transition-colors disabled:opacity-50 cursor-pointer"
            title="Atualizar status dos serviços"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* 3. Lista Densa de Serviços com Divisores de 1px */}
      <div className="rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] divide-y divide-white/[0.08] overflow-hidden">
        {filteredList.length === 0 ? (
          <div className="p-10 text-center text-sm font-bold text-[#9CA3AF]">
            Nenhum serviço corresponde aos filtros selecionados.
          </div>
        ) : (
          filteredList.map((svc, idx) => {
            const isOnline = svc.ativo || svc.status === 'ONLINE';
            const isErro = svc.status === 'ERRO';

            return (
              <div 
                key={idx}
                className="p-3.5 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-white/[0.04] transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                    svc.isExternal ? 'bg-[#38BDF8]/15 border-[#38BDF8]/30' : isOnline ? 'bg-[#22C55E]/15 border-[#22C55E]/30' : 'bg-white/[0.06] border-white/[0.12]'
                  }`}>
                    {svc.isExternal ? (
                      <Globe className="w-4 h-4 text-[#7DD3FC]" />
                    ) : (
                      <ShieldCheck className={`w-4 h-4 ${isOnline ? 'text-[#6EE7B7]' : 'text-[#9CA3AF]'}`} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-white font-mono">{svc.nome}</span>
                      {svc.isExternal && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/30">Nuvem</span>
                      )}
                      {svc.isFuture && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/30">Planejado</span>
                      )}
                    </div>
                    <p className="text-xs text-[#A1A7B3] truncate mt-0.5 font-medium">{svc.desc}</p>
                  </div>
                </div>

                <div className="flex items-center flex-wrap gap-3 sm:gap-4 text-xs font-mono shrink-0 justify-between md:justify-end">
                  <div className="text-left sm:text-right">
                    <span className="text-[11px] text-[#9CA3AF] font-sans font-bold block">Porta</span>
                    <span className="text-[#F3F4F6] font-bold tabular-nums">{svc.port || 'Nenhum'}</span>
                  </div>

                  <div className="text-right hidden sm:block">
                    <span className="text-[11px] text-[#9CA3AF] font-sans font-bold block">Boot</span>
                    <span className={`font-bold ${svc.isExternal ? 'text-[#7DD3FC]' : svc.habilitado_boot ? 'text-[#6EE7B7]' : 'text-[#9CA3AF]'}`}>
                      {svc.isExternal ? 'Externo' : svc.habilitado_boot ? 'Habilitado' : 'Manual'}
                    </span>
                  </div>

                  <div className="text-right hidden sm:block">
                    <span className="text-[11px] text-[#9CA3AF] font-sans font-bold block">Processo</span>
                    <span className="text-[#F3F4F6] font-bold tabular-nums">{svc.isExternal ? 'Cloud' : svc.pid ? `PID ${svc.pid}` : 'systemd'}</span>
                  </div>

                  <div className="pl-0 sm:pl-3 border-l-0 sm:border-l border-white/[0.12] min-w-0 sm:min-w-[90px] text-left sm:text-right">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
                      svc.isExternal
                        ? 'bg-[#38BDF8]/15 text-[#7DD3FC] border-[#38BDF8]/35'
                        : svc.isFuture
                        ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35'
                        : isOnline
                        ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'
                        : isErro
                        ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
                        : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12]'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        svc.isExternal ? 'bg-[#38BDF8]' : isOnline ? 'bg-[#22C55E]' : isErro ? 'bg-[#EF4444]' : 'bg-[#9CA3AF]'
                      }`} />
                      {svc.isExternal ? 'Cloud API' : svc.isFuture ? 'Planejado' : isOnline ? 'Online' : isErro ? 'Erro' : 'Offline'}
                    </span>
                  </div>

                  {!svc.isExternal && (
                    <div className="flex items-center gap-1.5 pl-0 sm:pl-2 border-l-0 sm:border-l border-white/[0.1]">
                      <button
                        type="button"
                        onClick={() => handleCopyCommand(svc.nome, 'status', (svc as any).canonicalUnit)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.14] text-[10px] font-mono font-bold text-[#E5E7EB] flex items-center gap-1 transition-colors min-h-[32px] cursor-pointer"
                        title={`Copiar: sudo systemctl status ${(svc as any).canonicalUnit || svc.nome}`}
                        aria-label={`Copiar comando systemctl status para ${svc.nome}`}
                      >
                        {copiedId === `${svc.nome}-status` ? <Check className="w-3 h-3 text-[#6EE7B7]" /> : <Copy className="w-3 h-3 text-[#A1A7B3]" />}
                        <span>status</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyCommand(svc.nome, 'restart', (svc as any).canonicalUnit)}
                        className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.14] text-[10px] font-mono font-bold text-[#E5E7EB] flex items-center gap-1 transition-colors min-h-[32px] cursor-pointer"
                        title={`Copiar: sudo systemctl restart ${(svc as any).canonicalUnit || svc.nome}`}
                        aria-label={`Copiar comando systemctl restart para ${svc.nome}`}
                      >
                        {copiedId === `${svc.nome}-restart` ? <Check className="w-3 h-3 text-[#6EE7B7]" /> : <Copy className="w-3 h-3 text-[#A1A7B3]" />}
                        <span>restart</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
