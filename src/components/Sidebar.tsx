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
  PanelLeftOpen,
  ChevronRight,
  Bot,
  Wallet,
  Film
} from 'lucide-react';
import { NavigationTab, ConnectionStatus } from '../types';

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
  { id: 'bills', label: 'Contas a Pagar', icon: Wallet },
  { id: 'movies', label: 'Filmes', icon: Film },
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
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sp_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [expanded, setExpanded] = useState(() => {
    try {
      return localStorage.getItem('sp_sidebar_expanded') === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => setCollapsed((v) => {
    const next = !v;
    try {
      localStorage.setItem('sp_sidebar_collapsed', next ? '1' : '0');
    } catch {}
    setHoverTooltip(null);
    setHoveredIndex(null);
    setStatusPopoverOpen(false);
    return next;
  });

  const toggleExpanded = () => setExpanded((v) => {
    const next = !v;
    try {
      localStorage.setItem('sp_sidebar_expanded', next ? '1' : '0');
    } catch {}
    setHoverTooltip(null);
    setHoveredIndex(null);
    setStatusPopoverOpen(false);
    if (dropRef.current) {
      dropRef.current.style.opacity = '0';
    }
    return next;
  });

  const isOnline = connectionStatus === 'connected';
  const isAdmin = currentUserRole === 'admin' || (currentUser || '').trim().toLowerCase() === 'admin';
  const visibleNavItems = isAdmin ? NAV_ITEMS : NAV_ITEMS.filter((item) => !item.adminOnly);

  // Direct DOM refs for zero-re-render sliding pill & Liquid Glass Drop tracking
  const dockNavRef = useRef<HTMLElement | null>(null);
  const dropRef = useRef<HTMLDivElement | null>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltipState | null>(null);
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);

  const moveHighlightToItem = (el: HTMLElement) => {
    const dropEl = dropRef.current;
    if (!dropEl) return;
    dropEl.style.opacity = '1';
    dropEl.style.height = `${el.offsetHeight}px`;
    dropEl.style.transform = `translate3d(0, ${el.offsetTop}px, 0)`;
  };

  const handleDockMouseLeave = () => {
    if (dropRef.current) {
      dropRef.current.style.opacity = '0';
    }
    setHoveredIndex(null);
    setHoverTooltip(null);
  };

  const showOrbTooltip = (el: HTMLElement, item: NavItemConfig, idx: number, isActive: boolean) => {
    moveHighlightToItem(el);
    setHoveredIndex(idx);
    if (expanded) {
      setHoverTooltip(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setHoverTooltip({
      label: item.label,
      badge: item.badge,
      isActive,
      top: rect.top + rect.height / 2,
      left: rect.right + 16,
    });
  };

  const mobileContent = (
    <div className="flex flex-col h-full min-h-0 justify-between select-none text-[#F3F4F6] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5 space-y-2 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.22)_transparent]">
        <div className="flex items-center justify-between px-2 pb-3 mb-1 border-b border-white/[0.12]">
          <span className="text-sm font-bold font-title text-[#F3F4F6]">Navegação</span>
          <button
            onClick={onCloseMobile}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center p-1.5 rounded-xl border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.12] glass-press"
            title="Fechar menu"
            aria-label="Fechar menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pt-1 text-[11px] font-bold font-title uppercase tracking-wider text-[#A1A7B3]">
          Módulos
        </div>

        <nav className="space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => { onSelectTab(item.id); onCloseMobile(); }}
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`group w-full flex items-center justify-between px-3 py-2.5 min-h-[46px] text-xs rounded-xl border transition-all duration-200 glass-press cursor-pointer ${
                  isActive
                    ? 'nav-item-active bg-white/[0.18] text-white font-bold border-white/[0.3] shadow-[0_6px_18px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.26)]'
                    : 'bg-transparent text-[#D1D5DB] border-transparent font-medium hover:bg-white/[0.08] hover:border-white/[0.14]'
                }`}
              >
                <div className="flex items-center min-w-0 gap-2.5">
                  <Icon className={`w-4 h-4 shrink-0 nav-icon-pop ${isActive ? 'text-white' : 'text-[#9CA3AF]'}`} />
                  <span className="whitespace-nowrap truncate">{item.label}</span>
                </div>
                {item.badge && (
                  <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    isActive
                      ? 'bg-white/[0.2] text-white border-white/[0.3]'
                      : 'bg-white/[0.06] text-[#D1D5DB] border-white/[0.14]'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-2 shrink-0 space-y-2">
        <div className="p-2 rounded-2xl bg-white/[0.06] border border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.15] flex items-center justify-center p-0.5 shrink-0">
            <img src="/download.gif" alt="Opencode" className="w-7 h-7 object-contain" />
          </div>
          <div className="leading-tight min-w-0">
            <span className="text-[11px] font-black font-title text-[#F3F4F6] block truncate">Opencode</span>
            <span className="text-[10px] font-mono font-bold text-[#34D399] block">Sistema Ativo</span>
          </div>
        </div>
        <div className="p-3 rounded-2xl bg-white/[0.05] border border-white/[0.12] text-xs font-mono text-[#F3F4F6] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[#A1A7B3] font-sans font-medium">API do Servidor</span>
            <span className={`flex items-center gap-1.5 font-bold ${isOnline ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-[#34D399]' : 'bg-[#F87171]'}`} />
              <span>{isOnline ? 'Conectado' : 'Offline'}</span>
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-sans text-[#A1A7B3] font-medium">Host</span>
            <span className="text-[#F3F4F6] font-bold truncate max-w-[110px]">{serverIp || '192.168.100.23'}</span>
          </div>
          <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.1]">
            <span className="font-sans text-[#A1A7B3] font-medium">Acesso</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold border border-white/[0.16] bg-white/[0.12] text-[#F3F4F6]">
              {isAdmin ? 'Admin' : 'Operador'}
            </span>
          </div>
          {currentUser && onLogout && (
            <div className="pt-2 mt-2 border-t border-white/[0.1] flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 overflow-hidden">
                <User className="w-3.5 h-3.5 text-[#D1D5DB] shrink-0" />
                <span className="truncate text-[#F3F4F6] font-bold">{currentUser}</span>
              </div>
              <button
                onClick={onLogout}
                className="text-[#FCA5A5] hover:underline font-sans font-semibold transition flex items-center gap-1 px-2.5 py-1.5 min-h-[40px] rounded-lg hover:bg-[#EF4444]/15"
                title="Deslogar do servidor"
              >
                <LogOut className="w-3.5 h-3.5" />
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
      {/* Aba lateral fixa na borda esquerda quando oculto (faz aparecer a barra lateral) */}
      <button
        type="button"
        onClick={toggleCollapsed}
        title="Mostrar barra lateral"
        aria-label="Mostrar barra lateral"
        aria-hidden={!collapsed}
        tabIndex={collapsed ? 0 : -1}
        className={`hidden md:flex fixed left-0 top-1/2 -translate-y-1/2 z-30 w-7 h-20 rounded-r-2xl bg-[#1D2027]/88 hover:bg-[#2A2E38]/95 backdrop-blur-md border border-l-0 border-white/[0.16] hover:border-white/[0.3] shadow-[4px_8px_24px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] items-center justify-center text-[#E5E7EB] hover:text-white transition-all duration-300 ease-[var(--ease-spring)] hover:translate-x-0.5 ${
          collapsed
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        <PanelLeftOpen className="w-4 h-4" />
      </button>

      {/* Liquid Glass Dock (Desktop) com morph Compacto <-> Expandido e ocultar para a borda */}
      <aside
        aria-label="Navegação Liquid Glass"
        aria-hidden={collapsed}
        className={`hidden md:flex flex-col justify-between shrink-0 self-stretch min-h-0 z-30 my-2.5 py-2.5 liquid-dock-shell select-none relative transition-[width,border-radius,padding,margin,opacity,transform] duration-[520ms] ease-[var(--ease-smooth)] ${
          collapsed
            ? 'w-0 ml-0 px-0 border-0 opacity-0 -translate-x-6 pointer-events-none overflow-hidden rounded-[37px]'
            : expanded
            ? 'w-[244px] ml-3 px-2.5 rounded-[26px] opacity-100 translate-x-0 glass-sidebar-open'
            : 'w-[74px] ml-3 px-1.5 rounded-[37px] opacity-100 translate-x-0'
        }`}
      >
        {/* Botão circular flutuante na borda direita para expandir/recolher labels com spring */}
        {!collapsed && (
          <button
            type="button"
            onClick={toggleExpanded}
            title={expanded ? 'Recolher barra lateral' : 'Expandir barra lateral'}
            aria-label={expanded ? 'Recolher barra lateral' : 'Expandir barra lateral'}
            aria-expanded={expanded}
            className="absolute -right-4 top-6 z-40 w-8 h-8 rounded-full bg-[#242832]/95 hover:bg-[#323846] text-[#F3F4F6] border border-white/[0.22] hover:border-white/[0.38] shadow-[0_6px_18px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.26)] flex items-center justify-center transition-transform duration-300 ease-[var(--ease-spring)] hover:scale-[1.16] active:scale-95"
          >
            <ChevronRight
              className={`w-4 h-4 transition-transform duration-[520ms] ease-[var(--ease-smooth)] ${
                expanded ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </button>
        )}

        {/* Cabeçalho da dock: botão ocultar na borda + rótulo Módulos quando expandida */}
        <div className="w-full flex items-center justify-between gap-2 pb-2 mb-1 border-b border-white/[0.1] shrink-0 px-1">
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Ocultar barra lateral"
            aria-label="Ocultar barra lateral"
            className={`w-10 h-10 shrink-0 rounded-full bg-white/[0.06] hover:bg-white/[0.16] border border-white/[0.12] hover:border-white/[0.28] text-[#D1D5DB] hover:text-white flex items-center justify-center glass-press cursor-pointer ${
              expanded ? '' : 'mx-auto'
            }`}
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
          {expanded && (
            <span className="glass-fade flex-1 text-[11px] font-bold font-title uppercase tracking-wider text-[#A1A7B3] truncate pr-3">
              Módulos
            </span>
          )}
        </div>

        <nav
          ref={dockNavRef}
          onMouseLeave={handleDockMouseLeave}
          onScroll={handleDockMouseLeave}
          className={`relative flex-1 w-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col gap-1.5 py-1 pr-0.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.28)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-white/25 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent ${
            expanded ? 'items-stretch' : 'items-center'
          }`}
        >
          {/* Pill deslizante com efeito spring tracking item offsetTop (zero re-render no hover) */}
          <div
            ref={dropRef}
            aria-hidden="true"
            className={`pointer-events-none absolute rounded-[22px] liquid-dock-drop z-0 transition-[transform,opacity,height] duration-[480ms] ease-[var(--ease-spring)] ${
              expanded ? 'left-0.5 right-0.5' : 'left-[5px] right-[5px]'
            }`}
            style={{ opacity: 0, height: '44px', transform: 'translate3d(0, 0px, 0)' }}
          />

          {visibleNavItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            const dist = !expanded && hoveredIndex !== null ? Math.abs(idx - hoveredIndex) : 99;
            const scaleClass =
              dist === 0
                ? 'scale-[1.1] translate-x-[2px]'
                : dist === 1
                ? 'scale-[1.03] translate-x-[1px]'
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
                className={`group relative z-10 shrink-0 flex items-center transition-all duration-300 ease-[var(--ease-spring)] active:scale-[0.97] ${
                  expanded
                    ? 'w-full h-11 px-2.5 gap-2.5 rounded-2xl justify-start'
                    : `w-11 h-11 rounded-full justify-center ${scaleClass}`
                } ${
                  isActive
                    ? 'nav-item-active bg-white/[0.22] border border-white/[0.42] text-white shadow-[0_6px_18px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.4)]'
                    : 'bg-white/[0.05] border border-white/[0.1] text-white/90 hover:bg-white/[0.12] hover:border-white/[0.24] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute w-1 h-4 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.5)] ${
                      expanded ? 'left-0.5' : '-left-[5px]'
                    }`}
                  />
                )}
                <Icon
                  className="w-[18px] h-[18px] shrink-0 text-white nav-icon-pop"
                  strokeWidth={isActive ? 2.1 : 1.8}
                />
                {expanded && (
                  <span
                    className={`glass-fade text-xs whitespace-nowrap truncate flex-1 text-left transition-transform duration-[420ms] ease-[var(--ease-spring)] group-hover:translate-x-[5px] ${
                      isActive ? 'font-bold text-white' : 'font-medium text-[#E5E7EB]'
                    }`}
                  >
                    {item.label}
                  </span>
                )}
                {expanded && item.badge && (
                  <span className="glass-fade text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-white/[0.12] border border-white/[0.2] text-white shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Rodapé: Esfera compacta no rail OU cartão de status quando expandida */}
        <div
          className="relative pt-2 mt-1 border-t border-white/[0.1] w-full flex flex-col items-center shrink-0"
          onMouseEnter={() => { if (!expanded) setStatusPopoverOpen(true); }}
          onMouseLeave={() => { if (!expanded) setStatusPopoverOpen(false); }}
        >
          {!expanded ? (
            <button
              type="button"
              onClick={() => setStatusPopoverOpen((v) => !v)}
              aria-label="Status do servidor e Opencode"
              aria-expanded={statusPopoverOpen}
              className="relative w-11 h-11 rounded-full bg-white/[0.07] hover:bg-white/[0.16] border border-white/[0.14] hover:border-white/[0.28] flex items-center justify-center glass-press shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
            >
              <img src="/download.gif" alt="Opencode" className="w-6 h-6 object-contain rounded-full" />
              <span
                className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#16181D] ${
                  isOnline ? 'bg-[#34D399]' : 'bg-[#F87171]'
                }`}
              />
            </button>
          ) : (
            <div className="glass-fade w-full space-y-2">
              <div className="p-2 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center gap-2.5">
                <div className="relative w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center p-0.5 shrink-0">
                  <img src="/download.gif" alt="Opencode" className="w-6 h-6 object-contain" />
                  <span
                    className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-[#16181D] ${
                      isOnline ? 'bg-[#34D399]' : 'bg-[#F87171]'
                    }`}
                  />
                </div>
                <div className="min-w-0 leading-tight">
                  <span className="text-[11px] font-bold font-title text-[#F3F4F6] block truncate">Opencode</span>
                  <span className="text-[10px] font-mono text-[#34D399] block">Sistema Ativo</span>
                </div>
              </div>
              <div className="px-2.5 py-2 rounded-2xl bg-white/[0.045] border border-white/[0.1] text-[11px] font-mono space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A1A7B3] font-sans">API do Servidor</span>
                  <span className={`font-bold ${isOnline ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
                    {isOnline ? 'Conectado' : 'Offline'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A1A7B3] font-sans">Host</span>
                  <span className="text-[#F3F4F6] font-semibold truncate">{serverIp || '192.168.100.23'}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.08]">
                  <span className="text-[#A1A7B3] font-sans">Acesso</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.12] border border-white/[0.18] text-[#F3F4F6]">
                    {isAdmin ? 'Admin' : 'Operador'}
                  </span>
                </div>
                {currentUser && onLogout && (
                  <div className="pt-1.5 border-t border-white/[0.08] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <User className="w-3 h-3 text-[#D1D5DB] shrink-0" />
                      <span className="truncate font-semibold">{currentUser}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="text-[#FCA5A5] hover:text-white font-sans font-semibold flex items-center gap-1 px-1.5 py-0.5 rounded-lg hover:bg-[#EF4444]/20 transition shrink-0"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Sair</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {!expanded && statusPopoverOpen && (
            <div className="absolute left-full bottom-0 ml-3 z-50 w-60 max-w-[calc(100vw-6rem)] p-3.5 rounded-2xl bg-[#181B20]/95 backdrop-blur-md border border-white/[0.16] shadow-[0_18px_44px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.2)] text-xs text-[#F3F4F6] space-y-2.5 glass-modal-enter">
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

        {/* Tooltip flutuante em vidro fumê com deslizamento spring (somente no modo compacto) */}
        <div
          role="tooltip"
          aria-hidden={!hoverTooltip || expanded || collapsed}
          className="fixed z-50 pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1C1F25]/95 backdrop-blur-md border border-white/[0.18] shadow-[0_12px_30px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.22)] text-xs font-medium text-[#F3F4F6] whitespace-nowrap transition-[transform,opacity] duration-[420ms] ease-[var(--ease-spring)]"
          style={{
            top: 0,
            left: `${hoverTooltip?.left ?? 94}px`,
            opacity: hoverTooltip && !expanded && !collapsed ? 1 : 0,
            transform: `translate3d(${hoverTooltip && !expanded && !collapsed ? 0 : -6}px, calc(${hoverTooltip?.top ?? 0}px - 50%), 0)`,
          }}
        >
          {hoverTooltip?.isActive && (
            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
          )}
          <span>{hoverTooltip?.label || ''}</span>
          {hoverTooltip?.badge && (
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-white/[0.12] border border-white/[0.16]">
              {hoverTooltip.badge}
            </span>
          )}
        </div>
      </aside>

      {/* Mobile Drawer sempre montado para transição suave de entrada e saída */}
      <div
        aria-hidden={!isOpenMobile}
        className={`fixed inset-0 z-50 md:hidden flex ${
          isOpenMobile ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div
          className={`fixed inset-0 bg-black/65 backdrop-blur-sm transition-opacity duration-300 ease-out ${
            isOpenMobile ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={onCloseMobile}
        />
        <div
          className={`relative flex flex-col w-72 max-w-[85vw] h-full bg-[#14161A]/95 backdrop-blur-md p-4 border-r border-white/[0.14] shadow-[16px_0_48px_rgba(0,0,0,0.65)] z-10 transition-transform duration-[420ms] ease-[var(--ease-smooth)] ${
            isOpenMobile ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {mobileContent}
        </div>
      </div>
    </>
  );
};
