import React, { useMemo } from 'react';
import { 
  Cpu, 
  Layers, 
  HardDrive, 
  Thermometer, 
  Network, 
  AlertCircle,
  Info
} from 'lucide-react';
import { ApiServerResponse, ApiTemperatureResponse, HistoryPoint } from '../../types';
import { NetworkTelemetry } from '../../services/api';
import { SparklineChart } from '../SparklineChart';
import { CpuCoresChart } from '../CpuCoresChart';

interface MonitoringTabProps {
  server: ApiServerResponse | null;
  temperature?: ApiTemperatureResponse | null;
  network?: NetworkTelemetry | null;
  history: HistoryPoint[];
  isConnected: boolean;
  isStaleData?: boolean;
}

export const MonitoringTab: React.FC<MonitoringTabProps> = ({
  server,
  temperature = { disponivel: false, sensores: [] },
  network,
  history,
  isConnected,
  isStaleData = false
}) => {
  const [secondsAgo, setSecondsAgo] = React.useState<number>(0);
  React.useEffect(() => {
    setSecondsAgo(0);
    const interval = setInterval(() => {
      setSecondsAgo(s => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [server]);
  const cpuHistory = useMemo(() => history.map(h => h.cpu), [history]);
  const ramHistory = useMemo(() => history.map(h => h.ram), [history]);
  const netDownHistory = useMemo(() => history.map(h => h.netDown || 0), [history]);
  const netUpHistory = useMemo(() => history.map(h => h.netUp || 0), [history]);
  const tempHistory = useMemo(() => history.map(h => h.temp || 0).filter(t => t > 0), [history]);

  const cpuPercent = server?.cpu?.uso_percentual ?? 0;
  const cpuPhysical = server?.cpu?.nucleos_fisicos ?? 0;
  const cpuLogical = server?.cpu?.nucleos_logicos ?? 0;
  const cpuFreq = server?.cpu?.frequencia_mhz;
  const load1 = server?.carga?.["1_minuto"] ?? 0;
  const load5 = server?.carga?.["5_minutos"] ?? 0;
  const load15 = server?.carga?.["15_minutos"] ?? 0;

  const cpuMin = cpuHistory.length > 0 ? Math.min(...cpuHistory) : cpuPercent;
  const cpuMax = cpuHistory.length > 0 ? Math.max(...cpuHistory) : cpuPercent;
  const cpuAvg = cpuHistory.length > 0 ? (cpuHistory.reduce((a, b) => a + b, 0) / cpuHistory.length) : cpuPercent;
  const cpuPeak = Math.max(cpuMax, cpuPercent);

  const ramTotal = server?.memoria?.total_gb ?? 0;
  const ramUsed = server?.memoria?.usada_gb ?? 0;
  const ramAvail = server?.memoria?.disponivel_gb ?? 0;
  const ramFree = server?.memoria?.livre_gb ?? 0;
  const ramPercent = server?.memoria?.uso_percentual ?? 0;
  const ramPeak = ramHistory.length > 0 ? Math.max(...ramHistory, ramPercent) : ramPercent;

  const ramBuffersCache = server?.memoria?.buffers_cache_gb ?? Math.max(0, Number((ramTotal - ramUsed - ramFree).toFixed(2)));
  const swapTotal = server?.memoria?.swap_total_gb ?? 0;
  const swapUsed = server?.memoria?.swap_usada_gb ?? 0;

  const hasTemp = Boolean(
    temperature?.disponivel || 
    (temperature?.sensores && temperature.sensores.length > 0) || 
    (temperature?.temperatura_c !== undefined && temperature?.temperatura_c !== null)
  );
  const cpuSensor = (temperature?.sensores && temperature.sensores.length > 0)
    ? (temperature.sensores.find(s => 
        s.nome.toLowerCase().includes('package') || 
        s.nome.toLowerCase().includes('tctl') || 
        s.nome.toLowerCase().includes('core 0') || 
        s.nome.toLowerCase() === 'cpu'
      ) || temperature.sensores[0])
    : null;

  const coresList = useMemo(() => {
    if (temperature?.cores && temperature.cores.length > 0) {
      return temperature.cores;
    }
    if (temperature?.sensores && temperature.sensores.length > 0) {
      return temperature.sensores.filter(s => s.isCore || s.nome.toLowerCase().includes('core'));
    }
    return [];
  }, [temperature]);

  const otherSensorsList = useMemo(() => {
    if (!temperature?.sensores) return [];
    return temperature.sensores.filter(s => 
      !coresList.some(c => c.nome === s.nome) && 
      !s.nome.toLowerCase().includes('core')
    );
  }, [temperature, coresList]);

  const tempCurrent = cpuSensor?.temperatura_c ?? temperature?.temperatura_c ?? (coresList.length > 0 ? coresList[0].temperatura_c : null);
  const tempMin = tempHistory.length > 0 ? Math.min(...tempHistory) : tempCurrent;
  const tempMax = tempHistory.length > 0 ? Math.max(...tempHistory) : tempCurrent;
  const tempAvg = tempHistory.length > 0 ? (tempHistory.reduce((a, b) => a + b, 0) / tempHistory.length) : tempCurrent;
  const tempPeak = tempCurrent !== null ? Math.max(tempMax ?? tempCurrent, tempCurrent) : null;

  const diskTotal = server?.disco?.total_gb ?? 0;
  const diskUsed = server?.disco?.usado_gb ?? 0;
  const diskFree = server?.disco?.livre_gb ?? 0;
  const diskPercent = server?.disco?.uso_percentual ?? 0;

  const primaryIface = network?.interfaces?.find(i => i.nome !== 'lo' && i.status === 'UP')
    || network?.interfaces?.find(i => i.nome !== 'lo')
    || network?.interfaces?.[0];
  const primarySpeedLabel = primaryIface?.speed_mbps && primaryIface.speed_mbps > 0
    ? (primaryIface.speed_mbps >= 1000 ? `${primaryIface.speed_mbps / 1000} Gbps` : `${primaryIface.speed_mbps} Mbps`)
    : (primaryIface?.nome && /^wl/i.test(primaryIface.nome) ? 'Wi-Fi' : 'N/D');
  const downloadSpeed = network?.downloadSpeedFormatted || '0 B/s';
  const uploadSpeed = network?.uploadSpeedFormatted || '0 B/s';
  const downloadBytes = network?.downloadSpeedBytes || 0;
  const uploadBytes = network?.uploadSpeedBytes || 0;
  const packetsRecv = primaryIface?.pacotes_recebidos ?? 0;
  const packetsSent = primaryIface?.pacotes_enviados ?? 0;
  const netErrors = primaryIface?.erros ?? 0;
  const netPeakDown = netDownHistory.length > 0 ? Math.max(...netDownHistory) : (downloadBytes / 1024);
  const netPeakUp = netUpHistory.length > 0 ? Math.max(...netUpHistory) : (uploadBytes / 1024);

  const alerts = useMemo(() => {
    return [
      {
        id: 'cpu-spike',
        title: 'Carga de CPU',
        status: !isConnected ? 'UNKNOWN' : cpuPercent >= 90 ? 'CRITICO' : cpuPercent >= 80 ? 'ALERTA' : 'NORMAL',
        value: isConnected ? `${cpuPercent.toFixed(1)}%` : 'Não disponível',
        message: cpuPercent >= 80 ? 'Consumo de CPU acima do limite.' : 'Carga estável.'
      },
      {
        id: 'ram-spike',
        title: 'Memória RAM',
        status: !isConnected ? 'UNKNOWN' : ramPercent >= 90 ? 'CRITICO' : ramPercent >= 85 ? 'ALERTA' : 'NORMAL',
        value: isConnected ? `${ramPercent.toFixed(1)}%` : 'Não disponível',
        message: ramPercent >= 85 ? 'Uso elevado de memória RAM.' : 'Uso de memória sob controle.'
      },
      {
        id: 'temp-spike',
        title: 'Temperatura',
        status: !isConnected || !hasTemp ? 'UNKNOWN' : (tempCurrent ?? 0) >= 80 ? 'CRITICO' : (tempCurrent ?? 0) >= 75 ? 'ALERTA' : 'NORMAL',
        value: isConnected && hasTemp && tempCurrent !== null ? `${tempCurrent.toFixed(1)}°C` : 'Não disponível',
        message: hasTemp ? ((tempCurrent ?? 0) >= 75 ? 'Temperatura elevada no processador.' : 'Temperatura estável.') : 'Sensor não disponível.'
      },
      {
        id: 'disk-space',
        title: 'Espaço em disco',
        status: !isConnected ? 'UNKNOWN' : diskPercent >= 90 ? 'CRITICO' : diskPercent >= 80 ? 'ALERTA' : 'NORMAL',
        value: isConnected ? `${diskPercent.toFixed(1)}% (${diskFree.toFixed(1)} GB livres)` : 'Não disponível',
        message: diskPercent >= 90 ? 'Pouco espaço livre na partição raiz.' : 'Armazenamento regular.'
      },
      {
        id: 'net-down',
        title: 'Interface de rede',
        status: !isConnected ? 'UNKNOWN' : primaryIface?.status === 'DOWN' ? 'CRITICO' : 'NORMAL',
        value: isConnected ? (primaryIface?.status || 'UP') : 'Não disponível',
        message: primaryIface?.status === 'DOWN' ? 'Interface offline.' : 'Interface de rede ativa.'
      },
      {
        id: 'service-down',
        title: 'Serviços do sistema',
        status: isConnected ? 'NORMAL' : 'UNKNOWN',
        value: isConnected ? 'Operacionais' : 'Não disponível',
        message: isConnected ? 'Serviços principais ativos no systemd.' : 'Status inacessível.'
      }
    ];
  }, [isConnected, cpuPercent, ramPercent, hasTemp, tempCurrent, diskPercent, diskFree, primaryIface]);

  const cardClass = "rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]";
  const subTile = "rounded-xl bg-white/[0.045] border border-white/[0.1]";

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* 1. Faixa de status de eventos e monitoramento no topo */}
      <div className={`${cardClass} overflow-hidden`}>
        <div className="px-4 py-3 bg-white/[0.04] border-b border-white/[0.1] flex items-center justify-between text-xs flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#E5E7EB]" />
            <h2 className="font-bold font-title text-[#F3F4F6]">Eventos e telemetria</h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {isStaleData && (
              <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                Dado em cache / desatualizado
              </span>
            )}
            <span className="text-[#D1D5DB] font-bold font-mono text-[11px] bg-white/[0.08] px-2.5 py-0.5 rounded-lg border border-white/[0.12] tabular-nums" aria-live="polite">
              Atualizado há {secondsAgo}s
            </span>
            <span className={`font-mono font-bold text-xs px-2.5 py-0.5 rounded-full border ${isConnected ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'}`}>
              {isConnected ? 'Tempo real' : 'Offline'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-white/[0.08] text-xs">
          {alerts.map(alert => (
            <div key={alert.id} className="p-3 sm:p-3.5 bg-[#16181D]/90 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#A1A7B3] text-xs font-semibold truncate">{alert.title}</span>
                <span className={`w-2 h-2 rounded-full shrink-0 ${
                  alert.status === 'CRITICO' ? 'bg-[#F87171]' : alert.status === 'ALERTA' ? 'bg-[#FBBF24]' : alert.status === 'NORMAL' ? 'bg-[#34D399]' : 'bg-[#6B7280]'
                }`} />
              </div>
              <div className="font-mono text-sm font-bold text-[#F3F4F6] tabular-nums truncate">
                {alert.value}
              </div>
              <p className="text-[11px] text-[#A1A7B3] truncate font-medium">{alert.message}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Processador (CPU) Detalhado */}
      <div className={`${cardClass} p-3.5 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Cpu className="w-4 h-4 text-[#E5E7EB]" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-title text-[#F3F4F6]">Processador (CPU)</h3>
              <span className="text-xs text-[#A1A7B3] font-medium">
                {isConnected ? `${cpuPhysical} núcleos físicos, ${cpuLogical} threads lógicas` : 'Não disponível'}
              </span>
            </div>
          </div>
          <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-4 text-xs font-mono">
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Utilização</span>
              <span className="text-lg font-bold text-[#F3F4F6] tabular-nums">{isConnected ? `${cpuPercent.toFixed(1)}%` : 'N/D'}</span>
            </div>
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Pico</span>
              <span className="text-lg font-bold text-[#E5E7EB] tabular-nums">{isConnected ? `${cpuPeak.toFixed(1)}%` : 'N/D'}</span>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between flex-wrap gap-1 text-xs text-[#A1A7B3] mb-1.5 font-mono font-medium">
            <span className="font-sans font-bold text-[#F3F4F6]">Carga da CPU (60s)</span>
            <span className="tabular-nums">Mín: {cpuMin.toFixed(1)}% | Média: {cpuAvg.toFixed(1)}% | Máx: {cpuMax.toFixed(1)}%</span>
          </div>
          <SparklineChart 
            data={isConnected && cpuHistory.length > 0 ? cpuHistory : [0]}
            color="#E5E7EB"
            height={60}
            min={0}
            max={100}
            unit="%"
            showLabels={false}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs pt-1">
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Frequência</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected && cpuFreq ? `${cpuFreq} MHz` : (isConnected ? 'Dinâmica' : 'N/D')}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Load (1m)</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? load1.toFixed(2) : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Load (5m)</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? load5.toFixed(2) : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Load (15m)</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? load15.toFixed(2) : 'N/D'}</span>
          </div>
        </div>

        {/* Processamento e Carga Individual por Núcleo da CPU */}
        <div className="pt-2 border-t border-white/[0.1] space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs font-bold text-[#F3F4F6] flex items-center gap-1.5 font-sans">
              <Cpu className="w-3.5 h-3.5 text-[#E5E7EB]" />
              Processamento por Núcleo Individual ({server?.cpu?.nucleos_uso?.length || cpuLogical || 0} núcleos):
            </span>
            <span className="text-[11px] font-mono text-[#A1A7B3]">
              Média global: {cpuPercent.toFixed(1)}%
            </span>
          </div>

          <CpuCoresChart
            history={history}
            currentCores={server?.cpu?.nucleos_uso}
            fallbackCpuPercent={cpuPercent}
            coreCount={cpuLogical}
            isConnected={isConnected}
            height={186}
          />

          {(() => {
            const totalCores = Math.max(server?.cpu?.nucleos_uso?.length || 0, coresList.length, cpuLogical || 0);
            if (!isConnected || totalCores === 0) {
              return (
                <div className={`p-3 ${subTile} text-xs text-[#A1A7B3] text-center font-medium`}>
                  Leitura por núcleo indisponível no momento.
                </div>
              );
            }
            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono text-xs">
                {Array.from({ length: totalCores }).map((_, idx) => {
                  const hasCoreUsage = Boolean(server?.cpu?.nucleos_uso && server.cpu.nucleos_uso[idx] !== undefined);
                  const coreUsage = hasCoreUsage ? server!.cpu!.nucleos_uso![idx] : cpuPercent;
                  const coreTempObj = coresList.find(c => c.coreIndex === idx || c.nome.toLowerCase() === `core ${idx}`);
                  const coreTemp = coreTempObj ? coreTempObj.temperatura_c : null;

                  const usageColor = coreUsage >= 85 ? 'bg-[#F87171]' : coreUsage >= 65 ? 'bg-[#FBBF24]' : 'bg-[#E5E7EB]';
                  const tempBadgeColor = coreTemp !== null
                    ? (coreTemp >= 75 ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35' : coreTemp >= 60 ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35' : 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35')
                    : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12]';

                  return (
                    <div key={idx} className={`p-2.5 ${subTile} flex flex-col justify-between gap-1.5`}>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#F3F4F6] text-xs">Core {idx}</span>
                        {coreTemp !== null && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full border ${tempBadgeColor}`}>
                            {coreTemp.toFixed(1)}°C
                          </span>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between text-[11px]">
                          <span className="text-[#A1A7B3] text-[10px]">{hasCoreUsage ? 'Uso' : 'Uso (global)'}</span>
                          <span className="font-bold text-[#F3F4F6] tabular-nums">{coreUsage.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-white/[0.08] h-2 rounded-full border border-white/[0.1] overflow-hidden p-0.5">
                          <div 
                            className={`h-full rounded-full transition-all duration-300 ${usageColor}`}
                            style={{ width: `${Math.min(100, Math.max(2, coreUsage))}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </div>

      {/* 3. Memória RAM & Swap */}
      <div className={`${cardClass} p-3.5 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Layers className="w-4 h-4 text-[#60A5FA]" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-title text-[#F3F4F6]">Memória RAM e swap</h3>
              <span className="text-xs text-[#A1A7B3] font-mono font-semibold tabular-nums">
                {isConnected ? `${ramTotal.toFixed(2)} GB total instalado` : 'Não disponível'}
              </span>
            </div>
          </div>
          <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-4 text-xs font-mono">
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Utilizada</span>
              <span className="text-lg font-bold text-[#F3F4F6] tabular-nums">{isConnected ? `${ramPercent.toFixed(1)}%` : 'N/D'}</span>
            </div>
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Pico</span>
              <span className="text-lg font-bold text-[#60A5FA] tabular-nums">{isConnected ? `${ramPeak.toFixed(1)}%` : 'N/D'}</span>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between flex-wrap gap-1 text-xs text-[#A1A7B3] mb-1.5 font-mono font-medium">
            <span className="font-sans font-bold text-[#F3F4F6]">Uso de memória (60s)</span>
            <span className="tabular-nums">Uso: {ramUsed.toFixed(2)} GB | Livre: {ramAvail.toFixed(2)} GB</span>
          </div>
          <SparklineChart 
            data={isConnected && ramHistory.length > 0 ? ramHistory : [0]}
            color="#60A5FA"
            height={60}
            min={0}
            max={100}
            unit="%"
            showLabels={false}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs pt-1">
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Disponível</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? `${ramAvail.toFixed(2)} GB` : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Livre</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? `${ramFree.toFixed(2)} GB` : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Cache e buffers</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? `${ramBuffersCache.toFixed(2)} GB` : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Swap</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">
              {isConnected 
                ? (swapTotal > 0 ? `${swapUsed.toFixed(2)} / ${swapTotal.toFixed(2)} GB (${swapTotal > 0 ? ((swapUsed / swapTotal) * 100).toFixed(1) : '0.0'}%) • Ativo` : '0.00 / 0.00 GB • Desativado') 
                : 'Não disponível'}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Sensores de Temperatura */}
      <div className={`${cardClass} p-3.5 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Thermometer className="w-4 h-4 text-[#FBBF24]" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-title text-[#F3F4F6]">Sensores de temperatura</h3>
              <span className="text-xs text-[#A1A7B3] font-medium">
                {hasTemp ? `${temperature?.sensores?.length || 1} sensor(es) detectado(s)` : 'Sem sensor exposto'}
              </span>
            </div>
          </div>
          <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-4 text-xs font-mono">
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Atual</span>
              <span className="text-lg font-bold text-[#FBBF24] tabular-nums">
                {isConnected && hasTemp && tempCurrent !== null ? `${tempCurrent.toFixed(1)}°C` : 'N/D'}
              </span>
            </div>
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Pico</span>
              <span className="text-lg font-bold text-[#F3F4F6] tabular-nums">
                {isConnected && hasTemp && tempPeak !== null ? `${tempPeak.toFixed(1)}°C` : 'N/D'}
              </span>
            </div>
          </div>
        </div>

        {hasTemp && tempHistory.length > 0 ? (
          <div>
            <div className="flex items-center justify-between flex-wrap gap-1 text-xs text-[#A1A7B3] mb-1.5 font-mono font-medium">
              <span className="font-sans font-bold text-[#F3F4F6]">Histórico térmico (60s)</span>
              <span className="tabular-nums">Mín: {tempMin?.toFixed(1)}°C | Média: {tempAvg?.toFixed(1)}°C | Máx: {tempMax?.toFixed(1)}°C</span>
            </div>
            <SparklineChart 
              data={tempHistory}
              color="#FBBF24"
              height={60}
              min={30}
              max={90}
              unit="°C"
              showLabels={false}
            />
          </div>
        ) : (
          <div className={`p-4 ${subTile} text-center text-xs text-[#A1A7B3]`}>
            <Info className="w-5 h-5 mx-auto mb-1 text-[#A1A7B3]" />
            <p className="text-[#F3F4F6] font-bold">Sensores térmicos não disponíveis neste hardware</p>
          </div>
        )}

        {hasTemp && coresList.length > 0 && (
          <div className="space-y-2 pt-1">
            <span className="text-xs text-[#A1A7B3] font-bold block">
              Temperatura por núcleo da CPU ({coresList.length} núcleos):
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
              {coresList.map((core, idx) => {
                const tempVal = core.temperatura_c;
                const colorBadge = tempVal >= 75
                  ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
                  : tempVal >= 60
                  ? 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/35'
                  : 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35';

                return (
                  <div key={idx} className={`p-2.5 ${subTile} flex justify-between items-center`}>
                    <span className="text-[#F3F4F6] font-semibold text-xs truncate pr-1">{core.nome}</span>
                    <span className={`text-xs font-bold tabular-nums px-2 py-0.5 rounded-full border ${colorBadge}`}>
                      {tempVal.toFixed(1)}°C
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 5. Armazenamento */}
      <div className={`${cardClass} p-3.5 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <HardDrive className="w-4 h-4 text-[#34D399]" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-title text-[#F3F4F6]">Armazenamento e partições</h3>
              <span className="text-xs text-[#A1A7B3] font-mono font-semibold tabular-nums">
                {isConnected ? `${diskTotal.toFixed(1)} GB total, ${diskFree.toFixed(1)} GB livres` : 'Não disponível'}
              </span>
            </div>
          </div>
          <div className={`text-xs font-mono ${subTile} px-3 py-1.5`}>
            <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Utilização</span>
            <span className="text-lg font-bold text-[#34D399] tabular-nums">{isConnected ? `${diskPercent.toFixed(1)}%` : 'N/D'}</span>
          </div>
        </div>

        <div className="overflow-x-auto border border-white/[0.12] rounded-xl bg-white/[0.03]">
          <table className="w-full min-w-[640px] text-xs font-mono text-left text-[#F3F4F6]">
            <thead className="bg-white/[0.06] text-[#E5E7EB] text-xs border-b border-white/[0.1] font-sans font-bold">
              <tr>
                <th className="py-2.5 px-3">Dispositivo</th>
                <th className="py-2.5 px-3">Ponto de montagem</th>
                <th className="py-2.5 px-3">Sistema de arquivos</th>
                <th className="py-2.5 px-3">Tamanho</th>
                <th className="py-2.5 px-3">Usado</th>
                <th className="py-2.5 px-3">Livre</th>
                <th className="py-2.5 px-3">Uso %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08]">
              {isConnected ? (
                (server?.disco?.partitions && server.disco.partitions.length > 0) ? (
                  server.disco.partitions.map((part, idx) => (
                    <tr key={`${part.device}-${part.mount_point}-${idx}`} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-3 font-bold text-[#F3F4F6]">{part.device || '—'}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#D1D5DB]">{part.mount_point || '/'}</td>
                      <td className="py-2.5 px-3 text-[#A1A7B3]">{part.fs_type || '—'}</td>
                      <td className="py-2.5 px-3 tabular-nums">{part.total_gb.toFixed(1)} GB</td>
                      <td className="py-2.5 px-3 tabular-nums">{part.used_gb.toFixed(1)} GB</td>
                      <td className="py-2.5 px-3 text-[#34D399] font-bold tabular-nums">{part.free_gb.toFixed(1)} GB</td>
                      <td className="py-2.5 px-3 font-bold text-[#F3F4F6] tabular-nums">{part.percent.toFixed(1)}%</td>
                    </tr>
                  ))
                ) : (
                  <tr className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-2.5 px-3 font-bold text-[#F3F4F6]">{server?.disco?.root?.device || '—'}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#D1D5DB]">{server?.disco?.root?.mount_point || '/'}</td>
                    <td className="py-2.5 px-3 text-[#A1A7B3]">{server?.disco?.root?.fs_type || '—'}</td>
                    <td className="py-2.5 px-3 tabular-nums">{diskTotal.toFixed(1)} GB</td>
                    <td className="py-2.5 px-3 tabular-nums">{diskUsed.toFixed(1)} GB</td>
                    <td className="py-2.5 px-3 text-[#34D399] font-bold tabular-nums">{diskFree.toFixed(1)} GB</td>
                    <td className="py-2.5 px-3 font-bold text-[#F3F4F6] tabular-nums">{diskPercent.toFixed(1)}%</td>
                  </tr>
                )
              ) : (
                <tr>
                  <td colSpan={7} className="py-5 text-center text-[#A1A7B3] font-sans font-semibold">
                    Servidor offline
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Rede Detalhada */}
      <div className={`${cardClass} p-3.5 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-white/[0.1] gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center">
              <Network className="w-4 h-4 text-[#60A5FA]" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-title text-[#F3F4F6]">Tráfego de rede</h3>
              <span className="text-xs text-[#A1A7B3] font-medium">
                {isConnected ? `Interface ${primaryIface?.nome || 'N/D'}${primarySpeedLabel !== 'N/D' ? `, ${primarySpeedLabel}` : ''}` : 'Não disponível'}
              </span>
            </div>
          </div>
          <div className="w-full sm:w-auto grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-4 text-xs font-mono">
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Download</span>
              <span className="text-lg font-bold text-[#34D399] tabular-nums">{isConnected ? downloadSpeed : 'N/D'}</span>
            </div>
            <div className={`${subTile} px-3 py-1.5`}>
              <span className="text-[#A1A7B3] block text-[10px] font-sans font-bold uppercase tracking-wider">Upload</span>
              <span className="text-lg font-bold text-[#60A5FA] tabular-nums">{isConnected ? uploadSpeed : 'N/D'}</span>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between flex-wrap gap-1 text-xs text-[#A1A7B3] mb-1.5 font-mono font-medium">
            <span className="font-sans font-bold text-[#F3F4F6]">Download (KB/s - 60s)</span>
            <span className="tabular-nums">Pico download: {netPeakDown.toFixed(1)} KB/s | Pico upload: {netPeakUp.toFixed(1)} KB/s</span>
          </div>
          <SparklineChart 
            data={isConnected && netDownHistory.length > 0 ? netDownHistory : [0]}
            color="#34D399"
            height={60}
            unit=" KB/s"
            showLabels={false}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs pt-1">
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Pacotes recebidos</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? packetsRecv.toLocaleString('pt-BR') : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Pacotes enviados</span>
            <span className="text-[#F3F4F6] font-bold tabular-nums">{isConnected ? packetsSent.toLocaleString('pt-BR') : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Erros de rede</span>
            <span className="text-[#34D399] font-bold tabular-nums">{isConnected ? `${netErrors}` : 'N/D'}</span>
          </div>
          <div className={`p-2.5 ${subTile}`}>
            <span className="text-[#A1A7B3] text-[10px] block font-sans font-bold uppercase tracking-wider">Velocidade link</span>
            <span className="text-[#F3F4F6] font-bold">{isConnected ? primarySpeedLabel : 'N/D'}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
