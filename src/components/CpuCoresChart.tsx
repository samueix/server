import React, { useMemo, useState } from 'react';
import { BarChart3, Cpu, LineChart } from 'lucide-react';
import { HistoryPoint } from '../types';

interface CpuCoresChartProps {
  history: HistoryPoint[];
  currentCores?: number[];
  fallbackCpuPercent?: number;
  coreCount?: number;
  isConnected: boolean;
  height?: number;
  compact?: boolean;
}

const CORE_COLORS = [
  '#E5E7EB', // Silver
  '#60A5FA', // Soft Sky
  '#34D399', // Mint
  '#FBBF24', // Amber
  '#94A3B8', // Slate
  '#38BDF8', // Cyan
  '#2DD4BF', // Teal
  '#F87171', // Coral Red
  '#CBD5E1', // Pale Silver
  '#93C5FD', // Light Sky
  '#6EE7B7', // Light Mint
  '#FCD34D', // Light Amber
  '#A5B4FC', // Periwinkle
  '#D1D5DB', // Mist
  '#5EEAD4', // Aqua
  '#FCA5A5', // Soft Red
];

function getCoreColor(idx: number): string {
  return CORE_COLORS[idx % CORE_COLORS.length];
}

export const CpuCoresChart: React.FC<CpuCoresChartProps> = ({
  history,
  currentCores,
  fallbackCpuPercent = 0,
  coreCount = 4,
  isConnected,
  height = 176,
  compact = false,
}) => {
  const [viewMode, setViewMode] = useState<'lines' | 'bars'>('lines');
  const [hiddenCores, setHiddenCores] = useState<Record<number, boolean>>({});
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const detectedCoreCount = useMemo(() => {
    let maxLen = currentCores?.length || 0;
    for (const h of history) {
      if (h.cores && h.cores.length > maxLen) {
        maxLen = h.cores.length;
      }
    }
    return Math.max(1, maxLen || coreCount || 4);
  }, [currentCores, history, coreCount]);

  // Prepara séries de histórico por núcleo (com fallback caso pontos antigos não tenham cores)
  const timeline = useMemo(() => {
    const recent = history.slice(-45);
    if (recent.length === 0) {
      const live =
        currentCores && currentCores.length > 0
          ? currentCores
          : Array.from({ length: detectedCoreCount }, () =>
              isConnected ? fallbackCpuPercent : 0
            );
      return [
        {
          time: 'agora',
          cores: live,
        },
      ];
    }

    return recent.map((pt, pIdx) => {
      const hasRealCores = Array.isArray(pt.cores) && pt.cores.length > 0;
      const isLast = pIdx === recent.length - 1;
      let coresArr: number[];
      if (hasRealCores) {
        coresArr = Array.from({ length: detectedCoreCount }, (_, cIdx) =>
          Math.min(100, Math.max(0, Number(pt.cores?.[cIdx] ?? pt.cpu ?? 0)))
        );
      } else if (isLast && currentCores && currentCores.length > 0) {
        coresArr = Array.from({ length: detectedCoreCount }, (_, cIdx) =>
          Math.min(100, Math.max(0, Number(currentCores[cIdx] ?? pt.cpu ?? 0)))
        );
      } else {
        coresArr = Array.from({ length: detectedCoreCount }, () =>
          Math.min(100, Math.max(0, Number(pt.cpu ?? 0)))
        );
      }
      return {
        time: pt.time,
        cores: coresArr,
      };
    });
  }, [history, currentCores, detectedCoreCount, fallbackCpuPercent, isConnected]);

  const latestCores = useMemo(() => {
    if (currentCores && currentCores.length > 0) {
      return Array.from({ length: detectedCoreCount }, (_, i) =>
        Math.min(100, Math.max(0, Number(currentCores[i] ?? 0)))
      );
    }
    return timeline[timeline.length - 1]?.cores || [];
  }, [currentCores, detectedCoreCount, timeline]);

  const toggleCore = (idx: number) => {
    setHiddenCores((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const showAllCores = () => setHiddenCores({});

  const W = 680;
  const PAD_L = 36;
  const PAD_R = 12;
  const PAD_T = 12;
  const PAD_B = 24;
  const plotW = W - PAD_L - PAD_R;
  const plotH = height - PAD_T - PAD_B;

  const getX = (idx: number) => {
    if (timeline.length <= 1) return PAD_L + plotW / 2;
    return PAD_L + (idx / (timeline.length - 1)) * plotW;
  };

  const getY = (pct: number) => {
    const clamped = Math.min(100, Math.max(0, pct));
    return PAD_T + (1 - clamped / 100) * plotH;
  };

  const buildPath = (coreIdx: number) => {
    if (timeline.length === 0) return '';
    if (timeline.length === 1) {
      const y = getY(timeline[0].cores[coreIdx] ?? 0);
      return `M ${PAD_L} ${y.toFixed(1)} L ${PAD_L + plotW} ${y.toFixed(1)}`;
    }
    return timeline
      .map((pt, i) => {
        const x = getX(i);
        const y = getY(pt.cores[coreIdx] ?? 0);
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const activeHoverIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < timeline.length
      ? hoverIdx
      : timeline.length - 1;
  const hoveredPoint = timeline[activeHoverIdx];
  const anyHidden = Object.values(hiddenCores).some(Boolean);

  const barWTotal = Math.max(W, detectedCoreCount * 52 + PAD_L + PAD_R);
  const barPlotW = barWTotal - PAD_L - PAD_R;

  return (
    <div className="rounded-2xl bg-white/[0.04] border border-white/[0.1] p-3 sm:p-4 space-y-3">
      {/* Header do gráfico multi-core */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4 text-[#E5E7EB]" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black font-title text-[#F3F4F6]">
              Gráfico de Processamento — Todos os Núcleos ({detectedCoreCount} cores)
            </h4>
            <p className="text-[11px] text-[#A1A7B3] font-medium">
              {viewMode === 'lines'
                ? 'Evolução simultânea de cada núcleo (%). Passe o mouse ou toque para comparar.'
                : 'Comparação instantânea de carga entre todos os núcleos da CPU.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap self-start sm:self-auto">
          {anyHidden && (
            <button
              type="button"
              onClick={showAllCores}
              className="min-h-[36px] px-2.5 py-1 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.16] text-[11px] font-mono font-bold text-[#F3F4F6] cursor-pointer transition-colors"
            >
              Mostrar todos
            </button>
          )}
          <button
            type="button"
            onClick={() => setViewMode('lines')}
            className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-[11px] font-mono font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              viewMode === 'lines'
                ? 'bg-white/[0.18] text-white border-white/[0.3]'
                : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12] hover:text-white'
            }`}
          >
            <LineChart className="w-3.5 h-3.5" />
            <span>Linhas</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('bars')}
            className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-[11px] font-mono font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              viewMode === 'bars'
                ? 'bg-white/[0.18] text-white border-white/[0.3]'
                : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.12] hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Barras</span>
          </button>
        </div>
      </div>

      {/* Área do Gráfico */}
      <div className="rounded-xl bg-[#111317]/75 border border-white/[0.1] p-2 sm:p-3">
        {viewMode === 'lines' ? (
          <div className="space-y-2">
            <svg
              viewBox={`0 0 ${W} ${height}`}
              className="w-full h-auto block select-none touch-pan-y"
              role="img"
              aria-label={`Gráfico de processamento com todos os ${detectedCoreCount} núcleos da CPU`}
              onMouseLeave={() => setHoverIdx(null)}
              onTouchEnd={() => setHoverIdx(null)}
              onTouchMove={(e) => {
                const t = e.touches?.[0];
                if (!t || timeline.length <= 1) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const svgX = ((t.clientX - rect.left) / Math.max(1, rect.width)) * W;
                const ratio = Math.max(0, Math.min(1, (svgX - PAD_L) / plotW));
                setHoverIdx(Math.round(ratio * (timeline.length - 1)));
              }}
            >
              {/* Grade Y (0, 25, 50, 75, 100%) */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={PAD_L + plotW}
                      y2={y}
                      stroke="#FFFFFF"
                      strokeOpacity={tick === 0 ? 0.22 : 0.08}
                      strokeDasharray={tick === 0 ? undefined : '4 3'}
                      strokeWidth="1"
                    />
                    <text
                      x={PAD_L - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="#9CA3AF"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* Eixo X labels (início, meio, fim) */}
              {timeline.length > 1 && (
                <>
                  <text
                    x={PAD_L}
                    y={height - 6}
                    textAnchor="start"
                    fill="#9CA3AF"
                    fontSize="9"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {timeline[0].time}
                  </text>
                  {timeline.length > 4 && (
                    <text
                      x={PAD_L + plotW / 2}
                      y={height - 6}
                      textAnchor="middle"
                      fill="#9CA3AF"
                      fontSize="9"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {timeline[Math.floor(timeline.length / 2)].time}
                    </text>
                  )}
                  <text
                    x={PAD_L + plotW}
                    y={height - 6}
                    textAnchor="end"
                    fill="#F3F4F6"
                    fontSize="9"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {timeline[timeline.length - 1].time}
                  </text>
                </>
              )}

              {/* Linhas de todos os núcleos */}
              {Array.from({ length: detectedCoreCount }).map((_, cIdx) => {
                if (hiddenCores[cIdx]) return null;
                const color = getCoreColor(cIdx);
                const d = buildPath(cIdx);
                return (
                  <path
                    key={cIdx}
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}

              {/* Guia vertical de inspeção + pontos */}
              {hoveredPoint && (
                <g>
                  <line
                    x1={getX(activeHoverIdx)}
                    y1={PAD_T}
                    x2={getX(activeHoverIdx)}
                    y2={PAD_T + plotH}
                    stroke="#FFFFFF"
                    strokeOpacity="0.28"
                    strokeDasharray="3 3"
                    strokeWidth="1.2"
                  />
                  {Array.from({ length: detectedCoreCount }).map((_, cIdx) => {
                    if (hiddenCores[cIdx]) return null;
                    const val = hoveredPoint.cores[cIdx] ?? 0;
                    return (
                      <circle
                        key={cIdx}
                        cx={getX(activeHoverIdx)}
                        cy={getY(val)}
                        r="3.5"
                        fill={getCoreColor(cIdx)}
                        stroke="#111317"
                        strokeWidth="1.3"
                      />
                    );
                  })}
                </g>
              )}

              {/* Zonas invisíveis para hover suave por coluna */}
              {timeline.map((_, idx) => {
                const stepW = timeline.length <= 1 ? plotW : plotW / timeline.length;
                const x =
                  timeline.length <= 1
                    ? PAD_L
                    : getX(idx) - stepW / 2;
                return (
                  <rect
                    key={idx}
                    x={Math.max(PAD_L, x)}
                    y={PAD_T}
                    width={Math.max(8, stepW)}
                    height={plotH}
                    fill="transparent"
                    onMouseEnter={() => setHoverIdx(idx)}
                  />
                );
              })}
            </svg>

            {/* Faixa de leitura do ponto em foco */}
            {hoveredPoint && !compact && (
              <div className="flex items-center justify-between flex-wrap gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.1] text-[11px] font-mono">
                <span className="font-bold text-[#A1A7B3]">
                  Instante: <span className="text-[#F3F4F6]">{hoveredPoint.time}</span>
                </span>
                <span className="text-[#A1A7B3] font-semibold">
                  Média dos núcleos:{' '}
                  <strong className="text-[#F3F4F6]">
                    {(
                      hoveredPoint.cores.reduce((a, b) => a + b, 0) /
                      Math.max(1, hoveredPoint.cores.length)
                    ).toFixed(1)}
                    %
                  </strong>
                </span>
              </div>
            )}
          </div>
        ) : (
          /* Gráfico de Barras Comparativo de Todos os Núcleos */
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${barWTotal} ${height}`}
              className="w-full h-auto block select-none"
              style={detectedCoreCount > 12 ? { minWidth: `${barWTotal}px` } : undefined}
              role="img"
              aria-label={`Gráfico de barras comparando os ${detectedCoreCount} núcleos da CPU`}
            >
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={PAD_L + barPlotW}
                      y2={y}
                      stroke="#FFFFFF"
                      strokeOpacity={tick === 0 ? 0.22 : 0.08}
                      strokeDasharray={tick === 0 ? undefined : '4 3'}
                      strokeWidth="1"
                    />
                    <text
                      x={PAD_L - 6}
                      y={y + 3}
                      textAnchor="end"
                      fill="#9CA3AF"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {latestCores.map((pct, cIdx) => {
                const slotW = barPlotW / detectedCoreCount;
                const barW = Math.min(54, Math.max(18, slotW * 0.6));
                const cx = PAD_L + slotW * cIdx + slotW / 2;
                const x = cx - barW / 2;
                const barH = Math.max(2, (Math.min(100, Math.max(0, pct)) / 100) * plotH);
                const y = PAD_T + plotH - barH;
                const color = getCoreColor(cIdx);
                const dimmed = hiddenCores[cIdx];

                return (
                  <g
                    key={cIdx}
                    opacity={dimmed ? 0.25 : 1}
                    className="cursor-pointer"
                    onClick={() => toggleCore(cIdx)}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx="4"
                      fill={color}
                      fillOpacity="0.85"
                      stroke="rgba(255,255,255,0.28)"
                      strokeWidth="1"
                    />
                    <text
                      x={cx}
                      y={Math.max(PAD_T + 8, y - 5)}
                      textAnchor="middle"
                      fill="#F3F4F6"
                      fontSize="9.5"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pct.toFixed(1)}%
                    </text>
                    <text
                      x={cx}
                      y={height - 6}
                      textAnchor="middle"
                      fill="#A1A7B3"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      C{cIdx}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Legenda interativa de todos os núcleos */}
      <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
        {Array.from({ length: detectedCoreCount }).map((_, cIdx) => {
          const val = hoveredPoint
            ? hoveredPoint.cores[cIdx] ?? latestCores[cIdx] ?? 0
            : latestCores[cIdx] ?? 0;
          const color = getCoreColor(cIdx);
          const isHidden = !!hiddenCores[cIdx];

          return (
            <button
              key={cIdx}
              type="button"
              onClick={() => toggleCore(cIdx)}
              title={isHidden ? `Exibir Core ${cIdx}` : `Ocultar Core ${cIdx} no gráfico`}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg border flex items-center gap-1.5 cursor-pointer transition-colors ${
                isHidden
                  ? 'bg-white/[0.02] border-white/[0.08] opacity-45'
                  : 'bg-white/[0.07] border-white/[0.15] hover:bg-white/[0.12]'
              }`}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <rect
                  x="1"
                  y="1"
                  width="8"
                  height="8"
                  rx="2"
                  fill={color}
                />
              </svg>
              <span className="font-bold text-[#A1A7B3]">Core {cIdx}:</span>
              <span className="font-extrabold text-[#F3F4F6] tabular-nums">
                {isConnected ? `${val.toFixed(1)}%` : 'N/D'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
