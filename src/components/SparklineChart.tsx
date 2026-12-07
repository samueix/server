import React, { useMemo } from 'react';

interface SparklineChartProps {
  data: number[];
  color?: string;
  fillGradient?: boolean;
  height?: number;
  unit?: string;
  min?: number;
  max?: number;
  showLabels?: boolean;
  label?: string;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({
  data,
  color = '#E5E7EB',
  fillGradient = false,
  height = 52,
  unit = '',
  min: customMin,
  max: customMax,
  showLabels = true,
  label = '60s'
}) => {
  const gradientId = useMemo(() => `spark-${Math.random().toString(36).substring(2, 9)}`, []);

  const { points, areaPoints, currentVal, minVal, maxVal } = useMemo(() => {
    if (!data || data.length === 0) {
      return { points: '', areaPoints: '', currentVal: 0, minVal: 0, maxVal: 0 };
    }

    const validData = data.map(v => (v !== null && !isNaN(v) ? v : 0));
    const current = validData[validData.length - 1] ?? 0;
    const computedMin = customMin !== undefined ? customMin : Math.min(...validData);
    let computedMax = customMax !== undefined ? customMax : Math.max(...validData);

    if (computedMax === computedMin) {
      computedMax = computedMin + (computedMin === 0 ? 10 : computedMin * 0.2);
    }

    const range = computedMax - computedMin || 1;
    const width = 300;
    const padding = 3;
    const effectiveHeight = height - padding * 2;

    const coords: [number, number][] = validData.map((val, idx) => {
      const x = (idx / (Math.max(1, validData.length - 1))) * width;
      const normalized = Math.max(0, Math.min(1, (val - computedMin) / range));
      const y = height - padding - normalized * effectiveHeight;
      return [x, y];
    });

    let pathString = '';
    if (coords.length <= 1) {
      pathString = coords.length === 1 ? `M 0 ${coords[0][1]} L ${width} ${coords[0][1]}` : '';
    } else if (coords.length === 2) {
      pathString = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)} L ${coords[1][0].toFixed(1)} ${coords[1][1].toFixed(1)}`;
    } else {
      pathString = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
      for (let i = 0; i < coords.length - 1; i++) {
        const p0 = coords[Math.max(0, i - 1)];
        const p1 = coords[i];
        const p2 = coords[i + 1];
        const p3 = coords[Math.min(coords.length - 1, i + 2)];

        const tension = 0.2;
        const clampY = (y: number) => Math.max(padding, Math.min(height - padding, y));
        const cp1x = Math.max(0, Math.min(width, p1[0] + (p2[0] - p0[0]) * tension));
        const cp1y = clampY(p1[1] + (p2[1] - p0[1]) * tension);
        const cp2x = Math.max(0, Math.min(width, p2[0] - (p3[0] - p1[0]) * tension));
        const cp2y = clampY(p2[1] - (p3[1] - p1[1]) * tension);

        pathString += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      }
    }

    const areaString = pathString ? `${pathString} L ${width} ${height} L 0 ${height} Z` : '';

    return {
      points: pathString,
      areaPoints: areaString,
      currentVal: current,
      minVal: computedMin,
      maxVal: computedMax
    };
  }, [data, height, customMin, customMax]);

  const endTopPct = useMemo(() => {
    const padding = 3;
    const effectiveHeight = Math.max(1, height - padding * 2);
    const norm = Math.max(0, Math.min(1, (currentVal - minVal) / (maxVal - minVal || 1)));
    const yPx = height - padding - norm * effectiveHeight;
    return (yPx / height) * 100;
  }, [currentVal, minVal, maxVal, height]);

  return (
    <div className="w-full flex flex-col font-sans">
      {showLabels && (
        <div className="flex items-center justify-between text-xs font-mono text-[#A1A7B3] mb-1.5 gap-2 flex-wrap">
          <span className="flex items-center gap-1.5 text-[#F3F4F6] font-semibold">
            <span className="w-2 h-2 rounded-full border border-white/30" style={{ backgroundColor: color }} />
            {label}
          </span>
          <div className="flex items-center gap-2.5 text-[#A1A7B3] tabular-nums flex-wrap">
            <span>min: {minVal.toFixed(1)}{unit}</span>
            <span>max: {maxVal.toFixed(1)}{unit}</span>
            <span className="text-[#F3F4F6] font-bold">atual: {currentVal.toFixed(1)}{unit}</span>
          </div>
        </div>
      )}

      <div className="w-full relative overflow-hidden rounded-xl bg-white/[0.04] border border-white/[0.1]">
        <svg
          viewBox={`0 0 300 ${height}`}
          className="w-full overflow-hidden block"
          style={{ height: `${height}px` }}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={color} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Sóbrias linhas de grade */}
          <line x1="0" y1={height * 0.33} x2="300" y2={height * 0.33} stroke="#FFFFFF" strokeOpacity="0.08" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1={height * 0.66} x2="300" y2={height * 0.66} stroke="#FFFFFF" strokeOpacity="0.08" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />

          {/* Preenchimento opcional */}
          {fillGradient && areaPoints && (
            <path d={areaPoints} fill={`url(#${gradientId})`} />
          )}

          {/* Traço limpo */}
          {points && (
            <path
              d={points}
              fill="none"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Ponto indicador circular sem distorção */}
        {data && data.length > 0 && (
          <span
            className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full border border-[#121418] pointer-events-none"
            style={{
              left: 'calc(100% - 4px)',
              top: `${endTopPct}%`,
              backgroundColor: color,
            }}
          />
        )}
      </div>
    </div>
  );
};
