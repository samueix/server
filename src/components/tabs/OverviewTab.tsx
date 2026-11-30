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
  isStaleData?: boolean;
  onSelectTab?: (tab: any) => void;
}

const fmtBytes = (n: number) => { if (!Number.isFinite(n)) return '—'; if (n >= 1e12) return (n/1e12).toFixed(1)+' TB'; if (n >= 1e9) return (n/1e9).toFixed(1)+' GB'; if (n >= 1e6) return (n/1e6).toFixed(1)+' MB'; if (n >= 1e3) return (n/1e3).toFixed(1)+' KB'; return n+' B'; };
const fmtRate = (bps: number) => { if (!Number.isFinite(bps)) return '—'; if (bps >= 1e9) return (bps/1e9).toFixed(2)+' Gbps'; if (bps >= 1e6) return (bps/1e6).toFixed(2)+' Mbps'; if (bps >= 1e3) return (bps/1e3).toFixed(1)+' Kbps'; return Math.round(bps)+' bps'; };
const pctColor = (v: number) => v >= 90 ? '#F04438' : v >= 75 ? '#F79009' : '#12B76A';
const MiniBar: React.FC<{value:number;color?:string;height?:number}> = ({value,color,height=6}) => (
  <div className="w-full rounded-full bg-[#FFF7E8] border border-[#1A1A2E]/30 overflow-hidden" style={{height}}>
    <div style={{width:`${Math.min(100,Math.max(0,value))}%`,backgroundColor:color||pctColor(value),height:'100%'}} />
  </div>
);
const Stat: React.FC<{label:string;value:React.ReactNode;sub?:React.ReactNode;icon?:React.ReactNode;warn?:boolean}> = ({label,value,sub,icon,warn}) => (
  <div className={`rounded-lg border-2 border-[#1A1A2E] p-2.5 shadow-[2px_2px_0px_#1A1A2E] ${warn?'bg-[#FEF0C7]':'bg-white'}`}>
    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#4A4A68]">{icon}{label}</div>
    <div className="text-lg font-black font-title text-[#1A1A2E] leading-tight mt-0.5 truncate">{value}</div>
    {sub && <div className="text-[10px] font-mono text-[#4A4A68] mt-0.5 truncate">{sub}</div>}
  </div>
);

