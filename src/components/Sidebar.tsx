import React, { useRef, useState } from 'react';
import { 
  LayoutDashboard, 
  Activity, 
  Cpu, 
  ShieldCheck, 
  Network, 
  Terminal, 
  Server, 
  Shield, 
  BookOpen, 
  X, 
  User, 
  LogOut, 
  Radio,
  ScrollText,
  GitBranch,
  Folder,
  ShieldAlert,
  Key,
  Camera,
  Router,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { NavigationTab, ConnectionStatus } from '../types';
import { useTheme } from '../context/ThemeContext';

interface SidebarProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  connectionStatus: ConnectionStatus;
  hostname: string;
  serverIp: string;
  onOpenSettings: () => void;
  currentUser?: string | null;
  currentUserRole?: 'admin' | 'user';
  onLogout?: () => void;
}

interface NavItemConfig {
  id: NavigationTab;
  label: string;
  icon: React.ElementType;
  badge?: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Monitoramento', icon: Activity },
  { id: 'adguard', label: 'AdGuard Home', icon: Shield },
  { id: 'ping', label: 'Ping / Latência', icon: Radio },

  { id: 'cameras', label: 'Câmeras', icon: Camera },
  { id: 'mikrotik', label: 'MikroTik', icon: Router },
  { id: 'files', label: 'Arquivos', icon: Folder, adminOnly: true },
  { id: 'security', label: 'Segurança & Ataques', icon: ShieldAlert, adminOnly: true },
  { id: 'credentials', label: 'Credenciais & APIs', icon: Key, adminOnly: true },
  { id: 'processes', label: 'Processos', icon: Cpu, adminOnly: true },
  { id: 'services', label: 'Serviços', icon: ShieldCheck, adminOnly: true },
  { id: 'network', label: 'Rede & MAC', icon: Network, adminOnly: true },
  { id: 'logs', label: 'Logs do Sistema', icon: ScrollText, adminOnly: true },
  { id: 'n8n', label: 'n8n Workflows', icon: GitBranch, adminOnly: true },
  { id: 'commands', label: 'Terminal & Shell', icon: Terminal, adminOnly: true },
  { id: 'system', label: 'Sistema', icon: Server, adminOnly: true },
  { id: 'documentation', label: 'Documentação', icon: BookOpen, adminOnly: true }
];

