import React from 'react';
import { 
  Menu, 
  RefreshCw, 
  Settings,
  LogOut,
  User,
  Lock,
  Unlock
} from 'lucide-react';
import { ConnectionStatus, NavigationTab } from '../types';
import { ServerPanelLogo } from './ServerPanelLogo';

interface HeaderProps {
  connectionStatus: ConnectionStatus;
  isStaleData: boolean;
  hostname: string;
  serverIp: string;
  uptimeFormatted: string;
  isRefreshing: boolean;
  onManualRefresh: () => void;
  onOpenSettings: () => void;
  onToggleMobileMenu: () => void;
  currentTab: NavigationTab;
  errorMessage?: string;
  activeAlertsCount?: number;
  currentUser?: string | null;
  onLogout?: () => void;
  sessionLocked?: boolean;
  onToggleLock?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  connectionStatus,
  isStaleData,
  serverIp,
  uptimeFormatted,
  isRefreshing,
  onManualRefresh,
  onOpenSettings,
  onToggleMobileMenu,
  activeAlertsCount = 0,
  currentUser,
  onLogout,
  sessionLocked,
  onToggleLock
}) => {
  const isOnline = connectionStatus === 'connected';

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#121418]/80 backdrop-blur-md border-b border-white/[0.11] flex items-center px-2.5 sm:px-4 lg:px-6 select-none shadow-[0_8px_24px_rgba(0,0,0,0.4),inset_0_-1px_0_rgba(255,255,255,0.05)]">
      <div className="w-full flex items-center justify-between gap-2 sm:gap-3 min-w-0">
        {/* Lado esquerdo: [LOGO] Server Panel / samuelserver */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden min-w-[38px] min-h-[38px] flex items-center justify-center p-1.5 rounded-xl border border-white/[0.15] bg-white/[0.08] text-[#F3F4F6] hover:bg-white/[0.15] transition-colors duration-150 active:scale-95 shrink-0"
            title="Menu de navegação"
            aria-label="Abrir menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <ServerPanelLogo />
        </div>

        {/* Lado direito: Status, IP, Uptime, Alertas, Ações */}
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs shrink-0">
          {/* Active Alerts Indicator */}
          {activeAlertsCount > 0 && (
            <div className="flex items-center gap-1 sm:gap-1.5 font-mono text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded-full bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5] font-bold">
              <span className="w-2 h-2 rounded-full bg-[#F87171] shrink-0" />
              <span>{activeAlertsCount}<span className="hidden sm:inline"> {activeAlertsCount === 1 ? 'alerta' : 'alertas'}</span></span>
            </div>
          )}

          {/* Metadata */}
          <div className="hidden lg:flex items-center gap-2.5 text-xs font-mono text-[#A1A7B3]">
            <span className="text-[#F3F4F6] font-semibold bg-white/[0.07] px-2.5 py-0.5 rounded-full border border-white/[0.12] tabular-nums">
              {serverIp || '192.168.100.23'}
            </span>
            {uptimeFormatted && (
              <span className="pl-2 border-l border-white/[0.12] tabular-nums">
                Uptime {uptimeFormatted}
              </span>
            )}
          </div>

          {/* Status Indicator */}
          <div className="flex items-center gap-1 sm:gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-white/[0.07] border border-white/[0.13] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            {isOnline ? (
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#34D399] font-bold font-mono text-[11px] sm:text-xs">
                <span className="w-2 h-2 rounded-full bg-[#34D399] shrink-0" />
                <span className="hidden xl:inline">Servidor online</span>
                <span className="xl:hidden">Online</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#F87171] font-bold font-mono text-[11px] sm:text-xs">
                <span className="w-2 h-2 rounded-full bg-[#F87171] shrink-0" />
                <span className="hidden xl:inline">Servidor offline</span>
                <span className="xl:hidden">Offline</span>
              </span>
            )}

            {isStaleData && !isOnline && (
              <span className="hidden sm:inline text-[10px] text-[#FBBF24] font-mono font-bold px-1.5 py-0.2 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/40">
                Cache
              </span>
            )}
          </div>

          {/* Botões de Ação */}
          <div className="flex items-center gap-1 sm:gap-1.5 pl-1 sm:pl-1.5 border-l border-white/[0.12]">
            <button
              onClick={onManualRefresh}
              disabled={isRefreshing}
              className="h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.13] text-[#F3F4F6] text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors duration-150 flex items-center justify-center gap-1.5 disabled:opacity-50 active:scale-[0.98]"
              title="Atualizar telemetria"
              aria-label="Atualizar telemetria"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#E5E7EB] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Atualizar</span>
            </button>

            <button
              onClick={onOpenSettings}
              className="h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.13] text-[#F3F4F6] text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors duration-150 flex items-center justify-center gap-1.5 active:scale-[0.98]"
              title="Configurar servidor"
              aria-label="Configurar servidor"
            >
              <Settings className="w-3.5 h-3.5 text-[#D1D5DB]" />
              <span className="hidden md:inline">Configurar</span>
            </button>

            {/* Usuário e Botão Deslogar */}
            {currentUser && onLogout && (
              <div className="flex items-center gap-1 sm:gap-1.5 pl-1 sm:pl-1.5 border-l border-white/[0.12]">
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/[0.07] border border-white/[0.13] text-[#F3F4F6] font-mono text-xs font-bold">
                  <User className="w-3 h-3 text-[#D1D5DB]" />
                  <span>{currentUser}</span>
                </div>

                {onToggleLock && (
                  <button
                    onClick={onToggleLock}
                    className={`h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-xl border text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors duration-150 flex items-center justify-center gap-1.5 active:scale-[0.98] ${
                      sessionLocked
                        ? 'bg-[#22C55E]/18 text-[#6EE7B7] border-[#22C55E]/35'
                        : 'bg-white/[0.07] text-[#F3F4F6] border-white/[0.13] hover:bg-white/[0.14]'
                    }`}
                    title={sessionLocked ? 'Sessão travada (não desloga por inatividade)' : 'Travar sessão para não deslogar'}
                    aria-label={sessionLocked ? 'Destravar sessão' : 'Travar sessão'}
                  >
                    {sessionLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{sessionLocked ? 'Travado' : 'Travar'}</span>
                  </button>
                )}
                <button
                  onClick={onLogout}
                  className="h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-xl bg-white/[0.07] hover:bg-[#EF4444]/20 text-[#FCA5A5] border border-white/[0.13] hover:border-[#EF4444]/40 text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors duration-150 flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  title="Deslogar do servidor"
                  aria-label="Deslogar do servidor"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
