import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Network, 
  ArrowDown, 
  ArrowUp, 
  Globe, 
  Copy, 
  Check, 
  Search, 
  Users, 
  Filter, 
  ArrowUpDown,
  Laptop,
  Smartphone,
  Shield,
  Clock,
  Radio,
  ExternalLink,
  Info,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  Cpu,
  AlertCircle,
  Router,
  Activity,
  Signal,
  Thermometer,
  Zap,
  Gauge
} from 'lucide-react';
import { NetworkTelemetry, lookupMacVendor, getWifiInfo, scanWifi, connectWifi, WifiInfoResponse, getOntStatus, OntStatusResponse } from '../../services/api';
import { HistoryPoint, ActiveNetworkClient } from '../../types';
import { SparklineChart } from '../SparklineChart';
import { SSH_USER, getDynamicSshCommand } from '../../config';
import { getAdGuardStats } from '../../services/adguardService';

interface NetworkTabProps {
  network: NetworkTelemetry | null;
  history: HistoryPoint[];
  isLoading: boolean;
  isStaleData?: boolean;
}

type ClientSortField = 'ip' | 'name' | 'mac' | 'status' | 'traffic';

const fmtOpticalMetric = (value: number | null | undefined, digits = 2): string => {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toFixed(digits);
};

const rxOpticalQuality = (rx: number | null | undefined) => {
  if (rx == null || !Number.isFinite(rx)) {
    return {
      label: 'Sem leitura',
      text: 'text-[#9CA3AF]',
      badge: 'bg-white/[0.08] text-[#D1D5DB] border-white/[0.14]',
      ring: 'border-white/[0.1]'
    };
  }
  if (rx >= -25) {
    return {
      label: 'Bom',
      text: 'text-[#6EE7B7]',
      badge: 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35',
      ring: 'border-[#22C55E]/35'
    };
  }
  if (rx >= -27) {
    return {
      label: 'Atenção',
      text: 'text-[#FDE68A]',
      badge: 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35',
      ring: 'border-[#F59E0B]/35'
    };
  }
  return {
    label: 'Crítico',
    text: 'text-[#FCA5A5]',
    badge: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35',
    ring: 'border-[#EF4444]/35'
  };
};

const ponStateBadge = (ponState?: string | null, ponStateLabel?: string | null) => {
  const label = ponStateLabel || ponState || 'PON sem leitura';
  const isUp = /\(O5\)/i.test(String(ponState || '')) || /Operacional/i.test(label);
  return {
    label,
    cls: isUp
      ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'
      : 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35'
  };
};

