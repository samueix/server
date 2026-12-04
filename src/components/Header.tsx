import React from 'react';
import { 
  Menu, 
  RefreshCw, 
  Settings,
  LogOut,
  User,
  Lock,
  Unlock,
  Sun,
  Sparkles
} from 'lucide-react';
import { ConnectionStatus, NavigationTab } from '../types';
import { ServerPanelLogo } from './ServerPanelLogo';
import { useTheme } from '../context/ThemeContext';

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
  const { theme, setTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 h-14 bg-white glass:bg-[#121418]/72 glass:backdrop-blur-2xl border-b-2 glass:border-b border-[#1A1A2E] glass:border-white/[0.11] flex items-center px-2.5 sm:px-4 lg:px-6 select-none shadow-[0_2px_0px_#1A1A2E]/5 glass:shadow-[0_10px_30px_rgba(0,0,0,0.42),inset_0_-1px_0_rgba(255,255,255,0.06)] transition-colors duration-300">
      <div className="w-full flex items-center justify-between gap-2 sm:gap-3 min-w-0">
        {/* Lado esquerdo: [LOGO] Server Panel / samuelserver */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={onToggleMobileMenu}
            className="md:hidden min-w-[38px] min-h-[38px] flex items-center justify-center p-1.5 rounded-md glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.15] bg-white glass:bg-white/[0.08] text-[#1A1A2E] glass:text-[#F3F4F6] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.15] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[0_4px_12px_rgba(0,0,0,0.3)] transition-all duration-200 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none shrink-0"
            title="Menu de navegação"
            aria-label="Abrir menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <ServerPanelLogo />
        </div>

        {/* Lado direito: Seletor de Tema, Status, IP, Uptime, Alertas, Ações */}
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs shrink-0">
          {/* Seletor de Tema no Cabeçalho */}
          <div
            role="group"
            aria-label="Selecionar tema da interface"
            className="flex items-center p-0.5 rounded-lg glass:rounded-full bg-[#FFF7E8] glass:bg-white/[0.06] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            <button
              type="button"
              onClick={() => setTheme('classic')}
              aria-pressed={theme === 'classic'}
              title="Tema atual (Laranja)"
              className={`h-7 px-2 sm:px-2.5 rounded-md glass:rounded-full text-[11px] font-semibold flex items-center gap-1 transition-all duration-200 whitespace-nowrap ${
                theme === 'classic'
                  ? 'bg-[#FF5A36] text-white shadow-[1px_1px_0px_#1A1A2E]'
                  : 'text-[#4A4A68] glass:text-[#A1A7B3] hover:text-[#1A1A2E] glass:hover:text-white glass:hover:bg-white/[0.08]'
              }`}
            >
              <Sun className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">Laranja</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('liquid-glass')}
              aria-pressed={theme === 'liquid-glass'}
              title="Tema Dark Liquid Glass"
              className={`h-7 px-2 sm:px-2.5 rounded-md glass:rounded-full text-[11px] font-semibold flex items-center gap-1 transition-all duration-200 whitespace-nowrap ${
                theme === 'liquid-glass'
                  ? 'bg-white/[0.2] text-white border border-white/[0.3] shadow-[0_2px_10px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.35)]'
                  : 'text-[#4A4A68] hover:text-[#1A1A2E] hover:bg-white/70'
              }`}
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">Dark Glass</span>
            </button>
          </div>

          {/* Active Alerts Indicator */}
          {activeAlertsCount > 0 && (
            <div className="flex items-center gap-1 sm:gap-1.5 font-mono text-[11px] sm:text-xs px-2 sm:px-2.5 py-1 rounded-full bg-[#FEE4E2] glass:bg-[#EF4444]/15 border-2 glass:border border-[#F04438] glass:border-[#EF4444]/40 text-[#F04438] glass:text-[#FCA5A5] font-bold shadow-[2px_2px_0px_#F04438] glass:shadow-none">
              <span className="w-2 h-2 rounded-full bg-[#F04438] shrink-0" />
              <span>{activeAlertsCount}<span className="hidden sm:inline"> {activeAlertsCount === 1 ? 'alerta' : 'alertas'}</span></span>
            </div>
          )}

          {/* Metadata */}
          <div className="hidden lg:flex items-center gap-2.5 text-xs font-mono text-[#4A4A68] glass:text-[#A1A7B3]">
            <span className="text-[#1A1A2E] glass:text-[#F3F4F6] font-semibold bg-[#FFF7E8] glass:bg-white/[0.07] px-2.5 py-0.5 rounded-md glass:rounded-full border border-[#1A1A2E]/30 glass:border-white/[0.12] tabular-nums">
              {serverIp || '192.168.100.23'}
            </span>
            {uptimeFormatted && (
              <span className="pl-2 border-l-2 glass:border-l border-[#1A1A2E]/20 glass:border-white/[0.12] tabular-nums">
                Uptime {uptimeFormatted}
              </span>
            )}
          </div>

          {/* Status Indicator */}
          <div className="flex items-center gap-1 sm:gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-white glass:bg-white/[0.07] glass:backdrop-blur-md border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]">
            {isOnline ? (
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#12B76A] glass:text-[#34D399] font-bold font-mono text-[11px] sm:text-xs">
                <span className="w-2 h-2 rounded-full bg-[#12B76A] glass:bg-[#34D399] border border-[#1A1A2E] glass:border-transparent shrink-0" />
                <span className="hidden xl:inline">Servidor online</span>
                <span className="xl:hidden">Online</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 sm:gap-1.5 text-[#F04438] glass:text-[#F87171] font-bold font-mono text-[11px] sm:text-xs">
                <span className="w-2 h-2 rounded-full bg-[#F04438] glass:bg-[#F87171] border border-[#1A1A2E] glass:border-transparent shrink-0" />
                <span className="hidden xl:inline">Servidor offline</span>
                <span className="xl:hidden">Offline</span>
              </span>
            )}

            {isStaleData && !isOnline && (
              <span className="hidden sm:inline text-[10px] text-[#F79009] glass:text-[#FBBF24] font-mono font-bold px-1.5 py-0.2 rounded-full bg-[#FEF0C7] glass:bg-[#F59E0B]/15 border border-[#F79009] glass:border-[#F59E0B]/40">
                Cache
              </span>
            )}
          </div>

          {/* Botões de Ação */}
          <div className="flex items-center gap-1 sm:gap-1.5 pl-1 sm:pl-1.5 border-l-2 glass:border-l border-[#1A1A2E]/20 glass:border-white/[0.12]">
            <button
              onClick={onManualRefresh}
              disabled={isRefreshing}
              className="h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.07] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.14] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.13] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-semibold shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-all duration-200 flex items-center justify-center gap-1.5 disabled:opacity-50 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0 glass:active:scale-[0.98]"
              title="Atualizar telemetria"
              aria-label="Atualizar telemetria"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FF5A36] glass:text-[#E5E7EB] ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Atualizar</span>
            </button>

            <button
              onClick={onOpenSettings}
              className="h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.07] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.14] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.13] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-semibold shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-all duration-200 flex items-center justify-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0 glass:active:scale-[0.98]"
              title="Configurar servidor"
              aria-label="Configurar servidor"
            >
              <Settings className="w-3.5 h-3.5 text-[#00A6FB] glass:text-[#D1D5DB]" />
              <span className="hidden md:inline">Configurar</span>
            </button>

            {/* Usuário e Botão Deslogar */}
            {currentUser && onLogout && (
              <div className="flex items-center gap-1 sm:gap-1.5 pl-1 sm:pl-1.5 border-l-2 glass:border-l border-[#1A1A2E]/20 glass:border-white/[0.12]">
                <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-md glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.07] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.13] text-[#1A1A2E] glass:text-[#F3F4F6] font-mono text-xs font-bold">
                  <User className="w-3 h-3 text-[#FF5A36] glass:text-[#D1D5DB]" />
                  <span>{currentUser}</span>
                </div>

                {onToggleLock && (
                  <button
                    onClick={onToggleLock}
                    className={`h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-md glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.13] text-xs font-bold shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-all duration-200 flex items-center justify-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0 glass:active:scale-[0.98] ${
                      sessionLocked
                        ? 'bg-[#D1FADF] text-[#027A48] glass:bg-[#22C55E]/18 glass:text-[#6EE7B7] glass:border-[#22C55E]/35'
                        : 'bg-white glass:bg-white/[0.07] text-[#1A1A2E] glass:text-[#F3F4F6] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.14]'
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
                  className="h-9 w-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 rounded-md glass:rounded-xl bg-white glass:bg-white/[0.07] hover:bg-[#FEE4E2] glass:hover:bg-[#EF4444]/20 text-[#F04438] glass:text-[#FCA5A5] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.13] glass:hover:border-[#EF4444]/40 text-xs font-bold shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] transition-all duration-200 flex items-center justify-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0 glass:active:scale-[0.98]"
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
