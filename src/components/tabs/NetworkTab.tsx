import React, { useState, useMemo, useEffect } from 'react';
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
  Cpu
} from 'lucide-react';
import { NetworkTelemetry, lookupMacVendor, getWifiInfo, scanWifi, connectWifi, WifiInfoResponse } from '../../services/api';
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

  // AdGuard clients extras
  const [adguardClients, setAdguardClients] = useState<ActiveNetworkClient[]>([]);

  // Wi-Fi
  const [wifiInfo, setWifiInfo] = useState<WifiInfoResponse | null>(null);
  const [wifiLoading, setWifiLoading] = useState(false);
  const [wifiMsg, setWifiMsg] = useState<string | null>(null);
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiBusy, setWifiBusy] = useState(false);
  const [wifiConfirmOpen, setWifiConfirmOpen] = useState(false);

  // Cache de fabricantes de MAC resolvidos automaticamente via API pública (api.macvendors.com)
  const [vendorMap, setVendorMap] = useState<Record<string, { vendor: string; isRandomized: boolean; status: 'loading' | 'found' | 'not_found' }>>({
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

  // Tenta sincronizar clientes conhecidos do AdGuard Home de forma limpa (sem criar chaves como 'count', 'ip', etc.)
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
              // Caso 1: objeto estruturado { ip: "192.168.100.x", count: 17 }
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
                // Caso 2: dicionário chave-valor { "192.168.100.x": 17 }
                for (const [key, count] of Object.entries(c)) {
                  // Descarta propriedades reservadas de metadados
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
        // Silencioso se AdGuard estiver inacessível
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

  useEffect(() => { fetchWifi(false); const t = setInterval(() => fetchWifi(false), 30000); return () => clearInterval(t); }, []);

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

  // IPs dinâmicos do servidor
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

  // Consolidação de Clientes Ativos reais (ARP / AdGuard)
  const combinedClients = useMemo(() => {
    const map = new Map<string, ActiveNetworkClient>();

    // 1. Clientes do sistema (ARP)
    if (Array.isArray(network?.activeClients)) {
      network.activeClients.forEach(c => {
        const ip = c.ipv4 || c.id;
        // Filtra chaves espúrias
        if (['count', 'ip', 'percentage'].includes(ip.toLowerCase())) return;
        map.set(ip, { ...c });
      });
    }

    // 2. Clientes do AdGuard Home (agrega dados de tráfego/consultas e nome se descoberto)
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

  // Consulta automática via API externa (api.macvendors.com) para descobrir fabricante de qualquer MAC na rede
  useEffect(() => {
    const macsToResolve: string[] = [];

    combinedClients.forEach(c => {
      const mac = c.mac;
      if (!mac || mac === 'Não disponível' || mac === '00:00:00:00:00:00' || mac === '--') return;

      const cleanMac = mac.replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
      if (cleanMac.length < 6) return;
      const oui = cleanMac.slice(0, 6);

      // Se já está no mapa, pula
      if (vendorMap[oui]) return;

      // Detecta se é MAC Privado/Aleatório (Locally Administered Bit 1 = 1)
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
          const res = await lookupMacVendor(mac);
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
          // Erro ou offline
          setVendorMap(prev => ({
            ...prev,
            [oui]: {
              vendor: 'Erro ao consultar fabricante',
              isRandomized: false,
              status: 'not_found'
            }
          }));
        }

        // Aguarda 1.1s entre chamadas para respeitar o limite de 1 req/s da API externa
        await new Promise(r => setTimeout(r, 1100));
      }
    };

    processQueue();

    return () => {
      isCancelled = true;
    };
  }, [combinedClients]);

  // Filtragem e ordenação da tabela de clientes, enriquecida com fabricante automático
  const filteredClients = useMemo(() => {
    let list = combinedClients.map(c => {
      const cleanMac = (c.mac || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
      const oui = cleanMac.slice(0, 6);
      const firstByte = cleanMac.length >= 2 ? parseInt(cleanMac.slice(0, 2), 16) : 0;
      const isRandom = Boolean(firstByte & 0x02);

      const resolved = vendorMap[oui];

      // Determina Fabricante real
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

      // Determina Nome amigável do dispositivo
      let resolvedNome = c.nome || c.hostname;
      if (!resolvedNome || resolvedNome === 'Não disponível') {
        if (resolved?.vendor && !resolved.isRandomized) {
          // Ex: "Guangzhou V-SOLUTION" -> "Dispositivo Guangzhou"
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

  return (
    <div className="space-y-4 font-sans text-[#1A1A2E]">
      {/* 1. Endereçamento atual do servidor */}
      <div className="p-3.5 sm:p-5 rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b-2 border-[#1A1A2E]/10 gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#FFF7E8] border-2 border-[#1A1A2E] flex items-center justify-center">
              <Globe className="w-4 h-4 text-[#FF5A36]" />
            </div>
            <div>
              <h2 className="text-sm font-bold font-title text-[#1A1A2E]">Endereçamento de rede</h2>
              <span className="text-xs text-[#4A4A68] font-medium">Conexão dual-stack IPv4 e IPv6</span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {isStaleData && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#FEF0C7] text-[#B54708] border border-[#F79009]">
                Dado em cache / desatualizado
              </span>
            )}
            <span className="text-[#FF5A36] font-bold font-mono text-[11px] bg-[#FFF7E8] px-2 py-0.5 rounded border border-[#1A1A2E]/20" aria-live="polite">
              Atualizado há {secondsAgo}s
            </span>
            <span className="text-xs font-mono font-bold text-[#12B76A] bg-[#D1FADF] px-3 py-1 rounded-full border-2 border-[#1A1A2E] shadow-[1.5px_1.5px_0px_#1A1A2E]">
              IPv6 dinâmico ativo
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* IPv4 Card */}
          <div className="p-4 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] flex flex-col justify-between space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#4A4A68] font-bold font-sans uppercase tracking-wider">
                IPv4 atual do servidor
              </span>
              <button
                onClick={() => serverIpv4 && copyToClipboard(serverIpv4, 'ipv4-addr')}
                disabled={!serverIpv4}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 rounded bg-white text-[#1A1A2E] hover:bg-[#FF5A36] hover:text-white border border-[#1A1A2E] transition disabled:opacity-40 cursor-pointer"
                title="Copiar IPv4"
              >
                {copiedKey === 'ipv4-addr' ? <Check className="w-3.5 h-3.5 text-[#12B76A]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="text-base font-bold text-[#1A1A2E] font-mono select-all tabular-nums break-all">{serverIpv4 || 'Não disponível'}</div>
            
            {/* Comando SSH IPv4 */}
            <div className="pt-2 border-t border-[#1A1A2E]/20 flex items-center justify-between gap-2">
              <code className="text-xs text-[#FF5A36] font-mono font-bold truncate min-w-0">{sshIpv4Command || 'SSH IPv4 indisponível'}</code>
              <button
                onClick={() => sshIpv4Command && copyToClipboard(sshIpv4Command, 'ssh-ipv4')}
                disabled={!sshIpv4Command}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#1A1A2E] hover:text-[#FF5A36] shrink-0 disabled:opacity-40 cursor-pointer"
                title="Copiar comando SSH IPv4"
              >
                {copiedKey === 'ssh-ipv4' ? <Check className="w-3.5 h-3.5 text-[#12B76A]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* IPv6 Card */}
          <div className="p-4 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] flex flex-col justify-between space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-[#4A4A68] font-bold font-sans uppercase tracking-wider">
                  IPv6 atual do servidor
                </span>
                <span className="text-[11px] text-[#4A4A68] font-semibold">(dinâmico)</span>
              </div>
              <button
                onClick={() => serverIpv6 && copyToClipboard(serverIpv6, 'ipv6-addr')}
                disabled={!serverIpv6}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 rounded bg-white text-[#1A1A2E] hover:bg-[#FF5A36] hover:text-white border border-[#1A1A2E] transition disabled:opacity-40 cursor-pointer"
                title="Copiar IPv6"
              >
                {copiedKey === 'ipv6-addr' ? <Check className="w-3.5 h-3.5 text-[#12B76A]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
            <div className="text-xs font-bold text-[#00A6FB] font-mono break-all select-all tabular-nums">{serverIpv6 || 'Não disponível'}</div>

            {/* Comando SSH IPv6 */}
            <div className="pt-2 border-t border-[#1A1A2E]/20 flex items-center justify-between gap-2">
              <code className="text-[11px] text-[#00A6FB] font-mono font-bold truncate min-w-0">{sshIpv6Command || 'SSH IPv6 indisponível'}</code>
              <button
                onClick={() => sshIpv6Command && copyToClipboard(sshIpv6Command, 'ssh-ipv6')}
                disabled={!sshIpv6Command}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#1A1A2E] hover:text-[#FF5A36] shrink-0 disabled:opacity-40 cursor-pointer"
                title="Copiar comando SSH IPv6"
              >
                {copiedKey === 'ssh-ipv6' ? <Check className="w-3.5 h-3.5 text-[#12B76A]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Nota explicativa IPv6 e Comandos do Ubuntu */}
        <div className="mt-4 pt-3.5 border-t-2 border-[#1A1A2E]/10 text-xs text-[#4A4A68] space-y-2.5">
          <p className="flex items-center gap-1.5 text-[#4A4A68] font-medium">
            <Info className="w-4 h-4 text-[#FF5A36] shrink-0" />
            <span>O endereço IPv6 é dinâmico e delegado pelo roteador/provedor (SLAAC). O backend lê o IPv6 real via <code>ip -6 addr show scope global</code>.</span>
          </p>

          <div className="bg-[#FFF7E8] border-2 border-[#1A1A2E] rounded-lg p-3 space-y-2.5">
            <div className="text-xs font-bold text-[#1A1A2E] flex items-center justify-between">
              <span>Comandos do Ubuntu Server para verificar e aplicar o IPv6 real:</span>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-white border border-[#1A1A2E]">
                <span className="text-[#1A1A2E] font-mono font-bold break-all min-w-0">ip -6 addr show scope global</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('ip -6 addr show scope global', 'cmd-ipv6-scope')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded bg-[#FFF7E8] hover:bg-[#FF5A36] hover:text-white text-[#1A1A2E] border border-[#1A1A2E] flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                >
                  {copiedKey === 'cmd-ipv6-scope' ? <Check className="w-3 h-3 text-[#12B76A]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-ipv6-scope' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-white border border-[#1A1A2E]">
                <span className="text-[#1A1A2E] font-mono font-bold break-all min-w-0">ip a</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('ip a', 'cmd-ip-a')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded bg-[#FFF7E8] hover:bg-[#FF5A36] hover:text-white text-[#1A1A2E] border border-[#1A1A2E] flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                >
                  {copiedKey === 'cmd-ip-a' ? <Check className="w-3 h-3 text-[#12B76A]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-ip-a' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-white border border-[#1A1A2E]">
                <span className="text-[#1A1A2E] font-mono font-bold break-all min-w-0">curl -6 https://ifconfig.co</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('curl -6 https://ifconfig.co', 'cmd-curl-v6')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded bg-[#FFF7E8] hover:bg-[#FF5A36] hover:text-white text-[#1A1A2E] border border-[#1A1A2E] flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                >
                  {copiedKey === 'cmd-curl-v6' ? <Check className="w-3 h-3 text-[#12B76A]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-curl-v6' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-white border border-[#1A1A2E]">
                <span className="text-[#1A1A2E] font-mono font-bold break-all min-w-0">sudo netplan apply</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard('sudo netplan apply', 'cmd-netplan')}
                  className="px-2.5 py-1.5 min-h-[34px] shrink-0 rounded bg-[#FFF7E8] hover:bg-[#FF5A36] hover:text-white text-[#1A1A2E] border border-[#1A1A2E] flex items-center gap-1 text-[11px] font-bold cursor-pointer"
                >
                  {copiedKey === 'cmd-netplan' ? <Check className="w-3 h-3 text-[#12B76A]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'cmd-netplan' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. GRÁFICOS DE VELOCIDADE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E]">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <span className="text-xs font-bold text-[#1A1A2E] flex items-center gap-1.5 font-sans">
              <ArrowDown className="w-4 h-4 text-[#12B76A] shrink-0" />
              Taxa de download ({network?.downloadSpeedFormatted || '0 B/s'})
            </span>
            <span className="text-xs font-mono font-bold text-[#4A4A68] bg-[#FFF7E8] px-2 py-0.5 rounded border border-[#1A1A2E]">Últimos 60s</span>
          </div>
          <SparklineChart 
            data={netDownHistory.length > 0 ? netDownHistory : [0]}
            color="#12B76A"
            height={56}
            unit=" KB/s"
            showLabels={false}
          />
        </div>

        <div className="p-4 rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E]">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
            <span className="text-xs font-bold text-[#1A1A2E] flex items-center gap-1.5 font-sans">
              <ArrowUp className="w-4 h-4 text-[#00A6FB] shrink-0" />
              Taxa de upload ({network?.uploadSpeedFormatted || '0 B/s'})
            </span>
            <span className="text-xs font-mono font-bold text-[#4A4A68] bg-[#FFF7E8] px-2 py-0.5 rounded border border-[#1A1A2E]">Últimos 60s</span>
          </div>
          <SparklineChart 
            data={netUpHistory.length > 0 ? netUpHistory : [0]}
            color="#00A6FB"
            height={56}
            unit=" KB/s"
            showLabels={false}
          />
        </div>
      </div>

      {/* 3. TODAS AS INTERFACES DE REDE DETALHADAS */}
      <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] overflow-hidden">
        <div className="p-3.5 sm:p-5 flex items-center justify-between flex-wrap gap-2 border-b-2 border-[#1A1A2E]/10 bg-[#FFF7E8]/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-[#FFF7E8] border-2 border-[#1A1A2E] flex items-center justify-center shrink-0">
              <Network className="w-3.5 h-3.5 text-[#FF5A36]" />
            </div>
            <h3 className="text-sm font-bold font-title text-[#1A1A2E]">
              Interfaces de rede do Ubuntu Server ({interfaces.length})
            </h3>
          </div>
          <span className="text-xs text-[#1A1A2E] font-mono font-bold bg-white px-2.5 py-0.5 rounded-full border border-[#1A1A2E] tabular-nums shrink-0">
            {interfaces.filter(i => i.status === 'UP').length} ativas / UP
          </span>
        </div>

        <div className="divide-y-2 divide-[#1A1A2E]/10">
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
                    <span className="text-sm font-bold text-[#1A1A2E] font-mono">{iface.nome}</span>
                    <span className={`text-xs font-mono px-2.5 py-0.5 rounded-full font-bold border border-[#1A1A2E] ${
                      isUp 
                        ? 'bg-[#D1FADF] text-[#12B76A]' 
                        : 'bg-[#FEE4E2] text-[#F04438]'
                    }`}>
                      {iface.status}
                    </span>
                    <span className="text-xs text-[#4A4A68] font-mono font-semibold">
                      Link: {iface.speed_mbps && iface.speed_mbps > 0 ? `${iface.speed_mbps} Mbps` : (/^wl/i.test(iface.nome) ? 'Wi-Fi' : 'N/D')}
                    </span>
                  </div>

                  <div className="text-xs font-mono text-[#4A4A68] bg-[#FFF7E8] px-2.5 py-0.5 rounded border border-[#1A1A2E]">
                    MTU: <strong className="text-[#1A1A2E] font-bold">{iface.mtu || 1500}</strong>
                  </div>
                </div>

                {/* Grid de Propriedades da Interface */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
                  <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Endereço IPv4</span>
                    <span className="text-[#1A1A2E] font-bold tabular-nums">{iface.ipv4 || iface.ip || 'Não disponível'}</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Endereço MAC</span>
                    <span className="text-[#1A1A2E] font-semibold tabular-nums">{iface.mac || 'Não disponível'}</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Gateway padrão</span>
                    <span className="text-[#1A1A2E] font-semibold tabular-nums">{iface.gateway || (iface.nome === 'lo' ? '—' : '—')}</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Máscara / prefixo</span>
                    <span className="text-[#1A1A2E] font-semibold tabular-nums">{iface.mascara || (iface.nome === 'lo' ? '255.0.0.0 (/8)' : '—')}</span>
                  </div>
                </div>

                {/* IPv6 da Interface */}
                {iface.ipv6 && (
                  <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] font-mono text-xs">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Endereço IPv6</span>
                    <span className="text-[#00A6FB] font-bold break-all tabular-nums">{iface.ipv6}</span>
                  </div>
                )}

                {/* Estatísticas de Tráfego & Pacotes da Interface */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs pt-2 border-t-2 border-[#1A1A2E]/10">
                  <div className="bg-[#FFF7E8] p-2 rounded border border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Bytes recebidos</span>
                    <span className="text-[#12B76A] font-bold tabular-nums">{formatBytes(iface.bytes_recebidos)}</span>
                  </div>
                  <div className="bg-[#FFF7E8] p-2 rounded border border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Bytes enviados</span>
                    <span className="text-[#00A6FB] font-bold tabular-nums">{formatBytes(iface.bytes_enviados)}</span>
                  </div>
                  <div className="bg-[#FFF7E8] p-2 rounded border border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Pacotes (Rx/Tx)</span>
                    <span className="text-[#1A1A2E] font-bold tabular-nums">
                      {formatPackets(iface.pacotes_recebidos || 0)} / {formatPackets(iface.pacotes_enviados || 0)}
                    </span>
                  </div>
                  <div className="bg-[#FFF7E8] p-2 rounded border border-[#1A1A2E]">
                    <span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase tracking-wider block">Erros de pacotes</span>
                    <span className="text-[#12B76A] font-bold tabular-nums">{iface.erros || 0} erros</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3.5 WI-FI E CONECTIVIDADE SEM FIO */}
      <div className="p-3.5 sm:p-5 rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b-2 border-[#1A1A2E]/10 gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#FFF7E8] border-2 border-[#1A1A2E] flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4 text-[#00A6FB]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold font-title text-[#1A1A2E]">Wi-Fi (wlo1) — potência, canal e redes vizinhas</h3>
              <p className="text-xs text-[#4A4A68] font-medium">Dados reais via wpa_supplicant (/proc/net/wireless + scan)</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-mono font-bold px-3 py-1 rounded-full border-2 border-[#1A1A2E] shadow-[1.5px_1.5px_0px_#1A1A2E] ${wifiInfo?.connected ? 'bg-[#D1FADF] text-[#12B76A]' : 'bg-[#FEE4E2] text-[#F04438]'}`}>
              {wifiInfo?.connected ? `Conectado: ${wifiInfo.ssid || 'Wi-Fi'}` : 'Desconectado'}
            </span>
            <button onClick={() => fetchWifi(true)} disabled={wifiLoading} className="px-3 py-1.5 min-h-[38px] rounded-md bg-[#FFF7E8] border-2 border-[#1A1A2E] text-xs font-bold flex items-center gap-1.5 shadow-[2px_2px_0px_#1A1A2E] hover:bg-[#FFEECB] disabled:opacity-50 cursor-pointer">
              <RefreshCw className={`w-3.5 h-3.5 ${wifiLoading ? 'animate-spin' : ''}`} /> Atualizar/Scan
            </button>
          </div>
        </div>

        {wifiInfo && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
            <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]"><span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase block">SSID / BSSID</span><span className="text-[#1A1A2E] font-bold break-all">{wifiInfo.ssid || '—'}</span><div className="text-[#4A4A68]">{wifiInfo.bssid || '—'}</div></div>
            <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]"><span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase block">Sinal / Potência</span><span className="text-[#1A1A2E] font-bold">{wifiInfo.signal_dbm != null ? `${wifiInfo.signal_dbm} dBm` : '—'}{wifiInfo.signal_percent != null ? ` (${wifiInfo.signal_percent}%)` : ''}</span><div className="text-[#4A4A68]">Qualidade: {wifiInfo.signal_quality || '—'} • Link: {wifiInfo.link_quality ?? '—'} • Ruído: {wifiInfo.noise_dbm ?? '—'} dBm</div></div>
            <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]"><span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase block">Canal / Frequência / Banda</span><span className="text-[#1A1A2E] font-bold">Canal {wifiInfo.channel ?? '—'} • {wifiInfo.frequency_mhz ?? '—'} MHz</span><div className="text-[#4A4A68]">{wifiInfo.band || '—'} {wifiInfo.wifi_generation ? `• Wi-Fi ${wifiInfo.wifi_generation}` : ''}</div></div>
            <div className="p-2.5 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E]"><span className="text-[10px] text-[#4A4A68] font-sans font-bold uppercase block">Segurança / IP</span><span className="text-[#1A1A2E] font-bold">{wifiInfo.key_mgmt || '—'}</span><div className="text-[#4A4A68]">IP: {wifiInfo.ip_address || '—'} • Cifra: {wifiInfo.pairwise_cipher || '—'}</div></div>
          </div>
        )}

        <div className="p-3 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1A1A2E]"><ShieldCheck className="w-4 h-4 text-[#12B76A]" />Reconexão automática e fallback por cabo (Ethernet)</div>
          <ul className="text-xs text-[#4A4A68] space-y-1 list-disc pl-5">
            <li>Gerenciador: <b>{wifiInfo?.reconnection?.manager || 'wpa_supplicant + systemd-networkd (netplan)'}</b>. Wi-Fi persistido no netplan: <b>{wifiInfo?.reconnection?.netplan_persistent ? 'sim' : 'verificar'}</b> — se o sinal cair, o cliente Wi-Fi tenta reconectar automaticamente.</li>
            <li>Ethernet <b>enp1s0</b> com DHCP opcional no netplan: estado atual {wifiInfo?.ethernet?.connected ? 'CONECTADO (cabo ativo)' : 'sem cabo/link'}. Se o Wi-Fi falhar, conecte o cabo no roteador/switch: a interface cabeada sobe por DHCP e você acessa o painel para ajustar o Wi-Fi.</li>
            <li>Fluxo seguro: conecte o cabo → acesse o painel pelo IP da LAN (ou Tailscale) → selecione SSID e senha abaixo → aplique → confirme conexão → remova o cabo. Aplicar pode causar breve queda se você estiver no Wi-Fi.</li>
          </ul>
        </div>

        <div className="p-3 rounded-lg bg-white border-2 border-[#1A1A2E] space-y-2.5">
          <div className="text-xs font-bold text-[#1A1A2E]">Conectar/alterar rede Wi-Fi (salva no netplan e aplica)</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={wifiSsid} onChange={e=>setWifiSsid(e.target.value)} placeholder="SSID (nome da rede)" className="px-3 py-2 rounded-md bg-[#FFF7E8]/50 border-2 border-[#1A1A2E] text-sm sm:text-xs min-h-[42px] sm:min-h-0 font-mono" />
            <input value={wifiPass} onChange={e=>setWifiPass(e.target.value)} placeholder="Senha Wi-Fi" type="password" className="px-3 py-2 rounded-md bg-[#FFF7E8]/50 border-2 border-[#1A1A2E] text-sm sm:text-xs min-h-[42px] sm:min-h-0 font-mono" />
            <button onClick={handleWifiConnect} disabled={wifiBusy} className="px-3 py-2 min-h-[42px] sm:min-h-0 rounded-md bg-[#00A6FB] text-white font-bold text-xs border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] hover:bg-[#0284c7] disabled:opacity-50 cursor-pointer">{wifiBusy ? 'Aplicando...' : 'Salvar e conectar'}</button>
          </div>
          {wifiConfirmOpen && (
            <div className="p-3 rounded-lg bg-[#FEF0C7] border-2 border-[#1A1A2E] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#7A2E0E]">
                Aplicar Wi-Fi <b>"{wifiSsid}"</b> via netplan? Se você estiver acessando pelo Wi-Fi, a conexão pode cair brevemente.
              </span>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button type="button" onClick={() => setWifiConfirmOpen(false)} className="px-3 py-1.5 min-h-[36px] rounded bg-white border border-[#1A1A2E] font-bold cursor-pointer">Cancelar</button>
                <button type="button" onClick={executeWifiConnect} className="px-3 py-1.5 min-h-[36px] rounded bg-[#FF5A36] text-white border border-[#1A1A2E] font-bold cursor-pointer">Confirmar e aplicar</button>
              </div>
            </div>
          )}
          <p className="text-[11px] text-[#4A4A68]">Dica: escolha uma rede vizinha listada abaixo para preencher o SSID. A senha não é exibida nem armazenada em logs/commits pelo painel.</p>
          {wifiMsg && <div className="text-xs font-mono p-2 rounded bg-[#FFF7E8] border border-[#1A1A2E]">{wifiMsg}</div>}
        </div>

        <div className="overflow-x-auto rounded-lg border-2 border-[#1A1A2E] max-h-72">
          <table className="w-full min-w-[640px] text-xs font-mono text-left text-[#1A1A2E]">
            <thead className="bg-[#FFF7E8] text-[#1A1A2E] border-b-2 border-[#1A1A2E] font-sans font-bold sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">SSID</th><th className="py-2.5 px-3 whitespace-nowrap">BSSID</th><th className="py-2.5 px-3 whitespace-nowrap">Canal</th><th className="py-2.5 px-3 whitespace-nowrap">Freq/Banda</th><th className="py-2.5 px-3 whitespace-nowrap">Potência</th><th className="py-2.5 px-3 whitespace-nowrap">Segurança</th><th className="py-2.5 px-3 text-center whitespace-nowrap">Conexão</th>
              </tr>
            </thead>
            <tbody className="divide-y border-[#1A1A2E]/20 bg-white">
              {(wifiInfo?.neighbors || []).length > 0 ? wifiInfo!.neighbors.map((n, idx) => (
                <tr key={idx} className={`hover:bg-[#FFF7E8]/50 ${n.connected ? 'bg-[#ECFDF3]/60' : ''}`}>
                  <td className="py-2.5 px-3 font-bold">{n.ssid || '(oculta)'}</td>
                  <td className="py-2.5 px-3 text-[#4A4A68]">{n.bssid}</td>
                  <td className="py-2.5 px-3 font-bold">{n.channel ?? '—'}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{n.frequency_mhz ?? '—'} MHz • {n.band}</td>
                  <td className="py-2.5 px-3 font-bold whitespace-nowrap">{n.signal_dbm != null ? `${n.signal_dbm} dBm` : '—'}{n.signal_percent != null ? ` (${n.signal_percent}%)` : ''}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{n.security}</td>
                  <td className="py-2.5 px-3 text-center">{n.connected ? <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#D1FADF] text-[#12B76A] border border-[#1A1A2E] font-bold">Atual</span> : <button onClick={()=>setWifiSsid(n.ssid && n.ssid!=='(oculta)' ? n.ssid : '')} className="px-2.5 py-1 min-h-[32px] rounded border border-[#1A1A2E] bg-[#FFF7E8] text-[11px] font-bold hover:bg-[#FFEECB] cursor-pointer">Selecionar</button>}</td>
                </tr>
              )) : (
                <tr><td colSpan={7} className="py-6 text-center text-[#4A4A68] font-mono">Nenhuma rede vizinha no cache. Clique em “Atualizar/Scan”.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>


      {/* 4. CLIENTES ATIVOS NA REDE */}
      <div className="p-3.5 sm:p-5 rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b-2 border-[#1A1A2E]/10 gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#FFF7E8] border-2 border-[#1A1A2E] flex items-center justify-center">
              <Users className="w-4 h-4 text-[#FF5A36]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold font-title text-[#1A1A2E]">
                  Clientes ativos na rede local ({filteredClients.length})
                </h3>
                <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#FFF7E8] text-[#1A1A2E] border border-[#1A1A2E]">
                  Identificação automática de fabricantes (OUI)
                </span>
              </div>
              <p className="text-xs text-[#4A4A68] font-medium mt-0.5">Dispositivos conectados detectados via ARP e AdGuard Home com resolução de fabricante</p>
            </div>
          </div>

          {/* Filtros de status de cliente */}
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#FFF7E8] p-0.5 rounded-md border-2 border-[#1A1A2E] text-xs font-mono shadow-[1.5px_1.5px_0px_#1A1A2E]">
              <button
                onClick={() => setClientFilter('all')}
                className={`px-3 py-1.5 min-h-[36px] rounded transition-colors font-bold cursor-pointer ${clientFilter === 'all' ? 'bg-[#FF5A36] text-white shadow-[1px_1px_0px_#1A1A2E]' : 'text-[#1A1A2E] hover:bg-white'}`}
              >
                Todos
              </button>
              <button
                onClick={() => setClientFilter('online')}
                className={`px-3 py-1.5 min-h-[36px] rounded transition-colors font-bold cursor-pointer ${clientFilter === 'online' ? 'bg-[#12B76A] text-white shadow-[1px_1px_0px_#1A1A2E]' : 'text-[#1A1A2E] hover:bg-white'}`}
              >
                Online
              </button>
            </div>
          </div>
        </div>

        {/* Busca de Clientes */}
        <div className="relative w-full">
          <Search className="w-4 h-4 text-[#4A4A68] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por IP, nome, hostname, MAC ou fabricante..."
            value={clientSearch}
            onChange={(e) => setClientSearch(e.target.value)}
            className="w-full pl-10 pr-3.5 py-2 rounded-md bg-[#FFF7E8]/50 border-2 border-[#1A1A2E] text-sm sm:text-xs min-h-[42px] sm:min-h-0 text-[#1A1A2E] placeholder-[#4A4A68]/70 focus:outline-none focus:bg-white focus:border-[#FF5A36] focus:shadow-[2px_2px_0px_#FF5A36] font-mono transition-all"
          />
        </div>

        {/* Tabela de Clientes Conectados */}
        <div className="overflow-x-auto rounded-lg border-2 border-[#1A1A2E] max-h-[420px]">
          <table className="w-full min-w-[820px] text-xs font-mono text-left text-[#1A1A2E]">
            <thead className="bg-[#FFF7E8] text-[#1A1A2E] text-xs border-b-2 border-[#1A1A2E] font-sans font-bold sticky top-0 z-10">
              <tr>
                <th 
                  onClick={() => { setClientSort('ip'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-[#FF5A36] transition whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    Endereço IPv4
                    <ArrowUpDown className="w-3 h-3 text-[#4A4A68]" />
                  </div>
                </th>
                <th 
                  onClick={() => { setClientSort('name'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-[#FF5A36] transition whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    Nome / dispositivo
                    <ArrowUpDown className="w-3 h-3 text-[#4A4A68]" />
                  </div>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">IPv6</th>
                <th 
                  onClick={() => { setClientSort('mac'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-[#FF5A36] transition whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    Endereço MAC
                    <ArrowUpDown className="w-3 h-3 text-[#4A4A68]" />
                  </div>
                </th>
                <th className="py-2.5 px-3 whitespace-nowrap">Fabricante identificado</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Interface</th>
                <th 
                  onClick={() => { setClientSort('traffic'); setClientSortAsc(!clientSortAsc); }}
                  className="py-2.5 px-3 cursor-pointer hover:text-[#FF5A36] transition text-right whitespace-nowrap"
                >
                  <div className="flex items-center justify-end gap-1">
                    Consultas DNS
                    <ArrowUpDown className="w-3 h-3 text-[#4A4A68]" />
                  </div>
                </th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y border-[#1A1A2E]/20 bg-white">
              {filteredClients.length > 0 ? (
                filteredClients.map((client, idx) => {
                  const isRandom = (client as any).isRandomized;
                  const isIdentifying = client.fabricante?.includes('Consultando');
                  const hasRealFabricante = client.fabricante && 
                    client.fabricante !== 'Não disponível' && 
                    !client.fabricante.includes('Consultando') &&
                    !client.fabricante.includes('Não Registrado');

                  return (
                    <tr key={idx} className="hover:bg-[#FFF7E8]/50 transition">
                      <td className="py-2.5 px-3 font-bold text-[#1A1A2E] tabular-nums">
                        {client.ipv4 || 'Não disponível'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          {isRandom ? (
                            <Smartphone className="w-3.5 h-3.5 text-[#F79009] shrink-0" />
                          ) : client.fabricante?.toLowerCase().includes('v-solution') || client.fabricante?.toLowerCase().includes('roteador') ? (
                            <Globe className="w-3.5 h-3.5 text-[#00A6FB] shrink-0" />
                          ) : (
                            <Laptop className="w-3.5 h-3.5 text-[#00A6FB] shrink-0" />
                          )}
                          <span className={client.nome && client.nome !== 'Não disponível' ? 'text-[#1A1A2E] font-bold' : 'text-[#4A4A68] italic'}>
                            {client.nome || client.hostname || 'Dispositivo na rede'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[#4A4A68] truncate max-w-xs tabular-nums font-semibold">
                        {client.ipv6 || 'Não disponível'}
                      </td>
                      <td className="py-2.5 px-3 text-[#4A4A68] font-mono font-semibold tabular-nums">
                        {client.mac || 'Não disponível'}
                      </td>
                      <td className="py-2.5 px-3">
                        {isRandom ? (
                          <span className="inline-flex items-center gap-1.5 text-[#F79009] bg-[#FEF0C7] px-2.5 py-0.5 rounded-full border border-[#1A1A2E] text-[11px] font-bold" title="Endereço MAC dinâmico/privado configurado no celular ou computador para privacidade">
                            <Shield className="w-3 h-3 text-[#F79009]" />
                            Dispositivo privado (MAC aleatório)
                          </span>
                        ) : hasRealFabricante ? (
                          <span className="inline-flex items-center gap-1.5 text-[#12B76A] bg-[#D1FADF] px-2.5 py-0.5 rounded-full border border-[#1A1A2E] text-[11px] font-bold">
                            <Check className="w-3 h-3 text-[#12B76A] shrink-0" />
                            {client.fabricante}
                          </span>
                        ) : isIdentifying ? (
                          <span className="inline-flex items-center gap-1.5 text-[#00A6FB] font-bold text-[11px]">
                            <RefreshCw className="w-3 h-3 animate-spin text-[#00A6FB]" />
                            Identificando fabricante...
                          </span>
                        ) : (
                          <span className="text-[#4A4A68] italic text-[11px]">
                            {client.fabricante || 'Não disponível'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[#4A4A68] font-semibold">
                        {client.interface || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#FF5A36] tabular-nums">
                        {client.consultas !== undefined ? client.consultas.toLocaleString() : '--'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-[#D1FADF] text-[#12B76A] border border-[#1A1A2E] font-mono font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#12B76A]" />
                          Online
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#4A4A68] font-mono font-semibold">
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
