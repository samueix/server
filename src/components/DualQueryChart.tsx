import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Clock, Activity } from 'lucide-react';
import { getAuthHeaders } from '../services/authService';

interface HistoryPoint { ts: number; deltaQueries: number; deltaBlocked: number; }
interface DualQueryChartProps {
  height?: number;
}

interface ChartPoint {
  ts: number;
  startTs: number;
  endTs: number;
  allowed: number;
  blocked: number;
  total: number;
}

const MIN_MS = 15 * 60 * 1000;
const DEFAULT_WINDOW_MS = 24 * 3600 * 1000;
const MAX_WINDOW_MS = 7 * 24 * 3600 * 1000;
const MAX_RENDER_POINTS = 72;
const PLOT_WIDTH = 800;

function generateMonotonePath(coords: [number, number][], minY: number, maxY: number, svgWidth: number): string {
  const n = coords.length;
  if (n === 0) return '';
  if (n === 1) {
    const y = Math.max(minY, Math.min(maxY, coords[0][1]));
    return `M 0 ${y.toFixed(1)} L ${svgWidth} ${y.toFixed(1)}`;
  }
  if (n === 2) {
    return `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)} L ${coords[1][0].toFixed(1)} ${coords[1][1].toFixed(1)}`;
  }

  // Fritsch-Carlson monotone cubic interpolation (sem overshoot abaixo do zero)
  const dx: number[] = new Array(n - 1);
  const slopes: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-6, coords[i + 1][0] - coords[i][0]);
    slopes[i] = (coords[i + 1][1] - coords[i][1]) / dx[i];
  }

  const tangents: number[] = new Array(n);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const s0 = slopes[i - 1];
    const s1 = slopes[i];
    if (s0 === 0 || s1 === 0 || (s0 > 0) !== (s1 > 0)) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
    }
  }

  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));
  let path = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const x1 = coords[i][0];
    const y1 = coords[i][1];
    const x2 = coords[i + 1][0];
    const y2 = coords[i + 1][1];
    const h = dx[i] / 3;
    const cp1x = x1 + h;
    const cp1y = clampY(y1 + tangents[i] * h);
    const cp2x = x2 - h;
    const cp2y = clampY(y2 - tangents[i + 1] * h);
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return path;
}

function computeNiceStep(maxValue: number, ticks: number): number {
  if (!Number.isFinite(maxValue) || maxValue <= 0) return 1;
  const rough = maxValue / ticks;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow;
  const niceFrac = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10;
  return niceFrac * pow;
}

function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('pt-BR');
}

