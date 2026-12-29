import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Router, Wifi, Shield, Network, Cable, Users, AlertTriangle, Activity, History, Server, Globe, ShieldCheck, ArrowRight, Lock, Download, ChevronDown, ChevronRight } from 'lucide-react';
import { getAuthHeaders, withAuthQuery } from '../../services/authService';
import type { MikrotikStatus } from '../../types';

const fmtBytes = (n: any) => { const v=Number(n||0); if(v>1e9) return (v/1e9).toFixed(2)+' GB'; if(v>1e6) return (v/1e6).toFixed(1)+' MB'; if(v>1e3) return (v/1e3).toFixed(1)+' KB'; return v+' B'; };
const fmtRate = (bps: any) => { const v=Number(bps||0); if(v>=1e9) return (v/1e9).toFixed(2)+' Gbps'; if(v>=1e6) return (v/1e6).toFixed(2)+' Mbps'; if(v>=1e3) return (v/1e3).toFixed(1)+' Kbps'; return Math.round(v)+' bps'; };
function LineChart({ series, labels, yMax, unit = '', height = 160 }: { series: { name: string; color: string; values: number[] }[]; labels?: string[]; yMax?: number; unit?: string; height?: number }) {
  const n = Math.max(0, ...series.map(s => s.values.length));
  if (n < 2) return <div style={{ height }} className="flex items-center justify-center text-xs font-mono text-[#9CA3AF]">Sem dados suficientes para o gráfico.</div>;
  const W = 640, padL = 46, padR = 12, padT = 10, padB = 20;
  const max = Math.max(yMax ?? 0, ...series.flatMap(s => s.values), 0.0001);
  const x = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);
  const y = (v: number) => padT + (1 - Math.max(0, Math.min(v, max)) / max) * (height - padT - padB);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => max * f);
  const fmtVal = (v: number) => unit === 'Mbps' ? fmtRate(v * 1e6) : `${Math.round(v)}${unit}`;
  const labelAt = (i: number) => { const l = labels?.[i] || ''; if (!l) return ''; const d = new Date(l); return isNaN(d.getTime()) ? l : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  return <div>
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold mb-1.5 text-[#E5E7EB]">
      {series.map(s => <span key={s.name} className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: s.color }} />{s.name}: <span className="font-mono text-white">{fmtVal(s.values[n - 1] || 0)}</span></span>)}
    </div>
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full">
      {ticks.map((t, i) => { const yy = y(t); return <g key={i}><line x1={padL} x2={W - padR} y1={yy} y2={yy} stroke="#FFFFFF" strokeOpacity="0.1" /><text x={padL - 5} y={yy + 3} textAnchor="end" fontSize="9" fill="#9CA3AF">{unit === 'Mbps' ? fmtRate(t * 1e6).replace(' Gbps','G').replace(' Mbps','M').replace(' Kbps','K').replace(' bps','') : `${Math.round(t)}${unit}`}</text></g>; })}
      <text x={padL} y={height - 5} fontSize="9" fill="#9CA3AF">{labelAt(0)}</text>
      <text x={W - padR} y={height - 5} textAnchor="end" fontSize="9" fill="#9CA3AF">{labelAt(n - 1)}</text>
      {series.map(s => { const pts = s.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '); return <polyline key={s.name} points={pts} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />; })}
      {series.map(s => { const i = Math.min(n - 1, s.values.length - 1); if (i < 0) return null; return <circle key={s.name} cx={x(i)} cy={y(s.values[i])} r="2.6" fill={s.color} />; })}
    </svg>
  </div>;
}
function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.08)]"><div className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">{label}</div><div className="text-lg font-black font-title text-[#F3F4F6] mt-1 break-all">{value}</div>{sub && <div className="text-[11px] font-mono text-[#A1A7B3] mt-1">{sub}</div>}</div>;
}
function Table({ cols, rows }: { cols: string[]; rows: React.ReactNode[][] }) {
  return <div className="overflow-auto border border-white/[0.12] rounded-xl bg-white/[0.03]"><table className="w-full min-w-[560px] text-xs font-mono text-[#F3F4F6]"><thead className="bg-white/[0.06] text-[#E5E7EB]"><tr>{cols.map(c=><th key={c} className="text-left p-2.5 border-b border-white/[0.1] whitespace-nowrap font-bold">{c}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.08]">{rows.length?rows.map((r,i)=><tr key={i} className="hover:bg-white/[0.04] transition-colors">{r.map((c,j)=><td key={j} className="p-2.5 align-top">{c}</td>)}</tr>):<tr><td className="p-3.5 text-[#9CA3AF]" colSpan={cols.length}>Sem dados</td></tr>}</tbody></table></div>;
}

type TopoKind = 'router' | 'wan' | 'lan' | 'port' | 'device' | 'gateway';
type DeviceIcon = 'auto' | 'camera' | 'computer' | 'router' | 'mobile' | 'tv' | 'printer' | 'server' | 'gateway' | 'unknown';
interface TopoNode { label: string; sub?: string; kind: TopoKind; online?: boolean; children?: TopoNode[]; icon?: DeviceIcon; mac?: string; ip?: string; }

const DEVICE_ICONS: { id: DeviceIcon; label: string }[] = [
  { id: 'auto', label: 'Auto' }, { id: 'camera', label: 'Câmera' }, { id: 'computer', label: 'Computador' }, { id: 'router', label: 'Roteador' },
  { id: 'mobile', label: 'Celular' }, { id: 'tv', label: 'TV' }, { id: 'printer', label: 'Impressora' }, { id: 'server', label: 'Servidor' },
  { id: 'gateway', label: 'Gateway' }, { id: 'unknown', label: 'Desconhecido' },
];
function iconForDevice(d: any): DeviceIcon {
  const manual = String(d.icon || '').toLowerCase() as DeviceIcon;
  if (manual && DEVICE_ICONS.some(x=>x.id===manual) && manual !== 'auto') return manual;
  const t = String(d.device_type || '').toLowerCase();
  if (t === 'camera') return 'camera'; if (t === 'computer' || t === 'host') return 'computer'; if (t === 'router') return 'router';
  if (t === 'mobile') return 'mobile'; if (t === 'tv') return 'tv'; if (t === 'printer') return 'printer'; if (t === 'gateway') return 'gateway';
  if (t === 'server') return 'server';
  const ip = String(d.ip || d.last_ip || '');
  if (ip === '192.168.100.1') return 'gateway';
  return 'unknown';
}
function DeviceGlyph({ icon, className='w-3 h-3' }: { icon?: DeviceIcon; className?: string }) {
  if (icon === 'camera') return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>;
  if (icon === 'computer') return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>;
  if (icon === 'router') return <Router className={className} />;
  if (icon === 'mobile') return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>;
  if (icon === 'tv') return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="20" height="13" rx="2"/><path d="M17 2l-5 5-5-5"/></svg>;
  if (icon === 'printer') return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 9V2h12v7"/><rect x="6" y="14" width="12" height="8"/><rect x="2" y="9" width="20" height="7" rx="2"/></svg>;
  if (icon === 'server') return <Server className={className} />;
  if (icon === 'gateway') return <ArrowRight className={className} />;
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 115.12 2.12c-.72.72-1.62 1.08-2.12 1.88V15"/><path d="M12 18h.01"/></svg>;
}

function buildTopology(data: MikrotikStatus | null): TopoNode | null {
  if (!data?.ok) return null;
  const addresses = (data.addresses || []) as any[];
  const routes = (data.routes || []) as any[];
  const arp = (data.arp || []) as any[];
  const devices = (data.devices || []) as any[];
  const bridgePorts = (data.bridgePorts || []) as any[];
  const bridgeHosts = (data.bridgeHosts || []) as any[];
  const interfaces = (data.interfaces || []) as any[];
  const ethernet = (data.ethernet || []) as any[];
  const neighbors = (data.neighbors || []) as any[];
  const wanAddr = addresses.find(a => a.interface === 'ether1')?.address || 'WAN';
  const lanAddr = addresses.find(a => String(a.interface || '').startsWith('bridge'))?.address || 'LAN';
  const gw = routes.find(r => r['dst-address'] === '0.0.0.0/0')?.gateway || '192.168.100.1';
  const onIface = new Map<string, string>();
  for (const h of bridgeHosts) if (h['mac-address']) onIface.set(String(h['mac-address']).toUpperCase(), h['on-interface'] || h.interface || '');
  const ifaceOf = (d: any) => {
    const m = String(d.mac || '').toUpperCase();
    const viaBridge = onIface.get(m);
    if (viaBridge) return viaBridge;
    const a = arp.find(x => String(x['mac-address'] || '').toUpperCase() === m);
    return a?.interface || d.interface || '';
  };
  const devNode = (d: any): TopoNode => ({
    label: d.nickname || d.hostname || d.mac,
    sub: `${d.ip || d.last_ip || 'sem IP'} · ${d.mac}${d.signal_dbm ? ` · ${d.signal_dbm} dBm` : ''}`,
    kind: 'device', online: Boolean(Number(d.online)), icon: iconForDevice(d), mac: d.mac, ip: d.ip || d.last_ip,
  });
  const lanPrefix = String(lanAddr).split('/')[0].split('.').slice(0, 3).join('.') + '.';
  const wanPrefix = String(wanAddr).split('/')[0].split('.').slice(0, 3).join('.') + '.';
  const ipOf = (d: any) => String(d.ip || d.last_ip || '');
  const isVpnIp = (ip:string)=> ip.startsWith('100.') || ip.startsWith('fd7a:115c:a1e0:');
  const wanDevices = devices.filter(d => {
    const ip = ipOf(d);
    if (isVpnIp(ip)) return false;
    if (ip && ip === String(gw)) return false;
    if (ip.startsWith(lanPrefix)) return false;
    if (ip.startsWith(wanPrefix)) return true;
    return ifaceOf(d) === 'ether1' || String(d.connection||'').toLowerCase()==='wan';
  });
  const vpnDevices = devices.filter(d => isVpnIp(ipOf(d)));
  const lanDevices = devices.filter(d => !wanDevices.includes(d) && !vpnDevices.includes(d) && ipOf(d) !== String(gw));
  const ifaceMap = new Map<string, any>(interfaces.map((i: any) => [String(i.name), i]));
  const ethMap = new Map<string, any>(ethernet.map((e: any) => [String(e.name), e]));
  const portInfo = (name: string) => {
    const ifc = ifaceMap.get(name);
    const eth = ethMap.get(name);
    return { running: ifc ? ifc.running === 'true' : undefined, speed: String(eth?.speed || '') };
  };
  const portOf = (d: any) => { const p = ifaceOf(d); return p === 'ether1' ? '' : p; };
  const portNames = Array.from(new Set([
    ...bridgePorts.filter(p => p.disabled !== 'true').map(p => p.interface).filter(Boolean),
    'wlan1',
  ]));
  const lanChildren: TopoNode[] = portNames.map(port => {
    const onPort = lanDevices.filter(d => portOf(d) === port);
    const info = portInfo(port);
    const state = info.running === false ? 'link down' : 'link up';
    return { label: port, sub: `${state}${info.speed ? ` · ${info.speed}` : ''} · ${onPort.length} dispositivo(s)`, kind: 'port', online: info.running, children: onPort.map(devNode) };
  });
  const mapped = new Set(portNames.flatMap(p => lanDevices.filter(d => portOf(d) === p).map(d => d.mac)));
  const otherLan = lanDevices.filter(d => !mapped.has(d.mac));
  if (otherLan.length) lanChildren.push({ label: 'DHCP / ARP (sem porta física)', sub: `${otherLan.length} dispositivo(s)`, kind: 'port', children: otherLan.map(devNode) });
  const gwDevice = devices.find(d => String(d.ip || d.last_ip || '') === String(gw));
  const wanNeighbors = wanDevices.filter(d => String(d.ip || d.last_ip || '') !== String(gw));
  const neighborNodes: TopoNode[] = neighbors.map((n:any) => ({
    label: n.identity || n['mac-address'] || n.address || 'neighbor',
    sub: `${n.interface||''}${n.address?` · ${n.address}`:''}${n.platform?` · ${n.platform}`:''}${n.version?` · ${n.version}`:''}`.replace(/^ · /,''),
    kind: 'device', online: true, icon: String(n.platform||'').toLowerCase().includes('mikrotik') ? 'router' : 'gateway', mac: n['mac-address'], ip: n.address,
  }));
  return {
    label: `Upstream ${gw}`,
    sub: 'gateway/modem da operadora · antes do MikroTik',
    kind: 'gateway',
    online: true,
    icon: 'gateway',
    children: [
      {
        label: data.identity?.name || 'MikroTik',
        sub: `${data.resource?.['board-name'] || ''} · ${data.resource?.version || ''} · WAN ${wanAddr}`,
        kind: 'router',
        children: [
          { label: 'LAN · bridge-LAN', sub: lanAddr, kind: 'lan', children: lanChildren },
          { label: 'Vizinhos (LLDP/MNDP/CDP)', sub: `${neighbors.length} detectado(s) via discovery`, kind: 'wan', children: neighborNodes.length ? neighborNodes : [{ label:'Nenhum vizinho detectado', sub:'Discovery ativo; vizinhos aparecem quando expostos', kind:'gateway', online:false, icon:'unknown' }] },
          { label: 'VPN / Tailscale', sub: 'externo à LAN (acesso remoto)', kind: 'wan', children: vpnDevices.length ? vpnDevices.map(devNode) : [{ label:'Nenhum dispositivo VPN inventariado', sub:'Rotas/peers podem existir fora do inventário MikroTik', kind:'gateway', online:false, icon:'unknown' }] },
        ],
      },
      ...wanNeighbors.map(devNode),
      ...(gwDevice ? [] : []),
    ],
  };
}

function NodeIcon({ node }: { node: TopoNode }) {
  if (node.kind === 'device' || node.icon) return <DeviceGlyph icon={node.icon || (node.kind==='gateway'?'gateway':'unknown')} />;
  const Icon = node.kind === 'router' ? Router : node.kind === 'wan' ? Globe : node.kind === 'lan' ? Network : node.kind === 'port' ? Cable : node.kind === 'gateway' ? ArrowRight : Server;
  return <Icon className="w-3 h-3" />;
}
function Tree({ node, depth = 0 }: { node: TopoNode; depth?: number }) {
  const [collapsed, setCollapsed] = useState(depth > 1);
  const hasChildren = Boolean(node.children?.length);
  return (
    <div className={depth ? 'ml-3 border-l border-white/[0.16] pl-3' : ''}>
      <div className="flex items-center gap-1.5 py-0.5 flex-wrap">
        {hasChildren ? <button onClick={()=>setCollapsed(v=>!v)} className="inline-flex w-5 h-5 items-center justify-center rounded border border-white/[0.16] bg-white/[0.06] hover:bg-white/[0.14] text-[#E5E7EB] cursor-pointer">{collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}</button> : <span className="w-5" />}
        <span className={`inline-flex w-5 h-5 items-center justify-center rounded border border-white/[0.18] ${node.kind === 'router' ? 'bg-white/[0.22] text-white' : node.kind === 'wan' ? 'bg-[#38BDF8]/15 text-[#7DD3FC]' : node.kind === 'lan' ? 'bg-[#22C55E]/15 text-[#6EE7B7]' : 'bg-white/[0.08] text-[#E5E7EB]'}`}><NodeIcon node={node} /></span>
        <span className="font-bold text-xs text-[#F3F4F6]">{node.label}</span>
        {node.sub && <span className="text-[10px] font-mono text-[#9CA3AF]">{node.sub}</span>}
        {node.online !== undefined && <span className={`text-[10px] font-bold ${node.online ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>{node.online ? 'online' : 'offline'}</span>}
        {hasChildren && <span className="text-[10px] font-mono text-[#9CA3AF]">({node.children!.length})</span>}
      </div>
      {!collapsed && node.children?.map((c, i) => <Tree key={`${c.label}-${i}`} node={c} depth={depth + 1} />)}
    </div>
  );
}

function flattenTopo(node: TopoNode, parentId?: string, out: any[] = [], depth=0) {
  const id = `${parentId||'root'}>${node.label}:${node.sub||''}:${depth}:${out.length}`;
  out.push({ id, node, parentId, depth });
  node.children?.forEach(c=>flattenTopo(c,id,out,depth+1));
  return out;
}
function TopologyMap({ root, pos, onMove }: { root: TopoNode; pos: Record<string,{x:number;y:number}>; onMove:(id:string,x:number,y:number)=>void }) {
  const flat = useMemo(()=>flattenTopo(root),[root]);
  const byId = useMemo(()=>new Map(flat.map(f=>[f.id,f])),[flat]);
  const defaultPosMap = useMemo(() => {
    const counts = new Map<number, number>();
    const m = new Map<string, { x: number; y: number }>();
    for (const f of flat) {
      const row = counts.get(f.depth) || 0;
      counts.set(f.depth, row + 1);
      m.set(f.id, { x: 20 + f.depth * 240, y: 20 + row * 92 });
    }
    return m;
  }, [flat]);
  const getPos = (f: any) => pos[f.id] || defaultPosMap.get(f.id) || { x: 20, y: 20 };
  const { canvasW, canvasH } = useMemo(() => {
    let maxX = 700;
    let maxY = 400;
    for (const f of flat) {
      const p = pos[f.id] || defaultPosMap.get(f.id) || { x: 20, y: 20 };
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { canvasW: Math.max(960, maxX + 260), canvasH: Math.max(520, maxY + 120) };
  }, [flat, pos, defaultPosMap]);

  const mapViewportRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<{id:string;ox:number;oy:number;sx:number;sy:number}|null>(null);
  const [pan, setPan] = useState({x:0,y:0});
  const [zoom, setZoom] = useState(1);
  const [panning, setPanning] = useState<{sx:number;sy:number;ox:number;oy:number}|null>(null);

  useEffect(() => {
    const el = mapViewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const d = e.deltaY > 0 ? -0.08 : 0.08;
      setZoom(z => Math.min(2, Math.max(0.4, +(z + d).toFixed(2))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div className="relative border border-white/[0.14] rounded-xl bg-[#111317]/90 overflow-hidden">
      <div className="absolute top-2 right-2 z-20 flex gap-1">
        <button type="button" className="min-h-[36px] px-2.5 py-1 border border-white/[0.16] bg-[#181B20]/90 hover:bg-white/[0.14] text-[#F3F4F6] text-xs font-bold rounded-lg cursor-pointer transition-colors" onClick={()=>setZoom(z=>Math.min(2, +(z+0.1).toFixed(2)))}>+</button>
        <button type="button" className="min-h-[36px] px-2.5 py-1 border border-white/[0.16] bg-[#181B20]/90 hover:bg-white/[0.14] text-[#F3F4F6] text-xs font-bold rounded-lg cursor-pointer transition-colors" onClick={()=>setZoom(z=>Math.max(0.4, +(z-0.1).toFixed(2)))}>-</button>
        <button type="button" className="min-h-[36px] px-2.5 py-1 border border-white/[0.16] bg-[#181B20]/90 hover:bg-white/[0.14] text-[#F3F4F6] text-xs font-bold rounded-lg cursor-pointer transition-colors" onClick={()=>{setZoom(1);setPan({x:0,y:0});}}>Reset</button>
      </div>
      <div
        ref={mapViewportRef}
        className="relative h-[320px] sm:h-[460px] overflow-auto touch-none cursor-grab active:cursor-grabbing"
        onPointerMove={(e)=>{
          if(drag){ onMove(drag.id, Math.max(0, drag.ox + (e.clientX-drag.sx)/zoom), Math.max(0, drag.oy + (e.clientY-drag.sy)/zoom)); }
          else if(panning){ setPan({x:panning.ox+(e.clientX-panning.sx), y:panning.oy+(e.clientY-panning.sy)}); }
        }}
        onPointerUp={()=>{setDrag(null); setPanning(null);}}
        onPointerCancel={()=>{setDrag(null); setPanning(null);}}
        onPointerLeave={()=>{setDrag(null); setPanning(null);}}
        onPointerDown={(e)=>{
          if((e.target as HTMLElement).closest('[data-node]')) return;
          setPanning({sx:e.clientX,sy:e.clientY,ox:pan.x,oy:pan.y});
        }}
      >
        <div style={{transform:`translate(${pan.x}px,${pan.y}px) scale(${zoom})`, transformOrigin:'0 0', width:canvasW, height:canvasH, position:'relative'}}>
          <svg className="absolute top-0 left-0 pointer-events-none" width={canvasW} height={canvasH}>
            {flat.filter(f=>f.parentId).map(f=>{
              const parent = byId.get(f.parentId!);
              if (!parent) return null;
              const a = getPos(parent); const b = getPos(f);
              return <line key={f.id} x1={a.x+210} y1={a.y+28} x2={b.x} y2={b.y+28} stroke="rgba(255,255,255,0.28)" strokeWidth="2" />;
            })}
          </svg>
          {flat.map(f=>{ const p=getPos(f);
            return <div key={f.id} data-node onPointerDown={(e)=>{ e.preventDefault(); e.stopPropagation(); setDrag({id:f.id,ox:p.x,oy:p.y,sx:e.clientX,sy:e.clientY}); }}
              className="absolute cursor-grab active:cursor-grabbing select-none bg-[#181B20]/90 border border-white/[0.16] rounded-xl shadow-[0_8px_20px_rgba(0,0,0,0.45)] px-2.5 py-1.5 text-[#F3F4F6]" style={{left:p.x,top:p.y,width:210}}>
              <div className="flex items-center gap-1.5 text-xs font-bold"><NodeIcon node={f.node} /><span className="truncate">{f.node.label}</span></div>
              {f.node.sub && <div className="text-[10px] font-mono text-[#9CA3AF] truncate">{f.node.sub}</div>}
              {f.node.online!==undefined && <div className={`text-[10px] font-bold ${f.node.online?'text-[#6EE7B7]':'text-[#FCA5A5]'}`}>{f.node.online?'online':'offline'}</div>}
            </div>; })}
        </div>
      </div>
    </div>
  );
}

export const MikroTikTab: React.FC = () => {
  const [data, setData] = useState<MikrotikStatus|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string|null>(null);
  const [busyMac, setBusyMac] = useState<string|null>(null);
  const [pingTarget, setPingTarget] = useState('1.1.1.1');
  const [pingResult, setPingResult] = useState<any>(null);
  const [traceResult, setTraceResult] = useState<any>(null);
  const [dnsName, setDnsName] = useState('google.com');
  const [dnsResult, setDnsResult] = useState<any>(null);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [bandwidth, setBandwidth] = useState<any>(null);
  const [dnsSettings, setDnsSettings] = useState<any>(null);
  const [dnsServersInput, setDnsServersInput] = useState('192.168.100.23');
  const [dhcpDnsInput, setDhcpDnsInput] = useState('192.168.88.1');
  const [busyDns, setBusyDns] = useState(false);
  const [busyExport, setBusyExport] = useState<string|null>(null);
  const [dnsMsg, setDnsMsg] = useState<string|null>(null);
  const [topoView, setTopoView] = useState<'tree'|'map'>(() => (localStorage.getItem('mikrotik_topo_view') as any) || 'tree');
  const [topoPos, setTopoPos] = useState<Record<string,{x:number;y:number}>>(()=>{ try { return JSON.parse(localStorage.getItem('mikrotik_topo_pos')||'{}'); } catch { return {}; } });
  const [iconBusy, setIconBusy] = useState<string|null>(null);
  const [mkView, setMkView] = useState<'dashboard'|'webui'>(() => (localStorage.getItem('mikrotik_view') as any) || 'dashboard');
  const mkViewRef = useRef(mkView);
  useEffect(()=>{ mkViewRef.current = mkView; },[mkView]);
  const [pendingConfirm, setPendingConfirm] = useState<{ title: string; detail: string; action: () => Promise<void> } | null>(null);
  const setDeviceIcon = async (mac:string, icon:string) => {
    setIconBusy(mac+icon);
    try {
      const res = await fetch(`/api/mikrotik/devices/${encodeURIComponent(mac)}/icon`, { method:'POST', headers:{...getAuthHeaders(),'Content-Type':'application/json'}, body: JSON.stringify({ icon }) });
      const j = await res.json(); if(!res.ok||j?.ok===false) throw new Error(j?.error||`HTTP ${res.status}`);
      await refresh();
    } catch(e:any){ setError(e?.message||String(e)); } finally { setIconBusy(null); }
  };
  const loadDnsSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/mikrotik/dns-settings', { headers: getAuthHeaders() });
      const j = await res.json();
      if (res.ok && j?.ok !== false) {
        setDnsSettings(j);
        const current = String(j?.dns?.servers || '').trim();
        if (current) setDnsServersInput(current);
      }
    } catch {}
  }, []);
  const applyDns = (servers: string[]) => {
    setPendingConfirm({
      title: `Aplicar DNS no roteador: ${servers.join(', ')}`,
      detail: `DHCP LAN: ${dhcpDnsInput || 'sem alteração'}`,
      action: async () => {
        setBusyDns(true); setDnsMsg(null);
        try {
          const res = await fetch('/api/mikrotik/dns-settings', {
            method: 'POST',
            headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ servers, dhcpDns: dhcpDnsInput, applyDhcp: Boolean(dhcpDnsInput) }),
          });
          const j = await res.json();
          if (!res.ok || j?.ok === false) throw new Error(j?.error || `HTTP ${res.status}`);
          setDnsSettings(j);
          setDnsMsg(`Aplicado: ${servers.join(', ')}${dhcpDnsInput ? ` · DHCP ${dhcpDnsInput}` : ''}`);
          await refresh();
          await loadDnsSettings();
        } catch (e: any) { setDnsMsg(`Erro: ${e?.message || 'falha ao aplicar DNS'}`); }
        finally { setBusyDns(false); }
      }
    });
  };
  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [res, sres] = await Promise.all([
        fetch('/api/mikrotik/status', { headers: getAuthHeaders() }),
        fetch('/api/mikrotik/snapshots?limit=180', { headers: getAuthHeaders() })
      ]);
      const j = await res.json(); if (!res.ok || j?.ok===false) throw new Error(j?.error||`HTTP ${res.status}`); setData(j);
      const sj = await sres.json().catch(()=>({snapshots:[]})); if (Array.isArray(sj?.snapshots)) setSnapshots(sj.snapshots);
    }
    catch (e:any) { setError(e?.message||'Falha ao consultar MikroTik'); }
    finally { setLoading(false); }
  }, []);
  const act = (mac:string, action:'block'|'unblock') => {
    setPendingConfirm({
      title: `${action==='block'?'Bloquear':'Desbloquear'} dispositivo ${mac}?`,
      detail: 'A regra será aplicada na address-list/firewall NC_BLOCKED do MikroTik.',
      action: async () => {
        setBusyMac(mac+action);
        try { const res = await fetch(`/api/mikrotik/devices/${encodeURIComponent(mac)}/${action}`, { method:'POST', headers: getAuthHeaders() }); const j=await res.json(); if(!res.ok||j?.ok===false) throw new Error(j?.error||`HTTP ${res.status}`); await refresh(); }
        catch(e:any){ setError(e?.message||'Falha'); } finally { setBusyMac(null); }
      }
    });
  };
  const runPing = async () => {
    setBusyMac('ping');
    try { const res = await fetch('/api/mikrotik/ping', { method:'POST', headers:{...getAuthHeaders(),'Content-Type':'application/json'}, body: JSON.stringify({ target: pingTarget, count:4 }) }); const j=await res.json(); if(!res.ok||j?.ok===false) throw new Error(j?.error||`HTTP ${res.status}`); setPingResult(j); }
    catch(e:any){ setPingResult({ ok:false, error:e?.message||'Falha' }); } finally { setBusyMac(null); }
  };
  const runTrace = async () => {
    setBusyMac('trace');
    try { const res = await fetch('/api/mikrotik/traceroute', { method:'POST', headers:{...getAuthHeaders(),'Content-Type':'application/json'}, body: JSON.stringify({ target: pingTarget }) }); const j=await res.json(); if(!res.ok||j?.ok===false) throw new Error(j?.error||`HTTP ${res.status}`); setTraceResult(j); }
    catch(e:any){ setTraceResult({ ok:false, error:e?.message||'Falha' }); } finally { setBusyMac(null); }
  };
  const runDns = async () => {
    setBusyMac('dns');
    try { const res = await fetch('/api/mikrotik/dns', { method:'POST', headers:{...getAuthHeaders(),'Content-Type':'application/json'}, body: JSON.stringify({ name: dnsName }) }); const j=await res.json(); if(!res.ok||j?.ok===false) throw new Error(j?.error||`HTTP ${res.status}`); setDnsResult(j); }
    catch(e:any){ setDnsResult({ ok:false, error:e?.message||'Falha' }); } finally { setBusyMac(null); }
  };
  const makeStatic = (mac:string, ip?:string) => {
    setPendingConfirm({
      title: `Fixar lease DHCP estático para ${mac}?`,
      detail: ip ? `Endereço atribuído: ${ip}` : 'O IP atual será fixado no servidor DHCP do MikroTik.',
      action: async () => {
        setBusyMac(mac+'static');
        try { const res = await fetch(`/api/mikrotik/devices/${encodeURIComponent(mac)}/make-static`, { method:'POST', headers:{...getAuthHeaders(),'Content-Type':'application/json'}, body: JSON.stringify({ address: ip||'', comment: 'server-panel static' }) }); const j=await res.json(); if(!res.ok||j?.ok===false) throw new Error(j?.error||`HTTP ${res.status}`); await refresh(); }
        catch(e:any){ setError(e?.message||'Falha'); } finally { setBusyMac(null); }
      }
    });
  };
  const exportData = async (format:'json'|'csv', scope='devices') => {
    setBusyExport(format+scope);
    try {
      const res = await fetch(`/api/mikrotik/export?format=${format}&scope=${scope}`, { headers: getAuthHeaders() });
      if (!res.ok) { const j = await res.json().catch(()=>({})); throw new Error(j?.error || `HTTP ${res.status}`); }
      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const m = /filename="?([^";]+)"?/.exec(disp);
      const name = m?.[1] || `mikrotik-report.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch(e:any){ setError(e?.message||'Falha ao exportar'); } finally { setBusyExport(null); }
  };
  const loadBandwidth = useCallback(async () => {
    try { const res = await fetch('/api/mikrotik/bandwidth', { headers: getAuthHeaders() }); const j = await res.json().catch(()=>null); if (res.ok && j?.ok !== false) setBandwidth(j); }
    catch {}
  }, []);
  useEffect(()=>{
    let id:any=null;
    const start=()=>{ if(!id) id=setInterval(()=>{ if(!document.hidden && mkViewRef.current==='dashboard') refresh(); },3000); };
    const stop=()=>{ if(id){ clearInterval(id); id=null; } };
    const onVis=()=>{ if(document.hidden || mkViewRef.current!=='dashboard') stop(); else { refresh(); start(); } };
    if (mkViewRef.current==='dashboard') refresh();
    start(); document.addEventListener('visibilitychange', onVis);
    return ()=>{ stop(); document.removeEventListener('visibilitychange', onVis); };
  },[refresh]);
  useEffect(()=>{ loadDnsSettings(); },[loadDnsSettings]);
  useEffect(()=>{
    let id:any=null;
    const start=()=>{ if(!id) id=setInterval(()=>{ if(!document.hidden && mkViewRef.current==='dashboard') loadBandwidth(); },5000); };
    const stop=()=>{ if(id){ clearInterval(id); id=null; } };
    const onVis=()=>{ if(document.hidden || mkViewRef.current!=='dashboard') stop(); else { loadBandwidth(); start(); } };
    if (mkViewRef.current==='dashboard') loadBandwidth();
    start(); document.addEventListener('visibilitychange', onVis);
    return ()=>{ stop(); document.removeEventListener('visibilitychange', onVis); };
  },[loadBandwidth]);
  useEffect(()=>{
    if (mkView === 'dashboard') { refresh(); loadBandwidth(); }
  },[mkView, refresh, loadBandwidth]);

  const r=data?.resource||{}; const devices=data?.devices||[]; const events=data?.events||[]; const wifi=data?.wifi||[]; const leases=data?.leases||[]; const interfaces=data?.interfaces||[]; const firewall=data?.firewall||[]; const routes=data?.routes||[]; const nat=data?.nat||[];
  const memUsed=(Number(r['total-memory']||0)-Number(r['free-memory']||0)); const memPct=r['total-memory']?Math.round((memUsed/Number(r['total-memory']))*100):0;
  const online=devices.filter((d:any)=>Number(d.online)).length; const blocked=devices.filter((d:any)=>Number(d.blocked)).length;
  const topology = useMemo(()=>buildTopology(data),[data]);
  const saveTopoPos = (id:string,x:number,y:number)=>{ setTopoPos(p=>{ const n={...p,[id]:{x:Math.max(0,Math.round(x)),y:Math.max(0,Math.round(y))}}; localStorage.setItem('mikrotik_topo_pos',JSON.stringify(n)); return n; }); };
  const ipv6 = (data as any)?.ipv6 || {};
  const routerDns = String(dnsSettings?.dns?.servers || data?.dns?.servers || '');
  const dhcpDns = (dnsSettings?.dhcpNetworks || []).map((n:any)=>n['dns-server']).filter(Boolean).join(', ');
  const currentMkIp = data?.host || '192.168.100.20';
  const webUiUrl = withAuthQuery(`/api/mikrotik/webui/?r=${encodeURIComponent(Date.now().toString())}`);
  const neighbors = (data?.neighbors || []) as any[];

  return <div className="space-y-4 font-sans text-[#F3F4F6]">
    <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-start gap-3 min-w-0"><div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0"><Router className="w-5 h-5 text-[#E5E7EB]"/></div><div className="min-w-0"><h2 className="text-lg sm:text-xl font-black font-title tracking-tight text-white">Network Center / MikroTik</h2><p className="text-xs sm:text-sm text-[#A1A7B3] font-medium mt-0.5 break-words">RouterOS 8728 • inventário/histórico local • auto 3s. {data?.identity?.name||''} • IP atual: <span className="font-mono font-bold text-[#F3F4F6]">{currentMkIp}</span></p></div></div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 p-1 bg-white/[0.05] border border-white/[0.12] rounded-xl">
          <button onClick={()=>{setMkView('dashboard'); localStorage.setItem('mikrotik_view','dashboard');}} className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${mkView==='dashboard'?'bg-white/[0.18] text-white border-white/[0.26]':'bg-transparent text-[#A1A7B3] border-transparent hover:bg-white/[0.08] hover:text-white'}`}>Dashboard</button>
          <button onClick={()=>{setMkView('webui'); localStorage.setItem('mikrotik_view','webui');}} className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${mkView==='webui'?'bg-white/[0.18] text-white border-white/[0.26]':'bg-transparent text-[#A1A7B3] border-transparent hover:bg-white/[0.08] hover:text-white'}`}>Web UI MikroTik</button>
        </div>
        <button type="button" onClick={()=>exportData('json')} disabled={busyExport==='jsondevices'} className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"><Download className="w-4 h-4"/>{busyExport==='jsondevices'?'Gerando...':'Relatório JSON'}</button>
        <button type="button" onClick={()=>exportData('csv','devices')} disabled={busyExport==='csvdevices'} className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-50"><Download className="w-4 h-4"/>{busyExport==='csvdevices'?'Gerando...':'Inventário CSV'}</button>
        <button type="button" onClick={refresh} className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.24] text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors"><RefreshCw className="w-4 h-4"/>Atualizar</button>
      </div>
    </div>
    {pendingConfirm && (
      <div className="p-4 rounded-2xl bg-[#1C2027]/95 border border-[#F59E0B]/40 shadow-[0_12px_30px_rgba(0,0,0,0.5)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-[#FDE68A]">{pendingConfirm.title}</div>
          <div className="text-[11px] font-mono text-[#D1D5DB] mt-0.5">{pendingConfirm.detail}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" onClick={()=>setPendingConfirm(null)} className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs font-bold text-[#D1D5DB] cursor-pointer transition-colors">Cancelar</button>
          <button type="button" onClick={()=>{ const fn = pendingConfirm.action; setPendingConfirm(null); void fn(); }} className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#22C55E]/20 hover:bg-[#22C55E]/30 border border-[#22C55E]/40 text-xs font-bold text-[#6EE7B7] cursor-pointer transition-colors">Confirmar</button>
        </div>
      </div>
    )}
    {error && <div className="bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#FCA5A5] rounded-2xl p-4 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div className="flex gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0"/><div><div className="font-bold">Erro MikroTik</div><div className="font-mono text-xs mt-1">{error}</div></div></div><button type="button" onClick={refresh} className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-[#EF4444]/40 text-xs font-mono font-bold text-white cursor-pointer self-start sm:self-auto">Tentar novamente</button></div>}
    {loading && <div className="p-8 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] text-center font-semibold text-[#A1A7B3]">Consultando MikroTik...</div>}
    {!loading && !data?.ok && !error && <div className="p-8 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] text-center space-y-3"><div className="text-sm font-bold text-[#E5E7EB]">Sem resposta do MikroTik</div><button type="button" onClick={refresh} className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/[0.12] hover:bg-white/[0.2] border border-white/[0.2] text-xs font-mono font-bold text-white cursor-pointer">Tentar novamente</button></div>}
    {data?.ok && mkView === 'webui' && (
      <div className="rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4)] overflow-hidden">
        <div className="px-3.5 sm:px-4 py-3 border-b border-white/[0.1] bg-white/[0.04] flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs font-mono text-[#A1A7B3]">WebFig/WebUI embutido via proxy do painel (mesma origem). IP MikroTik: <b className="text-[#F3F4F6]">{currentMkIp}</b></div>
          <a href={webUiUrl} target="_blank" rel="noreferrer" className="min-h-[36px] inline-flex items-center px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs font-bold text-[#F3F4F6] transition-colors">Abrir em nova aba</a>
        </div>
        <iframe title="MikroTik WebUI" src={webUiUrl} className="w-full h-[65vh] sm:h-[75vh] bg-white" />
      </div>
    )}
    {data?.ok && mkView === 'dashboard' && <>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Stat label="Roteador" value={data.ok?'Online':'Offline'} sub={`${data.host} • ether1: ${((data.addresses||[]).find((a:any)=>a.interface==='ether1')?.address)||'—'}`}/>
        <Stat label="Uptime" value={r.uptime||'—'} sub={r.version||''}/>
        <Stat label="CPU" value={`${r['cpu-load']||0}%`} sub={r['board-name']||''}/>
        <Stat label="RAM" value={`${memPct}%`} sub={`${fmtBytes(memUsed)} / ${fmtBytes(r['total-memory'])}`}/>
        <Stat label="Dispositivos" value={devices.length} sub={`${online} online / ${blocked} bloqueados`}/>
        <Stat label="Wi-Fi" value={wifi.length} sub={`${leases.length} leases DHCP`}/>
      </div>

      <div className="p-4 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.35)] space-y-2.5">
        <div className="font-black font-title flex items-center gap-2 text-white"><Globe className="w-4 h-4 text-[#E5E7EB]"/>Status IPv4/IPv6 e delegação LAN</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs font-mono">
          <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="font-bold text-[#9CA3AF]">IPv4 WAN (ether1)</div><div className="font-bold text-[#F3F4F6] mt-0.5">{((data.addresses||[]).find((a:any)=>a.interface==='ether1')?.address)||'—'}</div><div className="text-[#A1A7B3] mt-0.5">Gateway: {((data.routes||[]).find((r:any)=>r['dst-address']==='0.0.0.0/0')?.gateway)||'—'} • NAT masquerade: {(data.nat||[]).some((n:any)=>n.action==='masquerade'&&n['out-interface']==='ether1')?'ativo':'não detectado'}</div></div>
          <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="font-bold text-[#9CA3AF]">IPv4 LAN (bridge-LAN)</div><div className="font-bold text-[#F3F4F6] mt-0.5">{((data.addresses||[]).find((a:any)=>String(a.interface||'').includes('bridge-LAN'))?.address)||'—'}</div><div className="text-[#A1A7B3] mt-0.5">DHCP: {(data.dhcpServers||[]).find((d:any)=>d.disabled!=='true')?.name||'—'} • Pool: {(data.dhcpServers||[]).find((d:any)=>d.disabled!=='true')?.['address-pool']||'—'}</div></div>
          <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="font-bold text-[#9CA3AF]">IPv6 WAN</div><div className="font-bold text-[#F3F4F6] break-all mt-0.5">{((ipv6.addresses||[]).find((a:any)=>a.interface==='ether1' && !String(a.address||'').startsWith('fe80:'))?.address)||'sem endereço IPv6 global'}</div><div className="text-[#A1A7B3] mt-0.5">Default route ::/0: {(ipv6.routes||[]).some((r:any)=>r['dst-address']==='::/0' && r.active==='true')?'sim':'não'}</div></div>
          <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-2.5"><div className="font-bold text-[#9CA3AF]">Delegação IPv6 na intrarede</div><div className="font-bold text-[#F3F4F6] break-all mt-0.5">{((ipv6.pools||[])[0]?.prefix)||((ipv6.ndPrefixes||[])[0]?.prefix)||'não detectada (pool/prefixo ND ausente)'}</div><div className="text-[#A1A7B3] mt-0.5">ND/RA: {(ipv6.nd||[]).some((n:any)=>n.disabled!=='true')?'ativo':'inativo'} • advertise-dns: {(ipv6.nd||[])[0]?.['advertise-dns']||'—'} • forwarding: {String(ipv6.settings?.forward||'—')}</div></div>
        </div>
        <div className="text-[11px] text-[#9CA3AF]">Para IPv6 LAN funcionar, o roteador upstream precisa delegar prefixo (DHCPv6-PD/RA). Se aparecer “não detectada”, o MikroTik não tem prefixo para anunciar na intrarede.</div>
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Globe className="w-4 h-4 text-[#E5E7EB]"/>Vizinhos do MikroTik (LLDP/MNDP/CDP) — tempo real</div>
        <Table cols={['Interface','Identidade','IP','MAC','Plataforma','Versão','Caps']} rows={neighbors.map((n:any)=>[
          n.interface||'—', n.identity||<span className="text-[#9CA3AF]">(sem identity)</span>, n.address||'—', n['mac-address']||'—', n.platform||'—', n.version||'—', <span className="text-[10px] break-all">{n['system-caps']||n['board']||'—'}</span>
        ])} />
        {neighbors.length===0 && <div className="text-[11px] text-[#A1A7B3] font-mono border border-white/[0.12] rounded-xl p-3 bg-white/[0.045]">Nenhum vizinho detectado. O MikroTik está com discovery ativo (MNDP/LLDP/CDP). Vizinhos só aparecem se o equipamento anunciar; switches/ONU/ISP muitas vezes não anunciam.</div>}
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Network className="w-4 h-4 text-[#E5E7EB]"/>Topologia da rede</div>
        <div className="border border-white/[0.12] rounded-2xl bg-[#181B20]/72 backdrop-blur-md p-3.5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] overflow-auto">
          <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
            <div className="text-[10px] font-mono text-[#9CA3AF]">Tempo real (poll 3s). Montada de bridge/ARP/DHCP/Wi‑Fi + vizinhos discovery.</div>
            <div className="flex gap-2">
              <button onClick={()=>{setTopoView('tree'); localStorage.setItem('mikrotik_topo_view','tree');}} className={`px-2.5 py-1 text-xs font-bold border rounded-lg cursor-pointer transition-colors ${topoView==='tree'?'bg-white/[0.18] text-white border-white/[0.26]':'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12]'}`}>Árvore</button>
              <button onClick={()=>{setTopoView('map'); localStorage.setItem('mikrotik_topo_view','map');}} className={`px-2.5 py-1 text-xs font-bold border rounded-lg cursor-pointer transition-colors ${topoView==='map'?'bg-white/[0.18] text-white border-white/[0.26]':'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12]'}`}>Mapa/Organizar</button>
              {topoView==='map' && <button onClick={()=>{setTopoPos({}); localStorage.removeItem('mikrotik_topo_pos');}} className="px-2.5 py-1 text-xs font-bold border border-white/[0.12] rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#F3F4F6] cursor-pointer transition-colors">Reset layout</button>}
            </div>
          </div>
          {topology ? (topoView==='map' ? <TopologyMap root={topology} pos={topoPos} onMove={saveTopoPos} /> : <Tree node={topology} />) : <div className="text-xs text-[#9CA3AF]">Sem dados de topologia.</div>}
          <div className="mt-3 text-[10px] font-mono text-[#9CA3AF]">Vizinhos: {neighbors.length} | Dispositivos: {devices.length} | Atualizado: {data?.fetchedAt ? new Date(data.fetchedAt).toLocaleTimeString('pt-BR') : '—'}</div>
        </div>
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Cable className="w-4 h-4 text-[#E5E7EB]"/>Portas físicas / topologia</div>
        <Table cols={['Porta','Link','Velocidade','Papel','Dispositivos']} rows={(() => {
          const eth = (data?.ethernet || []) as any[];
          const ifs = (data?.interfaces || []) as any[];
          const bPorts = (data?.bridgePorts || []) as any[];
          const bHosts = (data?.bridgeHosts || []) as any[];
          const macOn = (port:string) => bHosts.filter((h:any)=>h['on-interface']===port && h['local']!=='true').map((h:any)=>String(h['mac-address']).toUpperCase());
          const namesFor = (port:string) => macOn(port).map(m => { const d = devices.find((x:any)=>String(x.mac).toUpperCase()===m); return d ? (d.nickname||d.hostname||d.mac) : m; });
          const rows = eth.map((e:any) => {
            const ifc = ifs.find((i:any)=>i.name===e.name);
            const bp = bPorts.find((p:any)=>p.interface===e.name);
            const role = e.name==='ether1' ? 'WAN' : (bp?.role || (ifc?.slave==='true'?'bridge':'—'));
            const on = namesFor(e.name);
            const speed = e.speed ? `${e.speed}${e['full-duplex']==='true'?' FD':''}` : '—';
            return [e.name, ifc?.running==='true'?<span className="text-[#6EE7B7] font-bold">up</span>:<span className="text-[#FCA5A5] font-bold">down</span>, speed, role, on.length ? on.join(', ') : '—'];
          });
          const wlan = ifs.find((i:any)=>i.name==='wlan1');
          rows.push(['wlan1', wlan?.running==='true'?<span className="text-[#6EE7B7] font-bold">up</span>:<span className="text-[#FCA5A5] font-bold">down</span>, 'wireless', 'bridge', namesFor('wlan1').join(', ') || '—']);
          return rows;
        })()} />
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Users className="w-4 h-4 text-[#E5E7EB]"/>Inventário de dispositivos</div>
        <Table cols={['Nome/Host','IP','MAC','Tipo/Fabricante','Conexão','Sinal','Último visto','Status','Ações']} rows={devices.map((d:any)=>[
          <div><div className="font-bold flex items-center gap-1.5 text-[#F3F4F6]"><span className="inline-flex w-5 h-5 items-center justify-center rounded border border-white/[0.16] bg-white/[0.08] text-[#E5E7EB]"><DeviceGlyph icon={iconForDevice(d)} /></span>{d.nickname||d.hostname||'—'}</div><div className="text-[#9CA3AF]">{d.hostname||''}</div></div>, d.ip||d.last_ip||'—', d.mac, <div><div>{d.device_type||'unknown'}</div><div className="text-[#9CA3AF]">{d.vendor||''}</div></div>, `${d.connection||'—'}${d.interface?` (${d.interface})`:''}`, d.signal_dbm?`${d.signal_dbm} dBm`:'—', d.last_seen?new Date(d.last_seen).toLocaleString('pt-BR'):'—', <span className={Number(d.online)?'text-[#6EE7B7] font-bold':'text-[#FCA5A5] font-bold'}>{Number(d.online)?'online':'offline'}</span>,
          <div className="flex gap-1.5 flex-wrap items-center">
            <select value={String(d.icon||'auto')} disabled={iconBusy===d.mac+String(d.icon||'auto')} onChange={e=>setDeviceIcon(d.mac,e.target.value)} className="px-2 py-1 min-h-[36px] sm:min-h-0 border border-white/[0.16] rounded-lg bg-[#1F242C] text-[#F3F4F6] text-xs sm:text-[11px] font-bold focus:outline-none focus:ring-1 focus:ring-white/25">
              {DEVICE_ICONS.map(o=><option key={o.id} value={o.id} className="bg-[#181B20] text-[#F3F4F6]">{o.label}</option>)}
            </select>
            {Number(d.blocked)?<button disabled={busyMac===d.mac+'unblock'} onClick={()=>act(d.mac,'unblock')} className="px-2.5 py-1 min-h-[36px] sm:min-h-0 border border-[#22C55E]/35 rounded-lg bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#6EE7B7] text-[11px] font-bold cursor-pointer transition-colors glass-press">Desbloquear</button>:<button disabled={busyMac===d.mac+'block'} onClick={()=>act(d.mac,'block')} className="px-2.5 py-1 min-h-[36px] sm:min-h-0 border border-[#EF4444]/35 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#FCA5A5] text-[11px] font-bold cursor-pointer transition-colors glass-press">Bloquear</button>}
            <button disabled={busyMac===d.mac+'static'} onClick={()=>makeStatic(d.mac,d.ip||d.last_ip)} className="px-2.5 py-1 min-h-[36px] sm:min-h-0 border border-white/[0.14] rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[#F3F4F6] text-[11px] font-bold cursor-pointer transition-colors glass-press">DHCP fixo</button>
          </div>
        ])} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Wifi className="w-4 h-4 text-[#E5E7EB]"/>Wi-Fi (rádio MikroTik)</div>
          <Table cols={['IP','MAC','Sinal','TX/RX','Uptime']} rows={wifi.map((w:any)=>[w['last-ip']||'—', w['mac-address'], w['signal-strength']||'—', `${w['tx-rate']||'—'} / ${w['rx-rate']||'—'}`, w.uptime||'—'])} />
        </div>
        <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><History className="w-4 h-4 text-[#E5E7EB]"/>Eventos recentes</div>
          <Table cols={['Quando','Evento','Dispositivo','Detalhe']} rows={events.slice(0,20).map((e:any)=>[e.ts?new Date(e.ts).toLocaleString('pt-BR'):'—', e.event_type, `${e.hostname||''} ${e.ip||''} ${e.mac||''}`.trim(), e.details||'—'])} />
        </div>
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Activity className="w-4 h-4 text-[#E5E7EB]"/>Banda por dispositivo</div>
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_12px_30px_rgba(0,0,0,0.35)] space-y-2.5">
          <div className="flex justify-between text-[11px] font-mono text-[#9CA3AF]"><span>Base: /ip/firewall/connection (orig-rate/repl-rate)</span><span>{bandwidth?.ts?new Date(bandwidth.ts).toLocaleTimeString('pt-BR'):'—'}</span></div>
          {(() => {
            const bw = new Map<string,any>((bandwidth?.devices||[]).map((x:any)=>[String(x.ip),x]));
            const rows = devices.map((d:any)=>{ const ip=String(d.ip||d.last_ip||''); const b=bw.get(ip); return { d, ip, rx:Number(b?.rx_bps||0), tx:Number(b?.tx_bps||0), conns:Number(b?.connections||0), total:Number(b?.rx_bps||0)+Number(b?.tx_bps||0) }; }).filter((r:any)=>r.ip).sort((a:any,b:any)=>b.total-a.total);
            const max = Math.max(1, ...rows.map((r:any)=>Math.max(r.rx,r.tx)));
            if (!rows.length) return <div className="text-xs text-[#9CA3AF]">Sem dispositivos com IP conhecido.</div>;
            return <div className="space-y-2">{rows.map((r:any)=><div key={r.d.mac||r.ip} className="space-y-1"><div className="flex items-center justify-between flex-wrap gap-1 sm:gap-2 text-xs"><span className="font-bold truncate min-w-0 text-[#F3F4F6]">{r.d.nickname||r.d.hostname||r.d.mac}<span className="ml-2 font-normal text-[#9CA3AF]">{r.ip}</span></span><span className="font-mono text-[11px] shrink-0 text-[#A1A7B3]">{fmtRate(r.rx)} ↓ · {fmtRate(r.tx)} ↑{r.conns?` · ${r.conns} conn`:''}</span></div><div className="flex gap-1.5"><div className="flex-1 h-2 rounded-full bg-white/[0.08] overflow-hidden"><div className="h-full bg-[#60A5FA]" style={{width:`${Math.min(100,(r.rx/max)*100)}%`}}/></div><div className="flex-1 h-2 rounded-full bg-white/[0.08] overflow-hidden"><div className="h-full bg-[#F59E0B]" style={{width:`${Math.min(100,(r.tx/max)*100)}%`}}/></div></div></div>)}</div>;
          })()}
          <div className="text-[10px] font-mono text-[#9CA3AF]">Azul = download, âmbar = upload. Taxas instantâneas; pode variar entre amostras.</div>
        </div>
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Activity className="w-4 h-4 text-[#E5E7EB]"/>Histórico (snapshots locais)</div>
        {(() => {
          const history = snapshots.slice().reverse().map((s:any)=>{ const r=s.resource||{}; const total=Number(r['total-memory']||0); const free=Number(r['free-memory']||0); return { ts:s.ts, cpu:Number(r['cpu-load']||0), ram: total?Math.round(((total-free)/total)*100):0, wifi:(s.wifi||[]).length, leases:(s.leases||[]).length, interfaces:s.interfaces||[] }; });
          const traffic:any[] = []; for(let i=1;i<history.length;i++){ const a=history[i-1], b=history[i]; const dt=(new Date(b.ts).getTime()-new Date(a.ts).getTime())/1000; if(!(dt>0)) continue; const sum=(s:any,k:string)=>(s.interfaces||[]).reduce((acc:number,x:any)=>acc+Number(x[k]||0),0); let drx=sum(b,'rx-byte')-sum(a,'rx-byte'); let dtx=sum(b,'tx-byte')-sum(a,'tx-byte'); if(drx<0) drx=0; if(dtx<0) dtx=0; traffic.push({ ts:b.ts, rx:(drx*8)/dt/1e6, tx:(dtx*8)/dt/1e6 }); }
          const labels = history.map((h:any)=>h.ts); const tLabels = traffic.map((t:any)=>t.ts);
          return <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"><div className="text-[11px] font-bold mb-1.5 text-[#E5E7EB]">CPU e RAM (%)</div><LineChart series={[{name:'CPU',color:'#F59E0B',values:history.map((h:any)=>h.cpu)},{name:'RAM',color:'#E5E7EB',values:history.map((h:any)=>h.ram)}]} labels={labels} yMax={100} unit="%" /></div>
            <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"><div className="text-[11px] font-bold mb-1.5 text-[#E5E7EB]">Clientes Wi‑Fi e leases DHCP</div><LineChart series={[{name:'Wi‑Fi',color:'#60A5FA',values:history.map((h:any)=>h.wifi)},{name:'Leases',color:'#34D399',values:history.map((h:any)=>h.leases)}]} labels={labels} unit="" /></div>
            <div className="xl:col-span-2 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"><div className="text-[11px] font-bold mb-1.5 text-[#E5E7EB]">Tráfego total (Mbps, delta entre snapshots)</div><LineChart series={[{name:'Download',color:'#60A5FA',values:traffic.map((t:any)=>t.rx)},{name:'Upload',color:'#F59E0B',values:traffic.map((t:any)=>t.tx)}]} labels={tLabels} unit="Mbps" /></div>
            <div className="xl:col-span-2 text-[10px] font-mono text-[#9CA3AF]">{history.length} amostras locais (poll 15s, retenção 7 dias). Taxas de tráfego calculadas por delta de bytes das interfaces.</div>
          </div>;
        })()}
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Cable className="w-4 h-4 text-[#E5E7EB]"/>Interfaces</div>
        <Table cols={['Nome','Tipo','Estado','MAC','RX','TX']} rows={interfaces.map((i:any)=>[i.name,i.type,<span className={i.running==='true'?'text-[#6EE7B7] font-bold':'text-[#FCA5A5] font-bold'}>{i.running==='true'?'up':'down'}</span>,i['mac-address']||'—',fmtBytes(i['rx-byte']),fmtBytes(i['tx-byte'])])} />
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Globe className="w-4 h-4 text-[#E5E7EB]"/>IPv6 (roteador e divulgação)</div>
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] space-y-2 text-xs font-mono text-[#D1D5DB]">
          {(()=>{ const addrs=(ipv6.addresses||[]).filter((a:any)=>a.disabled!=='true'); const nd=(ipv6.nd||[]).filter((n:any)=>n.disabled!=='true'); const pools=ipv6.pools||[]; const prefixes=ipv6.ndPrefixes||[]; const settings=ipv6.settings||{}; const global=addrs.filter((a:any)=>!String(a.address||'').toLowerCase().startsWith('fe80:')); const linkLocal=addrs.filter((a:any)=>String(a.address||'').toLowerCase().startsWith('fe80:')); const raOn=nd.length>0;
          return <>
            <div><b className="text-white">IPv6 habilitado:</b> {String(settings['disable-ipv6']||'false')==='true'?'não':'sim'} | <b className="text-white">Forward:</b> {String(settings.forward||'')} | <b className="text-white">Accept RA:</b> {String(settings['accept-router-advertisements']||'')}</div>
            <div><b className="text-white">Endereços globais:</b> {global.length?global.map((a:any)=>`${a.address} (${a.interface})`).join(', '):'nenhum'}</div>
            <div><b className="text-white">Link-local:</b> {linkLocal.length?linkLocal.map((a:any)=>`${a.address} (${a.interface})`).join(', '):'nenhum'}</div>
            <div><b className="text-white">ND/RA:</b> {raOn?`ativo em ${nd.map((n:any)=>n.interface).join(', ')}`:'inativo'} {raOn && nd[0]?.['managed-address-configuration']?`| managed=${nd[0]['managed-address-configuration']}`:''} {raOn && nd[0]?.['other-configuration']?`| other=${nd[0]['other-configuration']}`:''}</div>
            <div><b className="text-white">Prefixos ND/Pool DHCPv6:</b> {prefixes.length||pools.length ? `${prefixes.length} prefixos, ${pools.length} pools` : 'nenhum (sem prefixo global delegado/anunciado)'}</div>
            <div className={`font-bold ${global.length||pools.length||prefixes.length ? 'text-[#6EE7B7]' : 'text-[#FDE68A]'}`}>{global.length||pools.length||prefixes.length ? 'Divulgação IPv6 global parece configurada.' : 'Sem IPv6 global/prefixo delegado: roteador anuncia RA, mas downstream deve ficar só com link-local/sem internet IPv6.'}</div>
          </>; })()}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Shield className="w-4 h-4 text-[#E5E7EB]"/>Firewall</div><Table cols={['#','Chain','Action','In','Comentário']} rows={firewall.map((f:any,i:number)=>[String(i),f.chain,f.action,f['in-interface']||'—',f.comment||'—'])} /></div>
        <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Network className="w-4 h-4 text-[#E5E7EB]"/>Rotas / NAT</div><Table cols={['Tipo','Destino','Saída/GW','Ativo']} rows={[...routes.map((r:any)=>['route',r['dst-address'],r.gateway||r['immediate-gw']||'—',r.active==='true'?'sim':'não']), ...nat.map((n:any)=>['nat',n.chain,n['out-interface']||n.action||'—',n.disabled==='true'?'não':'sim'])]} /></div>
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><Activity className="w-4 h-4 text-[#E5E7EB]"/>Diagnóstico (executado no roteador)</div>
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] space-y-3">
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input value={pingTarget} onChange={e=>setPingTarget(e.target.value)} className="min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-white/[0.14] bg-white/[0.06] text-[#F3F4F6] placeholder-[#9CA3AF]/60 rounded-xl font-mono text-base sm:text-xs w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-white/25" placeholder="IP ou host" />
            <div className="flex gap-2 flex-wrap">
              <button disabled={busyMac==='ping'} onClick={runPing} className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[38px] px-3.5 py-2 bg-white/[0.16] hover:bg-white/[0.24] text-white rounded-xl font-bold text-xs sm:text-sm border border-white/[0.24] disabled:opacity-50 cursor-pointer transition-colors glass-press">Ping</button>
              <button disabled={busyMac==='trace'} onClick={runTrace} className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[38px] px-3.5 py-2 bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] rounded-xl font-bold text-xs sm:text-sm border border-white/[0.14] disabled:opacity-50 cursor-pointer transition-colors glass-press">Traceroute</button>
            </div>
          </div>

          {pingResult && (pingResult.ok ? (() => {
            const rs = pingResult.results || [];
            const last = rs[rs.length - 1] || {};
            return (
              <div className="rounded-xl border border-white/[0.12] overflow-hidden bg-white/[0.03]">
                <div className="bg-[#22C55E]/15 text-[#6EE7B7] px-3 py-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono border-b border-white/[0.1]">
                  <span><b>Ping {pingResult.target}</b></span>
                  <span>enviados: {last.sent ?? rs.length}</span>
                  <span>recebidos: {last.received ?? rs.filter((r:any)=>r.time).length}</span>
                  <span>perda: {last['packet-loss'] ?? '—'}%</span>
                  <span>médio: {last['avg-rtt'] || '—'}</span>
                  <span>mín/máx: {last['min-rtt'] || '—'} / {last['max-rtt'] || '—'}</span>
                </div>
                <div className="max-h-40 overflow-auto divide-y divide-white/[0.08]">
                  {rs.map((r:any, i:number) => (
                    <div key={i} className="px-3 py-1.5 text-[11px] font-mono flex gap-4 text-[#F3F4F6]">
                      <span className="text-[#9CA3AF] w-8">#{r.seq ?? i}</span>
                      <span className="font-bold">{r.time || 'timeout'}</span>
                      <span className="text-[#9CA3AF]">ttl {r.ttl || '—'}</span>
                      <span className="text-[#9CA3AF]">{r.size ? `${r.size} B` : ''}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })() : <div className="text-xs font-mono text-[#FCA5A5]">Erro no ping: {pingResult.error}</div>)}

          {traceResult && (traceResult.ok ? (() => {
            const hops = traceResult.results || [];
            return (
              <div className="rounded-xl border border-white/[0.12] overflow-hidden bg-white/[0.03]">
                <div className="bg-white/[0.06] px-3 py-2 text-[11px] font-mono text-[#F3F4F6] border-b border-white/[0.1]"><b>Traceroute {traceResult.target}</b> · {hops.length} salto(s)</div>
                <div className="max-h-56 overflow-auto">
                  <table className="w-full min-w-[460px] text-[11px] font-mono text-[#F3F4F6]">
                    <thead className="bg-white/[0.05] text-[#E5E7EB]"><tr><th className="text-left p-2">#</th><th className="text-left p-2">Salto</th><th className="text-left p-2">Médio</th><th className="text-left p-2">Melhor</th><th className="text-left p-2">Pior</th><th className="text-left p-2">Perda</th></tr></thead>
                    <tbody className="divide-y divide-white/[0.08]">
                      {hops.map((h:any, i:number) => (
                        <tr key={i}>
                          <td className="p-2 text-[#9CA3AF]">{h.hop ?? (i + 1)}</td>
                          <td className="p-2 font-bold">{h.address || '*'}</td>
                          <td className="p-2">{h.avg ? `${h.avg} ms` : '—'}</td>
                          <td className="p-2">{h.best ? `${h.best} ms` : '—'}</td>
                          <td className="p-2">{h.worst ? `${h.worst} ms` : '—'}</td>
                          <td className="p-2">{h.loss !== undefined ? `${h.loss}%` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })() : <div className="text-xs font-mono text-[#FCA5A5]">Erro no traceroute: {traceResult.error}</div>)}

          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input value={dnsName} onChange={e=>setDnsName(e.target.value)} className="min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-white/[0.14] bg-white/[0.06] text-[#F3F4F6] placeholder-[#9CA3AF]/60 rounded-xl font-mono text-base sm:text-xs w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-white/25" placeholder="nome DNS" />
            <button disabled={busyMac==='dns'} onClick={runDns} className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] rounded-xl font-bold text-xs sm:text-sm border border-white/[0.14] disabled:opacity-50 cursor-pointer transition-colors glass-press">Consultar DNS</button>
            <span className="text-[11px] font-mono text-[#9CA3AF]">usando DNS do roteador: {routerDns || '—'}</span>
          </div>
          {dnsResult && (dnsResult.ok ? (() => {
            const rs = dnsResult.results || [];
            if (!rs.length) return <div className="text-xs font-mono text-[#FDE68A] bg-[#F59E0B]/15 border border-[#F59E0B]/35 rounded-xl p-2.5">Sem resposta do /resolve para <b>{dnsResult.name}</b>. Verifique se o DNS do roteador está acessível e se o domínio existe.</div>;
            return (
              <div className="rounded-xl border border-white/[0.12] overflow-hidden bg-white/[0.03]">
                <div className="bg-[#38BDF8]/15 text-[#7DD3FC] px-3 py-2 text-[11px] font-mono border-b border-white/[0.1]"><b>DNS {dnsResult.name}</b> · {rs.length} registro(s)</div>
                <div className="divide-y divide-white/[0.08] max-h-40 overflow-auto">
                  {rs.map((r:any, i:number) => (
                    <div key={i} className="px-3 py-1.5 text-[11px] font-mono flex justify-between gap-3 text-[#F3F4F6]">
                      <span className="font-bold">{r.address || r.value || r.name || Object.values(r).filter(Boolean).join(' ')}</span>
                      {r.source && <span className="text-[#9CA3AF]">{r.source}</span>}
                    </div>
                  ))}
                </div>
                {dnsResult.note && <div className="px-3 py-1.5 text-[10px] font-mono text-[#9CA3AF] border-t border-white/[0.1]">{dnsResult.note}</div>}
              </div>
            );
          })() : <div className="text-xs font-mono text-[#FCA5A5]">Erro no DNS: {dnsResult.error}</div>)}
        </div>
      </div>

      <div className="space-y-2"><div className="font-black font-title flex items-center gap-2 text-white"><ShieldCheck className="w-4 h-4 text-[#E5E7EB]"/>DNS do roteador / bloqueador</div>
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#D1D5DB]">
            <span>DNS atual: <b className="text-white">{routerDns || '—'}</b></span>
            <span>DHCP LAN: <b className="text-white">{dhcpDns || '—'}</b></span>
            <span>allow-remote-requests: <b className="text-white">{String(dnsSettings?.dns?.['allow-remote-requests'] ?? data?.dns?.['allow-remote-requests'] ?? '—')}</b></span>
          </div>
          {routerDns && !routerDns.split(',').map(s=>s.trim()).includes('192.168.100.23') && (
            <div className="text-[11px] font-mono text-[#FDE68A] bg-[#F59E0B]/15 border border-[#F59E0B]/35 rounded-xl p-2.5 flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 shrink-0"/>O roteador não está usando o AdGuard (192.168.100.23) como DNS.</div>
          )}
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <label className="text-[11px] font-bold text-[#A1A7B3]">DNS servidores
              <input value={dnsServersInput} onChange={e=>setDnsServersInput(e.target.value)} className="mt-0.5 min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 border border-white/[0.14] bg-white/[0.06] text-[#F3F4F6] rounded-xl font-mono text-base sm:text-xs w-full sm:w-56 focus:outline-none focus:ring-2 focus:ring-white/25" placeholder="192.168.100.23" />
            </label>
            <label className="text-[11px] font-bold text-[#A1A7B3]">DNS p/ DHCP LAN
              <input value={dhcpDnsInput} onChange={e=>setDhcpDnsInput(e.target.value)} className="mt-0.5 min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 border border-white/[0.14] bg-white/[0.06] text-[#F3F4F6] rounded-xl font-mono text-base sm:text-xs w-full sm:w-40 focus:outline-none focus:ring-2 focus:ring-white/25" placeholder="192.168.88.1" />
            </label>
            <div className="flex gap-1.5 flex-wrap sm:mt-4">
              <button disabled={busyDns} onClick={()=>applyDns(dnsServersInput.split(',').map(s=>s.trim()).filter(Boolean))} className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 bg-white/[0.16] hover:bg-white/[0.24] text-white rounded-xl font-bold text-xs border border-white/[0.24] disabled:opacity-50 cursor-pointer transition-colors glass-press">Aplicar</button>
              <button disabled={busyDns} onClick={()=>applyDns(['192.168.100.23'])} className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#6EE7B7] rounded-xl font-bold text-xs border border-[#22C55E]/35 disabled:opacity-50 cursor-pointer transition-colors glass-press">Usar AdGuard</button>
              <button disabled={busyDns} onClick={()=>applyDns(['1.1.1.1','8.8.8.8'])} className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] rounded-xl font-bold text-xs border border-white/[0.14] disabled:opacity-50 cursor-pointer transition-colors glass-press">Públicos</button>
              <button disabled={busyDns} onClick={loadDnsSettings} className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] rounded-xl font-bold text-xs border border-white/[0.14] disabled:opacity-50 cursor-pointer transition-colors glass-press">Recarregar</button>
            </div>
          </div>
          {dnsMsg && <div className={`text-[11px] font-mono rounded-xl p-2.5 border ${dnsMsg.startsWith('Erro')?'text-[#FCA5A5] bg-[#EF4444]/15 border-[#EF4444]/35':'text-[#6EE7B7] bg-[#22C55E]/15 border-[#22C55E]/35'}`}>{dnsMsg}</div>}
          <div className="text-[10px] font-mono text-[#9CA3AF]">Aplicar altera /ip/dns (servers + allow-remote-requests) e, se preenchido, o dns-server da rede DHCP LAN. Ação auditada e reversível pelos botões acima.</div>
        </div>
      </div>

      <div className="text-xs text-[#A1A7B3] border border-white/[0.12] rounded-2xl p-3.5 bg-white/[0.045]">
        <span className="font-bold text-[#F3F4F6]">Escopo real:</span> RouterOS 8728. Árvore montada de bridge/ARP/DHCP/Wi‑Fi; DNS do roteador/DHCP configurável para o AdGuard; ping/traceroute/DNS executados no roteador. Bloqueio usa address-list/firewall `NC_BLOCKED` com confirmação. Topologia física completa, banda por app e RSSI de clientes fora do rádio MikroTik exigem probes/SNMP/accounting adicionais. Logs do roteador aparecem na aba Logs (fonte MikroTik).
      </div>
    </>}
  </div>;
};
export default MikroTikTab;
