import React, { useState } from 'react';
import { X, Save, CheckCircle2, AlertCircle, RefreshCw, Shield, Server } from 'lucide-react';
import { loadConfig, saveConfig, AppConfig, DEFAULT_CONFIG, API } from '../config';
import { getAuthHeaders } from '../services/authService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSaved
}) => {
  const currentConfig = loadConfig();
  const [cpuThreshold, setCpuThreshold] = useState(currentConfig.cpuThreshold ?? 80);
  const [ramThreshold, setRamThreshold] = useState(currentConfig.ramThreshold ?? 85);
  const [tempThreshold, setTempThreshold] = useState(currentConfig.tempThreshold ?? 75);
  const [refreshInterval, setRefreshInterval] = useState(currentConfig.refreshIntervalSeconds ?? 3);

  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState<string>('');

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    setTestStatus('testing');
    setTestMessage('Testando endpoints relativos do Nginx (/api/system e /adguard-api/status)...');

    try {
      const authHeaders = getAuthHeaders();
      const apiRes = await fetch('/api/system', {
        method: 'GET',
        headers: { 
          'Accept': 'application/json',
          ...authHeaders
        },
        signal: AbortSignal.timeout(4000)
      });

      if (!apiRes.ok) {
        throw new Error(`Endpoint /api/system respondeu com status HTTP ${apiRes.status}`);
      }

      const apiData = await apiRes.json();

      let adguardMsg = '';
      try {
        const adguardRes = await fetch(`${API.adguard}/status`, {
          method: 'GET',
          headers: { 'Accept': 'application/json' },
          signal: AbortSignal.timeout(3000)
        });
        if (adguardRes.ok) {
          const adguardData = await adguardRes.json();
          adguardMsg = ` | AdGuard Home ${adguardData.version || 'Online'}`;
        }
      } catch {
        adguardMsg = ' | AdGuard Home offline ou aguardando proxy';
      }

      setTestStatus('success');
      const hostname = apiData.system?.hostname || apiData.hostname || apiData.servidor || 'samuelserver';
      setTestMessage(`Conectado com sucesso via Nginx! Servidor: ${hostname}${adguardMsg}`);
    } catch (err: any) {
      setTestStatus('error');
      if (err.name === 'AbortError') {
        setTestMessage('Tempo esgotado (timeout 4s). Verifique se o Nginx e o FastAPI estão ativos.');
      } else {
        setTestMessage(err.message || 'Falha ao conectar via Nginx.');
      }
    }
  };

  const handleSave = () => {
    const newConfig: AppConfig = {
      cpuThreshold: Number(cpuThreshold) || 80,
      ramThreshold: Number(ramThreshold) || 85,
      tempThreshold: Number(tempThreshold) || 75,
      refreshIntervalSeconds: Number(refreshInterval) || 3,
      serverIpv6: currentConfig.serverIpv6 || DEFAULT_CONFIG.serverIpv6
    };
    saveConfig(newConfig);
    onSaved();
    onClose();
  };

  const handleResetDefault = () => {
    setCpuThreshold(DEFAULT_CONFIG.cpuThreshold ?? 80);
    setRamThreshold(DEFAULT_CONFIG.ramThreshold ?? 85);
    setTempThreshold(DEFAULT_CONFIG.tempThreshold ?? 75);
    setRefreshInterval(DEFAULT_CONFIG.refreshIntervalSeconds ?? 3);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#1A1A2E]/60 glass:bg-black/70 glass:backdrop-blur-sm select-none">
      <div className="w-full max-w-lg rounded-xl glass:rounded-2xl bg-white glass:bg-[#191C22]/90 glass:backdrop-blur-2xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[6px_6px_0px_#1A1A2E] glass:shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] font-sans relative animate-in fade-in zoom-in-95 duration-150 text-[#1A1A2E] glass:text-[#F3F4F6]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 border-b-2 glass:border-b border-[#1A1A2E] glass:border-white/[0.1] bg-[#FFF7E8] glass:bg-white/[0.04]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.1] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.16] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center text-[#FF5A36] glass:text-[#E5E7EB] shrink-0">
              <Server className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold font-title text-[#1A1A2E] glass:text-[#F3F4F6] truncate">
                Configurações da infraestrutura
              </h2>
              <span className="text-[11px] sm:text-xs text-[#4A4A68] glass:text-[#A1A7B3] font-mono block truncate">
                Rotas de proxy Nginx e limiares operacionais
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] rounded-md glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] bg-white glass:bg-white/[0.08] flex items-center justify-center text-[#1A1A2E] glass:text-[#F3F4F6] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.16] shadow-[1px_1px_0px_#1A1A2E] glass:shadow-none transition shrink-0"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto text-xs">
          {/* Informação sobre Nginx e Autenticação */}
          <div className="p-3.5 rounded-lg glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.05] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.1] text-[#1A1A2E] glass:text-[#F3F4F6]">
            <div className="flex items-center gap-2 text-[#1A1A2E] glass:text-[#F3F4F6] font-bold mb-1">
              <Shield className="w-4 h-4 text-[#FF5A36] glass:text-[#D1D5DB]" />
              <span>Arquitetura de proxy Nginx</span>
            </div>
            <p className="text-xs text-[#4A4A68] glass:text-[#A1A7B3] leading-relaxed font-mono">
              Todas as requisições utilizam caminhos relativos (<code className="text-[#1A1A2E] glass:text-[#F3F4F6] font-bold bg-white glass:bg-white/[0.1] px-1 py-0.5 rounded border border-[#1A1A2E]/20 glass:border-white/[0.14]">/api/</code> e <code className="text-[#1A1A2E] glass:text-[#F3F4F6] font-bold bg-white glass:bg-white/[0.1] px-1 py-0.5 rounded border border-[#1A1A2E]/20 glass:border-white/[0.14]">/adguard-api/</code>). O Nginx injeta silenciosamente as chaves e credenciais no backend local.
            </p>
          </div>

          {/* Teste de Conexão */}
          <div className="space-y-2">
            <button
              onClick={handleTestConnection}
              disabled={testStatus === 'testing'}
              className="w-full py-2.5 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.08] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.14] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.15] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-bold shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center gap-2 transition disabled:opacity-50 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FF5A36] glass:text-[#E5E7EB] ${testStatus === 'testing' ? 'animate-spin' : ''}`} />
              <span>{testStatus === 'testing' ? 'Testando proxies...' : 'Testar conexão dos proxies (/api e /adguard-api)'}</span>
            </button>

            {testStatus === 'success' && (
              <div className="p-3 rounded-lg glass:rounded-xl bg-[#D1FADF] glass:bg-[#22C55E]/15 border-2 glass:border border-[#12B76A] glass:border-[#22C55E]/40 text-[#12B76A] glass:text-[#6EE7B7] flex items-start gap-2 text-xs font-mono font-bold">
                <CheckCircle2 className="w-4 h-4 text-[#12B76A] glass:text-[#34D399] shrink-0 mt-0.5" />
                <span>{testMessage}</span>
              </div>
            )}

            {testStatus === 'error' && (
              <div className="p-3 rounded-lg glass:rounded-xl bg-[#FEE4E2] glass:bg-[#EF4444]/15 border-2 glass:border border-[#F04438] glass:border-[#EF4444]/40 text-[#F04438] glass:text-[#FCA5A5] flex items-start gap-2 text-xs font-mono font-bold">
                <AlertCircle className="w-4 h-4 text-[#F04438] glass:text-[#F87171] shrink-0 mt-0.5" />
                <span>{testMessage}</span>
              </div>
            )}
          </div>

          <div className="border-t-2 glass:border-t border-[#1A1A2E]/20 glass:border-white/[0.1] pt-4 space-y-3">
            <span className="text-xs font-bold font-title text-[#1A1A2E] glass:text-[#F3F4F6] block">Limiares de alerta</span>

              <div className="space-y-1">
                <label className="text-[#4A4A68] glass:text-[#A1A7B3] text-xs font-bold block font-sans">
                  Alerta de CPU (%) (1 a 100)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={cpuThreshold}
                  onChange={(e) => setCpuThreshold(Math.min(100, Math.max(1, Number(e.target.value))))}
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.06] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] font-mono text-sm sm:text-xs focus:outline-none focus:border-[#FF5A36] glass:focus:border-white/[0.35] focus:shadow-[2px_2px_0px_#FF5A36] glass:focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#4A4A68] glass:text-[#A1A7B3] text-xs font-bold block font-sans">
                  Alerta de RAM (%) (1 a 100)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={ramThreshold}
                  onChange={(e) => setRamThreshold(Math.min(100, Math.max(1, Number(e.target.value))))}
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.06] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] font-mono text-sm sm:text-xs focus:outline-none focus:border-[#FF5A36] glass:focus:border-white/[0.35] focus:shadow-[2px_2px_0px_#FF5A36] glass:focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#4A4A68] glass:text-[#A1A7B3] text-xs font-bold block font-sans">
                  Alerta de temperatura (°C) (30 a 110)
                </label>
                <input
                  type="number"
                  min="30"
                  max="110"
                  value={tempThreshold}
                  onChange={(e) => setTempThreshold(Math.min(110, Math.max(30, Number(e.target.value))))}
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.06] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] font-mono text-sm sm:text-xs focus:outline-none focus:border-[#FF5A36] glass:focus:border-white/[0.35] focus:shadow-[2px_2px_0px_#FF5A36] glass:focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[#4A4A68] glass:text-[#A1A7B3] text-xs font-bold block font-sans">
                  Intervalo de atualização (2 a 30 segundos)
                </label>
                <input
                  type="number"
                  min="2"
                  max="30"
                  value={refreshInterval}
                  onChange={(e) => setRefreshInterval(Math.min(30, Math.max(2, Number(e.target.value))))}
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.06] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] font-mono text-sm sm:text-xs focus:outline-none focus:border-[#FF5A36] glass:focus:border-white/[0.35] focus:shadow-[2px_2px_0px_#FF5A36] glass:focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)]"
                />
              </div>
            </div>
          </div>

        {/* Footer */}
        <div className="flex items-center justify-between flex-wrap gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-t-2 glass:border-t border-[#1A1A2E] glass:border-white/[0.1] bg-[#FFF7E8] glass:bg-white/[0.04]">
          <button
            onClick={handleResetDefault}
            className="text-xs text-[#4A4A68] glass:text-[#A1A7B3] hover:text-[#1A1A2E] glass:hover:text-white underline font-semibold transition font-mono py-1"
          >
            Restaurar padrões
          </button>
          <div className="flex items-center gap-2.5 flex-wrap ml-auto">
            <button
              onClick={onClose}
              className="min-h-[40px] px-3.5 py-2 rounded-md glass:rounded-xl text-xs font-bold text-[#1A1A2E] glass:text-[#F3F4F6] bg-white glass:bg-white/[0.08] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.14] transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
            >
              Cancelar
            </button>
            <button
              onClick={handleSave}
              className="min-h-[40px] px-4 py-2 rounded-md glass:rounded-xl text-xs font-bold bg-[#FF5A36] glass:bg-white/[0.18] hover:bg-[#E04522] glass:hover:bg-white/[0.26] text-white transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.28] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] flex items-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Salvar alterações</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
