import React, { useState } from 'react';
import { Flame, Cpu, Layers, X, AlertTriangle, History, Trash2, Clock } from 'lucide-react';
import { NavigationTab, AlertHistoryItem } from '../types';

export interface ActiveAlert {
  id: 'cpu' | 'ram' | 'temp';
  level: 'warning' | 'critical';
  title: string;
  message: string;
  value: string;
  threshold: string;
  tabTarget: NavigationTab;
}

interface AlertBannerProps {
  alerts: ActiveAlert[];
  alertHistory?: AlertHistoryItem[];
  onDismissAlert?: (id: string) => void;
  onSelectTab?: (tab: NavigationTab) => void;
  onClearAlertHistory?: () => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  alerts,
  alertHistory = [],
  onDismissAlert,
  onSelectTab,
  onClearAlertHistory
}) => {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  if ((!alerts || alerts.length === 0) && alertHistory.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {/* Active Alerts */}
      {alerts.map((alert) => {
        const isCritical = alert.level === 'critical';

        const getIcon = () => {
          switch (alert.id) {
            case 'temp':
              return <Flame className={`w-5 h-5 shrink-0 ${isCritical ? 'text-[#F04438] glass:text-[#F87171]' : 'text-[#F79009] glass:text-[#FBBF24]'}`} />;
            case 'cpu':
              return <Cpu className={`w-5 h-5 shrink-0 ${isCritical ? 'text-[#F04438] glass:text-[#F87171]' : 'text-[#F79009] glass:text-[#FBBF24]'}`} />;
            case 'ram':
              return <Layers className={`w-5 h-5 shrink-0 ${isCritical ? 'text-[#F04438] glass:text-[#F87171]' : 'text-[#F79009] glass:text-[#FBBF24]'}`} />;
            default:
              return <AlertTriangle className="w-5 h-5 shrink-0 text-[#F79009] glass:text-[#FBBF24]" />;
          }
        };

        const bgStyles = isCritical
          ? 'bg-[#FEE4E2] glass:bg-[#EF4444]/14 glass:backdrop-blur-xl border-2 glass:border border-[#F04438] glass:border-[#EF4444]/35 shadow-[3px_3px_0px_#F04438] glass:shadow-[0_10px_28px_rgba(0,0,0,0.4)]'
          : 'bg-[#FEF0C7] glass:bg-[#F59E0B]/14 glass:backdrop-blur-xl border-2 glass:border border-[#F79009] glass:border-[#F59E0B]/35 shadow-[3px_3px_0px_#F79009] glass:shadow-[0_10px_28px_rgba(0,0,0,0.4)]';

        const badgeStyles = isCritical
          ? 'text-[#F04438] glass:text-[#FCA5A5] bg-white glass:bg-[#EF4444]/20 border border-[#F04438] glass:border-[#EF4444]/40'
          : 'text-[#F79009] glass:text-[#FDE68A] bg-white glass:bg-[#F59E0B]/20 border border-[#F79009] glass:border-[#F59E0B]/40';

        return (
          <div
            key={alert.id}
            role="alert"
            aria-live="polite"
            className={`p-3.5 rounded-lg glass:rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[#1A1A2E] glass:text-[#F3F4F6] ${bgStyles}`}
          >
            <div className="flex items-center gap-3">
              {getIcon()}

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm font-title text-[#1A1A2E] glass:text-[#F3F4F6]">
                    {alert.title}
                  </span>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${badgeStyles}`}>
                    {isCritical ? 'Alerta crítico' : 'Atenção'}
                  </span>
                  <span className="text-xs font-mono font-bold text-[#1A1A2E] glass:text-[#E5E7EB]">
                    Valor: <strong className="underline">{alert.value}</strong> (limite: {alert.threshold})
                  </span>
                </div>
                <p className="text-xs text-[#4A4A68] glass:text-[#D1D5DB] font-medium mt-0.5 leading-relaxed">
                  {alert.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center shrink-0 flex-wrap justify-end">
              {alertHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen(true)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.1] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.18] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.18] text-xs font-bold text-[#1A1A2E] glass:text-[#F3F4F6] shadow-[1.5px_1.5px_0px_#1A1A2E] glass:shadow-none flex items-center gap-1 transition"
                  title="Ver histórico de alertas desta sessão"
                  aria-label="Ver histórico de alertas"
                >
                  <History className="w-3.5 h-3.5 text-[#FF5A36] glass:text-[#E5E7EB]" />
                  <span className="hidden sm:inline">Histórico ({alertHistory.length})</span>
                </button>
              )}

              {onSelectTab && (
                <button
                  onClick={() => onSelectTab(alert.tabTarget)}
                  className="min-h-[36px] px-3 py-1.5 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.12] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.2] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.2] text-xs font-bold text-[#1A1A2E] glass:text-[#F3F4F6] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none transition active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
                >
                  Inspecionar
                </button>
              )}

              {onDismissAlert && (
                <button
                  onClick={() => onDismissAlert(alert.id)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center p-1.5 rounded-md glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.18] bg-white glass:bg-white/[0.08] text-[#1A1A2E] glass:text-[#F3F4F6] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.18] transition shadow-[1px_1px_0px_#1A1A2E] glass:shadow-none"
                  title="Dispensar aviso por agora"
                  aria-label="Dispensar alerta"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}

      {/* Modal Histórico dos últimos 20 alertas */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#1A1A2E]/60 glass:bg-black/70 glass:backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-xl glass:rounded-2xl bg-white glass:bg-[#191C22]/90 glass:backdrop-blur-2xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[6px_6px_0px_#1A1A2E] glass:shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] overflow-hidden flex flex-col max-h-[88vh] font-sans text-[#1A1A2E] glass:text-[#F3F4F6]">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b-2 glass:border-b border-[#1A1A2E] glass:border-white/[0.1] bg-[#FFF7E8] glass:bg-white/[0.04]">
              <div className="flex items-center gap-2 min-w-0">
                <History className="w-4 h-4 text-[#FF5A36] glass:text-[#E5E7EB] shrink-0" />
                <h3 className="font-bold font-title text-sm truncate">Histórico de Alertas da Sessão (Últimas 20 ocorrências)</h3>
              </div>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center p-1 rounded-md glass:rounded-xl border border-[#1A1A2E] glass:border-white/[0.14] bg-white glass:bg-white/[0.08] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.16] shrink-0"
                aria-label="Fechar histórico"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto space-y-2 flex-1 text-xs">
              {alertHistory.length === 0 ? (
                <p className="text-center text-[#717188] glass:text-[#9CA3AF] py-6">Nenhum alerta registrado nesta sessão.</p>
              ) : (
                alertHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.1] bg-[#FFF7E8]/50 glass:bg-white/[0.04] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#1A1A2E] glass:text-[#F3F4F6]">{item.title}</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border font-bold ${
                          item.level === 'critical'
                            ? 'bg-[#FEE4E2] text-[#F04438] border-[#F04438] glass:bg-[#EF4444]/15 glass:text-[#FCA5A5] glass:border-[#EF4444]/40'
                            : 'bg-[#FEF0C7] text-[#F79009] border-[#F79009] glass:bg-[#F59E0B]/15 glass:text-[#FDE68A] glass:border-[#F59E0B]/40'
                        }`}>
                          {item.value} (limite {item.threshold})
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4A4A68] glass:text-[#A1A7B3] mt-0.5">{item.message}</p>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-[#717188] glass:text-[#9CA3AF] shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.timestamp}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="p-3 border-t-2 glass:border-t border-[#1A1A2E] glass:border-white/[0.1] bg-[#FFF7E8] glass:bg-white/[0.04] flex justify-between items-center text-xs">
              {onClearAlertHistory && alertHistory.length > 0 ? (
                <button
                  onClick={() => {
                    onClearAlertHistory();
                    setIsHistoryOpen(false);
                  }}
                  className="flex items-center gap-1.5 text-[#F04438] glass:text-[#FCA5A5] hover:underline font-bold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Limpar histórico</span>
                </button>
              ) : <span />}
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="px-4 py-1.5 rounded-md glass:rounded-xl bg-[#1A1A2E] glass:bg-white/[0.15] text-white font-bold glass:border glass:border-white/[0.2]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