interface HoverTooltipState {
  label: string;
  badge?: string;
  isActive: boolean;
  top: number;
  left: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isOpenMobile,
  onCloseMobile,
  connectionStatus,
  serverIp,
  currentUser,
  currentUserRole = 'admin',
  onLogout
}) => {
  const { isGlass } = useTheme();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sp_sidebar_collapsed') === '1');
  const toggleCollapsed = () => setCollapsed(v => { const n = !v; localStorage.setItem('sp_sidebar_collapsed', n ? '1' : '0'); return n; });
  const isOnline = connectionStatus === 'connected';
  const isAdmin = currentUserRole === 'admin' || (currentUser || '').trim().toLowerCase() === 'admin';

  const visibleNavItems = NAV_ITEMS;

  // Liquid Glass Dock pointer tracking state (only used when isGlass is true)
  const dockNavRef = useRef<HTMLElement | null>(null);
  const [pointerY, setPointerY] = useState<number | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltipState | null>(null);
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);

  const handleDockMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const navEl = dockNavRef.current;
    if (!navEl) return;
    const rect = navEl.getBoundingClientRect();
    const y = e.clientY - rect.top + navEl.scrollTop;
    setPointerY(y);
  };

  const handleDockMouseLeave = () => {
    setPointerY(null);
    setHoveredIndex(null);
    setHoverTooltip(null);
  };

  const showOrbTooltip = (el: HTMLElement, item: NavItemConfig, idx: number, isActive: boolean) => {
    const rect = el.getBoundingClientRect();
    setHoveredIndex(idx);
    setHoverTooltip({
      label: item.label,
      badge: item.badge,
      isActive,
      top: rect.top + rect.height / 2,
      left: rect.right + 14,
    });
  };

  const content = (mini = false) => (
    <div className="flex flex-col h-full min-h-0 justify-between select-none text-[#1A1A2E] glass:text-[#F3F4F6]">
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5 space-y-2 [scrollbar-width:thin] [scrollbar-color:#1A1A2E33_transparent] glass:[scrollbar-color:rgba(255,255,255,0.22)_transparent]">
        <div className={`${mini ? 'hidden' : 'md:hidden'} flex items-center justify-between px-2 pb-3 mb-1 border-b-2 glass:border-b border-[#1A1A2E] glass:border-white/[0.12]`}>
          <span className="text-sm font-bold font-title text-[#1A1A2E] glass:text-[#F3F4F6]">Navegação</span>
          <button
            onClick={onCloseMobile}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center p-1.5 rounded-md glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.12] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none"
            title="Fechar menu"
            aria-label="Fechar menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={`px-3 pt-1 text-[11px] font-bold font-title uppercase tracking-wider text-[#4A4A68] glass:text-[#A1A7B3] transition-opacity duration-200 ${mini ? 'opacity-0 h-0 overflow-hidden p-0' : 'opacity-100'}`}>
          Módulos
        </div>

        {/* Navigation list */}
        <nav className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => { onSelectTab(item.id); onCloseMobile(); }}
                title={item.label}
                className={`w-full flex items-center ${mini ? 'justify-center px-0' : 'justify-between px-3'} py-2.5 md:py-2 min-h-[44px] md:min-h-0 text-xs rounded-md glass:rounded-xl border-2 glass:border transition-all duration-200 ${
                  isActive
                    ? 'bg-[#FF5A36] glass:bg-white/[0.18] text-white font-bold border-[#1A1A2E] glass:border-white/[0.32] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[0_6px_18px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.3)]'
                    : 'bg-transparent text-[#1A1A2E] glass:text-[#D1D5DB] border-transparent font-medium hover:bg-[#FFF7E8] glass:hover:bg-white/[0.08] hover:border-[#1A1A2E] glass:hover:border-white/[0.14] hover:shadow-[2px_2px_0px_#1A1A2E] glass:hover:shadow-none'
                }`}
              >
                <div className={`flex items-center min-w-0 ${mini ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#4A4A68] glass:text-[#9CA3AF]'}`} />
                  <span className={`whitespace-nowrap transition-[max-width,opacity] duration-200 ${mini ? 'max-w-0 opacity-0 overflow-hidden' : 'max-w-[140px] opacity-100'}`}>
                    {item.label}
                  </span>
                </div>
                {!mini && item.badge && (
                  <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isActive
                      ? 'bg-white glass:bg-white/[0.2] text-[#FF5A36] glass:text-white border-[#1A1A2E] glass:border-white/[0.3]'
                      : 'bg-[#FFF7E8] glass:bg-white/[0.06] text-[#1A1A2E] glass:text-[#D1D5DB] border-[#1A1A2E] glass:border-white/[0.14]'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className={`mt-2 shrink-0 transition-[opacity,max-height] duration-200 overflow-hidden ${mini ? 'opacity-0 max-h-0' : 'opacity-100 max-h-[320px]'}`}>
        <div className="p-2 rounded-lg glass:rounded-2xl bg-white glass:bg-white/[0.06] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.12] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.08] border border-[#1A1A2E] glass:border-white/[0.15] flex items-center justify-center p-0.5 shrink-0">
            <img src="/download.gif" alt="Opencode" className="w-7 h-7 object-contain" />
          </div>
          <div className="leading-tight min-w-0">
            <span className="text-[11px] font-black font-title text-[#1A1A2E] glass:text-[#F3F4F6] block truncate">Opencode</span>
            <span className="text-[10px] font-mono font-bold text-[#12B76A] glass:text-[#34D399] block">Sistema Ativo</span>
          </div>
        </div>
        <div className="mt-2 p-3 rounded-lg glass:rounded-2xl bg-[#FFF7E8] glass:bg-white/[0.05] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.12] text-xs font-mono text-[#1A1A2E] glass:text-[#F3F4F6] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[#4A4A68] glass:text-[#A1A7B3] font-sans font-medium">API do Servidor</span>
            <span className={`flex items-center gap-1.5 font-bold ${isOnline ? 'text-[#12B76A] glass:text-[#34D399]' : 'text-[#F04438] glass:text-[#F87171]'}`}>
              <span className={`w-2 h-2 rounded-full border border-[#1A1A2E] glass:border-transparent ${isOnline ? 'bg-[#12B76A] glass:bg-[#34D399]' : 'bg-[#F04438] glass:bg-[#F87171]'}`} />
              <span>{isOnline ? 'Conectado' : 'Offline'}</span>
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-sans text-[#4A4A68] glass:text-[#A1A7B3] font-medium">Host</span>
            <span className="text-[#1A1A2E] glass:text-[#F3F4F6] font-bold truncate max-w-[110px]">{serverIp || '192.168.100.23'}</span>
          </div>
          <div className="flex items-center justify-between pt-1.5 border-t border-[#1A1A2E]/20 glass:border-white/[0.1]">
            <span className="font-sans text-[#4A4A68] glass:text-[#A1A7B3] font-medium">Acesso</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold border border-[#1A1A2E] glass:border-white/[0.16] ${
              isAdmin
                ? 'text-[#1A1A2E] bg-[#FFC857] glass:bg-white/[0.14] glass:text-[#F3F4F6]'
                : 'text-[#1A1A2E] bg-[#00A6FB]/20 glass:bg-white/[0.08] glass:text-[#D1D5DB]'
            }`}>
              {isAdmin ? 'Admin' : 'Operador'}
            </span>
          </div>
          {currentUser && onLogout && (
            <div className="pt-2 mt-2 border-t border-[#1A1A2E]/20 glass:border-white/[0.1] flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 overflow-hidden">
                <User className="w-3.5 h-3.5 text-[#FF5A36] glass:text-[#D1D5DB] shrink-0" />
                <span className="truncate text-[#1A1A2E] glass:text-[#F3F4F6] font-bold">{currentUser}</span>
              </div>
              <button
                onClick={onLogout}
                className="text-[#F04438] glass:text-[#FCA5A5] hover:underline font-sans font-semibold transition flex items-center gap-1 px-2 py-1 min-h-[34px] rounded"
                title="Deslogar do servidor"
              >
                <LogOut className="w-3 h-3" />
                <span>Sair</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {!isGlass ? (
        <aside className={`hidden md:flex flex-col shrink-0 h-[calc(100vh-3.5rem)] sticky top-14 z-20 bg-white border-r-2 border-[#1A1A2E] shadow-[2px_0px_0px_#1A1A2E]/5 transition-[width,padding] duration-300 ease-in-out overflow-hidden ${collapsed ? 'w-14 p-2' : 'w-56 p-3'}`}>
          <button
            onClick={toggleCollapsed}
            className={`mb-2 shrink-0 flex items-center ${collapsed ? 'justify-center' : 'justify-end'} w-full text-[#4A4A68] hover:text-[#1A1A2E] transition-colors`}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          {content(collapsed)}
        </aside>
      ) : (
        /* Liquid Glass Dock (Desktop) */
        <aside
          aria-label="Navegação Liquid Glass"
          className="hidden md:flex flex-col items-center justify-between shrink-0 w-[72px] h-[calc(100vh-4.75rem)] sticky top-[4.15rem] z-30 ml-3 my-2.5 py-3 px-1.5 rounded-[30px] liquid-dock-shell select-none"
        >
          <nav
            ref={dockNavRef}
            onMouseMove={handleDockMouseMove}
            onMouseLeave={handleDockMouseLeave}
            className="relative flex-1 w-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {/* Gota líquida acompanhando o movimento do ponteiro */}
            {pointerY !== null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-[5px] right-[5px] h-[52px] rounded-[26px] liquid-dock-drop z-0"
                style={{
                  transform: `translate3d(0, ${Math.max(0, pointerY - 26)}px, 0) scaleX(1.06)`,
                  opacity: 1,
                }}
              />
            )}

            {visibleNavItems.map((item, idx) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              const dist = hoveredIndex !== null ? Math.abs(idx - hoveredIndex) : 99;
              const scaleClass =
                dist === 0
                  ? 'scale-[1.13] translate-x-[2px]'
                  : dist === 1
                  ? 'scale-[1.04] translate-x-[1px]'
                  : 'scale-100';

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { onSelectTab(item.id); onCloseMobile(); }}
                  onMouseEnter={(e) => showOrbTooltip(e.currentTarget, item, idx, isActive)}
                  onFocus={(e) => showOrbTooltip(e.currentTarget, item, idx, isActive)}
                  onBlur={handleDockMouseLeave}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative z-10 shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${scaleClass} ${
                    isActive
                      ? 'bg-white/[0.24] border border-white/[0.45] text-white shadow-[0_6px_20px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'bg-white/[0.06] border border-white/[0.11] text-white/90 hover:bg-white/[0.15] hover:border-white/[0.28] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute -left-[5px] w-1 h-4 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.5)]"
                    />
                  )}
                  <Icon className="w-[18px] h-[18px] text-white" strokeWidth={isActive ? 2.1 : 1.8} />
                </button>
              );
            })}
          </nav>

          {/* Esfera inferior compacta: Opencode + Status da API / Acesso */}
          <div
            className="relative pt-2 mt-1 border-t border-white/[0.1] w-full flex flex-col items-center shrink-0"
            onMouseEnter={() => setStatusPopoverOpen(true)}
            onMouseLeave={() => setStatusPopoverOpen(false)}
          >
            <button
              type="button"
              onClick={() => setStatusPopoverOpen((v) => !v)}
              aria-label="Status do servidor e Opencode"
              aria-expanded={statusPopoverOpen}
              className="relative w-11 h-11 rounded-full bg-white/[0.07] hover:bg-white/[0.16] border border-white/[0.14] hover:border-white/[0.28] flex items-center justify-center transition-all duration-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
            >
              <img src="/download.gif" alt="Opencode" className="w-6 h-6 object-contain rounded-full" />
              <span
                className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#16181D] ${
                  isOnline ? 'bg-[#34D399]' : 'bg-[#F87171]'
                }`}
              />
            </button>

            {statusPopoverOpen && (
              <div className="fixed left-[92px] bottom-4 z-50 w-60 p-3.5 rounded-2xl bg-[#181B20]/90 backdrop-blur-2xl border border-white/[0.16] shadow-[0_18px_44px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.2)] text-xs text-[#F3F4F6] space-y-2.5">
                <div className="flex items-center gap-2.5 pb-2 border-b border-white/[0.1]">
                  <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center p-0.5 shrink-0">
                    <img src="/download.gif" alt="Opencode" className="w-6 h-6 object-contain" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold font-title text-[#F3F4F6] block truncate">Opencode</span>
                    <span className="text-[10px] font-mono text-[#34D399] block">Sistema Ativo</span>
                  </div>
                </div>
                <div className="space-y-1.5 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#A1A7B3] font-sans">API do Servidor</span>
                    <span className={`font-bold ${isOnline ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
                      {isOnline ? 'Conectado' : 'Offline'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#A1A7B3] font-sans">Host</span>
                    <span className="text-[#F3F4F6] font-semibold truncate max-w-[125px]">{serverIp || '192.168.100.23'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#A1A7B3] font-sans">Acesso</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.12] border border-white/[0.18] text-[#F3F4F6]">
                      {isAdmin ? 'Admin' : 'Operador'}
                    </span>
                  </div>
                </div>
                {currentUser && onLogout && (
                  <div className="pt-2 border-t border-white/[0.1] flex items-center justify-between">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <User className="w-3.5 h-3.5 text-[#D1D5DB] shrink-0" />
                      <span className="truncate font-mono font-semibold text-[11px]">{currentUser}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="text-[#FCA5A5] hover:text-white text-[11px] font-semibold flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#EF4444]/20 transition"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Sair</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tooltip flutuante em vidro fumê ao passar o mouse/foco */}
          {hoverTooltip && (
            <div
              role="tooltip"
              className="fixed z-50 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1C1F25]/90 backdrop-blur-2xl border border-white/[0.18] shadow-[0_12px_30px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.22)] text-xs font-medium text-[#F3F4F6] whitespace-nowrap transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                top: `${hoverTooltip.top}px`,
                left: `${hoverTooltip.left}px`,
                transform: 'translateY(-50%)',
              }}
            >
              {hoverTooltip.isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
              )}
              <span>{hoverTooltip.label}</span>
              {hoverTooltip.badge && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-white/[0.12] border border-white/[0.16]">
                  {hoverTooltip.badge}
                </span>
              )}
            </div>
          )}
        </aside>
      )}

      {/* Mobile Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-[#1A1A2E]/50 glass:bg-black/65 glass:backdrop-blur-sm transition-opacity" onClick={onCloseMobile} />
          <div className="relative flex flex-col w-64 max-w-[85vw] h-full bg-white glass:bg-[#14161A]/88 glass:backdrop-blur-2xl p-4 border-r-2 glass:border-r border-[#1A1A2E] glass:border-white/[0.14] shadow-[5px_0px_0px_#1A1A2E] glass:shadow-[16px_0_48px_rgba(0,0,0,0.65)] z-10">
            {content(false)}
          </div>
        </div>
      )}
    </>
  );
};
