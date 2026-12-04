import React from 'react';
import { WifiOff, RefreshCw, Settings, ExternalLink, Terminal } from 'lucide-react';

interface OfflineBannerProps {
  serverIp: string;
  apiUrl: string;
  errorMessage?: string;
  onRetry: () => void;
  onOpenSettings: () => void;
  onOpenCodeViewer?: () => void;
  isInitialLoad?: boolean;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  serverIp,
  apiUrl,
  errorMessage,
  onRetry,
  onOpenSettings,
  onOpenCodeViewer,
  isInitialLoad = false
}) => {
  if (isInitialLoad) {
    return (
      <div className="p-4 sm:p-6 my-4 rounded-xl glass:rounded-2xl bg-white glass:bg-[#1A1D22]/70 glass:backdrop-blur-2xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.12] shadow-[6px_6px_0px_#1A1A2E] glass:shadow-[0_20px_50px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.16)] text-center max-w-2xl mx-auto font-sans text-[#1A1A2E] glass:text-[#F3F4F6]">
        <div className="w-12 h-12 rounded-xl glass:rounded-2xl bg-[#FEE4E2] glass:bg-[#EF4444]/15 border-2 glass:border border-[#1A1A2E] glass:border-[#EF4444]/35 shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center mx-auto mb-3 text-[#F04438] glass:text-[#F87171]">
          <WifiOff className="w-6 h-6" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#FEE4E2] glass:bg-[#EF4444]/15 text-[#F04438] glass:text-[#FCA5A5] border-2 glass:border border-[#F04438] glass:border-[#EF4444]/40 mb-2 shadow-[1px_1px_0px_#F04438] glass:shadow-none">
          <span className="w-2 h-2 rounded-full bg-[#F04438] glass:bg-[#F87171]" />
          Servidor offline
        </div>

        <h2 className="text-lg sm:text-xl font-bold font-title text-[#1A1A2E] glass:text-[#F3F4F6] mt-1">
          Não foi possível conectar ao servidor de telemetria
        </h2>

        <p className="text-xs text-[#4A4A68] glass:text-[#A1A7B3] mt-1 font-mono font-medium break-all">
          Endpoint: <span className="text-[#1A1A2E] glass:text-[#F3F4F6] font-bold bg-[#FFF7E8] glass:bg-white/[0.08] px-1.5 py-0.5 rounded border border-[#1A1A2E]/20 glass:border-white/[0.12]">{apiUrl || '/api/system'}</span> (Servidor {serverIp})
        </p>

        {errorMessage && (
          <div className="p-3 my-3 rounded-lg glass:rounded-xl bg-[#FEE4E2] glass:bg-[#EF4444]/15 border-2 glass:border border-[#F04438] glass:border-[#EF4444]/35 text-[#F04438] glass:text-[#FCA5A5] text-xs font-mono text-left font-semibold">
            <span className="font-bold text-[#F04438] glass:text-[#F87171] block mb-0.5 font-sans">Diagnóstico:</span>
            {errorMessage}
          </div>
        )}

        <div className="text-xs text-[#1A1A2E] glass:text-[#F3F4F6] max-w-xl mx-auto mt-4 space-y-3 leading-relaxed text-left bg-[#FFF7E8] glass:bg-white/[0.05] p-4 rounded-lg glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.1]">
          <div className="p-3 rounded-md glass:rounded-xl bg-[#FEF0C7] glass:bg-[#F59E0B]/12 border border-[#F79009] glass:border-[#F59E0B]/35 text-[#1A1A2E] glass:text-[#F3F4F6] text-xs">
            <span className="font-bold block mb-0.5 text-[#F79009] glass:text-[#FBBF24] font-sans">
              Política de segurança do navegador (Private Network Access):
            </span>
            <p className="text-[#4A4A68] glass:text-[#D1D5DB] text-[11px] leading-relaxed">
              O navegador pode bloquear páginas externas em HTTPS de acessar endereços IP privados locais (<code>192.168.100.23</code>) dentro de iframes.
            </p>
          </div>

          <div className="space-y-1 text-xs text-[#1A1A2E] glass:text-[#F3F4F6]">
            <p className="font-bold text-xs font-sans">Ações recomendadas:</p>
            <ol className="list-decimal list-inside space-y-1 text-[#4A4A68] glass:text-[#A1A7B3] text-xs font-medium">
              <li>Abra o painel em uma nova aba fora do iframe.</li>
              <li>Certifique-se de que a API no servidor Ubuntu está em execução na porta <code>8000</code>.</li>
              <li>Confira no seu script FastAPI o cabeçalho <code>Access-Control-Allow-Private-Network: true</code>.</li>
            </ol>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-md glass:rounded-xl bg-[#FF5A36] glass:bg-white/[0.16] hover:bg-[#E04522] glass:hover:bg-white/[0.24] text-white font-bold text-xs transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.25] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir em nova aba</span>
          </a>

          <button
            onClick={onRetry}
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.08] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.15] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-bold transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#FF5A36] glass:text-[#E5E7EB]" />
            <span>Tentar novamente</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.08] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.15] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-bold transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
          >
            <Settings className="w-3.5 h-3.5 text-[#00A6FB] glass:text-[#D1D5DB]" />
            <span>Configurar API</span>
          </button>

          {onOpenCodeViewer && (
            <button
              onClick={onOpenCodeViewer}
              className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.08] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.15] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-bold transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center gap-1.5 font-mono active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
            >
              <Terminal className="w-3.5 h-3.5 text-[#1A1A2E] glass:text-[#D1D5DB]" />
              <span>Scripts Python</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Notificação no topo caso a telemetria caia durante o uso
  return (
    <div className="p-3.5 rounded-lg glass:rounded-2xl bg-[#FEE4E2] glass:bg-[#EF4444]/14 glass:backdrop-blur-xl border-2 glass:border border-[#F04438] glass:border-[#EF4444]/35 text-xs font-mono text-[#1A1A2E] glass:text-[#F3F4F6] shadow-[3px_3px_0px_#F04438] glass:shadow-[0_10px_28px_rgba(0,0,0,0.4)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="w-2.5 h-2.5 rounded-full bg-[#F04438] glass:bg-[#F87171] border border-[#1A1A2E] glass:border-transparent shrink-0" />
        <div>
          <span className="font-bold text-[#F04438] glass:text-[#FCA5A5] font-sans">
            Comunicação interrompida com o servidor ({apiUrl})
          </span>
          <span className="text-xs text-[#4A4A68] glass:text-[#D1D5DB] block font-medium">
            {errorMessage || 'A API não respondeu. Exibindo os últimos valores telemetrados.'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end flex-wrap">
        <button
          onClick={onRetry}
          className="min-h-[38px] px-3 py-1.5 rounded-md glass:rounded-xl bg-white glass:bg-[#EF4444]/20 hover:bg-[#FEE4E2] glass:hover:bg-[#EF4444]/30 text-[#F04438] glass:text-[#FCA5A5] border-2 glass:border border-[#F04438] glass:border-[#EF4444]/40 shadow-[2px_2px_0px_#F04438] glass:shadow-none text-xs font-bold transition flex items-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
        >
          <RefreshCw className="w-3 h-3 text-[#F04438] glass:text-[#FCA5A5]" />
          <span>Reconectar</span>
        </button>
        <button
          onClick={onOpenSettings}
          className="min-h-[38px] px-3 py-1.5 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.1] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.18] text-[#1A1A2E] glass:text-[#F3F4F6] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.18] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none text-xs font-bold transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
        >
          Ajustar
        </button>
      </div>
    </div>
  );
};
