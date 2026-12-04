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
      <div className="p-4 sm:p-6 my-4 rounded-2xl bg-[#1A1D22]/85 backdrop-blur-md border border-white/[0.12] shadow-[0_20px_50px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.14)] text-center max-w-2xl mx-auto font-sans text-[#F3F4F6]">
        <div className="w-12 h-12 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/35 flex items-center justify-center mx-auto mb-3 text-[#F87171]">
          <WifiOff className="w-6 h-6" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/40 mb-2">
          <span className="w-2 h-2 rounded-full bg-[#F87171]" />
          Servidor offline
        </div>

        <h2 className="text-lg sm:text-xl font-bold font-title text-[#F3F4F6] mt-1">
          Não foi possível conectar ao servidor de telemetria
        </h2>

        <p className="text-xs text-[#A1A7B3] mt-1 font-mono font-medium break-all">
          Endpoint: <span className="text-[#F3F4F6] font-bold bg-white/[0.08] px-1.5 py-0.5 rounded border border-white/[0.12]">{apiUrl || '/api/system'}</span> (Servidor {serverIp})
        </p>

        {errorMessage && (
          <div className="p-3 my-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#FCA5A5] text-xs font-mono text-left font-semibold">
            <span className="font-bold text-[#F87171] block mb-0.5 font-sans">Diagnóstico:</span>
            {errorMessage}
          </div>
        )}

        <div className="text-xs text-[#F3F4F6] max-w-xl mx-auto mt-4 space-y-3 leading-relaxed text-left bg-white/[0.05] p-4 rounded-xl border border-white/[0.1]">
          <div className="p-3 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/35 text-[#F3F4F6] text-xs">
            <span className="font-bold block mb-0.5 text-[#FBBF24] font-sans">
              Política de segurança do navegador (Private Network Access):
            </span>
            <p className="text-[#D1D5DB] text-[11px] leading-relaxed">
              O navegador pode bloquear páginas externas em HTTPS de acessar endereços IP privados locais (<code>192.168.100.23</code>) dentro de iframes.
            </p>
          </div>

          <div className="space-y-1 text-xs text-[#F3F4F6]">
            <p className="font-bold text-xs font-sans">Ações recomendadas:</p>
            <ol className="list-decimal list-inside space-y-1 text-[#A1A7B3] text-xs font-medium">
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
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white font-bold text-xs transition-colors border border-white/[0.25] flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Abrir em nova aba</span>
          </a>

          <button
            onClick={onRetry}
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] text-xs font-bold transition-colors border border-white/[0.14] flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#E5E7EB]" />
            <span>Tentar novamente</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] text-xs font-bold transition-colors border border-white/[0.14] flex items-center justify-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5 text-[#D1D5DB]" />
            <span>Configurar API</span>
          </button>

          {onOpenCodeViewer && (
            <button
              onClick={onOpenCodeViewer}
              className="w-full sm:w-auto min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] text-xs font-bold transition-colors border border-white/[0.14] flex items-center justify-center gap-1.5 font-mono"
            >
              <Terminal className="w-3.5 h-3.5 text-[#D1D5DB]" />
              <span>Scripts Python</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 rounded-2xl bg-[#EF4444]/14 backdrop-blur-md border border-[#EF4444]/35 text-xs font-mono text-[#F3F4F6] shadow-[0_10px_28px_rgba(0,0,0,0.4)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="w-2.5 h-2.5 rounded-full bg-[#F87171] shrink-0" />
        <div>
          <span className="font-bold text-[#FCA5A5] font-sans">
            Comunicação interrompida com o servidor ({apiUrl})
          </span>
          <span className="text-xs text-[#D1D5DB] block font-medium">
            {errorMessage || 'A API não respondeu. Exibindo os últimos valores telemetrados.'}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end flex-wrap">
        <button
          onClick={onRetry}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EF4444]/20 hover:bg-[#EF4444]/30 text-[#FCA5A5] border border-[#EF4444]/40 text-xs font-bold transition-colors flex items-center gap-1.5"
        >
          <RefreshCw className="w-3 h-3 text-[#FCA5A5]" />
          <span>Reconectar</span>
        </button>
        <button
          onClick={onOpenSettings}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-[#F3F4F6] border border-white/[0.18] text-xs font-bold transition-colors"
        >
          Ajustar
        </button>
      </div>
    </div>
  );
};
