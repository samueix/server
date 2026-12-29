import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Server,
  Activity,
  Route,
  MapPin,
  Target,
  Wifi,
  Crosshair,
  Play,
  Globe
} from 'lucide-react';
import { fetchPingTelemetry, fetchTrace } from '../../services/api';
import { getAuthHeaders } from '../../services/authService';
import { PingResponse, TraceHop } from '../../types';

type TraceStatus = 'idle' | 'running' | 'done' | 'error';

function parseRosTime(v: any): number {
  const str = String(v || '');
  if (!str) return 0;
  let ms = 0;
  const mMatch = str.match(/([\d.]+)ms/);
  const uMatch = str.match(/([\d.]+)us/);
  const sMatch = str.match(/([\d.]+)s(?!\w)/);
  if (sMatch) ms += Number(sMatch[1]) * 1000;
  if (mMatch) ms += Number(mMatch[1]);
  if (uMatch) ms += Number(uMatch[1]) / 1000;
  return Math.round(ms * 1000) / 1000;
}

function isValidHostInput(v: string) {
  return /^[a-zA-Z0-9._:-]{1,253}$/.test(v.trim());
}

interface PingHistoryPoint {
  time: string;
  avgMs: number | null;
  lossPct: number;
}

export const PingTab: React.FC = () => {
  const [data, setData] = useState<PingResponse | null>(null);
  const [pingSource, setPingSource] = useState<'server' | 'router'>('server');
  const sourceRef = useRef<'server' | 'router'>('server');
  sourceRef.current = pingSource;
  const [history, setHistory] = useState<PingHistoryPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [lastCheck, setLastCheck] = useState<string>('--:--:--');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedHost, setSelectedHost] = useState<string>('1.1.1.1');
  const [customHost, setCustomHost] = useState<string>('');
  const [hops, setHops] = useState<TraceHop[]>([]);
  const [traceStatus, setTraceStatus] = useState<TraceStatus>('idle');
  const [traceError, setTraceError] = useState<string | null>(null);
  const [traceUpdated, setTraceUpdated] = useState<string>('--:--:--');
  const [traceReached, setTraceReached] = useState<boolean | null>(null);
  const [traceSource, setTraceSource] = useState<string>('stream');
  const [traceTarget, setTraceTarget] = useState<string>('');

  const abortControllerRef = useRef<AbortController | null>(null);
  const traceAbortRef = useRef<AbortController | null>(null);
  const isBusyRef = useRef<boolean>(false);
  const traceRunIdRef = useRef<number>(0);

  const loadPing = async (isManual = false) => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;

    if (isManual) setRefreshing(true);
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    try {
      if (sourceRef.current === 'router') {
        const target = (customHost.trim() || selectedHost || '1.1.1.1').trim();
        const r = await fetch('/api/mikrotik/ping', {
          method: 'POST',
          headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ target, count: 4 }),
          signal: abortControllerRef.current.signal,
        });
        const j = await r.json();
        if (!r.ok || j?.ok === false) throw new Error(j?.error || `HTTP ${r.status}`);
        const rs = Array.isArray(j.results) ? j.results : [];
        const last = rs[rs.length - 1] || {};
        const itemTimes = rs
          .map((x: any) => (x?.time ? parseRosTime(x.time) : null))
          .filter((v: number | null): v is number => v !== null && Number.isFinite(v) && v >= 0);
        const rawAvgRtt = last['avg-rtt'] ? parseRosTime(last['avg-rtt']) : null;
        const avgMs = rawAvgRtt !== null
          ? rawAvgRtt
          : itemTimes.length > 0
          ? Math.round((itemTimes.reduce((a: number, b: number) => a + b, 0) / itemTimes.length) * 10) / 10
          : null;
        const sent = Number(last.sent ?? rs.length);
        const received = Number(last.received ?? itemTimes.length);
        const online = received > 0;
        const effectiveAvg = online ? (avgMs ?? 0) : null;
        const rawLoss = last['packet-loss'] != null ? Number(String(last['packet-loss']).replace('%', '')) : NaN;
        const lossPct = Number.isFinite(rawLoss)
          ? Math.max(0, Math.min(100, Math.round(rawLoss)))
          : sent > 0
          ? Math.round(((sent - received) / sent) * 100)
          : (online ? 0 : 100);
        const quality: PingResponse['overall_status'] = online
          ? ((effectiveAvg ?? 0) < 40 ? 'EXCELENTE' : (effectiveAvg ?? 0) < 80 ? 'BOM' : 'ALTO')
          : 'DESCONECTADO';
        const mapped: PingResponse = {
          success: true,
          timestamp: new Date().toISOString(),
          average_ms: effectiveAvg,
          overall_status: quality,
          targets: [{
            id: 'router-target',
            name: 'Roteador MikroTik',
            host: target,
            port: 0,
            type: 'external',
            pingMs: effectiveAvg,
            status: online ? 'ONLINE' : 'OFFLINE',
            quality: online ? ((effectiveAvg ?? 0) < 40 ? 'EXCELENTE' : (effectiveAvg ?? 0) < 80 ? 'BOM' : 'MEDIO') : 'FALHA',
          }],
          notice: `Ping executado no roteador MikroTik (API 8728) · ${received}/${sent} respostas · perda ${lossPct}%.`,
        };
        if (sourceRef.current !== 'router') return;
        setData(mapped);
        setErrorMsg(null);
        setLastCheck(new Date().toLocaleTimeString('pt-BR'));
        setHistory(prev => [
          ...prev,
          {
            time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            avgMs: effectiveAvg,
            lossPct,
          },
        ].slice(-25));
        return;
      }

      const res = await fetchPingTelemetry(abortControllerRef.current.signal);
      if (sourceRef.current !== 'server') return;
      setData(res);
      setErrorMsg(null);
      setLastCheck(new Date().toLocaleTimeString('pt-BR'));

      const targetList = Array.isArray(res.targets) ? res.targets : [];
      const offlineTargets = targetList.filter((t) => t.status !== 'ONLINE').length;
      const cycleLossPct = targetList.length > 0
        ? Math.round((offlineTargets / targetList.length) * 100)
        : (res.average_ms != null ? 0 : 100);

      const sampleMs = res.average_ms !== null && res.average_ms !== undefined && Number.isFinite(Number(res.average_ms))
        ? Number(res.average_ms)
        : null;
      setHistory(prev => {
        const point: PingHistoryPoint = {
          time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          avgMs: sampleMs,
          lossPct: cycleLossPct,
        };
        return [...prev, point].slice(-25);
      });
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setErrorMsg(err.message || 'Falha ao medir latência do servidor.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      isBusyRef.current = false;
    }
  };

  const fallbackTrace = useCallback(async (host: string, runId: number) => {
    try {
      if (traceAbortRef.current) traceAbortRef.current.abort();
      traceAbortRef.current = new AbortController();
      const res = await fetchTrace(host, 3, traceAbortRef.current.signal);
      if (traceRunIdRef.current !== runId) return;
      setHops(res.hops || []);
      setTraceSource(res.source || 'mtr');
      setTraceReached(null);
      setTraceError(res.success ? (res.warning || null) : (res.error || 'Falha no rastreamento'));
      setTraceStatus(res.success ? 'done' : 'error');
      setTraceUpdated(new Date().toLocaleTimeString('pt-BR'));
    } catch (err: any) {
      if (traceRunIdRef.current !== runId || err?.name === 'AbortError') return;
      setTraceError(err.message || 'Falha ao executar traceroute');
      setTraceStatus('error');
    }
  }, []);

  const startTrace = useCallback(async (host: string) => {
    const target = (host || '').trim();
    if (!target) {
      setTraceError('Informe um host ou IP para rastrear.');
      setTraceStatus('error');
      return;
    }
    if (!isValidHostInput(target)) {
      setTraceError('Host/IP inválido. Use apenas letras, números, ponto, hífen, underscore ou dois-pontos.');
      setTraceStatus('error');
      return;
    }

    const runId = ++traceRunIdRef.current;
    if (traceAbortRef.current) traceAbortRef.current.abort();
    traceAbortRef.current = new AbortController();

    setTraceTarget(target);
    setHops([]);
    setTraceError(null);
    setTraceReached(null);
    setTraceSource('stream (ICMP progressivo, 3 probes/salto)');
    setTraceStatus('running');
    setTraceUpdated(new Date().toLocaleTimeString('pt-BR'));

    let gotAnyHop = false;
    let finished = false;

    const finish = (status: TraceStatus) => {
      if (traceRunIdRef.current !== runId || finished) return;
      finished = true;
      setTraceStatus(status);
      setTraceUpdated(new Date().toLocaleTimeString('pt-BR'));
    };

    if (sourceRef.current === 'router') {
      try {
        const r = await fetch('/api/mikrotik/traceroute', {
          method: 'POST',
          headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ target }),
          signal: traceAbortRef.current.signal,
        });
        const j = await r.json();
        if (!r.ok || j?.ok === false) throw new Error(j?.error || `HTTP ${r.status}`);
        const mapped: TraceHop[] = (j.results || []).map((h: any, i: number) => {
          const address = String(h.address || '').trim();
          return {
            count: Number(h.hop ?? (i + 1)),
            host: address || '???',
            loss: Number(h.loss ?? 0),
            sent: Number(h.sent ?? 1),
            last: Number(h.last ?? 0),
            avg: Number(h.avg ?? 0),
            best: Number(h.best ?? 0),
            wrst: Number(h.worst ?? 0),
            stdev: Number(h['std-dev'] ?? 0),
            timeout: !address,
            reached: false,
          };
        });
        if (traceRunIdRef.current === runId) {
          setHops(mapped);
          setTraceSource('MikroTik RouterOS (API 8728)');
          setTraceReached(null);
          setTraceError(mapped.length ? null : 'Roteador não retornou saltos');
          setTraceUpdated(new Date().toLocaleTimeString('pt-BR'));
        }
        finish(mapped.length ? 'done' : 'error');
      } catch (err: any) {
        if (traceRunIdRef.current !== runId || err?.name === 'AbortError') return;
        if (traceRunIdRef.current === runId) setTraceError(err?.message || 'Falha no traceroute via roteador');
        finish('error');
      }
      return;
    }

    try {
      const resp = await fetch(`/api/trace/stream?host=${encodeURIComponent(target)}&maxHops=30&probes=3`, {
        signal: traceAbortRef.current.signal,
        headers: { 'Accept': 'text/event-stream' },
        cache: 'no-store'
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const handleEvent = (rawEvent: string) => {
        const lines = rawEvent.split('\n');
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        const dataStr = dataLines.join('\n');
        if (!dataStr) return;
        let payload: any = null;
        try { payload = JSON.parse(dataStr); } catch { payload = null; }
        if (!payload) return;

        if (eventName === 'hop') {
          gotAnyHop = true;
          const hop = payload as TraceHop;
          setHops(prev => {
            const next = prev.filter(h => h.count !== hop.count);
            next.push(hop);
            next.sort((a, b) => a.count - b.count);
            return next;
          });
          setTraceUpdated(new Date().toLocaleTimeString('pt-BR'));
          if ((hop as any).reached) setTraceReached(true);
        } else if (eventName === 'done') {
          if (typeof payload.reached === 'boolean') setTraceReached(payload.reached);
          finish('done');
        } else if (eventName === 'trace-error') {
          setTraceError(payload.error || 'Falha no rastreamento');
          finish('error');
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (traceRunIdRef.current !== runId) { try { reader.cancel(); } catch {} return; }
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          const rawEvent = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          if (rawEvent.trim()) handleEvent(rawEvent);
        }
      }
      if (buffer.trim() && traceRunIdRef.current === runId) handleEvent(buffer);

      if (traceRunIdRef.current === runId && !finished) {
        if (gotAnyHop) finish('done'); else throw new Error('Stream encerrado sem dados');
      }
    } catch (err: any) {
      if (traceRunIdRef.current !== runId) return;
      if (err?.name === 'AbortError') return;
      await fallbackTrace(target, runId);
    }
  }, [fallbackTrace]);

  useEffect(() => {
    let interval: any = null;
    const start = () => { if (!interval) interval = setInterval(() => { if (!document.hidden) loadPing(false); }, 5000); };
    const stop = () => { if (interval) { clearInterval(interval); interval = null; } };
    const handleVisibility = () => { if (document.hidden) stop(); else { loadPing(false); start(); } };
    loadPing(false); start();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (abortControllerRef.current) abortControllerRef.current.abort();
      if (traceAbortRef.current) traceAbortRef.current.abort();
      traceRunIdRef.current++;
    };
  }, []);

  const firstSourceRef = useRef(true);
  useEffect(() => {
    if (firstSourceRef.current) { firstSourceRef.current = false; return; }
    if (abortControllerRef.current) abortControllerRef.current.abort();
    isBusyRef.current = false;
    setHistory([]);
    setData(null);
    setErrorMsg(null);
    setLoading(true);
    loadPing(true);
  }, [pingSource]);

  const effectiveHost = (customHost.trim() || selectedHost || '').trim();

  const handleRunTrace = () => {
    const host = (customHost.trim() || selectedHost || '').trim();
    if (!host) return;
    startTrace(host);
  };

  const pingStats = React.useMemo(() => {
    if (history.length === 0) {
      return { min: null as number | null, max: null as number | null, avg: null as number | null, packetLoss: 0, samples: 0, latestLoss: 0 };
    }
    const valid = history
      .map(h => h.avgMs)
      .filter((v): v is number => v !== null && Number.isFinite(v) && v >= 0);
    const min = valid.length > 0 ? Math.min(...valid) : null;
    const max = valid.length > 0 ? Math.max(...valid) : null;
    const avg = valid.length > 0
      ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10
      : null;
    const packetLoss = Math.round(
      history.reduce((acc, h) => acc + h.lossPct, 0) / history.length
    );
    const latestLoss = history[history.length - 1]?.lossPct ?? 0;
    return { min, max, avg, packetLoss, samples: history.length, latestLoss };
  }, [history]);

  const getQualityBadge = (quality: string) => {
    switch (quality) {
      case 'EXCELENTE':
        return { bg: 'bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7]', dot: 'bg-[#34D399]' };
      case 'BOM':
        return { bg: 'bg-[#3B82F6]/15 border border-[#3B82F6]/35 text-[#93C5FD]', dot: 'bg-[#60A5FA]' };
      case 'MEDIO':
        return { bg: 'bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FDE68A]', dot: 'bg-[#FBBF24]' };
      default:
        return { bg: 'bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#FCA5A5]', dot: 'bg-[#F87171]' };
    }
  };

  const hopTone = (hop: TraceHop) => {
    const isTimeout = hop.host === '???' || hop.loss >= 100;
    if (isTimeout) return { ring: 'border-[#F59E0B]/40 bg-[#F59E0B]/15', text: 'text-[#FDE68A]', line: '#FBBF24', label: 'Sem resposta' };
    if (hop.loss > 0 || hop.avg > 120) return { ring: 'border-[#EF4444]/40 bg-[#EF4444]/15', text: 'text-[#FCA5A5]', line: '#F87171', label: 'Alto/Perda' };
    if (hop.avg > 50) return { ring: 'border-[#F59E0B]/40 bg-[#F59E0B]/15', text: 'text-[#FDE68A]', line: '#FBBF24', label: 'Médio' };
    return { ring: 'border-[#22C55E]/40 bg-[#22C55E]/15', text: 'text-[#6EE7B7]', line: '#34D399', label: 'Bom' };
  };

  const targets = data?.targets || [];
  const isTracing = traceStatus === 'running';
  const cardBase = "bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl";

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Header */}
      <div className={`${cardBase} p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4`}>
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
            <Route className="w-5 h-5 text-[#E5E7EB]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold font-title text-[#F3F4F6]">Ping e rastreamento de rota</h2>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border ${isTracing ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35' : 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'}`}>
                <span className={`w-2 h-2 rounded-full ${isTracing ? 'bg-[#FBBF24] animate-pulse' : 'bg-[#34D399]'}`} />
                {isTracing ? 'RASTREANDO (ao vivo)' : 'ICMP/TCP real'}
              </span>
            </div>
            <p className="text-xs text-[#A1A7B3] mt-0.5 font-medium">
              Traceroute sob demanda: execute pelo botão. Cada salto aparece em tempo real com RTT, perda e DNS reverso.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-1 bg-white/[0.05] p-1 rounded-xl border border-white/[0.12]" title="Executar no servidor ou no roteador MikroTik">
            <button onClick={()=>setPingSource('server')} className={`px-3 py-1.5 rounded-lg text-xs sm:text-[11px] font-mono font-bold min-h-[34px] cursor-pointer transition-colors ${pingSource==='server'?'bg-white/[0.2] text-white':'text-[#A1A7B3] hover:text-white'}`}>Servidor</button>
            <button onClick={()=>setPingSource('router')} className={`px-3 py-1.5 rounded-lg text-xs sm:text-[11px] font-mono font-bold min-h-[34px] cursor-pointer transition-colors ${pingSource==='router'?'bg-white/[0.2] text-white':'text-[#A1A7B3] hover:text-white'}`}>Roteador</button>
          </div>
          <div className="text-right hidden sm:block bg-white/[0.05] px-3 py-1.5 rounded-xl border border-white/[0.12]">
            <span className="text-[10px] text-[#A1A7B3] block font-mono font-bold uppercase tracking-wider">Último ping</span>
            <span className="text-xs text-[#F3F4F6] font-mono font-bold tabular-nums">{lastCheck}</span>
          </div>
          <button
            onClick={() => loadPing(true)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] border border-white/[0.14] rounded-xl text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Atualizar ping</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#FCA5A5] text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {errorMsg}
        </div>
      )}

      {/* Controle do traceroute (manual) */}
      <div className={`${cardBase} p-3.5 sm:p-5 space-y-3`}>
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
            <Play className="w-4 h-4 text-[#E5E7EB]" />
          </div>
          <div>
            <h3 className="text-xs font-bold font-title text-[#F3F4F6]">Executar traceroute (manual)</h3>
            <span className="text-[10px] text-[#A1A7B3] font-mono">Escolha um alvo ou digite um IP/host e clique em Rastrear</span>
          </div>
        </div>
        <div className="flex flex-col lg:flex-row gap-2.5 lg:items-end">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono font-bold text-[#A1A7B3] uppercase tracking-wider">Alvo sugerido</label>
              <select
                value={selectedHost}
                onChange={(e) => setSelectedHost(e.target.value)}
                className="text-base sm:text-xs min-h-[44px] sm:min-h-[38px] font-mono font-semibold bg-[#1F242C] border border-white/[0.14] text-[#F3F4F6] rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-white/25"
                aria-label="Destino do traceroute"
              >
                {targets.length > 0 ? targets.map(t => (
                  <option key={t.id} value={t.host}>{t.name} ({t.host})</option>
                )) : (
                  <>
                    <option value="1.1.1.1">Cloudflare DNS (1.1.1.1)</option>
                    <option value="8.8.8.8">Google DNS (8.8.8.8)</option>
                    <option value="9.9.9.9">Quad9 DNS (9.9.9.9)</option>
                    <option value="200.160.2.3">NIC.br (200.160.2.3)</option>
                    <option value="192.168.100.1">Gateway Local (192.168.100.1)</option>
                  </>
                )}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono font-bold text-[#A1A7B3] uppercase tracking-wider">IP/Host personalizado</label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Globe className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customHost}
                    onChange={(e) => setCustomHost(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleRunTrace(); }}
                    placeholder="ex: 8.8.8.8, 1.1.1.1 ou google.com"
                    className="w-full pl-8 pr-2.5 py-2 min-h-[44px] sm:min-h-[38px] text-base sm:text-xs font-mono font-semibold bg-white/[0.06] border border-white/[0.14] text-[#F3F4F6] rounded-xl focus:outline-none focus:ring-2 focus:ring-white/25 placeholder-[#9CA3AF]/60"
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRunTrace}
              disabled={isTracing || !effectiveHost}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-[38px] bg-white/[0.18] hover:bg-white/[0.26] text-white border border-white/[0.26] rounded-xl text-xs font-bold transition-colors disabled:opacity-50 min-w-[140px] cursor-pointer glass-press"
            >
              {isTracing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Route className="w-4 h-4" />}
              <span>{isTracing ? 'Rastreando...' : 'Rastrear rota'}</span>
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono text-[#A1A7B3] flex-wrap gap-2 pt-1 border-t border-white/[0.1]">
          <span>Alvo atual: <strong className="text-[#F3F4F6]">{traceTarget || effectiveHost || '—'}</strong> {customHost.trim() ? '(personalizado)' : '(sugerido)'}</span>
          <span>3 probes por salto • DNS reverso • até 30 saltos • stream em tempo real</span>
        </div>
      </div>

      {/* Estatísticas rápidas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className={`${cardBase} p-3.5`}>
          <span className="text-[10px] font-sans font-bold text-[#A1A7B3] uppercase tracking-wider block">Latência média ({pingSource === 'router' ? 'roteador' : 'externa'})</span>
          <div className="text-xl font-mono font-black text-[#F3F4F6] mt-0.5 tabular-nums">{data?.average_ms != null ? `${data.average_ms} ms` : '--'}</div>
          <span className="text-[10px] text-[#9CA3AF] font-mono">
            {pingStats.avg != null ? `janela ${pingStats.samples}: ${pingStats.avg} ms` : `${pingStats.samples} amostras`}
          </span>
        </div>
        <div className="p-3.5 bg-[#22C55E]/10 backdrop-blur-md border border-[#22C55E]/30 rounded-2xl">
          <span className="text-[10px] font-sans font-bold text-[#34D399] uppercase tracking-wider block">Melhor (mín)</span>
          <div className="text-xl font-mono font-black text-[#6EE7B7] mt-0.5 tabular-nums">{pingStats.min !== null ? `${pingStats.min} ms` : '--'}</div>
          <span className="text-[10px] text-[#34D399]/80 font-mono">menor RTT em {pingStats.samples} amostras</span>
        </div>
        <div className="p-3.5 bg-[#F59E0B]/10 backdrop-blur-md border border-[#F59E0B]/30 rounded-2xl">
          <span className="text-[10px] font-sans font-bold text-[#FBBF24] uppercase tracking-wider block">Pico (máx)</span>
          <div className="text-xl font-mono font-black text-[#FDE68A] mt-0.5 tabular-nums">{pingStats.max !== null ? `${pingStats.max} ms` : '--'}</div>
          <span className="text-[10px] text-[#A1A7B3] font-mono">maior RTT em {pingStats.samples} amostras</span>
        </div>
        <div className={`${cardBase} p-3.5`}>
          <span className="text-[10px] font-sans font-bold text-[#A1A7B3] uppercase tracking-wider block">Perda média (alvos)</span>
          <div className={`text-xl font-mono font-black mt-0.5 tabular-nums ${pingStats.samples === 0 ? 'text-[#9CA3AF]' : pingStats.packetLoss === 0 ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
            {pingStats.samples > 0 ? `${pingStats.packetLoss}%` : '--'}
          </div>
          <span className="text-[10px] text-[#9CA3AF] font-mono">
            {pingStats.samples > 0 ? `última coleta: ${pingStats.latestLoss}% de falha` : 'aguardando amostras'}
          </span>
        </div>
      </div>

      {/* Path Trace */}
      <div className={`${cardBase} p-3.5 sm:p-5 space-y-4`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/[0.1]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <MapPin className="w-4 h-4 text-[#60A5FA]" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-title text-[#F3F4F6]">Rota dos pacotes (traceroute)</h3>
              <span className="text-[10px] text-[#A1A7B3] font-mono">Saltos aparecem em tempo real quando você executa • origem: samuelserver</span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[10px] font-mono px-2.5 py-1 rounded-full border ${isTracing ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35' : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12]'}`}>
              {isTracing ? `Rastreando... ${hops.length} salto(s)` : traceStatus === 'idle' ? 'Aguardando execução' : `Atualizado: ${traceUpdated}`}
            </span>
          </div>
        </div>

        {traceError && (
          <div className="p-2.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FDE68A] text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> {traceError}
          </div>
        )}

        {/* Mapa visual da rota */}
        <div className="relative rounded-xl border border-white/[0.1] bg-white/[0.03] p-3 sm:p-5 overflow-x-auto">
          {traceStatus === 'idle' && hops.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-[#A1A7B3] font-mono text-xs gap-2 text-center">
              <Route className="w-8 h-8 text-[#E5E7EB]/50" />
              <span className="font-bold text-[#F3F4F6]">Nenhum traceroute executado</span>
              <span>Digite ou selecione um destino e clique em <strong>Rastrear rota</strong> para ver os saltos em tempo real.</span>
            </div>
          ) : isTracing && hops.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-[#A1A7B3] font-mono text-xs gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-[#E5E7EB]" />
              <span>Iniciando rastreamento até {traceTarget || effectiveHost}...</span>
              <span className="text-[10px]">Os saltos aparecerão conforme forem descobertos</span>
            </div>
          ) : hops.length === 0 ? (
            <div className="py-8 text-center text-xs font-mono text-[#A1A7B3]">Nenhum salto retornado. Tente rastrear novamente.</div>
          ) : (
            <div className="min-w-0">
              {/* origem */}
              <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap sm:flex-nowrap">
                <div className="flex flex-col items-center w-9 sm:w-10 shrink-0">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/[0.18] border border-white/[0.3] flex items-center justify-center z-10">
                    <Server className="w-4 h-4 text-white" />
                  </div>
                  <div className="w-1 h-6 bg-white/[0.15] relative overflow-hidden">
                    <div className="absolute left-0 right-0 h-3 bg-[#60A5FA] rounded-sm animate-bounce" style={{ animationDuration: '1.2s' }} />
                  </div>
                </div>
                <div className="flex-1 min-w-0 pb-3 sm:pb-4">
                  <div className="text-xs font-bold text-[#F3F4F6]">Origem • samuelserver</div>
                  <div className="text-[11px] font-mono text-[#A1A7B3] break-all">Este servidor → destino {traceTarget || effectiveHost}</div>
                </div>
                <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${isTracing ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35' : 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'}`}>
                  {isTracing ? 'EM ROTA' : traceReached ? 'ALCANÇADO' : traceStatus === 'error' ? 'ERRO' : 'CONCLUÍDO'}
                </span>
              </div>

              {/* saltos */}
              {hops.map((hop, idx) => {
                const tone = hopTone(hop);
                const isLast = idx === hops.length - 1;
                const isDest = hop.host === (traceTarget || effectiveHost) || (traceReached === true && isLast && hop.host !== '???');
                const isTimeout = hop.host === '???' || hop.loss >= 100;
                const showPulse = isLast && isTracing;
                return (
                  <div key={`${hop.count}-${idx}`} className="flex items-stretch gap-3">
                    <div className="flex flex-col items-center w-10 shrink-0">
                      <div className={`w-9 h-9 rounded-full border ${tone.ring} flex items-center justify-center z-10 relative transition-all`}>
                        {isDest ? <Target className="w-4 h-4 text-white" /> : <span className="text-[11px] font-mono font-black text-[#F3F4F6]">{hop.count}</span>}
                        {(!isTimeout || showPulse) && (
                          <span className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-[#121418] ${showPulse ? 'bg-[#60A5FA]' : 'bg-[#34D399]'} animate-ping`} style={{ animationDuration: `${1.5 + idx * 0.1}s` }} />
                        )}
                      </div>
                      {(!isLast || isTracing) && (
                        <div className="w-1 flex-1 min-h-[28px] bg-white/[0.12] relative overflow-hidden">
                          <div className="absolute left-0 right-0 h-3 rounded-sm" style={{ backgroundColor: tone.line, animation: `trace-packet 1.4s linear infinite`, animationDelay: `${idx * 0.15}s`, opacity: 0.9 }} />
                        </div>
                      )}
                    </div>
                    <div className={`flex-1 ${(!isLast || isTracing) ? 'pb-3' : ''}`}>
                      <div className={`p-2.5 rounded-xl border border-white/[0.12] bg-white/[0.045] ${isDest ? 'ring-2 ring-white/40' : ''}`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-[#F3F4F6]">Salto {hop.count}</span>
                              <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${tone.ring} ${tone.text}`}>{isTimeout ? 'TIMEOUT' : tone.label}</span>
                              {isDest && <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-white/[0.3] bg-white/[0.2] text-white">DESTINO</span>}
                              {showPulse && <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border border-[#3B82F6]/40 bg-[#3B82F6]/20 text-[#93C5FD]">NOVO</span>}
                            </div>
                            <div className="text-[11px] font-mono font-semibold text-[#F3F4F6] break-all mt-0.5">{isTimeout ? '* * * (sem resposta neste salto)' : hop.host}</div>
                            {!isTimeout && hop.rdns && <div className="text-[10px] font-mono text-[#A1A7B3] break-all">{hop.rdns}</div>}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] font-mono shrink-0 flex-wrap justify-start sm:justify-end">
                            <div className="text-left sm:text-right">
                              <div className="text-[#A1A7B3] text-[10px]">média</div>
                              <div className="font-bold text-[#F3F4F6] tabular-nums">{isTimeout ? '--' : `${(hop.avg || hop.last || 0).toFixed(1)} ms`}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[#A1A7B3] text-[10px]">melhor/pior</div>
                              <div className="font-bold text-[#F3F4F6] tabular-nums">{isTimeout ? '--' : `${(hop.best || 0).toFixed(1)}/${(hop.wrst || 0).toFixed(1)}`}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[#A1A7B3] text-[10px]">perda</div>
                              <div className={`font-bold tabular-nums ${hop.loss > 0 ? 'text-[#F87171]' : 'text-[#34D399]'}`}>{Math.round(hop.loss)}%</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[#A1A7B3] text-[10px]">probes</div>
                              <div className="font-bold text-[#F3F4F6] tabular-nums">{hop.sent ?? (isTimeout ? 0 : 1)}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {isTracing && (
                <div className="flex items-center gap-3 mt-1">
                  <div className="flex flex-col items-center w-10 shrink-0">
                    <div className="w-9 h-9 rounded-full border border-dashed border-[#60A5FA]/50 bg-[#3B82F6]/15 flex items-center justify-center">
                      <RefreshCw className="w-4 h-4 text-[#60A5FA] animate-spin" />
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-[#93C5FD] font-semibold">Aguardando próximo salto...</div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono text-[#A1A7B3] flex-wrap gap-2">
          <span className="flex items-center gap-1.5"><Wifi className="w-3.5 h-3.5 text-[#34D399]" /> Sondagem ICMP progressiva (TTL incremental), múltiplos probes e DNS reverso</span>
          <span>Fonte: <strong className="text-[#F3F4F6]">{traceSource || 'stream'}</strong>{isTracing ? ' • em andamento...' : traceReached === true ? ' • destino alcançado' : ''}</span>
        </div>
      </div>

      {/* Tabela detalhada de saltos */}
      <div className={`${cardBase} p-3.5 sm:p-5`}>
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1] mb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Activity className="w-3.5 h-3.5 text-[#E5E7EB]" />
            </div>
            <h3 className="text-xs font-bold font-title text-[#F3F4F6]">Detalhes por salto (RTT real)</h3>
          </div>
          <span className="text-xs font-mono font-bold text-[#F3F4F6] bg-white/[0.08] px-2.5 py-0.5 rounded-full border border-white/[0.14] tabular-nums">{hops.length} salto(s){isTracing ? '...' : ''}</span>
        </div>
        <div className="overflow-x-auto border border-white/[0.12] rounded-xl">
          <table className="w-full min-w-[680px] text-left text-xs text-[#F3F4F6]">
            <thead className="bg-white/[0.06] text-[#E5E7EB] border-b border-white/[0.1] font-sans font-bold whitespace-nowrap">
              <tr>
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">Host / IP</th>
                <th className="py-2.5 px-3">DNS reverso</th>
                <th className="py-2.5 px-3 text-right">Probes</th>
                <th className="py-2.5 px-3 text-right">Perda</th>
                <th className="py-2.5 px-3 text-right">Último</th>
                <th className="py-2.5 px-3 text-right">Média</th>
                <th className="py-2.5 px-3 text-right">Melhor</th>
                <th className="py-2.5 px-3 text-right">Pior</th>
                <th className="py-2.5 px-3 text-right">Desvio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08] font-mono">
              {hops.length === 0 ? (
                <tr><td colSpan={10} className="py-8 text-center text-[#9CA3AF] font-sans font-semibold">{isTracing ? 'Rastreando...' : traceStatus === 'idle' ? 'Execute o traceroute para ver os dados.' : 'Sem dados de rota.'}</td></tr>
              ) : hops.map((h, i) => {
                const isTimeout = h.host === '???' || h.loss >= 100;
                return (
                  <tr key={i} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-2.5 px-3 font-bold">{h.count}</td>
                    <td className="py-2.5 px-3 font-semibold break-all">{isTimeout ? '* * *' : h.host}</td>
                    <td className="py-2.5 px-3 text-[#A1A7B3] break-all text-[11px]">{isTimeout ? '—' : (h.rdns || '—')}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{h.sent ?? (isTimeout ? 0 : 1)}</td>
                    <td className={`py-2.5 px-3 text-right font-bold ${h.loss > 0 ? 'text-[#F87171]' : 'text-[#34D399]'}`}>{Math.round(h.loss)}%</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{isTimeout ? '--' : (h.last || h.avg || 0).toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-bold">{isTimeout ? '--' : (h.avg || h.last || 0).toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#34D399]">{isTimeout ? '--' : (h.best || h.avg || h.last || 0).toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#FBBF24]">{isTimeout ? '--' : (h.wrst || h.avg || h.last || 0).toFixed(1)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#A1A7B3]">{isTimeout ? '--' : (h.stdev || 0).toFixed(1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Alvos de ping */}
      <div className={`${cardBase} p-3.5 sm:p-5`}>
        <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1] mb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Crosshair className="w-3.5 h-3.5 text-[#E5E7EB]" />
            </div>
            <h3 className="text-xs font-bold font-title text-[#F3F4F6]">Alvos de ping (RTT direto)</h3>
          </div>
          <span className="text-xs font-mono font-bold text-[#F3F4F6] bg-white/[0.08] px-2.5 py-0.5 rounded-full border border-white/[0.14] tabular-nums">{targets.length} destinos</span>
        </div>
        <div className="overflow-x-auto border border-white/[0.12] rounded-xl">
          <table className="w-full min-w-[540px] text-left text-xs text-[#F3F4F6]">
            <thead className="bg-white/[0.06] text-[#E5E7EB] border-b border-white/[0.1] font-sans font-bold whitespace-nowrap">
              <tr>
                <th className="py-2.5 px-3">Serviço / alvo</th>
                <th className="py-2.5 px-3">Endereço</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Latência</th>
                <th className="py-2.5 px-3 text-right">Qualidade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08] font-mono">
              {targets.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-[#9CA3AF] font-sans font-semibold">{loading ? 'Medindo...' : 'Sem alvos.'}</td></tr>
              ) : targets.map((t) => {
                const badge = getQualityBadge(t.quality);
                return (
                  <tr key={t.id} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-2.5 px-3 font-bold font-sans">{t.name}</td>
                    <td className="py-2.5 px-3 text-[#A1A7B3] font-semibold tabular-nums">{t.host}</td>
                    <td className="py-2.5 px-3 font-sans"><span className={`text-[11px] px-2.5 py-0.5 rounded-full font-mono font-bold border ${t.type === 'local' ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' : 'bg-white/[0.08] text-[#D1D5DB] border-white/[0.14]'}`}>{t.type === 'local' ? 'Rede local' : 'Internet'}</span></td>
                    <td className="py-2.5 px-3 font-sans">
                      {t.status === 'ONLINE' ? (
                        <span className="inline-flex items-center gap-1.5 text-[#34D399] font-bold text-xs"><CheckCircle2 className="w-4 h-4" />Online</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[#F87171] font-bold text-xs"><AlertTriangle className="w-4 h-4" />Inacessível</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums">{t.pingMs != null ? `${t.pingMs} ms` : '--'}</td>
                    <td className="py-2.5 px-3 text-right font-sans">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold ${badge.bg}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />{t.quality}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