function fmtCompact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}M`;
  if (value >= 1000) return `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
  if (Number.isInteger(value)) return value.toLocaleString('pt-BR');
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function fmtDuration(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`;
  const d = Math.floor(h / 24);
  const rh = h % 24;
  return rh ? `${d} d ${rh} h` : `${d} d`;
}

export const DualQueryChart: React.FC<DualQueryChartProps> = ({ height = 240 }) => {
  const initialNow = useRef(Date.now()).current;
  const [windowStart, setWindowStart] = useState<number>(initialNow - DEFAULT_WINDOW_MS);
  const [windowEnd, setWindowEnd] = useState<number>(initialNow);
  const [nowTs, setNowTs] = useState<number>(initialNow);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);
  const [intervalMs, setIntervalMs] = useState<number>(60000);
  const [drag, setDrag] = useState<null | { mode: 'start' | 'end' | 'pan'; originX: number; start0: number; end0: number }>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (drag) return;
    let mounted = true;
    const load = async (advanceLive = false) => {
      try {
        const now = Date.now();
        let reqStart = windowStart;
        let reqEnd = windowEnd;

        if (advanceLive && nowTs - windowEnd < 90000) {
          const span = Math.max(MIN_MS, windowEnd - windowStart);
          reqEnd = now;
          reqStart = Math.max(now - MAX_WINDOW_MS, now - span);
          if (mounted) {
            setNowTs(now);
            setWindowStart(reqStart);
            setWindowEnd(reqEnd);
          }
          return;
        }

        const res = await fetch(
          `/api/adguard/history?from=${Math.floor(reqStart)}&to=${Math.floor(reqEnd)}`,
          { headers: { ...getAuthHeaders() } }
        );
        if (!res.ok) {
          if (mounted) setLoadError(`HTTP ${res.status}`);
          return;
        }
        const data = await res.json();
        if (mounted && Array.isArray(data.points)) {
          setHistory(data.points);
          setLoadError(null);
          if (Number.isFinite(Number(data.intervalMs)) && Number(data.intervalMs) > 0) {
            setIntervalMs(Number(data.intervalMs));
          }
          setNowTs(Date.now());
        }
      } catch (e: any) {
        if (mounted) setLoadError(e?.message || 'Erro de rede');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load(false);
    const id = setInterval(() => load(true), 60000);
    return () => { mounted = false; clearInterval(id); };
  }, [windowStart, windowEnd, drag, reloadTick]);

  // Agrupa buckets quando há pontos demais para manter o gráfico legível
  const { points, groupSize, pointIntervalMs } = useMemo(() => {
    const baseMs = Math.max(60000, intervalMs);
    const n = history.length;
    if (n === 0) return { points: [] as ChartPoint[], groupSize: 1, pointIntervalMs: baseMs };
    const cap = (v: number) => (Number.isFinite(v) && v >= 0 ? Math.min(v, 500000) : 0);
    const g = Math.max(1, Math.ceil(n / MAX_RENDER_POINTS));
    const out: ChartPoint[] = [];
    for (let i = 0; i < n; i += g) {
      const chunk = history.slice(i, i + g);
      let totalQ = 0;
      let totalB = 0;
      for (const p of chunk) {
        const q = cap(Number(p.deltaQueries || 0));
        const b = Math.min(q, cap(Number(p.deltaBlocked || 0)));
        totalQ += q;
        totalB += b;
      }
      const lastTs = Number(chunk[chunk.length - 1]?.ts) || Date.now();
      const firstTs = Number(chunk[0]?.ts) || lastTs;
      out.push({
        ts: lastTs,
        startTs: firstTs - baseMs,
        endTs: lastTs,
        allowed: Math.max(0, totalQ - totalB),
        blocked: Math.min(totalQ, totalB),
        total: totalQ,
      });
    }
    return { points: out, groupSize: g, pointIntervalMs: baseMs * g };
  }, [history, intervalMs]);

  const length = points.length;
  const totals = useMemo(() => {
    let allowed = 0;
    let blocked = 0;
    for (const p of points) {
      allowed += p.allowed;
      blocked += p.blocked;
    }
    const total = allowed + blocked;
    return {
      allowed: Math.round(allowed),
      blocked: Math.round(blocked),
      total: Math.round(total),
      blockedPct: total > 0 ? (blocked / total) * 100 : 0,
    };
  }, [points]);

  const timeLabels = useMemo(() => {
    const markers: { pct: number; label: string }[] = [];
    const steps = [0, 0.25, 0.5, 0.75, 1];
    const spanMs = Math.max(1, windowEnd - windowStart);
    const sameDay = spanMs <= 26 * 3600 * 1000 && new Date(windowStart).toDateString() === new Date(windowEnd).toDateString();
    const fmt = (d: Date) => sameDay
      ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    steps.forEach((pct) => {
      const targetTs = windowStart + pct * spanMs;
      markers.push({ pct, label: fmt(new Date(targetTs)) });
    });
    return markers;
  }, [windowStart, windowEnd]);

  // Geometria: margem interna superior/inferior para respiro das linhas
  const topY = 10;
  const baseY = height - 8;
  const plotHeight = Math.max(24, baseY - topY);

  const geometry = useMemo(() => {
    const n = points.length;
    const values: number[] = [];
    for (const p of points) { values.push(p.allowed, p.blocked); }
    const maxData = values.length ? Math.max(...values) : 0;
    const step = computeNiceStep(Math.max(maxData, 4), 4);
    const maxVal = step * 4;
    const toCoords = (getter: (p: ChartPoint) => number): [number, number][] =>
      points.map((p, idx) => {
        const x = n <= 1 ? 0 : (idx / (n - 1)) * PLOT_WIDTH;
        const norm = Math.max(0, Math.min(1, getter(p) / maxVal));
        return [x, baseY - norm * plotHeight];
      });
    const aCoords = toCoords((p) => p.allowed);
    const bCoords = toCoords((p) => p.blocked);
    const buildArea = (coords: [number, number][], line: string) => {
      if (!line || coords.length === 0) return '';
      if (n === 1) {
        return `M 0 ${coords[0][1].toFixed(1)} L ${PLOT_WIDTH} ${coords[0][1].toFixed(1)} L ${PLOT_WIDTH} ${baseY.toFixed(1)} L 0 ${baseY.toFixed(1)} Z`;
      }
      const first = coords[0];
      const last = coords[coords.length - 1];
      return `${line} L ${last[0].toFixed(1)} ${baseY.toFixed(1)} L ${first[0].toFixed(1)} ${baseY.toFixed(1)} Z`;
    };
    const aPath = generateMonotonePath(aCoords, topY, baseY, PLOT_WIDTH);
    const bPath = generateMonotonePath(bCoords, topY, baseY, PLOT_WIDTH);
    const yTicks = Array.from({ length: 5 }, (_, i) => ({
      value: step * i,
      y: baseY - (i / 4) * plotHeight,
    }));
    return {
      allowedCoords: aCoords,
      blockedCoords: bCoords,
      allowedPath: aPath,
      blockedPath: bPath,
      allowedArea: buildArea(aCoords, aPath),
      blockedArea: buildArea(bCoords, bPath),
      yTicks,
    };
  }, [points, baseY, topY, plotHeight]);

  const updateHoverFromClientX = (clientX: number) => {
    if (!containerRef.current || length <= 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const xRatio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(xRatio * (length - 1));
    setHoverIndex(idx);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => updateHoverFromClientX(e.clientX);
  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches && e.touches[0]) updateHoverFromClientX(e.touches[0].clientX);
  };
  const handleMouseLeave = () => setHoverIndex(null);

  const fmtFull = (ts: number) => new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fmtRange = (p: ChartPoint): string => {
    const s = new Date(p.startTs);
    const e = new Date(p.endTs);
    const time = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const sameDay = s.toDateString() === e.toDateString();
    if (sameDay) {
      return `${s.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${time(s)} – ${time(e)}`;
    }
    const full = (d: Date) => d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return `${full(s)} – ${full(e)}`;
  };

  const hoverPoint = hoverIndex !== null && points[hoverIndex] ? points[hoverIndex] : null;
  const hoverXPercent = hoverIndex !== null && length > 0 ? (hoverIndex / Math.max(1, length - 1)) * 100 : 0;
  const hoverAllowedYPercent = hoverPoint && geometry.allowedCoords[hoverIndex as number]
    ? (geometry.allowedCoords[hoverIndex as number][1] / height) * 100
    : null;
  const hoverBlockedYPercent = hoverPoint && geometry.blockedCoords[hoverIndex as number]
    ? (geometry.blockedCoords[hoverIndex as number][1] / height) * 100
    : null;
  const hoverBlockedPct = hoverPoint && hoverPoint.total > 0 ? ((hoverPoint.blocked / hoverPoint.total) * 100).toFixed(1) : '0,0';

  const clampWindow = (sMs: number, eMs: number) => {
    const now = Date.now();
    let e = Math.min(now, eMs);
    let s = Math.max(now - MAX_WINDOW_MS, sMs);
    if (e - s < MIN_MS) {
      if (eMs !== windowEnd) e = s + MIN_MS;
      else s = e - MIN_MS;
    }
    if (e > now) { s -= e - now; e = now; }
    if (s < now - MAX_WINDOW_MS) { e += (now - MAX_WINDOW_MS - s); s = now - MAX_WINDOW_MS; }
    s = Math.max(now - MAX_WINDOW_MS, Math.min(s, e - MIN_MS));
    e = Math.min(now, Math.max(e, s + MIN_MS));
    return { s, e };
  };

  const applyPreset = (durationMs: number) => {
    const now = Date.now();
    setNowTs(now);
    setWindowStart(now - Math.min(MAX_WINDOW_MS, durationMs));
    setWindowEnd(now);
  };

  const activePresetMs = (() => {
    const span = windowEnd - windowStart;
    const isAtLiveEdge = Math.abs(nowTs - windowEnd) < 120000;
    if (!isAtLiveEdge) return null;
    if (Math.abs(span - 3600 * 1000) < 120000) return 3600 * 1000;
    if (Math.abs(span - 6 * 3600 * 1000) < 180000) return 6 * 3600 * 1000;
    if (Math.abs(span - 24 * 3600 * 1000) < 300000) return 24 * 3600 * 1000;
    if (Math.abs(span - MAX_WINDOW_MS) < 600000) return MAX_WINDOW_MS;
    return null;
  })();

  const onSliderPointerDown = (mode: 'start' | 'end' | 'pan') => (ev: React.PointerEvent<HTMLDivElement>) => {
    ev.preventDefault();
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
    setDrag({ mode, originX: ev.clientX, start0: windowStart, end0: windowEnd });
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (ev: PointerEvent) => {
      const rect = sliderRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const dxMs = ((ev.clientX - drag.originX) / rect.width) * MAX_WINDOW_MS;
      let s = drag.start0;
      let e = drag.end0;
      if (drag.mode === 'pan') { s = drag.start0 + dxMs; e = drag.end0 + dxMs; }
      if (drag.mode === 'start') s = drag.start0 + dxMs;
      if (drag.mode === 'end') e = drag.end0 + dxMs;
      const c = clampWindow(s, e);
      setWindowStart(c.s);
      setWindowEnd(c.e);
    };
    const onUp = () => setDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [drag, windowStart, windowEnd]);

  const sliderMin = nowTs - MAX_WINDOW_MS;
  const leftPct = Math.max(0, Math.min(100, ((windowStart - sliderMin) / MAX_WINDOW_MS) * 100));
  const rightPct = Math.max(leftPct, Math.min(100, ((windowEnd - sliderMin) / MAX_WINDOW_MS) * 100));
  const spanLabel = fmtDuration(windowEnd - windowStart);
  const resLabel = fmtDuration(pointIntervalMs);
  const presets = [
    { label: '1h', ms: 3600 * 1000 },
    { label: '6h', ms: 6 * 3600 * 1000 },
    { label: '24h', ms: 24 * 3600 * 1000 },
    { label: '7d', ms: MAX_WINDOW_MS },
  ];

  return (
    <div className="w-full flex flex-col font-sans select-none">
      {/* Toolbar: legenda + presets */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between mb-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#34D399]" />
            <span className="text-[#A1A7B3]">Permitidas</span>
            <span className="font-mono font-semibold text-[#E5E7EB] tabular-nums">{fmtInt(totals.allowed)}</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-[3px] bg-[#F87171]" />
            <span className="text-[#A1A7B3]">Bloqueadas</span>
            <span className="font-mono font-semibold text-[#E5E7EB] tabular-nums">{fmtInt(totals.blocked)}</span>
            <span className="font-mono text-[11px] text-[#8B93A1] tabular-nums">{totals.blockedPct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span>
          </span>
          <span className="hidden md:inline-flex items-center gap-1.5 pl-4 border-l border-white/[0.08] text-[11px] font-mono text-[#8B93A1]">
            Total <span className="text-[#C4CAD4] tabular-nums">{fmtInt(totals.total)}</span>
          </span>
        </div>

        <div className="inline-flex items-center self-start sm:self-auto p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.07]">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p.ms)}
              className={`h-7 px-2.5 rounded-md text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                activePresetMs === p.ms
                  ? 'bg-white/[0.1] text-white'
                  : 'text-[#8B93A1] hover:text-[#E5E7EB]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Área do gráfico */}
      <div className="rounded-xl border border-white/[0.07] bg-[#0F1115]/70 p-2 sm:p-3">
        <div className="flex">
          {/* Eixo Y */}
          <div className="relative w-10 sm:w-12 shrink-0" style={{ height: `${height}px` }}>
            {geometry.yTicks.map((t) => (
              <span
                key={t.value}
                className="absolute right-2 -translate-y-1/2 text-[10px] font-mono text-[#7F8794] tabular-nums leading-none"
                style={{ top: `${(t.y / height) * 100}%` }}
              >
                {fmtCompact(t.value)}
              </span>
            ))}
          </div>

          {/* Plot */}
          <div
            ref={containerRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onTouchStart={handleTouchMove}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleMouseLeave}
            className="relative flex-1 min-w-0 cursor-crosshair touch-pan-y"
            style={{ height: `${height}px` }}
          >
            <svg viewBox={`0 0 ${PLOT_WIDTH} ${height}`} preserveAspectRatio="none" className="w-full h-full block overflow-visible" role="img" aria-label="Histórico de consultas DNS permitidas e bloqueadas">
              <defs>
                <linearGradient id="aqAllowedFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#34D399" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="aqBlockedFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F87171" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#F87171" stopOpacity="0" />
                </linearGradient>
              </defs>
              {geometry.yTicks.map((t, i) => (
                <line
                  key={t.value}
                  x1="0"
                  y1={t.y}
                  x2={PLOT_WIDTH}
                  y2={t.y}
                  stroke="#FFFFFF"
                  strokeOpacity={i === 0 ? 0.14 : 0.055}
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {geometry.blockedArea && <path d={geometry.blockedArea} fill="url(#aqBlockedFill)" />}
              {geometry.allowedArea && <path d={geometry.allowedArea} fill="url(#aqAllowedFill)" />}
              {geometry.blockedPath && (
                <path d={geometry.blockedPath} fill="none" stroke="#F87171" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              )}
              {geometry.allowedPath && (
                <path d={geometry.allowedPath} fill="none" stroke="#34D399" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              )}
            </svg>

            {length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center px-3 text-center">
                {loading ? (
                  <span className="text-xs font-mono text-[#8B93A1]">Carregando histórico DNS...</span>
                ) : loadError ? (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs font-mono text-[#FCA5A5]">
                    <span>Erro ao carregar histórico ({loadError})</span>
                    <button
                      type="button"
                      onClick={() => { setLoading(true); setReloadTick((t) => t + 1); }}
                      className="underline text-white font-semibold cursor-pointer"
                    >
                      Tentar novamente
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-mono text-[#8B93A1]">Sem consultas registradas neste intervalo</span>
                )}
              </div>
            )}

            {hoverPoint && (
              <>
                <div
                  className="absolute top-0 bottom-0 w-px bg-white/20 pointer-events-none"
                  style={{ left: `${hoverXPercent}%` }}
                />
                {hoverAllowedYPercent !== null && (
                  <div
                    className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full bg-[#34D399] ring-2 ring-[#101216] pointer-events-none"
                    style={{ left: `${hoverXPercent}%`, top: `${hoverAllowedYPercent}%` }}
                  />
                )}
                {hoverBlockedYPercent !== null && (
                  <div
                    className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full bg-[#F87171] ring-2 ring-[#101216] pointer-events-none"
                    style={{ left: `${hoverXPercent}%`, top: `${hoverBlockedYPercent}%` }}
                  />
                )}

                <div
                  className="absolute top-2 z-20 pointer-events-none"
                  style={{
                    left: `${hoverXPercent}%`,
                    transform: hoverXPercent < 28 ? 'translateX(10px)' : hoverXPercent > 72 ? 'translateX(calc(-100% - 10px))' : 'translateX(-50%)',
                  }}
                >
                  <div className="min-w-[196px] rounded-lg border border-white/[0.09] bg-[#14171C] px-3 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)] text-xs font-mono">
                    <div className="flex items-center gap-1.5 pb-2 mb-2 border-b border-white/[0.07] text-[11px] font-medium text-[#E5E7EB] whitespace-nowrap">
                      <Clock className="w-3 h-3 text-[#8B93A1] shrink-0" />
                      <span>{fmtRange(hoverPoint)}</span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-4 text-[11px]">
                        <span className="flex items-center gap-1.5 text-[#A1A7B3]">
                          <span className="w-1.5 h-1.5 rounded-[2px] bg-[#34D399]" />Permitidas
                        </span>
                        <span className="tabular-nums font-semibold text-[#E5E7EB]">{fmtInt(hoverPoint.allowed)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 text-[11px]">
                        <span className="flex items-center gap-1.5 text-[#A1A7B3]">
                          <span className="w-1.5 h-1.5 rounded-[2px] bg-[#F87171]" />Bloqueadas
                        </span>
                        <span className="tabular-nums font-semibold text-[#E5E7EB]">{fmtInt(hoverPoint.blocked)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 pt-2 mt-2 border-t border-white/[0.07] text-[11px]">
                        <span className="text-[#8B93A1]">Total <span className="text-[#E5E7EB] font-semibold">{fmtInt(hoverPoint.total)}</span></span>
                        <span className="text-[#FCA5A5]">{hoverBlockedPct}% bloq.</span>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Eixo X */}
        <div className="flex mt-1.5">
          <div className="w-10 sm:w-12 shrink-0" />
          <div className="flex-1 flex items-center justify-between gap-1 text-[10px] font-mono text-[#7F8794] tabular-nums px-0.5">
            {timeLabels.map((tl, i) => (
              <span key={i} className={`truncate ${i === 1 || i === 3 ? 'hidden sm:inline' : ''}`}>
                {tl.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Rodapé: janela, resolução e slider */}
      <div className="mt-3 pt-3 border-t border-white/[0.07]">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono">
          <span className="flex items-center gap-2 min-w-0 flex-wrap">
            <Activity className="w-3.5 h-3.5 text-[#8B93A1] shrink-0" />
            <span className="text-[#C4CAD4] tabular-nums">{fmtFull(windowStart)} → {fmtFull(windowEnd)}</span>
            <span className="px-1.5 py-px rounded bg-white/[0.05] border border-white/[0.07] text-[10px] text-[#A1A7B3]">{spanLabel}</span>
          </span>
          <span className="text-[#7F8794]">
            {groupSize > 1 ? `Pontos agrupados de ${resLabel}` : `Resolução ${resLabel}`}
          </span>
        </div>

        <div ref={sliderRef} className="relative h-8 mt-2 touch-none select-none">
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-white/[0.06]" />
          <div
            className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-[#93C5FD]/45 hover:bg-[#93C5FD]/60 cursor-grab active:cursor-grabbing transition-colors"
            style={{ left: `${leftPct}%`, width: `${Math.max(0.5, rightPct - leftPct)}%` }}
            onPointerDown={onSliderPointerDown('pan')}
            title="Arraste para mover a janela"
          />
          {(['start', 'end'] as const).map((mode) => {
            const pct = mode === 'start' ? leftPct : rightPct;
            return (
              <div
                key={mode}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-8 flex items-center justify-center cursor-ew-resize touch-none"
                style={{ left: `${pct}%` }}
                onPointerDown={onSliderPointerDown(mode)}
                title={mode === 'start' ? 'Início da janela' : 'Fim da janela'}
              >
                <span className="w-3 h-3 rounded-full bg-[#E5E7EB] border border-[#0F1115] shadow-[0_1px_3px_rgba(0,0,0,0.5)]" />
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] font-mono text-[#7F8794] tabular-nums">
          <span>{fmtFull(sliderMin)}</span>
          <span>{fmtFull(nowTs)}</span>
        </div>
      </div>
    </div>
  );
};
