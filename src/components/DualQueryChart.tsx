import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Clock, Activity } from 'lucide-react';
import { getAuthHeaders } from '../services/authService';

interface HistoryPoint { ts: number; deltaQueries: number; deltaBlocked: number; }
interface DualQueryChartProps {
  height?: number;
}

const MIN_MS = 15 * 60 * 1000;
const DEFAULT_WINDOW_MS = 24 * 3600 * 1000;
const MAX_WINDOW_MS = 7 * 24 * 3600 * 1000;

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

  // Fritsch-Carlson monotone cubic interpolation (sem overshoot/undershoot abaixo do zero)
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

export const DualQueryChart: React.FC<DualQueryChartProps> = ({ height = 240 }) => {
  const initialNow = useRef(Date.now()).current;
  const [windowStart, setWindowStart] = useState<number>(initialNow - DEFAULT_WINDOW_MS);
  const [windowEnd, setWindowEnd] = useState<number>(initialNow);
  const [nowTs, setNowTs] = useState<number>(initialNow);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [intervalMs, setIntervalMs] = useState<number>(60000);
  const [drag, setDrag] = useState<null | { mode: 'start' | 'end' | 'pan'; originX: number; start0: number; end0: number }>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const gradAllowedId = useMemo(() => `adguard-allowed-${Math.random().toString(36).slice(2, 8)}`, []);
  const gradBlockedId = useMemo(() => `adguard-blocked-${Math.random().toString(36).slice(2, 8)}`, []);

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
        if (!res.ok) return;
        const data = await res.json();
        if (mounted && Array.isArray(data.points)) {
          setHistory(data.points);
          if (Number.isFinite(Number(data.intervalMs)) && Number(data.intervalMs) > 0) {
            setIntervalMs(Number(data.intervalMs));
          }
          setNowTs(Date.now());
        }
      } catch {}
    };
    load(false);
    const id = setInterval(() => load(true), 60000);
    return () => { mounted = false; clearInterval(id); };
  }, [windowStart, windowEnd, drag]);

  const { rawAllowed, rawBlocked, length, bucketDates } = useMemo(() => {
    const cap = (n: number) => (Number.isFinite(n) && n >= 0 ? Math.min(n, 500000) : 0);
    const a = history.map(p => {
      const total = cap(Number(p.deltaQueries || 0));
      const blocked = Math.min(total, cap(Number(p.deltaBlocked || 0)));
      return Math.max(0, total - blocked);
    });
    const b = history.map(p => {
      const total = cap(Number(p.deltaQueries || 0));
      return Math.min(total, cap(Number(p.deltaBlocked || 0)));
    });
    const dates = history.map(p => new Date(Number(p.ts) || Date.now()));
    return { rawAllowed: a, rawBlocked: b, length: a.length, bucketDates: dates };
  }, [history]);

  const statsAllowed = useMemo(() => {
    const cur = Math.round(rawAllowed[rawAllowed.length - 1] ?? 0);
    const max = rawAllowed.length > 0 ? Math.round(Math.max(...rawAllowed)) : 0;
    const sum = Math.round(rawAllowed.reduce((acc, v) => acc + v, 0));
    return { cur, max, sum };
  }, [rawAllowed]);

  const statsBlocked = useMemo(() => {
    const cur = Math.round(rawBlocked[rawBlocked.length - 1] ?? 0);
    const max = rawBlocked.length > 0 ? Math.round(Math.max(...rawBlocked)) : 0;
    const sum = Math.round(rawBlocked.reduce((acc, v) => acc + v, 0));
    return { cur, max, sum };
  }, [rawBlocked]);

  const timeLabels = useMemo(() => {
    const markers: { pct: number; label: string }[] = [];
    const count = Math.max(1, length);
    const steps = [0, 0.25, 0.5, 0.75, 1];
    const spanMs = windowEnd - windowStart;
    const sameDay = spanMs <= 26 * 3600 * 1000 && new Date(windowStart).toDateString() === new Date(windowEnd).toDateString();
    const fmt = (d: Date) => sameDay
      ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    steps.forEach((pct) => {
      const idx = Math.min(count - 1, Math.max(0, Math.round(pct * (count - 1))));
      const d = bucketDates[idx] || new Date(windowStart + pct * spanMs);
      markers.push({ pct, label: fmt(d) });
    });
    return markers;
  }, [length, bucketDates, windowStart, windowEnd]);

  // Geometria calibrada para nunca sobrepor linhas nos rótulos 0 e maxVal
  const paddingTop = 22;
  const paddingBottom = 24;
  const baseLineY = height - paddingBottom;

  const { allowedPath, blockedPath, allowedCoords, blockedCoords, maxVal, width } = useMemo(() => {
    const svgWidth = 800;
    const effectiveHeight = Math.max(24, baseLineY - paddingTop);

    const allValues = [...rawAllowed, ...rawBlocked];
    let computedMax = allValues.length > 0 ? Math.max(...allValues) : 0;
    computedMax = computedMax <= 0 ? 10 : Math.ceil(computedMax * 1.12);
    const range = computedMax || 1;

    const toCoords = (series: number[]): [number, number][] => {
      if (series.length === 0) return [];
      return series.map((val, idx) => {
        const x = (idx / Math.max(1, series.length - 1)) * svgWidth;
        const normalized = Math.max(0, Math.min(1, val / range));
        const y = baseLineY - normalized * effectiveHeight;
        return [x, y];
      });
    };

    const aCoords = toCoords(rawAllowed);
    const bCoords = toCoords(rawBlocked);

    return {
      allowedPath: generateMonotonePath(aCoords, paddingTop, baseLineY, svgWidth),
      blockedPath: generateMonotonePath(bCoords, paddingTop, baseLineY, svgWidth),
      allowedCoords: aCoords,
      blockedCoords: bCoords,
      maxVal: computedMax,
      width: svgWidth,
    };
  }, [rawAllowed, rawBlocked, baseLineY]);

  const updateHoverFromClientX = (clientX: number) => {
    if (!containerRef.current || length <= 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relativeX = clientX - rect.left;
    const xRatio = Math.max(0, Math.min(1, relativeX / rect.width));
    const idx = Math.round(xRatio * (length - 1));
    setHoverIndex(idx);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    updateHoverFromClientX(e.clientX);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches && e.touches[0]) {
      updateHoverFromClientX(e.touches[0].clientX);
    }
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
  };

  const stepMins = Math.max(1, Math.round(intervalMs / 60000));
  const resLabel = stepMins === 1 ? '1 min' : `${stepMins} min`;
  const fmtFull = (ts: number) => new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const rangeLabel = `${fmtFull(windowStart)} → ${fmtFull(windowEnd)} (${resLabel})`;

  const hoverTimeInfo = useMemo(() => {
    if (hoverIndex === null || length <= 0) return null;
    const d = bucketDates[hoverIndex];
    if (!d) return null;
    const hourFormatted = d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    return { hourFormatted };
  }, [hoverIndex, bucketDates, length]);

  const hoverAllowed = hoverIndex !== null && length > 0 ? Math.round(rawAllowed[hoverIndex] ?? 0) : null;
  const hoverBlocked = hoverIndex !== null && length > 0 ? Math.round(rawBlocked[hoverIndex] ?? 0) : null;
  const hoverTotal = hoverAllowed !== null && hoverBlocked !== null ? (hoverAllowed + hoverBlocked) : null;
  const hoverBlockedPercent = hoverTotal && hoverTotal > 0 ? ((hoverBlocked! / hoverTotal) * 100).toFixed(1) : '0.0';
  const hoverXPercent = hoverIndex !== null && length > 0 ? (hoverIndex / Math.max(1, length - 1)) * 100 : 0;

  const hoverAllowedYPercent =
    hoverIndex !== null && allowedCoords[hoverIndex]
      ? (allowedCoords[hoverIndex][1] / height) * 100
      : null;
  const hoverBlockedYPercent =
    hoverIndex !== null && blockedCoords[hoverIndex]
      ? (blockedCoords[hoverIndex][1] / height) * 100
      : null;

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
      const total = MAX_WINDOW_MS;
      const dxMs = ((ev.clientX - drag.originX) / rect.width) * total;
      let s = drag.start0; let e = drag.end0;
      if (drag.mode === 'pan') { s = drag.start0 + dxMs; e = drag.end0 + dxMs; }
      if (drag.mode === 'start') s = drag.start0 + dxMs;
      if (drag.mode === 'end') e = drag.end0 + dxMs;
      const c = clampWindow(s, e);
      setWindowStart(c.s); setWindowEnd(c.e);
    };
    const onUp = () => setDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [drag, windowStart, windowEnd]);

  const sliderMin = nowTs - MAX_WINDOW_MS;
  const leftPct = Math.max(0, Math.min(100, ((windowStart - sliderMin) / MAX_WINDOW_MS) * 100));
  const rightPct = Math.max(leftPct, Math.min(100, ((windowEnd - sliderMin) / MAX_WINDOW_MS) * 100));

  const gridY = (frac: number) => paddingTop + (baseLineY - paddingTop) * frac;

  return (
    <div className="w-full flex flex-col font-sans select-none">
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs font-mono mb-2.5 pb-2.5 border-b-2 glass:border-b border-[#1A1A2E]/20 glass:border-white/[0.1]">
        <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-1 rounded-sm bg-[#12B76A] glass:bg-[#34D399]" />
            <span className="text-[#12B76A] glass:text-[#34D399] font-bold">Permitidas</span>
            <span className="text-xs text-[#4A4A68] glass:text-[#A1A7B3] tabular-nums font-semibold">
              {hoverAllowed !== null
                ? `(${hoverAllowed.toLocaleString('pt-BR')})`
                : `(soma: ${statsAllowed.sum.toLocaleString('pt-BR')} | pico: ${statsAllowed.max.toLocaleString('pt-BR')})`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-1 rounded-sm bg-[#F04438] glass:bg-[#F87171]" />
            <span className="text-[#F04438] glass:text-[#F87171] font-bold">Bloqueadas</span>
            <span className="text-xs text-[#4A4A68] glass:text-[#A1A7B3] tabular-nums font-semibold">
              {hoverBlocked !== null
                ? `(${hoverBlocked.toLocaleString('pt-BR')})`
                : `(soma: ${statsBlocked.sum.toLocaleString('pt-BR')} | pico: ${statsBlocked.max.toLocaleString('pt-BR')})`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <div className="flex items-center gap-1">
            {[
              { label: '1h', ms: 3600 * 1000 },
              { label: '6h', ms: 6 * 3600 * 1000 },
              { label: '24h', ms: 24 * 3600 * 1000 },
              { label: '7d', ms: MAX_WINDOW_MS },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p.ms)}
                className={`px-2 py-0.5 rounded glass:rounded-full border text-[11px] font-mono font-bold transition cursor-pointer ${
                  activePresetMs === p.ms
                    ? 'bg-[#1A1A2E] glass:bg-white/[0.2] text-white border-[#1A1A2E] glass:border-white/[0.32]'
                    : 'bg-[#FFF7E8] glass:bg-white/[0.05] text-[#4A4A68] glass:text-[#A1A7B3] border-[#1A1A2E]/40 glass:border-white/[0.12] hover:border-[#1A1A2E] glass:hover:border-white/[0.25] hover:text-[#1A1A2E] glass:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {hoverTimeInfo ? (
            <span className="text-[#1A1A2E] glass:text-[#F3F4F6] bg-white glass:bg-white/[0.1] px-2.5 py-1 rounded-md glass:rounded-full border-2 glass:border border-[#1A1A2E] glass:border-white/[0.18] text-[11px] font-mono font-bold flex items-center gap-1 shadow-[1.5px_1.5px_0px_#1A1A2E] glass:shadow-none max-w-[260px] truncate">
              <Clock className="w-3.5 h-3.5 text-[#FF5A36] glass:text-[#E5E7EB] shrink-0" />
              <span className="truncate">{hoverTimeInfo.hourFormatted}</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[#4A4A68] glass:text-[#A1A7B3] text-[11px] font-mono font-semibold">
              <Activity className="w-3.5 h-3.5 text-[#12B76A] glass:text-[#34D399] shrink-0" />
              <span className="truncate max-w-[210px] sm:max-w-[360px]">{rangeLabel}</span>
            </span>
          )}
        </div>
      </div>

      {/* Wrapper com borda separada para que containerRef tenha exatamente `height` px sem distorcer coordenadas */}
      <div className="w-full rounded-lg glass:rounded-xl bg-[#FFF7E8]/70 glass:bg-white/[0.03] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.12] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden">
        <div
          ref={containerRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchMove}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleMouseLeave}
          className="w-full relative overflow-hidden cursor-crosshair touch-pan-y text-[#1A1A2E] glass:text-white"
          style={{ height: `${height}px` }}
        >
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full block" preserveAspectRatio="none">
            <defs>
              <linearGradient id={gradAllowedId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#12B76A" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#12B76A" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id={gradBlockedId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#F04438" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#F04438" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            <line x1="0" y1={gridY(0)} x2={width} y2={gridY(0)} stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <line x1="0" y1={gridY(0.25)} x2={width} y2={gridY(0.25)} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <line x1="0" y1={gridY(0.5)} x2={width} y2={gridY(0.5)} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <line x1="0" y1={gridY(0.75)} x2={width} y2={gridY(0.75)} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <line x1="0" y1={baseLineY} x2={width} y2={baseLineY} stroke="currentColor" strokeOpacity="0.2" strokeWidth="1" vectorEffect="non-scaling-stroke" />

            {allowedPath && <path d={`${allowedPath} L ${width} ${baseLineY} L 0 ${baseLineY} Z`} fill={`url(#${gradAllowedId})`} stroke="none" />}
            {blockedPath && <path d={`${blockedPath} L ${width} ${baseLineY} L 0 ${baseLineY} Z`} fill={`url(#${gradBlockedId})`} stroke="none" />}
            {blockedPath && <path d={blockedPath} fill="none" stroke="#F04438" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            {allowedPath && <path d={allowedPath} fill="none" stroke="#12B76A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
          </svg>

          {length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-xs font-mono text-[#717188] glass:text-[#A1A7B3] px-3 py-1 rounded-full bg-white/80 glass:bg-white/[0.06] border border-[#1A1A2E]/20 glass:border-white/[0.1]">
                Aguardando pontos de histórico DNS...
              </span>
            </div>
          )}

          {hoverIndex !== null && length > 0 && (
            <>
              <div
                className="absolute top-0 bottom-0 w-0 border-l border-dashed border-[#1A1A2E]/70 glass:border-white/45 pointer-events-none"
                style={{ left: `${hoverXPercent}%` }}
              />
              {hoverAllowedYPercent !== null && (
                <div
                  className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-[#12B76A] glass:bg-[#34D399] border-2 border-[#1A1A2E] glass:border-[#111317] pointer-events-none"
                  style={{ left: `${hoverXPercent}%`, top: `${hoverAllowedYPercent}%` }}
                />
              )}
              {hoverBlockedYPercent !== null && (
                <div
                  className="absolute w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-[#F04438] glass:bg-[#F87171] border-2 border-[#1A1A2E] glass:border-[#111317] pointer-events-none"
                  style={{ left: `${hoverXPercent}%`, top: `${hoverBlockedYPercent}%` }}
                />
              )}
            </>
          )}

          {/* Rótulos do eixo Y posicionados fora da faixa traçada (acima de gridY(0) e abaixo de baseLineY) */}
          <div className="absolute right-2 top-0.5 px-1.5 py-0.2 rounded bg-[#FFF7E8]/90 glass:bg-[#16181D]/85 text-[10px] font-mono font-bold text-[#4A4A68] glass:text-[#D1D5DB] pointer-events-none tabular-nums">
            {maxVal.toLocaleString('pt-BR')}
          </div>
          <div
            className="absolute right-2 -translate-y-1/2 px-1.5 py-0.2 rounded bg-[#FFF7E8]/80 glass:bg-[#16181D]/75 text-[10px] font-mono font-medium text-[#717188] glass:text-[#9CA3AF] pointer-events-none tabular-nums"
            style={{ top: `${gridY(0.5)}px` }}
          >
            {Math.round(maxVal / 2).toLocaleString('pt-BR')}
          </div>
          <div className="absolute right-2 bottom-1 px-1.5 py-0.2 rounded bg-[#FFF7E8]/90 glass:bg-[#16181D]/85 text-[10px] font-mono font-bold text-[#4A4A68] glass:text-[#D1D5DB] pointer-events-none tabular-nums">
            0
          </div>

          {hoverIndex !== null && hoverTimeInfo && (
            <div
              className="absolute pointer-events-none z-20 top-2 transition-all duration-75"
              style={{
                left: `${hoverXPercent}%`,
                transform: hoverXPercent < 20 ? 'translateX(8px)' : hoverXPercent > 80 ? 'translateX(calc(-100% - 8px))' : 'translateX(-50%)'
              }}
            >
              <div className="bg-white glass:bg-[#181B21]/92 glass:backdrop-blur-2xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.16] rounded-lg glass:rounded-xl p-2.5 shadow-[4px_4px_0px_#1A1A2E] glass:shadow-[0_14px_34px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.2)] text-xs font-mono min-w-[180px] sm:min-w-[210px]">
                <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b-2 glass:border-b border-[#1A1A2E] glass:border-white/[0.12]">
                  <span className="font-bold text-[#1A1A2E] glass:text-[#F3F4F6] capitalize">{hoverTimeInfo.hourFormatted}</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[#12B76A] glass:text-[#34D399] tabular-nums font-semibold">
                    <span className="text-[#4A4A68] glass:text-[#A1A7B3]">Permitidas:</span>
                    <span>{hoverAllowed?.toLocaleString('pt-BR')}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#F04438] glass:text-[#F87171] tabular-nums font-semibold">
                    <span className="text-[#4A4A68] glass:text-[#A1A7B3]">Bloqueadas:</span>
                    <span>{hoverBlocked?.toLocaleString('pt-BR')}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-[#1A1A2E]/20 glass:border-white/[0.1] text-[11px] text-[#4A4A68] glass:text-[#A1A7B3] tabular-nums font-semibold">
                    <span>Total: <strong className="text-[#1A1A2E] glass:text-[#F3F4F6]">{hoverTotal?.toLocaleString('pt-BR')}</strong></span>
                    <span className="text-[#F04438] glass:text-[#F87171]">{hoverBlockedPercent}%</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-mono font-medium text-[#4A4A68] glass:text-[#A1A7B3] mt-1.5 px-1 gap-1 tabular-nums">
        {timeLabels.map((tl, i) => (
          <span
            key={i}
            className={`truncate ${hoverIndex !== null && Math.abs(hoverXPercent / 100 - tl.pct) < 0.12 ? 'text-[#1A1A2E] glass:text-white font-bold' : ''} ${i === 1 || i === 3 ? 'hidden sm:inline' : ''}`}
          >
            {tl.label}
          </span>
        ))}
      </div>

      <div className="mt-3 pt-3 border-t-2 glass:border-t border-[#1A1A2E]/10 glass:border-white/[0.1]">
        <div className="flex items-center justify-between flex-wrap gap-1 text-[11px] font-mono font-bold text-[#4A4A68] glass:text-[#A1A7B3] mb-1.5">
          <span>Janela de tempo ({resLabel})</span>
          <span className="text-[#1A1A2E] glass:text-[#F3F4F6] tabular-nums">{fmtFull(windowStart)} — {fmtFull(windowEnd)}</span>
        </div>
        <div ref={sliderRef} className="relative h-8 rounded-md glass:rounded-full border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] bg-[#FFF7E8] glass:bg-white/[0.04] shadow-[1px_1px_0px_#1A1A2E] glass:shadow-none overflow-hidden touch-none">
          <div className="absolute inset-y-0 bg-[#1A1A2E]/5 glass:bg-black/30" style={{ left: 0, width: `${leftPct}%` }} />
          <div className="absolute inset-y-0 bg-[#1A1A2E]/5 glass:bg-black/30" style={{ left: `${rightPct}%`, right: 0 }} />
          <div className="absolute top-1/2 h-2.5 -mt-[5px] rounded-full bg-[#FF5A36]/25 glass:bg-white/[0.2] border border-[#FF5A36]/60 glass:border-white/[0.35] cursor-grab active:cursor-grabbing" style={{ left: `${leftPct}%`, width: `${Math.max(1, rightPct - leftPct)}%` }} onPointerDown={onSliderPointerDown('pan')} title="Arraste para mover a janela" />
          <div className="absolute top-1/2 w-4 h-4 -ml-2 -mt-2 rounded-full cursor-ew-resize bg-[#FF5A36] glass:bg-white border-2 border-[#1A1A2E] glass:border-[#1A1D22] shadow-[1px_1px_0px_#1A1A2E] glass:shadow-[0_2px_8px_rgba(0,0,0,0.5)]" style={{ left: `${leftPct}%` }} onPointerDown={onSliderPointerDown('start')} title="Início" />
          <div className="absolute top-1/2 w-4 h-4 -ml-2 -mt-2 rounded-full cursor-ew-resize bg-[#FF5A36] glass:bg-white border-2 border-[#1A1A2E] glass:border-[#1A1D22] shadow-[1px_1px_0px_#1A1A2E] glass:shadow-[0_2px_8px_rgba(0,0,0,0.5)]" style={{ left: `${rightPct}%` }} onPointerDown={onSliderPointerDown('end')} title="Fim" />
        </div>
        <div className="flex justify-between text-[10px] font-mono text-[#4A4A68] glass:text-[#9CA3AF] mt-1 tabular-nums">
          <span>{fmtFull(sliderMin)}</span>
          <span>{fmtFull(nowTs)}</span>
        </div>
      </div>
    </div>
  );
};