export const NetworkTab: React.FC<NetworkTabProps> = ({
  network,
  history,
  isLoading,
  isStaleData = false
}) => {
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  useEffect(() => {
    setSecondsAgo(0);
    const interval = setInterval(() => {
      setSecondsAgo(s => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [network]);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [clientSearch, setClientSearch] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [clientSort, setClientSort] = useState<ClientSortField>('ip');
  const [clientSortAsc, setClientSortAsc] = useState<boolean>(true);

  const [adguardClients, setAdguardClients] = useState<ActiveNetworkClient[]>([]);

  const [wifiInfo, setWifiInfo] = useState<WifiInfoResponse | null>(null);
  const [wifiLoading, setWifiLoading] = useState(false);
  const [wifiMsg, setWifiMsg] = useState<string | null>(null);
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiBusy, setWifiBusy] = useState(false);
  const [wifiConfirmOpen, setWifiConfirmOpen] = useState(false);

  const [vendorMap, setVendorMap] = useState<Record<string, { vendor: string; isRandomized: boolean; status: 'loading' | 'found' | 'not_found' | 'error' }>>({
    '1CEF03': { vendor: 'Guangzhou V-SOLUTION (Roteador/ONU)', isRandomized: false, status: 'found' },
    'D03957': { vendor: 'Liteon Technology Corp.', isRandomized: false, status: 'found' },
    'FCA13E': { vendor: 'Samsung Electronics Co., Ltd.', isRandomized: false, status: 'found' },
    'FCFBFB': { vendor: 'Cisco Systems, Inc', isRandomized: false, status: 'found' },
    'B827EB': { vendor: 'Raspberry Pi Foundation', isRandomized: false, status: 'found' },
    '001A79': { vendor: 'Apple, Inc.', isRandomized: false, status: 'found' },
    '50EB71': { vendor: 'TP-Link Corporation Limited', isRandomized: false, status: 'found' },
    '58D9D5': { vendor: 'TP-Link Corporation Limited', isRandomized: false, status: 'found' },
    '641666': { vendor: 'Intel Corporate', isRandomized: false, status: 'found' }
  });

  useEffect(() => {
    let isMounted = true;
    const fetchAdguardClients = async () => {
      try {
        const stats = await getAdGuardStats();
        if (!isMounted || !stats) return;

        const clients: ActiveNetworkClient[] = [];
        if (Array.isArray(stats.top_clients)) {
          stats.top_clients.forEach((c: any, idx: number) => {
            if (typeof c === 'object' && c !== null) {
              if (c.ip && typeof c.ip === 'string') {
                const ipStr = c.ip.trim();
                const ipMatch = ipStr.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
                const validIp = ipMatch ? ipMatch[1] : ipStr;
                const nameMatch = c.name || (ipStr.includes('(') ? ipStr.split('(')[0].trim() : undefined);

                clients.push({
                  id: `adg-cli-${idx}`,
                  nome: nameMatch,
                  hostname: nameMatch,
                  ipv4: validIp,
                  status: 'ONLINE',
                  consultas: Number(c.count || 0),
                  interface: undefined
                });
              } else {
                for (const [key, count] of Object.entries(c)) {
                  if (['count', 'ip', 'percentage', 'name'].includes(key.toLowerCase())) continue;

                  const ipMatch = key.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
                  const ip = ipMatch ? ipMatch[1] : key;
                  if (!ip || ip.length < 7) continue;

                  const nameMatch = key.includes('(') ? key.split('(')[0].trim() : undefined;

                  clients.push({
                    id: `adg-cli-${idx}-${ip}`,
                    nome: nameMatch,
                    hostname: nameMatch,
                    ipv4: ip,
                    status: 'ONLINE',
                    consultas: Number(count),
                    interface: undefined
                  });
                }
              }
            }
          });
        }
        if (isMounted) setAdguardClients(clients);
      } catch {
      }
    };

    fetchAdguardClients();
  }, []);


  const fetchWifi = async (scanFirst = false) => {
    try {
      setWifiLoading(true);
      if (scanFirst) {
        try { await scanWifi(); } catch {}
        await new Promise(r => setTimeout(r, 2500));
      }
      const data = await getWifiInfo();
      setWifiInfo(data);
      if (data?.ssid && !wifiSsid) setWifiSsid(data.ssid);
    } catch (e: any) {
      setWifiMsg(e?.message || 'Falha ao obter dados Wi-Fi');
    } finally {
      setWifiLoading(false);
    }
  };

  useEffect(() => {
    let t:any=null;
    const start=()=>{ if(!t) t=setInterval(()=>{ if(!document.hidden) fetchWifi(false); }, 30000); };
    const stop=()=>{ if(t){ clearInterval(t); t=null; } };
    const onVis=()=>{ if(document.hidden) stop(); else { fetchWifi(false); start(); } };
    fetchWifi(false); start(); document.addEventListener('visibilitychange', onVis);
    return ()=>{ stop(); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  const [ont, setOnt] = useState<OntStatusResponse | null>(null);
  const [ontLoading, setOntLoading] = useState<boolean>(true);
  const [ontRefreshing, setOntRefreshing] = useState<boolean>(false);
  const [ontError, setOntError] = useState<string | null>(null);
  const [ontAge, setOntAge] = useState<number>(0);
  const ontReqRef = useRef(0);

  const fetchOnt = async (force = false) => {
    const reqId = ++ontReqRef.current;
    if (force) setOntRefreshing(true);
    setOntLoading(true);
    try {
      const data = await getOntStatus(force);
      if (reqId !== ontReqRef.current) return;
      setOnt(data);
      setOntError(data.ok ? null : (data.error || 'Não foi possível consultar o roteador principal.'));
    } catch (e: any) {
      if (reqId !== ontReqRef.current) return;
      setOntError(e?.message || 'Falha ao consultar o roteador principal.');
    } finally {
      if (reqId === ontReqRef.current) {
        setOntLoading(false);
        setOntRefreshing(false);
      }
    }
  };

  useEffect(() => {
    let t: any = null;
    const run = () => { if (!document.hidden) fetchOnt(false); };
    const start = () => { if (!t) t = setInterval(run, 15000); };
    const stop = () => { if (t) { clearInterval(t); t = null; } };
    const onVis = () => { if (document.hidden) stop(); else { fetchOnt(false); start(); } };
    fetchOnt(false);
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
      ontReqRef.current++;
    };
  }, []);

  useEffect(() => {
    const ts = ont?.fetchedAt ? new Date(ont.fetchedAt).getTime() : 0;
    if (!ts) { setOntAge(0); return; }
    const update = () => setOntAge(Math.max(0, Math.floor((Date.now() - ts) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [ont?.fetchedAt]);

  const handleWifiConnect = () => {
    if (!wifiSsid.trim()) { setWifiMsg('Informe o SSID.'); return; }
    setWifiConfirmOpen(true);
  };

  const executeWifiConnect = async () => {
    setWifiConfirmOpen(false);
    try {
      setWifiBusy(true); setWifiMsg(null);
      const res = await connectWifi(wifiSsid.trim(), wifiPass);
      setWifiMsg(res.message || (res.success ? 'Aplicado.' : 'Falha.'));
      setWifiPass('');
      setTimeout(() => fetchWifi(false), 5000);
    } catch (e: any) {
      setWifiMsg(e?.message || 'Falha ao conectar Wi-Fi');
    } finally { setWifiBusy(false); }
  };

  const interfaces = network?.interfaces || [];
  const netDownHistory = useMemo(() => history.map(h => h.netDown || 0), [history]);
  const netUpHistory = useMemo(() => history.map(h => h.netUp || 0), [history]);

  const serverIpv4 = network?.primaryIp || interfaces.find(i => i.status === 'UP' && i.ipv4 && i.ipv4 !== '127.0.0.1')?.ipv4 || '';
  const serverIpv6 = network?.primaryIpv6 || (interfaces.find(i => i.ipv6)?.ipv6) || '';
  const sshIpv4Command = serverIpv4 ? `ssh ${SSH_USER}@${serverIpv4}` : '';
  const sshIpv6Command = serverIpv6 ? getDynamicSshCommand(serverIpv6) : '';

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

  const formatBytes = (bytes: number): string => {
    if (!bytes || bytes === 0) return '0 B';
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${bytes} B`;
  };

  const formatPackets = (num: number): string => {
    if (!num) return '0';
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
    return num.toLocaleString();
  };

  const combinedClients = useMemo(() => {
    const map = new Map<string, ActiveNetworkClient>();

    if (Array.isArray(network?.activeClients)) {
      network.activeClients.forEach(c => {
        const ip = c.ipv4 || c.id;
        if (['count', 'ip', 'percentage'].includes(ip.toLowerCase())) return;
        map.set(ip, { ...c });
      });
    }

    adguardClients.forEach(ac => {
      const ip = ac.ipv4 || ac.id;
      if (['count', 'ip', 'percentage'].includes(ip.toLowerCase())) return;
      const existing = map.get(ip);
      if (existing) {
        if (!existing.nome && ac.nome) existing.nome = ac.nome;
        if (!existing.hostname && ac.hostname) existing.hostname = ac.hostname;
        existing.consultas = ac.consultas;
      } else {
        map.set(ip, { ...ac });
      }
    });

    return Array.from(map.values());
  }, [network?.activeClients, adguardClients]);

  useEffect(() => {
    const macsToResolve: string[] = [];

    combinedClients.forEach(c => {
      const mac = c.mac;
      if (!mac || mac === 'Não disponível' || mac === '00:00:00:00:00:00' || mac === '--') return;

      const cleanMac = mac.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
      if (cleanMac.length < 6) return;
      const oui = cleanMac.slice(0, 6);

      if (vendorMap[oui]) return;

      const firstByte = parseInt(cleanMac.slice(0, 2), 16);
      if (firstByte & 0x02) {
        setVendorMap(prev => ({
          ...prev,
          [oui]: {
            vendor: 'Dispositivo Privado (MAC Aleatório)',
            isRandomized: true,
            status: 'found'
          }
        }));
        return;
      }

      macsToResolve.push(mac);
    });

    if (macsToResolve.length === 0) return;

    let isCancelled = false;
    const seenOuis = new Set<string>();
    const processQueue = async () => {
      for (const mac of macsToResolve) {
        if (isCancelled) break;
        const cleanMac = mac.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
        const oui = cleanMac.slice(0, 6);
        if (!oui || seenOuis.has(oui) || vendorMap[oui]) continue;
        seenOuis.add(oui);

        try {
          const res = await lookupMacVendor(mac, AbortSignal.timeout(9000));
          if (isCancelled) break;
          if (res.success && res.vendor) {
            setVendorMap(prev => ({
              ...prev,
              [oui]: {
                vendor: res.vendor!,
                isRandomized: false,
                status: 'found'
              }
            }));
          } else if (res.is_randomized) {
            setVendorMap(prev => ({
              ...prev,
              [oui]: {
                vendor: 'Dispositivo Privado (MAC Aleatório)',
                isRandomized: true,
                status: 'found'
              }
            }));
          } else {
            setVendorMap(prev => ({
              ...prev,
              [oui]: {
                vendor: 'Fabricante Não Registrado (IEEE)',
                isRandomized: false,
                status: 'not_found'
              }
            }));
          }
        } catch {
          if (isCancelled) break;
          setVendorMap(prev => ({
            ...prev,
            [oui]: {
              vendor: 'Fabricante indisponível',
              isRandomized: false,
              status: 'error'
            }
          }));
        }

        await new Promise(r => setTimeout(r, 1100));
      }
    };

    processQueue();

    return () => {
      isCancelled = true;
    };
  }, [combinedClients]);

  const filteredClients = useMemo(() => {
    let list = combinedClients.map(c => {
      const cleanMac = (c.mac || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
      const oui = cleanMac.slice(0, 6);
      const firstByte = cleanMac.length >= 2 ? parseInt(cleanMac.slice(0, 2), 16) : 0;
      const isRandom = Boolean(firstByte & 0x02);

      const resolved = vendorMap[oui];

      let resolvedFab = c.fabricante;
      if (!resolvedFab || resolvedFab === 'Não disponível') {
        if (resolved) {
          resolvedFab = resolved.vendor;
        } else if (isRandom) {
          resolvedFab = 'Dispositivo Privado (MAC Aleatório)';
        } else if (cleanMac.length >= 6) {
          resolvedFab = 'Consultando fabricante...';
        } else {
          resolvedFab = 'Não disponível';
        }
      }

      let resolvedNome = c.nome || c.hostname;
      if (!resolvedNome || resolvedNome === 'Não disponível') {
        if (resolved?.vendor && !resolved.isRandomized) {
          const shortName = resolved.vendor.split(' ')[0].replace(/[,.]/g, '');
          resolvedNome = `Dispositivo ${shortName}`;
        } else if (isRandom || resolved?.isRandomized) {
          resolvedNome = 'Dispositivo Wi-Fi Privado';
        } else if (c.ipv4) {
          resolvedNome = `Dispositivo (${c.ipv4})`;
        } else {
          resolvedNome = 'Dispositivo Conectado';
        }
      }

      return {
        ...c,
        nome: resolvedNome,
        fabricante: resolvedFab,
        isRandomized: isRandom || resolved?.isRandomized
      };
    });

    if (clientFilter !== 'all') {
      list = list.filter(c => clientFilter === 'online' ? c.status === 'ONLINE' : c.status === 'OFFLINE');
    }

    if (clientSearch.trim()) {
      const q = clientSearch.toLowerCase();
      list = list.filter(c => 
        (c.nome || '').toLowerCase().includes(q) ||
        (c.hostname || '').toLowerCase().includes(q) ||
        (c.ipv4 || '').toLowerCase().includes(q) ||
        (c.ipv6 || '').toLowerCase().includes(q) ||
        (c.mac || '').toLowerCase().includes(q) ||
        (c.fabricante || '').toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (clientSort === 'ip') {
        const ipA = a.ipv4 || '';
        const ipB = b.ipv4 || '';
        return clientSortAsc ? ipA.localeCompare(ipB) : ipB.localeCompare(ipA);
      }
      if (clientSort === 'name') {
        const nameA = a.nome || a.hostname || 'zzz';
        const nameB = b.nome || b.hostname || 'zzz';
        return clientSortAsc ? nameA.localeCompare(nameB) : nameB.localeCompare(nameA);
      }
      if (clientSort === 'mac') {
        const macA = a.mac || '';
        const macB = b.mac || '';
        return clientSortAsc ? macA.localeCompare(macB) : macB.localeCompare(macA);
      }
      if (clientSort === 'traffic') {
        const trA = a.consultas || 0;
        const trB = b.consultas || 0;
        return clientSortAsc ? trA - trB : trB - trA;
      }
      return 0;
    });

    return list;
  }, [combinedClients, vendorMap, clientFilter, clientSearch, clientSort, clientSortAsc]);

  const ontOptical = ont?.optical || null;
  const ontRx = rxOpticalQuality(ontOptical?.rxDbm);
  const ontPon = ponStateBadge(ontOptical?.ponState, ontOptical?.ponStateLabel);
  const ontRouter = ont?.router || null;
  const ontWan = ont?.wan || null;
  const ontErr = ontError || ont?.error || null;

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* 1. Endereçamento atual do servidor */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Globe className="w-4 h-4 text-[#E5E7EB]" />
            </div>
            <div>
              <h2 className="text-sm font-bold font-title text-white">Endereçamento de rede</h2>
              <span className="text-xs text-[#A1A7B3] font-medium">Conexão dual-stack IPv4 e IPv6</span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {isStaleData && (
              <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                Dado em cache / desatualizado
              </span>
            )}
            <span className="text-[#D1D5DB] font-bold font-mono text-[11px] bg-white/[0.06] px-2.5 py-1 rounded-lg border border-white/[0.12]" aria-live="polite">
              Atualizado há {secondsAgo}s
            </span>
            <span className="text-xs font-mono font-bold text-[#6EE7B7] bg-[#22C55E]/15 px-3 py-1 rounded-full border border-[#22C55E]/35">
              IPv6 dinâmico ativo
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* IPv4 Card */}
          <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] flex flex-col justify-between space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#9CA3AF] font-bold font-sans uppercase tracking-wider">
                IPv4 atual do servidor
              </span>
              <button
                onClick={() => serverIpv4 && copyToClipboard(serverIpv4, 'ipv4-addr')}
                disabled={!serverIpv4}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 rounded-xl bg-white/[0.08] text-[#F3F4F6] hover:bg-white/[0.16] border border-white/[0.14] transition-colors disabled:opacity-40 cursor-pointer"
                title="Copiar IPv4"
              >
                {copiedKey === 'ipv4-addr' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="text-base font-bold text-white font-mono select-all tabular-nums break-all">{serverIpv4 || 'Não disponível'}</div>
            
            {/* Comando SSH IPv4 */}
            <div className="pt-2 border-t border-white/[0.1] flex items-center justify-between gap-2">
              <code className="text-xs text-[#E5E7EB] font-mono font-bold truncate min-w-0">{sshIpv4Command || 'SSH IPv4 indisponível'}</code>
              <button
                onClick={() => sshIpv4Command && copyToClipboard(sshIpv4Command, 'ssh-ipv4')}
                disabled={!sshIpv4Command}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#A1A7B3] hover:text-white shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
                title="Copiar comando SSH IPv4"
              >
                {copiedKey === 'ssh-ipv4' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* IPv6 Card */}
          <div className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] flex flex-col justify-between space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-[#9CA3AF] font-bold font-sans uppercase tracking-wider">
                  IPv6 atual do servidor
                </span>
                <span className="text-[11px] text-[#9CA3AF] font-semibold">(dinâmico)</span>
              </div>
              <button
                onClick={() => serverIpv6 && copyToClipboard(serverIpv6, 'ipv6-addr')}
                disabled={!serverIpv6}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 rounded-xl bg-white/[0.08] text-[#F3F4F6] hover:bg-white/[0.16] border border-white/[0.14] transition-colors disabled:opacity-40 cursor-pointer"
                title="Copiar IPv6"
              >
                {copiedKey === 'ipv6-addr' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="text-xs font-bold text-[#7DD3FC] font-mono break-all select-all tabular-nums">{serverIpv6 || 'Não disponível'}</div>

            {/* Comando SSH IPv6 */}
            <div className="pt-2 border-t border-white/[0.1] flex items-center justify-between gap-2">
              <code className="text-[11px] text-[#7DD3FC] font-mono font-bold truncate min-w-0">{sshIpv6Command || 'SSH IPv6 indisponível'}</code>
              <button
                onClick={() => sshIpv6Command && copyToClipboard(sshIpv6Command, 'ssh-ipv6')}
                disabled={!sshIpv6Command}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#A1A7B3] hover:text-white shrink-0 disabled:opacity-40 cursor-pointer transition-colors"
                title="Copiar comando SSH IPv6"
              >
                {copiedKey === 'ssh-ipv6' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Nota explicativa IPv6 e Comandos do Ubuntu */}
        <div className="mt-4 pt-3.5 border-t border-white/[0.1] text-xs text-[#A1A7B3] space-y-2.5">
          <p className="flex items-center gap-1.5 text-[#A1A7B3] font-medium">
            <Info className="w-4 h-4 text-[#E5E7EB] shrink-0" />
            <span>O endereço IPv6 é dinâmico e delegado pelo roteador/provedor (SLAAC). O backend lê o IPv6 real via <code className="text-[#F3F4F6] font-mono">ip -6 addr show scope global</code>.</span>
          </p>

          <div className="bg-white/[0.04] border border-white/[0.1] rounded-xl p-3 space-y-2.5">
            <div className="text-xs font-bold text-[#E5E7EB] flex items-center justify-between">
              <span>Comandos do Ubuntu Server para verificar e aplicar o IPv6 real:</span>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[#F3F4F6] font-mono font-bold break-all min-w-0">ip -6 addr show scope global</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('ip -6 addr show scope global', 'cmd-ipv6-scope')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-[#F3F4F6] border border-white/[0.14] flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  {copiedKey === 'cmd-ipv6-scope' ? <Check className="w-3 h-3 text-[#6EE7B7]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-ipv6-scope' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[#F3F4F6] font-mono font-bold break-all min-w-0">ip a</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('ip a', 'cmd-ip-a')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-[#F3F4F6] border border-white/[0.14] flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  {copiedKey === 'cmd-ip-a' ? <Check className="w-3 h-3 text-[#6EE7B7]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-ip-a' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[#F3F4F6] font-mono font-bold break-all min-w-0">curl -6 https://ifconfig.co</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('curl -6 https://ifconfig.co', 'cmd-curl-v6')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-[#F3F4F6] border border-white/[0.14] flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  {copiedKey === 'cmd-curl-v6' ? <Check className="w-3 h-3 text-[#6EE7B7]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-curl-v6' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[#F3F4F6] font-mono font-bold break-all min-w-0">sudo netplan apply</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('sudo netplan apply', 'cmd-netplan')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-[#F3F4F6] border border-white/[0.14] flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  {copiedKey === 'cmd-netplan' ? <Check className="w-3 h-3 text-[#6EE7B7]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-netplan' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 1.5 ROTEADOR PRINCIPAL (ONT/GPON) */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Router className="w-4 h-4 text-[#7DD3FC]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold font-title text-white">Roteador principal (ONT/GPON)</h3>
                {ontOptical && (
                  <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${ontPon.cls}`}>
                    PON: {ontPon.label}
                  </span>
                )}
                {ont?.stale && (
                  <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                    Leitura em cache
                  </span>
                )}
              </div>
              <p className="text-xs text-[#A1A7B3] font-medium truncate">
                {ontRouter?.model ? `${ontRouter.model} • ` : ''}{ont?.source ? `ONT ${ont.source}` : 'ONT'} • login/logout imediato por leitura
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {ont?.fetchedAt && (
              <span className="text-[11px] font-mono font-bold text-[#D1D5DB] bg-white/[0.06] px-2.5 py-1 rounded-lg border border-white/[0.12] tabular-nums" aria-live="polite">
                Atualizado há {ontAge}s
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchOnt(true)}
              disabled={ontRefreshing || (ontLoading && !ont)}
              className="px-3 py-1.5 min-h-[38px] rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-[#F3F4F6] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ontRefreshing ? 'animate-spin' : ''}`} /> Atualizar
            </button>
          </div>
        </div>

        {ontErr && (
          <div className="p-3 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex items-start gap-2 text-xs text-[#FDE68A]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">{ontOptical ? 'Exibindo a última leitura disponível' : 'Não foi possível ler o roteador principal'}</div>
              <div className="text-[#FDE68A]/90">{ontErr}</div>
              {ont?.busy && (
                <div className="text-[#FDE68A]/80">Outro acesso pode estar usando a conta do roteador; a coleta é retomada automaticamente sem encerrar a sessão de ninguém.</div>
              )}
            </div>
          </div>
        )}

        {ont?.warning && !ontErr && (
          <div className="p-3 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex items-start gap-2 text-xs text-[#FDE68A]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{ont.warning}</span>
          </div>
        )}

        {!ont && ontLoading && (
          <div className="p-4 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs text-[#A1A7B3] flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[#7DD3FC]" />
            Consultando o roteador principal e a potência óptica...
          </div>
        )}

        {!ont && !ontLoading && ontErr && (
          <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.1] text-xs text-[#F3F4F6] flex items-center justify-between gap-3 flex-wrap">
            <span className="flex items-center gap-2 text-[#FCA5A5]"><AlertCircle className="w-4 h-4" /> {ontErr}</span>
            <button
              type="button"
              onClick={() => fetchOnt(true)}
              className="px-3 py-1.5 min-h-[36px] rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.16] text-xs font-bold cursor-pointer transition-colors"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {ontOptical && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
              <div className={`col-span-2 sm:col-span-1 p-3 rounded-xl bg-white/[0.045] border ${ontRx.ring}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider flex items-center gap-1"><Signal className="w-3.5 h-3.5" /> Rx Power</span>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${ontRx.badge}`}>{ontRx.label}</span>
                </div>
                <div className={`text-2xl font-black font-mono tabular-nums mt-1.5 ${ontRx.text}`}>
                  {fmtOpticalMetric(ontOptical.rxDbm)} <span className="text-xs font-bold">dBm</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] mt-1">Sinal óptico recebido • faixa típica −8 a −27 dBm</div>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider flex items-center gap-1"><Activity className="w-3.5 h-3.5" /> Tx Power</span>
                <div className="text-2xl font-black font-mono tabular-nums mt-1.5 text-[#7DD3FC]">
                  {fmtOpticalMetric(ontOptical.txDbm)} <span className="text-xs font-bold">dBm</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] mt-1">Sinal óptico enviado</div>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider flex items-center gap-1"><Thermometer className="w-3.5 h-3.5" /> Temperatura</span>
                <div className="text-2xl font-black font-mono tabular-nums mt-1.5 text-[#F3F4F6]">
                  {fmtOpticalMetric(ontOptical.temperatureC, 1)} <span className="text-xs font-bold">°C</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] mt-1">Módulo óptico/laser</div>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider flex items-center gap-1"><Zap className="w-3.5 h-3.5" /> Tensão</span>
                <div className="text-2xl font-black font-mono tabular-nums mt-1.5 text-[#F3F4F6]">
                  {fmtOpticalMetric(ontOptical.voltageV, 2)} <span className="text-xs font-bold">V</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] mt-1">Alimentação do módulo</div>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider flex items-center gap-1"><Gauge className="w-3.5 h-3.5" /> Bias Current</span>
                <div className="text-2xl font-black font-mono tabular-nums mt-1.5 text-[#F3F4F6]">
                  {fmtOpticalMetric(ontOptical.biasCurrentMa, 2)} <span className="text-xs font-bold">mA</span>
                </div>
                <div className="text-[10px] text-[#9CA3AF] mt-1">Corrente de polarização</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-2.5">
                <div className="text-xs font-bold text-[#E5E7EB] flex items-center gap-1.5">
                  <Router className="w-3.5 h-3.5 text-[#7DD3FC]" /> Equipamento e enlace PON
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08] col-span-2 sm:col-span-1">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Modelo</span>
                    <span className="text-[#F3F4F6] font-bold break-words">{ontRouter?.model || '—'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Firmware</span>
                    <span className="text-[#F3F4F6] font-bold break-words">{ontRouter?.firmware || '—'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Hardware</span>
                    <span className="text-[#F3F4F6] font-bold">{ontRouter?.hardware || '—'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Uptime</span>
                    <span className="text-[#F3F4F6] font-bold">{ontRouter?.uptime || '—'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">RAM / CPU</span>
                    <span className="text-[#F3F4F6] font-bold">
                      {ontRouter?.memUsagePct != null ? `${ontRouter.memUsagePct}%` : '—'} / {ontRouter?.cpuUsagePct != null ? `${ontRouter.cpuUsagePct}%` : '—'}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">MAC do roteador</span>
                    <span className="text-[#F3F4F6] font-bold">{ontRouter?.mac || '—'}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#A1A7B3]">
                  <span>Modo PON: <b className="text-[#F3F4F6] font-mono">{ontOptical.ponMode || '—'}</b></span>
                  <span>FEC ↑/↓: <b className="text-[#F3F4F6] font-mono">{ontOptical.fecUpstream || '—'} / {ontOptical.fecDownstream || '—'}</b></span>
                  <span>Criptografia: <b className="text-[#F3F4F6] font-mono">{ontOptical.encryption || '—'}</b></span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-bold text-[#E5E7EB] flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#6EE7B7]" /> WAN / PPPoE
                  </div>
                  {ontWan?.status && (
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${ontWan.status.toLowerCase() === 'up' ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'}`}>
                      {ontWan.status.toUpperCase()} • {ontWan.protocol || 'WAN'}{ontWan.vlan != null ? ` • VLAN ${ontWan.vlan}` : ''}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">IPv4 WAN</span>
                    <span className="text-[#F3F4F6] font-bold break-all">{ontWan?.ipv4 || '—'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Gateway WAN</span>
                    <span className="text-[#F3F4F6] font-bold break-all">{ontWan?.gateway || '—'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">DNS</span>
                    <span className="text-[#F3F4F6] font-bold break-all">{ontWan?.dns?.length ? ontWan.dns.join(' • ') : '—'}</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
                    <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">PPPoE</span>
                    <span className="text-[#F3F4F6] font-bold break-words">{ontWan?.pppoeStatus || '—'}{ontWan?.pppoeUptime ? ` • ${ontWan.pppoeUptime}` : ''}</span>
                  </div>
                  {ontWan?.ipv6 && (
                    <div className="p-2 rounded-lg bg-white/[0.04] border border-white/[0.08] sm:col-span-2">
                      <span className="text-[9px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">IPv6 WAN</span>
                      <span className="text-[#7DD3FC] font-bold break-all">{ontWan.ipv6}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-[#9CA3AF] pt-1">
              <span>
                Tráfego GPON: <b className="text-[#6EE7B7] font-mono">↓ {formatBytes(ontOptical.bytesReceived || 0)}</b> / <b className="text-[#7DD3FC] font-mono">↑ {formatBytes(ontOptical.bytesSent || 0)}</b>
              </span>
              <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-[#6EE7B7]" /> Sessão do gateway encerrada (logout) após cada leitura</span>
            </div>
          </>
        )}
      </div>

      {/* 2. GRÁFICOS DE VELOCIDADE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <span className="text-xs font-bold text-[#F3F4F6] flex items-center gap-1.5 font-sans">
              <ArrowDown className="w-4 h-4 text-[#6EE7B7] shrink-0" />
              Taxa de download ({network?.downloadSpeedFormatted || '0 B/s'})
            </span>
            <span className="text-xs font-mono font-bold text-[#A1A7B3] bg-white/[0.06] px-2 py-0.5 rounded-lg border border-white/[0.1]">Últimos 60s</span>
          </div>
          <SparklineChart 
            data={netDownHistory.length > 0 ? netDownHistory : [0]}
            color="#34D399"
            height={56}
            unit=" KB/s"
            showLabels={false}
          />
        </div>

        <div className="p-4 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <span className="text-xs font-bold text-[#F3F4F6] flex items-center gap-1.5 font-sans">
              <ArrowUp className="w-4 h-4 text-[#7DD3FC] shrink-0" />
              Taxa de upload ({network?.uploadSpeedFormatted || '0 B/s'})
            </span>
            <span className="text-xs font-mono font-bold text-[#A1A7B3] bg-white/[0.06] px-2 py-0.5 rounded-lg border border-white/[0.1]">Últimos 60s</span>
          </div>
          <SparklineChart 
            data={netUpHistory.length > 0 ? netUpHistory : [0]}
            color="#60A5FA"
            height={56}
            unit=" KB/s"
            showLabels={false}
          />
        </div>
      </div>

      {/* 3. TODAS AS INTERFACES DE REDE DETALHADAS */}
      <div className="rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4)] overflow-hidden">
        <div className="p-3.5 sm:p-5 flex items-center justify-between flex-wrap gap-2 border-b border-white/[0.1] bg-white/[0.04]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Network className="w-3.5 h-3.5 text-[#E5E7EB]" />
            </div>
            <h3 className="text-sm font-bold font-title text-white">
              Interfaces de rede do Ubuntu Server ({interfaces.length})
            </h3>
          </div>
          <span className="text-xs text-[#E5E7EB] font-mono font-bold bg-white/[0.08] px-2.5 py-0.5 rounded-full border border-white/[0.14] tabular-nums shrink-0">
            {interfaces.filter(i => i.status === 'UP').length} ativas / UP
          </span>
        </div>

        <div className="divide-y divide-white/[0.08]">
          {interfaces.map((iface, idx) => {
            const isUp = iface.status === 'UP';

            return (
              <div 
                key={idx} 
                className="p-3.5 sm:p-5 space-y-3.5"
              >
                {/* Header da Interface */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-bold text-white font-mono">{iface.nome}</span>
                    <span className={`text-xs font-mono px-2.5 py-0.5 rounded-full font-bold border ${
                      isUp 
                        ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' 
                        : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
                    }`}>
                      {iface.status}
                    </span>
                    <span className="text-xs text-[#9CA3AF] font-mono font-semibold">
                      Link: {iface.speed_mbps && iface.speed_mbps > 0 ? `${iface.speed_mbps} Mbps` : (/^wl/i.test(iface.nome) ? 'Wi-Fi' : 'N/D')}
                    </span>
                  </div>

                  <div className="text-xs font-mono text-[#A1A7B3] bg-white/[0.06] px-2.5 py-0.5 rounded-lg border border-white/[0.1]">
                    MTU: <strong className="text-white font-bold">{iface.mtu || 1500}</strong>
                  </div>
                </div>

                {/* Grid de Propriedades da Interface */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
                  <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Endereço IPv4</span>
                    <span className="text-[#F3F4F6] font-bold tabular-nums">{iface.ipv4 || iface.ip || 'Não disponível'}</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Endereço MAC</span>
                    <span className="text-[#F3F4F6] font-semibold tabular-nums">{iface.mac || 'Não disponível'}</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Gateway padrão</span>
                    <span className="text-[#F3F4F6] font-semibold tabular-nums">{iface.gateway || (iface.nome === 'lo' ? '—' : '—')}</span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Máscara / prefixo</span>
                    <span className="text-[#F3F4F6] font-semibold tabular-nums">{iface.mascara || (iface.nome === 'lo' ? '255.0.0.0 (/8)' : '—')}</span>
                  </div>
                </div>

                {/* IPv6 da Interface */}
                {iface.ipv6 && (
                  <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] font-mono text-xs">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Endereço IPv6</span>
                    <span className="text-[#7DD3FC] font-bold break-all tabular-nums">{iface.ipv6}</span>
                  </div>
                )}

                {/* Estatísticas de Tráfego & Pacotes da Interface */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs pt-2 border-t border-white/[0.08]">
                  <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/[0.08]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Bytes recebidos</span>
                    <span className="text-[#6EE7B7] font-bold tabular-nums">{formatBytes(iface.bytes_recebidos)}</span>
                  </div>
                  <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/[0.08]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Bytes enviados</span>
                    <span className="text-[#7DD3FC] font-bold tabular-nums">{formatBytes(iface.bytes_enviados)}</span>
                  </div>
                  <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/[0.08]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Pacotes (Rx/Tx)</span>
                    <span className="text-[#F3F4F6] font-bold tabular-nums">
                      {formatPackets(iface.pacotes_recebidos || 0)} / {formatPackets(iface.pacotes_enviados || 0)}
                    </span>
                  </div>
                  <div className="bg-white/[0.04] p-2.5 rounded-xl border border-white/[0.08]">
                    <span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase tracking-wider block">Erros de pacotes</span>
                    <span className="text-[#6EE7B7] font-bold tabular-nums">{iface.erros || 0} erros</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3.5 WI-FI E CONECTIVIDADE SEM FIO */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4 text-[#7DD3FC]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold font-title text-white">Wi-Fi (wlo1) — potência, canal e redes vizinhas</h3>
              <p className="text-xs text-[#A1A7B3] font-medium">Dados reais via wpa_supplicant (/proc/net/wireless + scan)</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-mono font-bold px-3 py-1 rounded-full border ${wifiInfo?.connected ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'}`}>
              {wifiInfo?.connected ? `Conectado: ${wifiInfo.ssid || 'Wi-Fi'}` : 'Desconectado'}
            </span>
            <button onClick={() => fetchWifi(true)} disabled={wifiLoading} className="px-3 py-1.5 min-h-[38px] rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-[#F3F4F6] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors">
              <RefreshCw className={`w-3.5 h-3.5 ${wifiLoading ? 'animate-spin' : ''}`} /> Atualizar/Scan
            </button>
          </div>
        </div>

        {wifiInfo && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
            <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase block">SSID / BSSID</span><span className="text-white font-bold break-all">{wifiInfo.ssid || '—'}</span><div className="text-[#9CA3AF]">{wifiInfo.bssid || '—'}</div></div>
            <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase block">Sinal / Potência</span><span className="text-white font-bold">{wifiInfo.signal_dbm != null ? `${wifiInfo.signal_dbm} dBm` : '—'}{wifiInfo.signal_percent != null ? ` (${wifiInfo.signal_percent}%)` : ''}</span><div className="text-[#9CA3AF]">Qualidade: {wifiInfo.signal_quality || '—'} • Link: {wifiInfo.link_quality ?? '—'} • Ruído: {wifiInfo.noise_dbm ?? '—'} dBm</div></div>
            <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase block">Canal / Frequência / Banda</span><span className="text-white font-bold">Canal {wifiInfo.channel ?? '—'} • {wifiInfo.frequency_mhz ?? '—'} MHz</span><div className="text-[#9CA3AF]">{wifiInfo.band || '—'} {wifiInfo.wifi_generation ? `• Wi-Fi ${wifiInfo.wifi_generation}` : ''}</div></div>
            <div className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1]"><span className="text-[10px] text-[#9CA3AF] font-sans font-bold uppercase block">Segurança / IP</span><span className="text-white font-bold">{wifiInfo.key_mgmt || '—'}</span><div className="text-[#9CA3AF]">IP: {wifiInfo.ip_address || '—'} • Cifra: {wifiInfo.pairwise_cipher || '—'}</div></div>
          </div>
        )}

        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F3F4F6]"><ShieldCheck className="w-4 h-4 text-[#6EE7B7]" />Reconexão automática e fallback por cabo (Ethernet)</div>
          <ul className="text-xs text-[#A1A7B3] space-y-1 list-disc pl-5">
            <li>Gerenciador: <b className="text-[#F3F4F6]">{wifiInfo?.reconnection?.manager || 'wpa_supplicant + systemd-networkd (netplan)'}</b>. Wi-Fi persistido no netplan: <b className="text-[#F3F4F6]">{wifiInfo?.reconnection?.netplan_persistent ? 'sim' : 'verificar'}</b> — se o sinal cair, o cliente Wi-Fi tenta reconectar automaticamente.</li>
            <li>Ethernet <b className="text-[#F3F4F6]">enp1s0</b> com DHCP opcional no netplan: estado atual {wifiInfo?.ethernet?.connected ? 'CONECTADO (cabo ativo)' : 'sem cabo/link'}. Se o Wi-Fi falhar, conecte o cabo no roteador/switch: a interface cabeada sobe por DHCP e você acessa o painel para ajustar o Wi-Fi.</li>
            <li>Fluxo seguro: conecte o cabo → acesse o painel pelo IP da LAN (ou Tailscale) → selecione SSID e senha abaixo → aplique → confirme conexão → remova o cabo. Aplicar pode causar breve queda se você estiver no Wi-Fi.</li>
          </ul>
        </div>

        <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.1] space-y-2.5">
          <div className="text-xs font-bold text-white">Conectar/alterar rede Wi-Fi (salva no netplan e aplica)</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={wifiSsid} onChange={e=>setWifiSsid(e.target.value)} placeholder="SSID (nome da rede)" className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.14] text-[#F3F4F6] placeholder-[#9CA3AF]/60 text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono focus:outline-none focus:ring-2 focus:ring-white/25" />
            <input value={wifiPass} onChange={e=>setWifiPass(e.target.value)} placeholder="Senha Wi-Fi" type="password" className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.14] text-[#F3F4F6] placeholder-[#9CA3AF]/60 text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono focus:outline-none focus:ring-2 focus:ring-white/25" />
            <button onClick={handleWifiConnect} disabled={wifiBusy} className="px-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white font-bold text-xs border border-white/[0.24] disabled:opacity-50 cursor-pointer transition-colors glass-press">{wifiBusy ? 'Aplicando...' : 'Salvar e conectar'}</button>
          </div>
          {wifiConfirmOpen && (
            <div className="p-3 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#FDE68A]">
                Aplicar Wi-Fi <b>"{wifiSsid}"</b> via netplan? Se você estiver acessando pelo Wi-Fi, a conexão pode cair brevemente.
              </span>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button type="button" onClick={() => setWifiConfirmOpen(false)} className="px-3 py-1.5 min-h-[40px] sm:min-h-[36px] rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.16] text-[#F3F4F6] font-bold cursor-pointer transition-colors glass-press">Cancelar</button>
                <button type="button" onClick={executeWifiConnect} className="px-3 py-1.5 min-h-[40px] sm:min-h-[36px] rounded-xl bg-white/[0.2] hover:bg-white/[0.28] text-white border border-white/[0.28] font-bold cursor-pointer transition-colors glass-press">Confirmar e aplicar</button>
              </div>
            </div>
          )}
          <p className="text-[11px] text-[#9CA3AF]">Dica: escolha uma rede vizinha listada abaixo para preencher o SSID. A senha não é exibida nem armazenada em logs/commits pelo painel.</p>
          {wifiMsg && <div className="text-xs font-mono p-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-[#F3F4F6]">{wifiMsg}</div>}
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/[0.12] max-h-72 bg-white/[0.03]">
          <table className="w-full min-w-[640px] text-xs font-mono text-left text-[#F3F4F6]">
            <thead className="bg-white/[0.07] text-[#E5E7EB] border-b border-white/[0.1] font-sans font-bold sticky top-0 z-10 backdrop-blur-md">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">SSID</th><th className="py-2.5 px-3 whitespace-nowrap">BSSID</th><th className="py-2.5 px-3 whitespace-nowrap">Canal</th><th className="py-2.5 px-3 whitespace-nowrap">Freq/Banda</th><th className="py-2.5 px-3 whitespace-nowrap">Potência</th><th className="py-2.5 px-3 whitespace-nowrap">Segurança</th><th className="py-2.5 px-3 text-center whitespace-nowrap">Conexão</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08]">
              {(wifiInfo?.neighbors || []).length > 0 ? wifiInfo!.neighbors.map((n, idx) => (
                <tr key={idx} className={`hover:bg-white/[0.04] transition-colors ${n.connected ? 'bg-[#22C55E]/[0.08]' : ''}`}>
                  <td className="py-2.5 px-3 font-bold text-white">{n.ssid || '(oculta)'}</td>
                  <td className="py-2.5 px-3 text-[#9CA3AF]">{n.bssid}</td>
                  <td className="py-2.5 px-3 font-bold">{n.channel ?? '—'}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{n.frequency_mhz ?? '—'} MHz • {n.band}</td>
                  <td className="py-2.5 px-3 font-bold whitespace-nowrap">{n.signal_dbm != null ? `${n.signal_dbm} dBm` : '—'}{n.signal_percent != null ? ` (${n.signal_percent}%)` : ''}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-[#D1D5DB]">{n.security}</td>
                  <td className="py-2.5 px-3 text-center">{n.connected ? <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 font-bold">Atual</span> : <button onClick={()=>setWifiSsid(n.ssid && n.ssid!=='(oculta)' ? n.ssid : '')} className="px-2.5 py-1 min-h-[32px] rounded-lg border border-white/[0.14] bg-white/[0.08] text-[#F3F4F6] text-[11px] font-bold hover:bg-white/[0.16] cursor-pointer transition-colors">Selecionar</button>}</td>
                </tr>
              )) : (
                <tr><td colSpan={7} className="py-6 text-center text-[#9CA3AF] font-mono">Nenhuma rede vizinha no cache. Clique em “Atualizar/Scan”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>


      {/* 4. CLIENTES ATIVOS NA REDE */}
      <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Users className="w-4 h-4 text-[#E5E7EB]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold font-title text-white">
                  Clientes ativos na rede local ({filteredClients.length})
                </h3>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-white/[0.08] text-[#D1D5DB] border border-white/[0.14]">
                  Identificação automática de fabricantes (OUI)
                </span>
              </div>
              <p className="text-xs text-[#A1A7B3] font-medium mt-0.5">Dispositivos conectados detectados via ARP e AdGuard Home com resolução de fabricante</p>
            </div>
          </div>

          {/* Filtros de status de cliente */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-white/[0.05] p-0.5 rounded-xl border border-white/[0.12] text-xs font-mono">
              <button
                onClick={() => setClientFilter('all')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg transition-colors font-bold cursor-pointer ${clientFilter === 'all' ? 'bg-white/[0.18] text-white' : 'text-[#A1A7B3] hover:bg-white/[0.08] hover:text-white'}`}
              >
                Todos
              </button>
              <button
                onClick={() => setClientFilter('online')}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg transition-colors font-bold cursor-pointer ${clientFilter === 'online' ? 'bg-[#22C55E]/25 text-[#6EE7B7]' : 'text-[#A1A7B3] hover:bg-white/[0.08] hover:text-white'}`}
              >
                Online
              </button>
            </div>
          </div>
        </div>

        {/* Busca de Clientes */}
        <div className="relative w-full">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por IP, nome, hostname, MAC ou fabricante..."
            value={clientSearch}
            onChange={(e) => setClientSearch(e.target.value)}
            className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-white/[0.06] border border-white/[0.14] text-base sm:text-xs min-h-[44px] sm:min-h-[38px] text-[#F3F4F6] placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25 font-mono transition-colors"
          />
        </div>

        {/* Tabela de Clientes Conectados */}
        <div className="overflow-x-auto rounded-xl border border-white/[0.12] max-h-[420px] bg-white/[0.03]">
          <table className="w-full min-w-[820px] text-xs font-mono text-left text-[#F3F4F6]">
            <thead className="bg-white/[0.07] text-[#E5E7EB] text-xs border-b border-white/[0.1] font-sans font-bold sticky top-0 z-10 backdrop-blur-md">
              <tr>
                <th 
                  onClick={() => { setClientSort('ip'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-white transition-colors whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    Endereço IPv4
                    <ArrowUpDown className="w-3 h-3 text-[#9CA3AF]" />
                  </div>
                </th>
                <th 
                  onClick={() => { setClientSort('name'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-white transition-colors whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    Nome / dispositivo
                    <ArrowUpDown className="w-3 h-3 text-[#9CA3AF]" />
                  </div>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">IPv6</th>
                <th 
                  onClick={() => { setClientSort('mac'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-white transition-colors whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    Endereço MAC
                    <ArrowUpDown className="w-3 h-3 text-[#9CA3AF]" />
                  </div>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">Fabricante identificado</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Interface</th>
                <th 
                  onClick={() => { setClientSort('traffic'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-white transition-colors text-right whitespace-nowrap"
                >
                  <div className="flex items-center justify-end gap-1">
                    Consultas DNS
                    <ArrowUpDown className="w-3 h-3 text-[#9CA3AF]" />
                  </div>
                </th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08]">
              {filteredClients.length > 0 ? (
                filteredClients.map((client, idx) => {
                  const isRandom = (client as any).isRandomized;
                  const isIdentifying = client.fabricante?.includes('Consultando');
                  const isVendorError = client.fabricante?.includes('Fabricante indisponível') || client.fabricante?.includes('Erro ao consultar');
                  const hasRealFabricante = client.fabricante && 
                    client.fabricante !== 'Não disponível' && 
                    !client.fabricante.includes('Consultando') &&
                    !client.fabricante.includes('Não Registrado') &&
                    !isVendorError;

                  return (
                    <tr key={idx} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-3 font-bold text-white tabular-nums">
                        {client.ipv4 || 'Não disponível'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          {isRandom ? (
                            <Smartphone className="w-3.5 h-3.5 text-[#FDE68A] shrink-0" />
                          ) : client.fabricante?.toLowerCase().includes('v-solution') || client.fabricante?.toLowerCase().includes('roteador') ? (
                            <Globe className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                          ) : (
                            <Laptop className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                          )}
                          <span className={client.nome && client.nome !== 'Não disponível' ? 'text-[#F3F4F6] font-bold' : 'text-[#9CA3AF] italic'}>
                            {client.nome || client.hostname || 'Dispositivo na rede'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#9CA3AF] truncate max-w-xs tabular-nums font-semibold">
                        {client.ipv6 || 'Não disponível'}
                      </td>
                      <td className="py-2.5 px-3 text-[#A1A7B3] font-mono font-semibold tabular-nums">
                        {client.mac || 'Não disponível'}
                      </td>
                      <td className="py-2.5 px-3">
                        {isRandom ? (
                          <span className="inline-flex items-center gap-1.5 text-[#FDE68A] bg-[#F59E0B]/15 px-2.5 py-0.5 rounded-full border border-[#F59E0B]/35 text-[11px] font-bold" title="Endereço MAC dinâmico/privado configurado no celular ou computador para privacidade">
                            <Shield className="w-3 h-3 text-[#FDE68A]" />
                            Dispositivo privado (MAC aleatório)
                          </span>
                        ) : hasRealFabricante ? (
                          <span className="inline-flex items-center gap-1.5 text-[#6EE7B7] bg-[#22C55E]/15 px-2.5 py-0.5 rounded-full border border-[#22C55E]/35 text-[11px] font-bold">
                            <Check className="w-3 h-3 text-[#6EE7B7] shrink-0" />
                            {client.fabricante}
                          </span>
                        ) : isIdentifying ? (
                          <span className="inline-flex items-center gap-1.5 text-[#7DD3FC] font-bold text-[11px]">
                            <RefreshCw className="w-3 h-3 animate-spin text-[#7DD3FC]" />
                            Identificando fabricante...
                          </span>
                        ) : isVendorError ? (
                          <span className="inline-flex items-center gap-1.5 text-[#FCA5A5] bg-[#EF4444]/10 px-2.5 py-0.5 rounded-full border border-[#EF4444]/25 text-[11px] font-bold" title="Não foi possível consultar o fabricante agora">
                            <AlertCircle className="w-3 h-3 text-[#FCA5A5] shrink-0" />
                            Fabricante indisponível
                          </span>
                        ) : (
                          <span className="text-[#9CA3AF] italic text-[11px]">
                            {client.fabricante || 'Não disponível'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[#A1A7B3] font-semibold">
                        {client.interface || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#F3F4F6] tabular-nums">
                        {client.consultas !== undefined ? client.consultas.toLocaleString() : '--'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35 font-mono font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                          Online
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#9CA3AF] font-mono font-semibold">
                    {clientSearch 
                      ? 'Nenhum cliente ativo corresponde à pesquisa.' 
                      : 'Nenhum cliente detectado na tabela ARP ou servidor offline.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
