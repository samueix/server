import React, { useEffect, useMemo, useState } from 'react';
import { 
  Server, 
  Cpu, 
  Layers, 
  Clock
} from 'lucide-react';
import { ApiServerResponse } from '../../types';
import { getStoredAuth } from '../../services/authService';

interface SystemTabProps {
  server: ApiServerResponse | null;
  serverIp: string;
  serverTimeOffsetMs?: number;
  isConnected: boolean;
  onOpenCodeViewer: () => void;
}

export const SystemTab: React.FC<SystemTabProps> = ({
  server,
  serverIp,
  serverTimeOffsetMs = 0,
  isConnected,
  onOpenCodeViewer
}) => {
  const [tickNow, setTickNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setTickNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const hostname = server?.sistema?.hostname || server?.servidor || 'Não disponível';
  const osName = server?.sistema?.nome || (isConnected ? 'Linux' : 'Não disponível');
  const osVersion = server?.sistema?.versao || (isConnected ? '—' : 'Não disponível');
  const arch = server?.sistema?.arquitetura || 'Não disponível';
  const kernel = server?.sistema?.kernel || (isConnected ? '—' : 'Não disponível');

  const cpuPhysical = server?.cpu?.nucleos_fisicos || 0;
  const cpuLogical = server?.cpu?.nucleos_logicos || 0;
  const cpuFreq = server?.cpu?.frequencia_mhz;
  const ramTotal = server?.memoria?.total_gb || 0;
  const diskTotal = server?.disco?.total_gb || 0;
  const swapTotalGb = server?.memoria?.swap_total_gb ?? (server as any)?.memoria?.swap?.total_gb ?? 0;
  const swapUsedGb = server?.memoria?.swap_usada_gb ?? (server as any)?.memoria?.swap?.used_gb ?? 0;
  const swapPercent = swapTotalGb > 0 ? Math.round((swapUsedGb / swapTotalGb) * 1000) / 10 : 0;
  const swapStatusLabel = !isConnected
    ? 'Não disponível'
    : swapTotalGb > 0
      ? `${swapTotalGb.toFixed(2)} GB total • ${swapUsedGb.toFixed(2)} GB em uso (${swapPercent.toFixed(1)}%) • Ativo`
      : '0.00 GB total • 0.00 GB em uso • Desativado';

  const uptimeDays = server?.uptime?.dias || 0;
  const uptimeHours = server?.uptime?.horas || 0;
  const uptimeMinutes = server?.uptime?.minutos || 0;
  const uptimeSeconds = server?.uptime?.segundos || 0;

  const serverDateTime = useMemo(() => {
    const effectiveMs = tickNow + serverTimeOffsetMs;
    const d = new Date(effectiveMs);
    const tz = server?.sistema?.timezone;
    const opts: Intl.DateTimeFormatOptions = {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      ...(tz ? { timeZone: tz } : {})
    };
    try {
      return d.toLocaleString('pt-BR', opts);
    } catch {
      return d.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }
  }, [server, tickNow, serverTimeOffsetMs]);

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Header */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/[0.1] border border-white/[0.18] flex items-center justify-center shrink-0">
              <Server className="w-5 h-5 text-[#E5E7EB]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold font-title text-white">Ficha técnica do Ubuntu Server</h2>
              <span className="text-xs text-[#A1A7B3] font-medium">
                Especificações de hardware, sistema operacional, kernel e ambiente
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-mono font-bold ${
              isConnected 
                ? 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#6EE7B7]' 
                : 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#FCA5A5]'
            }`}>
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`} />
              {isConnected ? 'Sistema operacional ativo' : 'Servidor offline'}
            </span>
          </div>
        </div>
      </div>

      {/* Grid com Ficha Técnica Completa */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Seção 1: Identificação do Sistema Operacional */}
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] space-y-3.5">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.1]">
            <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.16] flex items-center justify-center shrink-0">
              <Server className="w-3.5 h-3.5 text-[#E5E7EB]" />
            </div>
            <h3 className="text-sm font-bold font-title text-white">
              Sistema operacional e host
            </h3>
          </div>

          <div className="divide-y divide-white/[0.08] font-mono text-xs">
            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Hostname</span>
              <span className="text-white font-bold break-all text-left sm:text-right">{hostname}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Distribuição</span>
              <span className="text-[#E5E7EB] font-semibold break-all text-left sm:text-right">{osName}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Versão do Ubuntu</span>
              <span className="text-[#E5E7EB] font-semibold break-all text-left sm:text-right">{osVersion}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Versão do kernel</span>
              <span className="text-[#E5E7EB] font-semibold break-all text-left sm:text-right">{kernel}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Arquitetura</span>
              <span className="text-[#E5E7EB] font-semibold text-left sm:text-right">{arch}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Sessão administrativa</span>
              <span className="text-[#7DD3FC] font-bold break-all text-left sm:text-right">
                {(() => {
                  const auth = getStoredAuth();
                  return auth?.user ? `${auth.user} (${auth.role})` : 'Não disponível';
                })()}
              </span>
            </div>
          </div>
        </div>

        {/* Seção 2: Hardware & Processamento */}
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] space-y-3.5">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.1]">
            <div className="w-7 h-7 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center shrink-0">
              <Cpu className="w-3.5 h-3.5 text-[#7DD3FC]" />
            </div>
            <h3 className="text-sm font-bold font-title text-white">
              Hardware e capacidade
            </h3>
          </div>

          <div className="divide-y divide-white/[0.08] font-mono text-xs">
            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Núcleos de CPU</span>
              <span className="text-white font-bold tabular-nums text-left sm:text-right">
                {isConnected ? `${cpuPhysical} físicos / ${cpuLogical} lógicos` : 'Não disponível'}
              </span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Frequência da CPU</span>
              <span className="text-white font-bold tabular-nums text-left sm:text-right">{isConnected && cpuFreq ? `${cpuFreq} MHz` : (isConnected ? 'Dinâmica / ACPI' : 'N/D')}</span>
            </div>

            {server?.temperatura?.temperatura_c !== undefined && server?.temperatura?.temperatura_c !== null && (
              <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
                <span className="text-[#A1A7B3] font-sans font-bold">Temperatura da CPU</span>
                <span className="text-[#FDE68A] font-bold tabular-nums text-left sm:text-right">{server.temperatura.temperatura_c.toFixed(1)}°C</span>
              </div>
            )}

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Memória RAM instalada</span>
              <span className="text-white font-bold tabular-nums text-left sm:text-right">{isConnected ? `${ramTotal.toFixed(2)} GB` : 'Não disponível'}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Swap</span>
              <span className="text-white font-bold tabular-nums text-left sm:text-right break-words">{swapStatusLabel}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Armazenamento primário</span>
              <span className="text-white font-bold tabular-nums text-left sm:text-right">
                {isConnected ? `${diskTotal.toFixed(1)} GB${server?.disco?.root?.fs_type ? ` (${server.disco.root.fs_type})` : ''}` : 'Não disponível'}
              </span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Dispositivo de bloco</span>
              <span className="text-[#E5E7EB] font-semibold break-all text-left sm:text-right">
                {isConnected
                  ? (server?.disco?.root?.device ? `${server.disco.root.device} (${server.disco.root.mount_point || '/'})` : (server?.disco?.root?.mount_point || '/'))
                  : 'Não disponível'}
              </span>
            </div>
          </div>
        </div>

        {/* Seção 3: BIOS, Placa-Mãe & Fabricante */}
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] space-y-3.5">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.1]">
            <div className="w-7 h-7 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/30 flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5 text-[#6EE7B7]" />
            </div>
            <h3 className="text-sm font-bold font-title text-white">
              Placa-mãe, BIOS e fabricante
            </h3>
          </div>

          <div className="divide-y divide-white/[0.08] font-mono text-xs">
            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Modo de firmware</span>
              <span className="text-white font-bold break-all text-left sm:text-right">{isConnected ? (server?.sistema?.firmware || 'Não disponível') : 'Não disponível'}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Fabricante do hardware</span>
              <span className="text-[#E5E7EB] font-semibold break-all text-left sm:text-right">{isConnected ? (server?.sistema?.hardware_vendor || 'Não disponível') : 'Não disponível'}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Modelo da placa-mãe</span>
              <span className="text-[#E5E7EB] font-semibold break-all text-left sm:text-right">{isConnected ? (server?.sistema?.hardware_model || 'Não disponível') : 'Não disponível'}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Arquitetura do sistema</span>
              <span className="text-[#E5E7EB] font-semibold text-left sm:text-right">{isConnected ? arch : 'Não disponível'}</span>
            </div>
          </div>
        </div>

        {/* Seção 4: Tempo Ligado, Data/Hora & Timezone */}
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] space-y-3.5">
          <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.1]">
            <div className="w-7 h-7 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 text-[#FDE68A]" />
            </div>
            <h3 className="text-sm font-bold font-title text-white">
              Tempo ligado, data/hora e timezone
            </h3>
          </div>

          <div className="divide-y divide-white/[0.08] font-mono text-xs">
            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Tempo ligado (uptime)</span>
              <span className="text-[#6EE7B7] font-bold tabular-nums text-left sm:text-right">
                {isConnected ? `${uptimeDays} dias, ${uptimeHours} horas, ${uptimeMinutes} min, ${uptimeSeconds} seg` : 'Não disponível'}
              </span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Data e hora do servidor</span>
              <span className="text-white font-bold tabular-nums text-left sm:text-right">{serverDateTime}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Fuso horário (timezone)</span>
              <span className="text-[#E5E7EB] font-semibold text-left sm:text-right">{isConnected ? (server?.sistema?.timezone || 'Não disponível') : 'Não disponível'}</span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Sincronização NTP</span>
              <span className={`font-bold text-left sm:text-right ${server?.sistema?.ntp_synced === true ? 'text-[#6EE7B7]' : 'text-[#A1A7B3]'}`}>
                {isConnected
                  ? (server?.sistema?.ntp_synced === true ? 'Sincronizado' : server?.sistema?.ntp_synced === false ? 'Não sincronizado' : 'Não disponível')
                  : 'Não disponível'}
              </span>
            </div>

            <div className="flex justify-between py-2.5 gap-3 flex-wrap sm:flex-nowrap">
              <span className="text-[#A1A7B3] font-sans font-bold">Estado operacional</span>
              <span className="text-white font-bold text-left sm:text-right">{isConnected ? 'Normal / Sem falhas pendentes' : 'Offline'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