export const OverviewTab: React.FC<OverviewTabProps> = ({ server, status, temperature, network, history, isConnected, isStaleData=false, serverIp='', onSelectTab }) => {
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
    if (pingRes) { setPing(pingRes); const ms=Number(pingRes.average_ms ?? pingRes.avg ?? 0); if(ms>0) setPingHist(p=>[...p.slice(-29),ms]); }
    if (adguard) { const q=Number(adguard.num_dns_queries ?? adguard.dns_queries ?? 0); const b=Number(adguard.num_blocked_filtering ?? adguard.blocked_filtering ?? 0); setAgHist(p=>[...p.slice(-29),{q,b}]); }
    setExtraLoading(false);
  },[]);
  useEffect(()=>{ fetchExtra(); const t=setInterval(fetchExtra, 15000); return ()=>clearInterval(t); },[fetchExtra]);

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

  return (
    <div ref={rootRef} className={`space-y-2 font-sans text-[#1A1A2E] ${isFs ? 'bg-[#FFF7E8] p-2 overflow-auto h-screen' : ''}`}>
      <div className="p-2 sm:p-3 rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[3px_3px_0px_#1A1A2E] flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] flex items-center justify-center shrink-0"><Server className="w-4 h-4 text-[#FF5A36]"/></div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black font-title truncate">{hostname} — Visão Geral</h1>
              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border border-[#1A1A2E] ${isConnected?'bg-[#D1FADF] text-[#027A48]':'bg-[#FEE4E2] text-[#B42318]'}`}>{isConnected?'ONLINE':'OFFLINE'}</span>
              {isStaleData && <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#FEF0C7] border border-[#F79009]">cache</span>}
            </div>
            <div className="text-[11px] font-mono text-[#4A4A68] flex flex-wrap gap-x-3 gap-y-0.5">
              <span><Calendar className="inline w-3 h-3 mr-1"/>{new Date(now).toLocaleString('pt-BR')}</span>
              <span>Uptime: {up ? `${up.dias}d ${up.horas}h ${up.minutos}m` : '—'}</span>
              <span>IP: {network?.primaryIp || serverIp || '—'}</span>
              <span>{extraLoading ? 'atualizando...' : updatedAgo!=null ? `painel: ${updatedAgo}s` : ''}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={fetchExtra} className="min-h-[40px] px-3 py-2 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] text-xs font-bold flex items-center gap-1.5 shadow-[2px_2px_0px_#1A1A2E] cursor-pointer"><RefreshCw className={`w-3.5 h-3.5 ${extraLoading?'animate-spin':''}`}/>Atualizar</button>
          <button onClick={toggleFs} className="min-h-[40px] px-3 py-2 rounded-lg bg-[#FF5A36] text-white border-2 border-[#1A1A2E] text-xs font-bold flex items-center gap-1.5 shadow-[2px_2px_0px_#1A1A2E] cursor-pointer">{isFs?<Minimize2 className="w-3.5 h-3.5"/>:<Maximize2 className="w-3.5 h-3.5"/>}{isFs?'Sair tela cheia':'Tela cheia'}</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-1.5">
        <Stat label="CPU" value={`${cpu.toFixed(1)}%`} sub={load?`load ${load['1_minuto']?.toFixed(2)}`:'—'} icon={<Cpu className="w-3 h-3"/>} warn={cpu>=85}/>
        <Stat label="RAM" value={`${ram.toFixed(1)}%`} sub={`${ramUsed.toFixed(1)}/${ramTotal.toFixed(1)} GB`} icon={<Layers className="w-3 h-3"/>} warn={ram>=85}/>
        <Stat label="Disco" value={`${disk.toFixed(1)}%`} sub={`${diskUsed.toFixed(0)}/${diskTotal.toFixed(0)} GB`} icon={<HardDrive className="w-3 h-3"/>} warn={disk>=90}/>
        <Stat label="Temp" value={tempMain!=null?`${tempMain.toFixed(1)}°C`:'N/D'} sub={temperature?.sensores?.[1]?temperature.sensores[1].nome:'sensor'} icon={<Thermometer className="w-3 h-3"/>} warn={(tempMain||0)>=75}/>
        <Stat label="Rede ↓" value={network?.downloadSpeedFormatted||'—'} sub={`↑ ${network?.uploadSpeedFormatted||'—'}`} icon={<ArrowDown className="w-3 h-3"/>}/>
        <Stat label="MikroTik" value={mk?.ok?`${mkDevs.filter((d:any)=>Number(d.online)).length}/${mkDevs.length}`:'—'} sub={mk?.identity?.name||mk?.host||'RB951G'} icon={<Router className="w-3 h-3"/>} warn={mk && !mk.ok}/>
        <Stat label="Segurança" value={sec?.threatLevel||'—'} sub={`${sec?.totalFailedAttempts24h ?? 0} falhas/24h`} icon={<Shield className="w-3 h-3"/>} warn={sec?.isUnderAttack}/>
        <Stat label="Câmeras" value={`${cams.filter((c:any)=>c.online).length}/${cams.length}`} sub={cams.length? 'online/total':'sem câmeras'} icon={<Camera className="w-3 h-3"/>} warn={cams.some((c:any)=>!c.online)}/>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2">
        <div className="xl:col-span-7 space-y-2">
          <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] p-2">
            <div className="flex items-center justify-between mb-1.5"><div className="text-[11px] font-black font-title flex items-center gap-2"><Activity className="w-4 h-4 text-[#FF5A36]"/>Desempenho (histórico recente)</div><div className="text-[10px] font-mono text-[#4A4A68]">{history.length} pontos</div></div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {[{l:'CPU',d:cpuHist,c:'#FF5A36',u:'%',h:42},{l:'RAM',d:ramHist,c:'#00A6FB',u:'%',h:42},{l:'Temp',d:tempHist.length?tempHist:[tempMain||0],c:'#F79009',u:'°C',h:42},{l:'Rede ↓ KB/s',d:netDownHist,c:'#12B76A',u:'',h:42},{l:'Rede ↑ KB/s',d:netUpHist,c:'#6366F1',u:'',h:42},{l:'Ping ms',d:pingHist.length?pingHist:[0],c:'#EF4444',u:'',h:42}].map(ch=> (
                <div key={ch.l} className="border border-[#1A1A2E]/15 rounded-lg p-2 bg-[#FFFDF8]">
                  <div className="text-[10px] font-bold mb-1 flex justify-between"><span>{ch.l}</span><span className="font-mono" style={{color:ch.c}}>{ch.d.length? (ch.u==='°C'?Number(ch.d[ch.d.length-1]).toFixed(1)+ch.u:Math.round(Number(ch.d[ch.d.length-1]))+(ch.u||'')):'—'}</span></div>
                  <SparklineChart data={ch.d.length?ch.d:[0]} color={ch.c} height={34} min={0} max={ch.u==='%'?100:undefined} showLabels={false} />
                </div>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-2 lg:grid-cols-4 gap-1.5 text-[10px] font-mono">
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/10 rounded p-1.5"><span className="text-[#4A4A68]">Load </span><b>{load?`${Number(load['1_minuto']).toFixed(2)}/${Number(load['5_minutos']).toFixed(2)}/${Number(load['15_minutos']).toFixed(2)}`:'—'}</b></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/10 rounded p-1.5"><span className="text-[#4A4A68]">RAM </span><b>{fmtBytes(ramUsed)}/{fmtBytes(ramTotal)}</b></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/10 rounded p-1.5"><span className="text-[#4A4A68]">Disco </span><b>{fmtBytes(diskUsed)}/{fmtBytes(diskTotal)}</b></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/10 rounded p-1.5"><span className="text-[#4A4A68]">Ping </span><b>{ping?.average_ms!=null?`${Number(ping.average_ms).toFixed(0)}ms`:'—'}</b></div>
            </div>
          </div>

          <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] p-2">
            <div className="flex items-center justify-between flex-wrap gap-1 mb-1.5"><div className="text-[11px] font-black font-title flex items-center gap-2"><Camera className="w-4 h-4 text-[#FF5A36]"/>Câmeras ao vivo</div><button onClick={()=>onSelectTab?.('cameras')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">abrir aba</button></div>
            {cams.length ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {cams.slice(0,2).map((cam:any)=> (
                  <div key={cam.id} className="rounded-lg border-2 border-[#1A1A2E] overflow-hidden bg-black relative">
                    <img src={appendQ(`/api/cameras/${cam.id}/stream/sub/frame.jpeg?t=${Math.floor(now/5000)}`)} alt={cam.name} className="w-full h-36 object-cover opacity-95" loading="lazy" onError={(e)=>{const img=e.target as HTMLImageElement; img.style.opacity='0.2'; img.onerror=null; setTimeout(()=>{img.style.opacity='0.95'; img.src=appendQ(`/api/cameras/${cam.id}/stream/sub/frame.jpeg?t=${Date.now()}`);}, 3000);}} />
                    <div className="absolute top-1 left-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/70 text-white border border-white/20">{cam.name}</div>
                    <div className={`absolute top-1 right-1 text-[10px] font-bold px-1.5 py-0.5 rounded border ${cam.online?'bg-[#D1FADF] text-[#027A48] border-[#027A48]/30':'bg-[#FEE4E2] text-[#B42318] border-[#B42318]/30'}`}>{cam.online?'ONLINE':'OFFLINE'}</div>
                    <div className="absolute bottom-1 left-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/70 text-white">{cam.ip}</div>
                  </div>
                ))}
              </div>
            ) : <div className="text-xs text-[#4A4A68] font-mono p-4 border border-dashed border-[#1A1A2E]/30 rounded-lg">Nenhuma câmera configurada.</div>}
          </div>

          <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] p-2">
            <div className="flex items-center justify-between flex-wrap gap-1 mb-1.5"><div className="text-[11px] font-black font-title flex items-center gap-2"><Container className="w-4 h-4 text-[#FF5A36]"/>Docker</div><button onClick={()=>onSelectTab?.('services')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">abrir</button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-24 overflow-auto pr-1">
              {dock.length ? dock.slice(0,4).map((c:any,i:number)=>{ const st=String(c.status||c.State||''); const up=/up|running/i.test(st); return (
                <div key={c.id||i} className="text-[11px] font-mono flex items-center justify-between gap-2 border border-[#1A1A2E]/10 rounded px-2 py-1 bg-[#FFFDF8]">
                  <span className="truncate"><span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${up?'bg-[#12B76A]':'bg-[#F04438]'}`}></span>{c.name||c.Names||c.id}</span>
                  <span className="text-[#4A4A68] truncate max-w-[40%]">{st.slice(0,24)||'—'}</span>
                </div>
              ); }) : <div className="text-xs text-[#4A4A68] font-mono">{dockerErr ? `Docker indisponível: ${dockerErr.slice(0,90)}` : 'Sem containers.'}</div>}
            </div>
          </div>
        </div>

        <div className="xl:col-span-5 space-y-2">
          <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] p-2">
            <div className="flex items-center justify-between flex-wrap gap-1 mb-1.5"><div className="text-[11px] font-black font-title flex items-center gap-2"><Network className="w-4 h-4 text-[#FF5A36]"/>Rede & Ping</div><div className="flex gap-2"><button onClick={()=>onSelectTab?.('ping')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">ping</button><button onClick={()=>onSelectTab?.('network')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">rede</button></div></div>
            <div className="text-[10px] font-mono grid grid-cols-2 gap-1 mb-1.5">
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">IPv4 / IPv6</div><div className="font-bold truncate">{network?.primaryIp||'—'} {network?.primaryIpv6?`/ ${network.primaryIpv6}`:''}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Ping médio</div><div className="font-bold">{ping?.average_ms!=null?`${Number(ping.average_ms).toFixed(1)}ms`:'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">↓ / ↑ atual</div><div className="font-bold truncate">{network?.downloadSpeedFormatted||'—'} / {network?.uploadSpeedFormatted||'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Total RX/TX</div><div className="font-bold truncate">{network?.totalReceivedFormatted||'—'} / {network?.totalSentFormatted||'—'}</div></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div className="max-h-20 overflow-auto space-y-1">{(network?.interfaces||[]).slice(0,5).map((i:any)=> (<div key={i.nome||i.name} className="flex items-center justify-between text-[10px] font-mono border border-[#1A1A2E]/10 rounded px-2 py-1"><span className="font-bold">{i.nome||i.name}</span><span className={`${(i.status||'').toLowerCase()==='up'?'text-[#027A48]':'text-[#B42318]'}`}>{i.status||'—'}</span></div>))}</div>
              <div className="max-h-20 overflow-auto space-y-1">{(Array.isArray(ping?.targets)?ping.targets:[]).slice(0,5).map((t:any,i:number)=>{ const ms=t.pingMs??t.ms??t.avg??t.time; const ok=t.status==='ONLINE'||t.ok===true||Number(ms)>0; return (<div key={t.id||i} className="flex items-center justify-between text-[10px] font-mono border border-[#1A1A2E]/10 rounded px-2 py-1"><span className="truncate max-w-[60%]">{t.name||t.host||t.target}</span><span className={ok?'text-[#027A48]':'text-[#B42318]'}>{ms!=null?`${Number(ms).toFixed(0)}ms`:'falha'}</span></div>); })}{!ping?.targets?.length && <div className="text-[10px] text-[#4A4A68] font-mono">Sem dados ping.</div>}</div>
            </div>
          </div>

          <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] p-2">
            <div className="flex items-center justify-between flex-wrap gap-1 mb-1.5"><div className="text-[11px] font-black font-title flex items-center gap-2"><Router className="w-4 h-4 text-[#FF5A36]"/>MikroTik detalhado</div><button onClick={()=>onSelectTab?.('mikrotik')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">abrir</button></div>
            <div className="text-[10px] font-mono mb-1.5 grid grid-cols-2 lg:grid-cols-4 gap-1">
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Identidade</div><div className="font-bold truncate">{mk?.identity?.name||'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Modelo/Versão</div><div className="font-bold truncate">{mk?.resource?.['board-name']||'—'} {mk?.resource?.version||''}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">CPU / RAM</div><div className="font-bold truncate">{mk?.resource?.['cpu-load']?`${mk.resource['cpu-load']}%`: '—'} / {mk?.resource?.['free-memory']&&mk?.resource?.['total-memory']?`${Math.round((1-Number(mk.resource['free-memory'])/Number(mk.resource['total-memory']))*100)}%`:'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Uptime / Temp</div><div className="font-bold truncate">{mk?.resource?.uptime||'—'} {mkTemp!=null?`/ ${mkTemp}°C`:''}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Leases DHCP</div><div className="font-bold">{Array.isArray(mk?.leases)?mk.leases.length:'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">WiFi regs</div><div className="font-bold">{Array.isArray(mk?.wifi)?mk.wifi.length:'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">ARP / Rotas</div><div className="font-bold">{Array.isArray(mk?.arp)?mk.arp.length:'—'} / {Array.isArray(mk?.routes)?mk.routes.length:'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">NAT / FW</div><div className="font-bold">{Array.isArray(mk?.nat)?mk.nat.length:'—'} / {Array.isArray(mk?.firewall)?mk.firewall.length:'—'}</div></div>
            </div>
            <div className="max-h-20 overflow-auto space-y-1">
              {mkDevs.slice(0,6).map((d:any)=> (
                <div key={d.mac||d.ip} className="flex items-center justify-between text-[10px] font-mono border border-[#1A1A2E]/10 rounded px-2 py-1">
                  <span className="truncate max-w-[42%]"><span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${Number(d.online)?'bg-[#12B76A]':'bg-[#98A2B3]'}`}></span>{d.nickname||d.hostname||d.mac}</span>
                  <span className="text-[#4A4A68] truncate max-w-[25%]">{d.ip||d.last_ip||'—'}</span>
                  <span className="text-[#4A4A68] truncate max-w-[28%]">{d.rx_bps!=null?`↓${(Number(d.rx_bps)/1024).toFixed(0)}K ↑${(Number(d.tx_bps||0)/1024).toFixed(0)}K`:(d.interface||d.connection||'')}</span>
                </div>
              ))}
              {!mkDevs.length && <div className="text-xs text-[#4A4A68] font-mono">Sem dados MikroTik.</div>}
            </div>
          </div>

          <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] p-2">
            <div className="flex items-center justify-between flex-wrap gap-1 mb-1.5"><div className="text-[11px] font-black font-title flex items-center gap-2"><Shield className="w-4 h-4 text-[#FF5A36]"/>Segurança / AdGuard / Backup</div><div className="flex gap-2"><button onClick={()=>onSelectTab?.('security')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">seg</button><button onClick={()=>onSelectTab?.('adguard')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">adguard</button></div></div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-1 text-[10px] font-mono">
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Ameaça</div><div className={`font-bold ${sec?.isUnderAttack?'text-[#B42318]':''}`}>{sec?.threatLevel||'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Falhas 24h/1h</div><div className="font-bold">{sec?.totalFailedAttempts24h ?? 0}/{sec?.failedAttemptsLastHour ?? 0}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">AG Queries</div><div className="font-bold">{ag?.num_dns_queries ?? ag?.dns_queries ?? '—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">AG Bloq %</div><div className="font-bold">{ag?.num_dns_queries?`${((Number(ag.num_blocked_filtering||0)/Number(ag.num_dns_queries))*100).toFixed(1)}%`:'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">AG Bloqueadas</div><div className="font-bold">{ag?.num_blocked_filtering ?? ag?.blocked_filtering ?? '—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">AG Latência</div><div className="font-bold">{ag?.avg_processing_time!=null?`${(Number(ag.avg_processing_time)*1000).toFixed(1)}ms`:'—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Logins/Sessões</div><div className="font-bold">{sec?.recentLogins?.length ?? '—'} / {sec?.activeSessions ?? '—'}</div></div>
              <div className="bg-[#FFF7E8] border border-[#1A1A2E]/20 rounded p-1.5"><div className="text-[#4A4A68] text-[10px]">Atualização</div><div className="font-bold">{updatedAgo!=null?`${updatedAgo}s`:'—'}</div></div>
            </div>

          </div>

          <div className="rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] p-2">
            <div className="flex items-center justify-between flex-wrap gap-1 mb-1.5"><div className="text-[11px] font-black font-title flex items-center gap-2"><Activity className="w-4 h-4 text-[#FF5A36]"/>Serviços/Proc</div><button onClick={()=>onSelectTab?.('services')} className="text-[10px] font-bold underline py-1 px-1.5 cursor-pointer">abrir</button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div className="space-y-1 max-h-24 overflow-auto">
                {svcs.slice(0,4).map((s:any,i:number)=>{ const st=String(s.status||s.active||'').toLowerCase(); const ok=st.includes('online')||st.includes('active')||st==='running'||s.active===true; return (<div key={s.name||i} className="text-[10px] font-mono flex justify-between gap-2 border border-[#1A1A2E]/10 rounded px-1.5 py-0.5"><span className="truncate">{s.name||s.service}</span><span className={ok?'text-[#027A48]':'text-[#B42318]'}>{ok?'up':'down'}</span></div>); })}
                {!svcs.length && <div className="text-[10px] text-[#4A4A68] font-mono">Sem serviços.</div>}
              </div>
              <div className="space-y-1 max-h-24 overflow-auto">
                {procs.slice(0,4).map((p:any,i:number)=> (<div key={p.pid||i} className="text-[10px] font-mono flex justify-between gap-2 border border-[#1A1A2E]/10 rounded px-1.5 py-0.5"><span className="truncate">{p.name||p.command}</span><span className="text-[#4A4A68]">{Number(p.cpu||p.cpu_percent||0).toFixed(0)}%</span></div>))}
                {!procs.length && <div className="text-[10px] text-[#4A4A68] font-mono">Sem processos.</div>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
