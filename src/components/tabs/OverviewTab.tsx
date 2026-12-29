import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Server, Cpu, Layers, HardDrive, Thermometer, Network, Activity, Calendar, Maximize2, Minimize2, RefreshCw, Shield, Camera, Router, Container, Globe, AlertTriangle, Wifi, ArrowDown, ArrowUp, Clock } from 'lucide-react';
import { ApiServerResponse, ApiStatusResponse, ApiTemperatureResponse, HistoryPoint } from '../../types';
import { NetworkTelemetry, apiFetch } from '../../services/api';
import { getAuthHeaders, getAuthQueryParam } from '../../services/authService';
import { SparklineChart } from '../SparklineChart';

interface OverviewTabProps {
  server: ApiServerResponse | null;
  status?: ApiStatusResponse | null;
  temperature?: ApiTemperatureResponse | null;
  network: NetworkTelemetry | null;
  history: HistoryPoint[];
  isConnected: boolean;
  isLoading?: boolean;
  serverIp?: string;
  serverTimeOffsetMs?: number;
  isStaleData?: boolean;
  onSelectTab?: (tab: any) => void;
}

const fmtGb = (gb: number, decimals = 1) => {
  if (!Number.isFinite(gb)) return '—';
  return `${gb.toFixed(decimals)} GB`;
};

const OverviewCameraThumb: React.FC<{ cam: any; now: number; appendQ: (u: string) => string }> = ({ cam, now, appendQ }) => {
  const [retries, setRetries] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (cam.online) {
      setFailed(false);
      setRetries(0);
    }
  }, [cam.online, cam.id]);

  const bucket = Math.floor(now / 5000);
  const src = appendQ(`/api/cameras/${cam.id}/stream/sub/frame.jpeg?t=${bucket}&r=${retries}`);

  return (
    <div className="rounded-xl border border-white/[0.14] overflow-hidden bg-black relative">
      {!failed ? (
        <img
          src={src}
          alt={cam.name}
          className="w-full h-36 object-cover opacity-95"
          loading="lazy"
          onLoad={() => {
            if (retries > 0) setRetries(0);
          }}
          onError={() => {
            if (retries < 2 && cam.online) {
              setTimeout(() => setRetries((r) => r + 1), 2500);
            } else {
              setFailed(true);
            }
          }}
        />
      ) : (
        <div className="w-full h-36 flex flex-col items-center justify-center gap-1.5 bg-[#0E1014] text-[#9CA3AF] px-3 text-center">
          <Camera className="w-5 h-5 opacity-60" />
          <span className="text-[11px] font-mono">
            {cam.online ? 'Frame indisponível no momento' : 'Câmera offline'}
          </span>
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setRetries((r) => r + 1);
            }}
            className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] text-white border border-white/[0.16] cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}
      <div className="absolute top-1.5 left-1.5 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-black/75 text-white border border-white/20">{cam.name}</div>
      <div className={`absolute top-1.5 right-1.5 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${cam.online?'bg-[#22C55E]/20 text-[#6EE7B7] border-[#22C55E]/40':'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40'}`}>{cam.online?'ONLINE':'OFFLINE'}</div>
      <div className="absolute bottom-1.5 left-1.5 text-[10px] font-mono px-2 py-0.5 rounded-lg bg-black/75 text-[#E5E7EB] border border-white/15">{cam.ip}</div>
    </div>
  );
};
const pctColor = (v: number) => v >= 90 ? '#F87171' : v >= 75 ? '#FBBF24' : '#34D399';
const MiniBar: React.FC<{value:number;color?:string;height?:number}> = ({value,color,height=6}) => (
  <div className="w-full rounded-full bg-white/[0.08] border border-white/[0.12] overflow-hidden" style={{height}}>
    <div style={{width:`${Math.min(100,Math.max(0,value))}%`,backgroundColor:color||pctColor(value),height:'100%'}} />
  </div>
);
const Stat: React.FC<{label:string;value:React.ReactNode;sub?:React.ReactNode;icon?:React.ReactNode;warn?:boolean}> = ({label,value,sub,icon,warn}) => (
  <div className={`rounded-2xl border backdrop-blur-md p-3 shadow-[0_8px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)] ${warn?'bg-[#F59E0B]/15 border-[#F59E0B]/40':'bg-[#181B20]/72 border-white/[0.12]'}`}>
    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#A1A7B3]">{icon}{label}</div>
    <div className={`text-lg font-black font-title leading-tight mt-0.5 truncate tabular-nums ${warn?'text-[#FDE68A]':'text-[#F3F4F6]'}`}>{value}</div>
    {sub && <div className="text-[10px] font-mono text-[#A1A7B3] mt-0.5 truncate">{sub}</div>}
  </div>
);

