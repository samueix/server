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
      {alerts.map((alert) => {
        const isCritical = alert.level === 'critical';

        const getIcon = () => {
          switch (alert.id) {
            case 'temp':
              return <Flame className={`w-5 h-5 shrink-0 ${isCritical ? 'text-[#F87171]' : 'text-[#FBBF24]'}`} />;
            case 'cpu':
              return <Cpu className={`w-5 h-5 shrink-0 ${isCritical ? 'text-[#F87171]' : 'text-[#FBBF24]'}`} />;
            case 'ram':
              return <Layers className={`w-5 h-5 shrink-0 ${isCritical ? 'text-[#F87171]' : 'text-[#FBBF24]'}`} />;
            default:
              return <AlertTriangle className="w-5 h-5 shrink-0 text-[#FBBF24]" />;
          }
        };

        const bgStyles = isCritical
          ? 'bg-[#EF4444]/14 backdrop-blur-md border border-[#EF4444]/35 shadow-[0_10px_28px_rgba(0,0,0,0.4)]'
          : 'bg-[#F59E0B]/14 backdrop-blur-md border border-[#F59E0B]/35 shadow-[0_10px_28px_rgba(0,0,0,0.4)]';

        const badgeStyles = isCritical
          ? 'text-[#FCA5A5] bg-[#EF4444]/20 border border-[#EF4444]/40'
          : 'text-[#FDE68A] bg-[#F59E0B]/20 border border-[#F59E0B]/40';

        return (
          <div
            key={alert.id}
            role="alert"
            aria-live="polite"
            className={`p-3.5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[#F3F4F6] ${bgStyles}`}
          >
            <div className="flex items-center gap-3">
              {getIcon()}

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-sm font-title text-[#F3F4F6]">
                    {alert.title}
                  </span>
                  <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${badgeStyles}`}>
                    {isCritical ? 'Alerta crítico' : 'Atenção'}
                  </span>
                  <span className="text-xs font-mono font-bold text-[#E5E7EB]">
                    Valor: <strong className="underline">{alert.value}</strong> (limite: {alert.threshold})
                  </span>
                </div>
                <p className="text-xs text-[#D1D5DB] font-medium mt-0.5 leading-relaxed">
                  {alert.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center shrink-0 flex-wrap justify-end">
              {alertHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen(true)}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.18] text-xs font-bold text-[#F3F4F6] flex items-center gap-1 transition-colors"
                  title="Ver histórico de alertas desta sessão"
                  aria-label="Ver histórico de alertas"
                >
                  <History className="w-3.5 h-3.5 text-[#E5E7EB]" />
                  <span className="hidden sm:inline">Histórico ({alertHistory.length})</span>
                </button>
              )}

              {onSelectTab && (
                <button
                  onClick={() => onSelectTab(alert.tabTarget)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/[0.12] hover:bg-white/[0.2] border border-white/[0.2] text-xs font-bold text-[#F3F4F6] transition-colors"
                >
                  Inspecionar
                </button>
              )}

              {onDismissAlert && (
                <button
                  onClick={() => onDismissAlert(alert.id)}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center p-1.5 rounded-xl border border-white/[0.18] bg-white/[0.08] text-[#F3F4F6] hover:bg-white/[0.18] transition-colors"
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

      {isHistoryOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm glass-backdrop-enter">
          <div className="w-full max-w-xl rounded-t-2xl sm:rounded-2xl bg-[#191C22]/95 backdrop-blur-md border border-b-0 sm:border-b border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] overflow-hidden flex flex-col max-h-[90dvh] font-sans text-[#F3F4F6] glass-modal-enter">
            <div className="sm:hidden flex justify-center pt-2 pb-1 shrink-0 bg-white/[0.04]">
              <span className="w-10 h-1 rounded-full bg-white/25" />
            </div>
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-white/[0.1] bg-white/[0.04] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <History className="w-4 h-4 text-[#E5E7EB] shrink-0" />
                <h3 className="font-bold font-title text-sm truncate">Histórico de Alertas da Sessão (Últimas 20 ocorrências)</h3>
              </div>
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center p-1 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] glass-press shrink-0"
                aria-label="Fechar histórico"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto overscroll-contain space-y-2 flex-1 text-xs">
              {alertHistory.length === 0 ? (
                <p className="text-center text-[#9CA3AF] py-6">Nenhum alerta registrado nesta sessão.</p>
              ) : (
                alertHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl border border-white/[0.1] bg-white/[0.04] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#F3F4F6]">{item.title}</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded border font-bold ${
                          item.level === 'critical'
                            ? 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/40'
                            : 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/40'
                        }`}>
                          {item.value} (limite {item.threshold})
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A1A7B3] mt-0.5">{item.message}</p>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-[#9CA3AF] shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.timestamp}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="px-3.5 sm:px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3 border-t border-white/[0.1] bg-white/[0.04] flex justify-between items-center gap-2 text-xs shrink-0">
              {onClearAlertHistory && alertHistory.length > 0 ? (
                <button
                  onClick={() => {
                    onClearAlertHistory();
                    setIsHistoryOpen(false);
                  }}
                  className="min-h-[40px] flex items-center gap-1.5 text-[#FCA5A5] hover:underline font-bold px-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Limpar histórico</span>
                </button>
              ) : <span />}
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="min-h-[44px] sm:min-h-[38px] px-4 py-1.5 rounded-xl bg-white/[0.15] text-white font-bold border border-white/[0.2] glass-press"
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
