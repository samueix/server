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

const headerButtonBase =
  'h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-default';
const headerButtonClass =
  `${headerButtonBase} bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] hover:border-white/[0.14] text-[#C4CAD4] hover:text-white`;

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
    <header className="sticky top-0 z-30 h-14 bg-[#101216]/90 backdrop-blur-md border-b border-white/[0.07] flex items-center px-2 sm:px-4 lg:px-6 select-none">
      <div className="w-full flex items-center justify-between gap-1.5 sm:gap-3 min-w-0">
        {/* Lado esquerdo: [LOGO] Server Panel / samuelserver */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden h-9 w-9 flex items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-[#D1D5DB] hover:bg-white/[0.08] hover:text-white transition-colors shrink-0"
            title="Menu de navegação"
            aria-label="Abrir menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <ServerPanelLogo />
        </div>

        {/* Lado direito: Status, IP, Uptime, Alertas, Ações */}
        <div className="flex items-center gap-1 sm:gap-2 text-xs shrink-0">
          {/* Active Alerts Indicator */}
          {activeAlertsCount > 0 && (
            <div className="flex items-center gap-1 sm:gap-1.5 font-mono text-[11px] sm:text-xs px-2 py-1 rounded-md bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#FCA5A5] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-[#F87171] shrink-0" />
              <span>{activeAlertsCount}<span className="hidden sm:inline"> {activeAlertsCount === 1 ? 'alerta' : 'alertas'}</span></span>
            </div>
          )}

          {/* Metadata */}
          <div className="hidden lg:flex items-center gap-2.5 text-[11px] font-mono text-[#8B93A1]">
            <span className="text-[#C4CAD4] font-medium bg-white/[0.04] px-2 py-0.5 rounded-md border border-white/[0.07] tabular-nums">
              {serverIp || '192.168.100.23'}
            </span>
            {uptimeFormatted && (
              <span className="pl-2 border-l border-white/[0.08] tabular-nums">
                Uptime {uptimeFormatted}
              </span>
            )}
          </div>

          {/* Status Indicator */}
          <div className="flex items-center gap-1 sm:gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-md bg-white/[0.035] border border-white/[0.07]">
            {isOnline ? (
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#6EE7B7] font-medium font-mono text-[10px] sm:text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] shrink-0" />
                <span className="hidden xl:inline">Servidor online</span>
                <span className="xl:hidden max-[370px]:hidden">Online</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#FCA5A5] font-medium font-mono text-[10px] sm:text-[11px]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F87171] shrink-0" />
                <span className="hidden xl:inline">Servidor offline</span>
                <span className="xl:hidden max-[370px]:hidden">Offline</span>
              </span>
            )}

            {isStaleData && !isOnline && (
              <span className="hidden sm:inline text-[10px] text-[#FDE68A] font-mono font-medium px-1.5 py-px rounded bg-[#F59E0B]/10 border border-[#F59E0B]/25">
                Cache
              </span>
            )}
          </div>

          {/* Botões de Ação */}
          <div className="flex items-center gap-1 sm:gap-1.5 pl-1 sm:pl-1.5 border-l border-white/[0.08]">
            <button
              onClick={onManualRefresh}
              disabled={isRefreshing}
              className={headerButtonClass}
              title="Atualizar telemetria"
              aria-label="Atualizar telemetria"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Atualizar</span>
            </button>

            <button
              onClick={onOpenSettings}
              className={headerButtonClass}
              title="Configurar servidor"
              aria-label="Configurar servidor"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Configurar</span>
            </button>

            {/* Usuário e Botão Deslogar */}
            {currentUser && onLogout && (
              <div className="flex items-center gap-1 sm:gap-1.5 pl-1 sm:pl-1.5 border-l border-white/[0.08]">
                <div className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.04] border border-white/[0.07] text-[#D1D5DB] font-mono text-[11px] font-medium">
                  <User className="w-3 h-3 text-[#8B93A1]" />
                  <span>{currentUser}</span>
                </div>

                {onToggleLock && (
                  <button
                    onClick={onToggleLock}
                    className={
                      sessionLocked
                        ? `${headerButtonBase} bg-[#22C55E]/10 border-[#22C55E]/25 text-[#6EE7B7] hover:bg-[#22C55E]/15`
                        : headerButtonClass
                    }
                    title={sessionLocked ? 'Sessão travada (não desloga por inatividade)' : 'Travar sessão para não deslogar'}
                    aria-label={sessionLocked ? 'Destravar sessão' : 'Travar sessão'}
                  >
                    {sessionLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{sessionLocked ? 'Travado' : 'Travar'}</span>
                  </button>
                )}
                <button
                  onClick={onLogout}
                  className={`${headerButtonBase} bg-white/[0.04] hover:bg-[#EF4444]/10 border-white/[0.08] hover:border-[#EF4444]/20 text-[#C4CAD4] hover:text-[#FCA5A5]`}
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