export const OverviewTab: React.FC<OverviewTabProps> = ({ server, status, temperature, network, history, isConnected, isStaleData=false, serverIp='', serverTimeOffsetMs=0, onSelectTab }) => {
  const rootRef = useRef<HTMLDivElement|null>(null);
  const [isFs, setIsFs] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [extra, setExtra] = useState<any>({});
  const [extraLoading, setExtraLoading] = useState(false);
  const [ping, setPing] = useState<any>(null);
  const [pingHist, setPingHist] = useState<number[]>([]);
  const [agHist, setAgHist] = useState<{q:number;b:number}[]>([]);

  useEffect(()=>{ const t=setInterval(()=>setNow(Date.now()),1000); return ()=>clearInterval(t); },[]);
  useEffect(()=>{ const onFs=()=>setIsFs(Boolean(document.fullscreenElement)); document.addEventListener('fullscreenchange',onFs); return ()=>document.removeEventListener('fullscreenchange',onFs); },[]);

  const fetchExtra = useCallback(async () => {
    setExtraLoading(true);
    const h = getAuthHeaders();
    const safe = async (url:string) => { try { const r=await fetch(url,{headers:h}); if(!r.ok) return null; return await r.json(); } catch { return null; } };
    const [cameras,mikrotik,services,security,docker,adguard,processes,pingRes] = await Promise.all([
      safe('/api/cameras'), safe('/api/mikrotik/status'), safe('/api/services'), safe('/api/security/attack-monitor'),
      safe('/api/docker/containers'), safe('/api/adguard/stats'), safe('/api/processes?limit=8'), safe('/api/ping'),
    ]);
    setExtra({cameras,mikrotik,services,security,docker,adguard,processes, ts:Date.now()});
    if (pingRes) {
      setPing(pingRes);
      const rawAvg = pingRes.average_ms ?? pingRes.avg;
      if (rawAvg !== null && rawAvg !== undefined && Number.isFinite(Number(rawAvg)) && Number(rawAvg) >= 0) {
        setPingHist(p=>[...p.slice(-29), Number(rawAvg)]);
      }
    }
    if (adguard) { const q=Number(adguard.num_dns_queries ?? adguard.dns_queries ?? 0); const b=Number(adguard.num_blocked_filtering ?? adguard.blocked_filtering ?? 0); setAgHist(p=>[...p.slice(-29),{q,b}]); }
    setExtraLoading(false);
  },[]);
  useEffect(()=>{
    let t: any = null;
    const start = () => { if (!t) t = setInterval(() => { if (!document.hidden) fetchExtra(); }, 15000); };
    const stop = () => { if (t) { clearInterval(t); t = null; } };
    const onVis = () => { if (document.hidden) stop(); else { fetchExtra(); start(); } };
    fetchExtra();
    start();
    document.addEventListener('visibilitychange', onVis);
    return ()=>{ stop(); document.removeEventListener('visibilitychange', onVis); };
  },[fetchExtra]);

  const hostname = server?.sistema?.hostname || status?.servidor || 'Servidor';
  const cpu = server?.cpu?.uso_percentual ?? status?.cpu?.uso_percentual ?? 0;
  const ram = server?.memoria?.uso_percentual ?? status?.memoria?.uso_percentual ?? 0;
  const ramUsed = server?.memoria?.usada_gb ?? status?.memoria?.usada_gb ?? 0;
  const ramTotal = server?.memoria?.total_gb ?? status?.memoria?.total_gb ?? 0;
  const disk = server?.disco?.uso_percentual ?? status?.disco?.uso_percentual ?? 0;
  const diskUsed = server?.disco?.usado_gb ?? status?.disco?.usado_gb ?? 0;
  const diskTotal = server?.disco?.total_gb ?? status?.disco?.total_gb ?? 0;
  const load = server?.carga;
  const up = server?.uptime;
  const tempMain = temperature?.temperatura_c ?? temperature?.sensores?.[0]?.temperatura_c ?? null;
  const cpuHist = useMemo(()=>history.map(h=>h.cpu),[history]);
  const ramHist = useMemo(()=>history.map(h=>h.ram),[history]);
  const netDownHist = useMemo(()=>history.map(h=>h.netDown||0),[history]);
  const netUpHist = useMemo(()=>history.map(h=>h.netUp||0),[history]);
  const tempHist = useMemo(()=>history.map(h=>h.temp||0).filter(v=>v>0),[history]);

  const cams = Array.isArray(extra.cameras?.cameras) ? extra.cameras.cameras : (Array.isArray(extra.cameras) ? extra.cameras : []);
  const mk = extra.mikrotik; const mkDevs = Array.isArray(mk?.devices) ? mk.devices : [];
  const mkTemp = mk?.health?.find?.((h:any)=>h.temperature!=null)?.temperature ?? mk?.health?.[0]?.temperature;
  const svcs = Array.isArray(extra.services?.services) ? extra.services.services : (Array.isArray(extra.services?.servicos) ? extra.services.servicos : (Array.isArray(extra.services) ? extra.services : []));
  const sec = extra.security; const dock = Array.isArray(extra.docker?.containers) ? extra.docker.containers : (Array.isArray(extra.docker) ? extra.docker : []);
  const dockerErr = !Array.isArray(extra.docker) && extra.docker?.error ? String(extra.docker.error) : (extra.docker?.available===false && extra.docker?.error ? String(extra.docker.error) : '');
  const ag = extra.adguard; const procs = Array.isArray(extra.processes?.processes) ? extra.processes.processes : (Array.isArray(extra.processes) ? extra.processes : []);
  const authQ = getAuthQueryParam();
  const appendQ = (url:string) => authQ ? `${url}${url.includes('?')?'&':'?'}${authQ}` : url;

  const toggleFs = async () => {
    try {
      if (!document.fullscreenElement) await rootRef.current?.requestFullscreen();
      else await document.exitFullscreen();
    } catch {}
  };

  const updatedAgo = extra.ts ? Math.max(0, Math.round((now-extra.ts)/1000)) : null;
  const serverClockStr = useMemo(() => {
    const serverNow = now + serverTimeOffsetMs;
    const tz = server?.sistema?.timezone;
    try {
      return new Date(serverNow).toLocaleString('pt-BR', tz ? { timeZone: tz } : undefined);
    } catch {
      return new Date(serverNow).toLocaleString('pt-BR');
    }
  }, [now, serverTimeOffsetMs, server?.sistema?.timezone]);

  const panelCard = "rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]";

  return (
    <div ref={rootRef} className={`space-y-2.5 font-sans text-[#F3F4F6] ${isFs ? 'bg-[#0B0C0E] p-3 overflow-auto h-screen' : ''}`}>
      <div className={`${panelCard} p-3 sm:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0"><Server className="w-4 h-4 text-[#E5E7EB]"/></div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black font-title truncate text-[#F3F4F6]">{hostname} — Visão Geral</h1>
              <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${isConnected?'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35':'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'}`}>{isConnected?'ONLINE':'OFFLINE'}</span>
              {isStaleData && <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">cache</span>}
            </div>
            <div className="text-[11px] font-mono text-[#A1A7B3] flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
              <span><Calendar className="inline w-3 h-3 mr-1"/>{serverClockStr}</span>
              <span>Uptime: {up ? `${up.dias}d ${up.horas}h ${up.minutos}m` : '—'}</span>
              <span>IP: {network?.primaryIp || serverIp || '—'}</span>
              <span>{extraLoading ? 'atualizando...' : updatedAgo!=null ? `painel: ${updatedAgo}s` : ''}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={fetchExtra} className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs font-bold text-[#F3F4F6] flex items-center gap-1.5 transition-colors cursor-pointer"><RefreshCw className={`w-3.5 h-3.5 ${extraLoading?'animate-spin':''}`}/>Atualizar</button>
          <button onClick={toggleFs} className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white border border-white/[0.26] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer">{isFs?<Minimize2 className="w-3.5 h-3.5"/>:<Maximize2 className="w-3.5 h-3.5"/>}{isFs?'Sair tela cheia':'Tela cheia'}</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2">
        <Stat label="CPU" value={`${cpu.toFixed(1)}%`} sub={load?`load ${load['1_minuto']?.toFixed(2)}`:'—'} icon={<Cpu className="w-3 h-3"/>} warn={cpu>=85}/>
        <Stat label="RAM" value={`${ram.toFixed(1)}%`} sub={`${ramUsed.toFixed(1)}/${ramTotal.toFixed(1)} GB`} icon={<Layers className="w-3 h-3"/>} warn={ram>=85}/>
        <Stat label="Disco" value={`${disk.toFixed(1)}%`} sub={`${diskUsed.toFixed(0)}/${diskTotal.toFixed(0)} GB`} icon={<HardDrive className="w-3 h-3"/>} warn={disk>=90}/>
        <Stat label="Temp" value={tempMain!=null?`${tempMain.toFixed(1)}°C`:'N/D'} sub={temperature?.sensores?.[1]?temperature.sensores[1].nome:'sensor'} icon={<Thermometer className="w-3 h-3"/>} warn={(tempMain||0)>=75}/>
        <Stat label="Rede ↓" value={network?.downloadSpeedFormatted||'—'} sub={`↑ ${network?.uploadSpeedFormatted||'—'}`} icon={<ArrowDown className="w-3 h-3"/>}/>
        <Stat label="MikroTik" value={mk?.ok?`${mkDevs.filter((d:any)=>Number(d.online)).length}/${mkDevs.length}`:'—'} sub={mk?.identity?.name||mk?.host||'RB951G'} icon={<Router className="w-3 h-3"/>} warn={mk && !mk.ok}/>
        <Stat label="Segurança" value={sec?.threatLevel || (extra.ts ? 'Indisponível' : '—')} sub={sec ? `${sec?.totalFailedAttempts24h ?? 0} falhas/24h` : (extra.ts ? 'Erro ao consultar' : 'Carregando...')} icon={<Shield className="w-3 h-3"/>} warn={!!sec?.isUnderAttack || (!!extra.ts && !sec)}/>
        <Stat label="Câmeras" value={`${cams.filter((c:any)=>c.online).length}/${cams.length}`} sub={cams.length? 'online/total':'sem câmeras'} icon={<Camera className="w-3 h-3"/>} warn={cams.some((c:any)=>!c.online)}/>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5">
        <div className="xl:col-span-7 space-y-2.5">
          <div className={`${panelCard} p-3`}>
            <div className="flex items-center justify-between mb-2"><div className="text-xs font-black font-title flex items-center gap-2 text-[#F3F4F6]"><Activity className="w-4 h-4 text-[#E5E7EB]"/>Desempenho (histórico recente)</div><div className="text-[10px] font-mono text-[#A1A7B3]">{history.length} pontos</div></div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {[{l:'CPU',d:cpuHist,c:'#E5E7EB',u:'%',h:42},{l:'RAM',d:ramHist,c:'#60A5FA',u:'%',h:42},{l:'Temp',d:tempHist.length?tempHist:(tempMain!=null?[tempMain]:[]),c:'#FBBF24',u:'°C',h:42},{l:'Rede ↓ KB/s',d:netDownHist,c:'#34D399',u:'',h:42},{l:'Rede ↑ KB/s',d:netUpHist,c:'#94A3B8',u:'',h:42},{l:'Ping ms',d:pingHist,c:'#F87171',u:'',h:42}].map(ch=> (
                <div key={ch.l} className="border border-white/[0.1] rounded-xl p-2 bg-white/[0.04]">
                  <div className="text-[10px] font-bold mb-1 flex justify-between text-[#D1D5DB]"><span>{ch.l}</span><span className="font-mono tabular-nums" style={{color:ch.c}}>{ch.d.length? (ch.u==='°C'?Number(ch.d[ch.d.length-1]).toFixed(1)+ch.u:Math.round(Number(ch.d[ch.d.length-1]))+(ch.u||'')):'—'}</span></div>
                  <SparklineChart data={ch.d.length?ch.d:[0]} color={ch.c} height={34} min={0} max={ch.u==='%'?100:undefined} showLabels={false} />
                </div>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 lg:grid-cols-4 gap-1.5 text-[10px] font-mono">
              <div className="bg-white/[0.045] border border-white/[0.08] rounded-lg p-1.5"><span className="text-[#A1A7B3]">Load </span><b className="text-[#F3F4F6] tabular-nums">{load?`${Number(load['1_minuto']).toFixed(2)}/${Number(load['5_minutos']).toFixed(2)}/${Number(load['15_minutos']).toFixed(2)}`:'—'}</b></div>
              <div className="bg-white/[0.045] border border-white/[0.08] rounded-lg p-1.5"><span className="text-[#A1A7B3]">RAM </span><b className="text-[#F3F4F6] tabular-nums">{fmtGb(ramUsed, 2)} / {fmtGb(ramTotal, 2)}</b></div>
              <div className="bg-white/[0.045] border border-white/[0.08] rounded-lg p-1.5"><span className="text-[#A1A7B3]">Disco </span><b className="text-[#F3F4F6] tabular-nums">{fmtGb(diskUsed, 1)} / {fmtGb(diskTotal, 1)}</b></div>
              <div className="bg-white/[0.045] border border-white/[0.08] rounded-lg p-1.5"><span className="text-[#A1A7B3]">Ping </span><b className="text-[#F3F4F6] tabular-nums">{ping?.average_ms!=null?`${Number(ping.average_ms).toFixed(0)}ms`:'—'}</b></div>
            </div>
          </div>

          <div className={`${panelCard} p-3`}>
            <div className="flex items-center justify-between flex-wrap gap-1 mb-2"><div className="text-xs font-black font-title flex items-center gap-2 text-[#F3F4F6]"><Camera className="w-4 h-4 text-[#E5E7EB]"/>Câmeras ao vivo</div><button onClick={()=>onSelectTab?.('cameras')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">abrir aba</button></div>
            {cams.length ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {cams.slice(0,2).map((cam:any)=> (
                  <OverviewCameraThumb key={cam.id} cam={cam} now={now} appendQ={appendQ} />
                ))}
              </div>
            ) : <div className="text-xs text-[#A1A7B3] font-mono p-4 border border-dashed border-white/[0.14] rounded-xl">Nenhuma câmera configurada.</div>}
          </div>

          <div className={`${panelCard} p-3`}>
            <div className="flex items-center justify-between flex-wrap gap-1 mb-2"><div className="text-xs font-black font-title flex items-center gap-2 text-[#F3F4F6]"><Container className="w-4 h-4 text-[#E5E7EB]"/>Docker</div><button onClick={()=>onSelectTab?.('services')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">abrir</button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-24 overflow-auto pr-1">
              {dock.length ? dock.slice(0,4).map((c:any,i:number)=>{ const st=String(c.status||c.State||''); const up=/up|running/i.test(st); return (
                <div key={c.id||i} className="text-[11px] font-mono flex items-center justify-between gap-2 border border-white/[0.1] rounded-lg px-2.5 py-1.5 bg-white/[0.04]">
                  <span className="truncate text-[#F3F4F6]"><span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${up?'bg-[#34D399]':'bg-[#F87171]'}`}></span>{c.name||c.Names||c.id}</span>
                  <span className="text-[#A1A7B3] truncate max-w-[40%]">{st.slice(0,24)||'—'}</span>
                </div>
              ); }) : (
                <div className="sm:col-span-2 text-xs text-[#A1A7B3] font-mono" title={dockerErr || undefined}>
                  {dockerErr ? 'Docker daemon indisponível neste host.' : 'Nenhum container ativo.'}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="xl:col-span-5 space-y-2.5">
          <div className={`${panelCard} p-3`}>
            <div className="flex items-center justify-between flex-wrap gap-1 mb-2"><div className="text-xs font-black font-title flex items-center gap-2 text-[#F3F4F6]"><Network className="w-4 h-4 text-[#E5E7EB]"/>Rede & Ping</div><div className="flex gap-2"><button onClick={()=>onSelectTab?.('ping')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">ping</button><button onClick={()=>onSelectTab?.('network')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">rede</button></div></div>
            <div className="text-[10px] font-mono grid grid-cols-2 gap-1.5 mb-2">
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-2"><div className="text-[#A1A7B3] text-[10px]">IPv4 / IPv6</div><div className="font-bold text-[#F3F4F6] truncate">{network?.primaryIp||'—'} {network?.primaryIpv6?`/ ${network.primaryIpv6}`:''}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-2"><div className="text-[#A1A7B3] text-[10px]">Ping médio</div><div className="font-bold text-[#F3F4F6] tabular-nums">{ping?.average_ms!=null?`${Number(ping.average_ms).toFixed(1)}ms`:'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-2"><div className="text-[#A1A7B3] text-[10px]">↓ / ↑ atual</div><div className="font-bold text-[#F3F4F6] truncate tabular-nums">{network?.downloadSpeedFormatted||'—'} / {network?.uploadSpeedFormatted||'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-2"><div className="text-[#A1A7B3] text-[10px]">Total RX/TX</div><div className="font-bold text-[#F3F4F6] truncate tabular-nums">{network?.totalReceivedFormatted||'—'} / {network?.totalSentFormatted||'—'}</div></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div className="max-h-20 overflow-auto space-y-1">{(network?.interfaces||[]).slice(0,5).map((i:any)=> (<div key={i.nome||i.name} className="flex items-center justify-between text-[10px] font-mono border border-white/[0.08] bg-white/[0.03] rounded-lg px-2 py-1"><span className="font-bold text-[#F3F4F6]">{i.nome||i.name}</span><span className={`${(i.status||'').toLowerCase()==='up'?'text-[#34D399]':'text-[#F87171]'}`}>{i.status||'—'}</span></div>))}</div>
              <div className="max-h-20 overflow-auto space-y-1">{(Array.isArray(ping?.targets)?ping.targets:[]).slice(0,5).map((t:any,i:number)=>{ const ms=t.pingMs??t.ms??t.avg??t.time; const hasMs=ms!==null&&ms!==undefined&&Number.isFinite(Number(ms)); const ok=t.status==='ONLINE'||t.ok===true||(hasMs&&Number(ms)>0); return (<div key={t.id||i} className="flex items-center justify-between text-[10px] font-mono border border-white/[0.08] bg-white/[0.03] rounded-lg px-2 py-1"><span className="truncate max-w-[60%] text-[#D1D5DB]">{t.name||t.host||t.target}</span><span className={`tabular-nums ${ok?'text-[#34D399]':'text-[#F87171]'}`}>{ok&&hasMs?`${Number(ms).toFixed(0)}ms`:'falha'}</span></div>); })}{!ping?.targets?.length && <div className="text-[10px] text-[#A1A7B3] font-mono">Sem dados ping.</div>}</div>
            </div>
          </div>

          <div className={`${panelCard} p-3`}>
            <div className="flex items-center justify-between flex-wrap gap-1 mb-2"><div className="text-xs font-black font-title flex items-center gap-2 text-[#F3F4F6]"><Router className="w-4 h-4 text-[#E5E7EB]"/>MikroTik detalhado</div><button onClick={()=>onSelectTab?.('mikrotik')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">abrir</button></div>
            <div className="text-[10px] font-mono mb-2 grid grid-cols-2 lg:grid-cols-4 gap-1.5">
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Identidade</div><div className="font-bold text-[#F3F4F6] truncate">{mk?.identity?.name||'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Modelo/Versão</div><div className="font-bold text-[#F3F4F6] truncate">{mk?.resource?.['board-name']||'—'} {mk?.resource?.version||''}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">CPU / RAM</div><div className="font-bold text-[#F3F4F6] truncate tabular-nums">{mk?.resource?.['cpu-load']?`${mk.resource['cpu-load']}%`: '—'} / {mk?.resource?.['free-memory']&&mk?.resource?.['total-memory']?`${Math.round((1-Number(mk.resource['free-memory'])/Number(mk.resource['total-memory']))*100)}%`:'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Uptime / Temp</div><div className="font-bold text-[#F3F4F6] truncate tabular-nums">{mk?.resource?.uptime||'—'} {mkTemp!=null?`/ ${mkTemp}°C`:''}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Leases DHCP</div><div className="font-bold text-[#F3F4F6] tabular-nums">{Array.isArray(mk?.leases)?mk.leases.length:'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">WiFi regs</div><div className="font-bold text-[#F3F4F6] tabular-nums">{Array.isArray(mk?.wifi)?mk.wifi.length:'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">ARP / Rotas</div><div className="font-bold text-[#F3F4F6] tabular-nums">{Array.isArray(mk?.arp)?mk.arp.length:'—'} / {Array.isArray(mk?.routes)?mk.routes.length:'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">NAT / FW</div><div className="font-bold text-[#F3F4F6] tabular-nums">{Array.isArray(mk?.nat)?mk.nat.length:'—'} / {Array.isArray(mk?.firewall)?mk.firewall.length:'—'}</div></div>
            </div>
            <div className="max-h-20 overflow-auto space-y-1">
              {mkDevs.slice(0,6).map((d:any)=> (
                <div key={d.mac||d.ip} className="flex items-center justify-between text-[10px] font-mono border border-white/[0.08] bg-white/[0.03] rounded-lg px-2 py-1">
                  <span className="truncate max-w-[42%] text-[#F3F4F6]"><span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${Number(d.online)?'bg-[#34D399]':'bg-[#6B7280]'}`}></span>{d.nickname||d.hostname||d.mac}</span>
                  <span className="text-[#A1A7B3] truncate max-w-[25%]">{d.ip||d.last_ip||'—'}</span>
                  <span className="text-[#A1A7B3] truncate max-w-[28%] tabular-nums">{d.rx_bps!=null?`↓${(Number(d.rx_bps)/1024).toFixed(0)}K ↑${(Number(d.tx_bps||0)/1024).toFixed(0)}K`:(d.interface||d.connection||'')}</span>
                </div>
              ))}
              {!mkDevs.length && <div className="text-xs text-[#A1A7B3] font-mono">Sem dados MikroTik.</div>}
            </div>
          </div>

          <div className={`${panelCard} p-3`}>
            <div className="flex items-center justify-between flex-wrap gap-1 mb-2"><div className="text-xs font-black font-title flex items-center gap-2 text-[#F3F4F6]"><Shield className="w-4 h-4 text-[#E5E7EB]"/>Segurança / AdGuard / Backup</div><div className="flex gap-2"><button onClick={()=>onSelectTab?.('security')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">seg</button><button onClick={()=>onSelectTab?.('adguard')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">adguard</button></div></div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 text-[10px] font-mono">
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Ameaça</div><div className={`font-bold ${sec?.isUnderAttack?'text-[#F87171]':'text-[#F3F4F6]'}`}>{sec?.threatLevel||'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Falhas 24h/1h</div><div className="font-bold text-[#F3F4F6] tabular-nums">{sec?.totalFailedAttempts24h ?? 0}/{sec?.failedAttemptsLastHour ?? 0}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">AG Queries</div><div className="font-bold text-[#F3F4F6] tabular-nums">{ag?.num_dns_queries ?? ag?.dns_queries ?? '—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">AG Bloq %</div><div className="font-bold text-[#F3F4F6] tabular-nums">{ag?.num_dns_queries?`${((Number(ag.num_blocked_filtering||0)/Number(ag.num_dns_queries))*100).toFixed(1)}%`:'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">AG Bloqueadas</div><div className="font-bold text-[#F3F4F6] tabular-nums">{ag?.num_blocked_filtering ?? ag?.blocked_filtering ?? '—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">AG Latência</div><div className="font-bold text-[#F3F4F6] tabular-nums">{ag?.avg_processing_time!=null?`${(Number(ag.avg_processing_time)*1000).toFixed(1)}ms`:'—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Logins/Sessões</div><div className="font-bold text-[#F3F4F6] tabular-nums">{sec?.recentLogins?.length ?? '—'} / {sec?.activeSessions ?? '—'}</div></div>
              <div className="bg-white/[0.045] border border-white/[0.1] rounded-lg p-1.5"><div className="text-[#A1A7B3] text-[10px]">Atualização</div><div className="font-bold text-[#F3F4F6] tabular-nums">{updatedAgo!=null?`${updatedAgo}s`:'—'}</div></div>
            </div>
          </div>

          <div className={`${panelCard} p-3`}>
            <div className="flex items-center justify-between flex-wrap gap-1 mb-2"><div className="text-xs font-black font-title flex items-center gap-2 text-[#F3F4F6]"><Activity className="w-4 h-4 text-[#E5E7EB]"/>Serviços/Proc</div><button onClick={()=>onSelectTab?.('services')} className="text-[11px] font-bold text-[#D1D5DB] hover:text-white underline py-1 px-1.5 cursor-pointer">abrir</button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div className="space-y-1 max-h-24 overflow-auto">
                {svcs.slice(0,4).map((s:any,i:number)=>{ const st=String(s.status||s.active||'').toLowerCase(); const ok=st.includes('online')||st.includes('active')||st==='running'||s.active===true; return (<div key={s.name||i} className="text-[10px] font-mono flex justify-between gap-2 border border-white/[0.08] bg-white/[0.03] rounded-lg px-2 py-1"><span className="truncate text-[#F3F4F6]">{s.name||s.service}</span><span className={ok?'text-[#34D399]':'text-[#F87171]'}>{ok?'up':'down'}</span></div>); })}
                {!svcs.length && <div className="text-[10px] text-[#A1A7B3] font-mono">Sem serviços.</div>}
              </div>
              <div className="space-y-1 max-h-24 overflow-auto">
                {procs.slice(0,4).map((p:any,i:number)=> (<div key={p.pid||i} className="text-[10px] font-mono flex justify-between gap-2 border border-white/[0.08] bg-white/[0.03] rounded-lg px-2 py-1"><span className="truncate text-[#F3F4F6]">{p.name||p.command}</span><span className="text-[#A1A7B3] tabular-nums">{Number(p.cpu||p.cpu_percent||0).toFixed(0)}%</span></div>))}
                {!procs.length && <div className="text-[10px] text-[#A1A7B3] font-mono">Sem processos.</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
