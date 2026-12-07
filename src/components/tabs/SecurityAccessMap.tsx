import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { getAuthHeaders } from '../../services/authService';
import { ShieldCheck, ShieldAlert, ShieldX, Globe, MapPin, User, RefreshCw, AlertTriangle } from 'lucide-react';

type AccessEvent = {
  id: string;
  kind: 'panel_login' | 'ssh' | 'web_scan' | 'other';
  outcome: 'accepted' | 'denied' | 'blocked';
  timestamp: string;
  ip: string;
  user?: string;
  service?: string;
  detail?: string;
  lat: number;
  lng: number;
  accuracy?: number;
  geoSource: 'browser' | 'ip' | 'none';
  city?: string;
  country?: string;
  isp?: string;
  flag?: string;
  count?: number;
};

const kindMeta = {
  panel_login: { label: 'Login Painel', icon: User },
  ssh: { label: 'SSH', icon: ShieldAlert },
  web_scan: { label: 'Scan Web', icon: Globe },
  other: { label: 'Outro', icon: AlertTriangle },
} as const;

const outcomeMeta = {
  accepted: { label: 'Aceito', color: '#22C55E' },
  denied: { label: 'Negado', color: '#EF4444' },
  blocked: { label: 'Bloqueado', color: '#F59E0B' },
} as const;

function FitBounds({ events }: { events: AccessEvent[] }) {
  const map = useMap();
  useEffect(() => {
    if (!events.length) return;
    const bounds = events.map(e => [e.lat, e.lng] as [number, number]);
    if (bounds.length === 1) map.setView(bounds[0], 6);
    else map.fitBounds(bounds as any, { padding: [30, 30], maxZoom: 8 });
  }, [events, map]);
  return null;
}

export const SecurityAccessMap: React.FC = () => {
  const [events, setEvents] = useState<AccessEvent[]>([]);
  const [missingGeo, setMissingGeo] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'accepted' | 'denied' | 'blocked'>('all');

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/security/access-map?hours=24', { headers: { Accept: 'application/json', ...getAuthHeaders() } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setEvents(Array.isArray(json.events) ? json.events : []);
      setMissingGeo(Number(json.missingGeo || 0));
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Falha ao carregar mapa de acessos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => events.filter(e => filter === 'all' ? true : e.outcome === filter), [events, filter]);
  const center: [number, number] = filtered[0] ? [filtered[0].lat, filtered[0].lng] : [-14.235, -51.9253];

  return (
    <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl overflow-hidden text-[#F3F4F6]">
      <div className="p-3.5 sm:p-4 bg-white/[0.04] border-b border-white/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#E5E7EB] shrink-0" />
            <h2 className="text-xs font-black text-white font-title uppercase tracking-wider">Mapa de Acessos (24h)</h2>
          </div>
          <p className="text-[11px] text-[#A1A7B3] mt-1">Localização exata do navegador quando permitida; caso contrário, geolocalização aproximada por IP (cidade/ISP). Sem localização, login é bloqueado.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(['all','accepted','denied','blocked'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`px-2.5 py-1.5 min-h-[36px] rounded-xl text-[11px] font-mono font-bold border transition-colors cursor-pointer ${filter===f?'bg-white/[0.18] text-white border-white/[0.28] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]':'bg-white/[0.06] hover:bg-white/[0.12] text-[#D1D5DB] border-white/[0.12]'}`}>
              {f==='all'?'Todos':outcomeMeta[f].label}
            </button>
          ))}
          <button onClick={load} className="px-2.5 py-1.5 min-h-[36px] rounded-xl text-[11px] font-mono font-bold border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] flex items-center gap-1 transition-colors cursor-pointer"><RefreshCw className={`w-3.5 h-3.5 ${loading?'animate-spin':''}`} />Atualizar</button>
        </div>
      </div>

      {error && <div className="p-3 text-xs text-[#FCA5A5] bg-[#EF4444]/15 border-b border-[#EF4444]/30">{error}</div>}
      {missingGeo > 0 && <div className="p-3 text-[11px] text-[#FDE68A] bg-[#F59E0B]/15 border-b border-[#F59E0B]/30">{missingGeo} evento(s) sem coordenadas não aparecem no mapa.</div>}

      <div className="h-[300px] sm:h-[420px] relative z-0 isolate overflow-hidden bg-[#111317] [&_.leaflet-container]:!z-0 [&_.leaflet-pane]:!z-[1] [&_.leaflet-top]:!z-[2] [&_.leaflet-bottom]:!z-[2]">
        <MapContainer center={center} zoom={4} style={{ height: '100%', width: '100%', zIndex: 0 }}>
          <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <FitBounds events={filtered} />
          {filtered.map(e => {
            const color = outcomeMeta[e.outcome].color;
            return (
              <CircleMarker key={e.id} center={[e.lat, e.lng]} radius={e.outcome === 'accepted' ? 8 : 7} pathOptions={{ color: '#0D0F13', weight: 2, fillColor: color, fillOpacity: 0.9 }}>
                <Popup>
                  <div className="text-xs font-mono space-y-1 text-[#111317]">
                    <div className="font-bold">{e.flag || '🌐'} {outcomeMeta[e.outcome].label} • {kindMeta[e.kind]?.label || e.kind}</div>
                    <div><b>IP:</b> {e.ip}</div>
                    <div><b>Usuário:</b> {e.user || '-'}</div>
                    <div><b>Serviço:</b> {e.service || '-'}</div>
                    <div><b>Quando:</b> {String(e.timestamp)}</div>
                    <div><b>Local:</b> {[e.city, e.country].filter(Boolean).join(', ') || 'N/D'}</div>
                    <div><b>ISP:</b> {e.isp || 'N/D'}</div>
                    <div><b>Fonte geo:</b> {e.geoSource === 'browser' ? `Navegador (precisa${e.accuracy ? ` ~${Math.round(e.accuracy)}m` : ''})` : 'IP aproximada'}</div>
                    {e.count ? <div><b>Tentativas:</b> {e.count}</div> : null}
                    <div><b>Detalhe:</b> {e.detail || '-'}</div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>

        {loading && (
          <div className="absolute inset-0 z-[5] flex items-center justify-center bg-black/45 pointer-events-none">
            <div className="px-3.5 py-2 rounded-xl bg-[#181B20]/90 border border-white/[0.16] text-xs font-mono font-bold text-[#F3F4F6] flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Carregando mapa de acessos...</span>
            </div>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="absolute inset-0 z-[5] flex items-center justify-center p-4 pointer-events-none">
            <div className="px-4 py-2.5 rounded-xl bg-[#181B20]/90 border border-white/[0.16] text-xs font-mono text-[#D1D5DB] text-center shadow-lg">
              Nenhum evento com geolocalização para o filtro selecionado nas últimas 24h.
            </div>
          </div>
        )}
      </div>

      <div className="p-3 border-t border-white/[0.1] bg-white/[0.03] flex flex-wrap gap-3 text-[11px] font-mono text-[#D1D5DB]">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#22C55E]" />Aceito</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />Negado</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />Bloqueado</span>
        <span className="text-[#9CA3AF]">Fonte: navegador=exata, IP=aproximada.</span>
      </div>
    </div>
  );
};
