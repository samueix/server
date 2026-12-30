import React, { useState } from 'react';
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
  ChevronLeft,
  ChevronRight,
  Wallet,
  Film,
  Bot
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
  const [statusPopoverOpen, setStatusPopoverOpen] = useState(false);

  const toggleCollapsed = () => setCollapsed((v) => {
    const next = !v;
    try {
      localStorage.setItem('sp_sidebar_collapsed', next ? '1' : '0');
    } catch {}
    setStatusPopoverOpen(false);
    return next;
  });

  const toggleExpanded = () => setExpanded((v) => {
    const next = !v;
    try {
      localStorage.setItem('sp_sidebar_expanded', next ? '1' : '0');
    } catch {}
    setStatusPopoverOpen(false);
    return next;
  });

  const isOnline = connectionStatus === 'connected';
  const isAdmin = currentUserRole === 'admin' || (currentUser || '').trim().toLowerCase() === 'admin';
  const visibleNavItems = isAdmin ? NAV_ITEMS : NAV_ITEMS.filter((item) => !item.adminOnly);

  const footerInfo = (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-[#7F8794]">API do servidor</span>
        <span className={`flex items-center gap-1.5 text-[11px] font-medium ${isOnline ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-[#34D399]' : 'bg-[#F87171]'}`} />
          {isOnline ? 'Conectado' : 'Offline'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-[#7F8794]">Host</span>
        <span className="text-[11px] font-mono text-[#C4CAD4] truncate">{serverIp || '192.168.100.23'}</span>
      </div>
    </div>
  );

  const userRow = (currentUser || onLogout) ? (
    <div className="pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <User className="w-3.5 h-3.5 text-[#8B93A1] shrink-0" />
        <span className="truncate text-[11px] font-medium text-[#D1D5DB]">{currentUser}</span>
        <span className="text-[9px] uppercase tracking-wider text-[#7F8794] border border-white/[0.08] rounded px-1 py-px shrink-0">
          {isAdmin ? 'Admin' : 'Operador'}
        </span>
      </div>
      {onLogout && (
        <button
          type="button"
          onClick={onLogout}
          title="Sair do painel"
          className="flex items-center gap-1 text-[11px] font-medium text-[#8B93A1] hover:text-[#FCA5A5] hover:bg-[#EF4444]/10 rounded-md px-1.5 py-1.5 transition-colors shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sair</span>
        </button>
      )}
    </div>
  ) : null;

  const mobileContent = (
    <div className="flex flex-col h-full min-h-0 justify-between select-none text-[#F3F4F6] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain pr-0.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent]">
        <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-white/[0.07]">
          <span className="text-sm font-semibold text-[#F3F4F6]">Navegação</span>
          <button
            onClick={onCloseMobile}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#A1A7B3] hover:text-white hover:bg-white/[0.06] transition-colors"
            title="Fechar menu"
            aria-label="Fechar menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7F8794]">
          Módulos
        </div>

        <nav className="space-y-0.5">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => { onSelectTab(item.id); onCloseMobile(); }}
                title={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative w-full h-10 flex items-center gap-3 px-3 rounded-lg text-[13px] transition-colors ${
                  isActive
                    ? 'bg-white/[0.08] text-white'
                    : 'text-[#B6BDC8] hover:bg-white/[0.045] hover:text-[#F3F4F6]'
                }`}
              >
                {isActive && (
                  <span aria-hidden="true" className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[2px] rounded-full bg-[#7DD3FC]" />
                )}
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#93C5FD]' : 'text-[#8B93A1] group-hover:text-[#D1D5DB]'}`}
                  strokeWidth={1.8}
                />
                <span className={`whitespace-nowrap truncate flex-1 text-left ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
                {item.badge && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#C4CAD4] border border-white/[0.07] shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-3 pt-3 border-t border-white/[0.07] shrink-0 space-y-3">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-7 h-7 rounded-md bg-white/[0.05] border border-white/[0.07] flex items-center justify-center text-[#93C5FD] shrink-0">
            <Bot className="w-4 h-4" strokeWidth={1.8} />
          </div>
          <div className="min-w-0 leading-tight">
            <span className="text-[11px] font-semibold text-[#E5E7EB] block truncate">Opencode</span>
            <span className="text-[10px] text-[#7F8794] block">Sistema ativo</span>
          </div>
        </div>
        <div className="px-1">{footerInfo}</div>
        <div className="px-1">{userRow}</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Alça discreta na borda esquerda quando a barra está oculta */}
      <button
        type="button"
        onClick={toggleCollapsed}
        title="Mostrar barra lateral"
        aria-label="Mostrar barra lateral"
        aria-hidden={!collapsed}
        tabIndex={collapsed ? 0 : -1}
        className={`hidden md:flex fixed left-0 top-1/2 -translate-y-1/2 z-30 w-6 h-12 items-center justify-center rounded-r-md bg-[#14171C] border border-l-0 border-white/[0.08] text-[#8B93A1] hover:text-white hover:bg-[#1B1F26] transition-colors ${
          collapsed
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      {/* Barra lateral desktop: rail de ícones ou modo expandido */}
      <aside
        aria-label="Navegação principal"
        aria-hidden={collapsed}
        style={collapsed ? { borderWidth: 0, visibility: 'hidden' } : undefined}
        className={`hidden md:flex flex-col justify-between shrink-0 self-stretch min-h-0 z-30 my-3 liquid-dock-shell select-none relative transition-[width,padding,margin,opacity] duration-200 ease-out ${
          collapsed
            ? 'w-0 ml-0 px-0 border-0 opacity-0 pointer-events-none overflow-hidden'
            : expanded
            ? 'w-[228px] ml-3 px-2.5 py-2.5 opacity-100'
            : 'w-[60px] ml-3 px-2 py-2.5 opacity-100'
        }`}
      >
        <div className={`flex items-center ${expanded ? 'justify-between px-1' : 'justify-center'} pb-2 mb-1 border-b border-white/[0.07] shrink-0`}>
          {expanded ? (
            <>
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7F8794] pl-1">
                Módulos
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={toggleExpanded}
                  title="Recolher para ícones"
                  aria-label="Recolher para ícones"
                  aria-expanded={expanded}
                  className="w-7 h-7 rounded-md text-[#8B93A1] hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  title="Ocultar barra lateral"
                  aria-label="Ocultar barra lateral"
                  className="w-7 h-7 rounded-md text-[#8B93A1] hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={toggleExpanded}
              title="Expandir barra lateral"
              aria-label="Expandir barra lateral"
              aria-expanded={false}
              className="w-8 h-8 rounded-lg text-[#A1A7B3] hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
        </div>

        <nav
          className={`relative flex-1 w-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col gap-0.5 py-1 pr-0.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-white/15 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent ${
            expanded ? 'items-stretch' : 'items-center'
          }`}
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { onSelectTab(item.id); onCloseMobile(); }}
                title={item.label}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative shrink-0 flex items-center rounded-lg text-[13px] transition-colors duration-150 ${
                  expanded
                    ? 'w-full h-9 px-2.5 gap-2.5 justify-start'
                    : 'w-9 h-9 justify-center'
                } ${
                  isActive
                    ? 'bg-white/[0.08] text-white'
                    : 'text-[#B6BDC8] hover:bg-white/[0.045] hover:text-[#F3F4F6]'
                }`}
              >
                {isActive && expanded && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[2px] rounded-full bg-[#7DD3FC]"
                  />
                )}
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#93C5FD]' : 'text-[#8B93A1] group-hover:text-[#D1D5DB]'}`}
                  strokeWidth={1.8}
                />
                {expanded && (
                  <span className={`whitespace-nowrap truncate flex-1 text-left ${isActive ? 'font-semibold text-white' : 'font-medium'}`}>
                    {item.label}
                  </span>
                )}
                {expanded && item.badge && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#C4CAD4] border border-white/[0.07] shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div
          className="relative pt-2 mt-1 border-t border-white/[0.07] w-full flex flex-col items-center shrink-0"
          onMouseEnter={() => { if (!expanded) setStatusPopoverOpen(true); }}
          onMouseLeave={() => { if (!expanded) setStatusPopoverOpen(false); }}
        >
          {!expanded ? (
            <button
              type="button"
              onClick={() => setStatusPopoverOpen((v) => !v)}
              aria-label="Status do servidor e Opencode"
              aria-expanded={statusPopoverOpen}
              className="relative w-9 h-9 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] hover:border-white/[0.12] flex items-center justify-center transition-colors"
            >
              <Bot className="w-4 h-4 text-[#93C5FD]" strokeWidth={1.8} />
              <span
                className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#12151A] ${
                  isOnline ? 'bg-[#34D399]' : 'bg-[#F87171]'
                }`}
              />
            </button>
          ) : (
            <div className="w-full px-1 space-y-3">
              <div className="flex items-center gap-2 min-w-0">
                <div className="relative w-7 h-7 rounded-md bg-white/[0.05] border border-white/[0.07] flex items-center justify-center text-[#93C5FD] shrink-0">
                  <Bot className="w-4 h-4" strokeWidth={1.8} />
                  <span
                    className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-[#12151A] ${
                      isOnline ? 'bg-[#34D399]' : 'bg-[#F87171]'
                    }`}
                  />
                </div>
                <div className="min-w-0 leading-tight">
                  <span className="text-[11px] font-semibold text-[#E5E7EB] block truncate">Opencode</span>
                  <span className="text-[10px] text-[#7F8794] block">Sistema ativo</span>
                </div>
              </div>
              {footerInfo}
              {userRow}
            </div>
          )}

          {!expanded && statusPopoverOpen && (
            <div className="absolute left-full bottom-0 ml-3 z-50 w-60 max-w-[calc(100vw-6rem)] p-3.5 rounded-xl bg-[#14171C] border border-white/[0.1] shadow-[0_12px_32px_rgba(0,0,0,0.45)] text-xs text-[#F3F4F6] space-y-3 glass-modal-enter">
              <div className="flex items-center gap-2.5 pb-2.5 border-b border-white/[0.07]">
                <div className="w-7 h-7 rounded-md bg-white/[0.05] border border-white/[0.07] flex items-center justify-center text-[#93C5FD] shrink-0">
                  <Bot className="w-4 h-4" strokeWidth={1.8} />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#F3F4F6] block truncate">Opencode</span>
                  <span className="text-[10px] text-[#7F8794] block">Sistema ativo</span>
                </div>
              </div>
              {footerInfo}
              {userRow}
            </div>
          )}
        </div>
      </aside>

      {/* Drawer mobile */}
      <div
        aria-hidden={!isOpenMobile}
        className={`fixed inset-0 z-50 md:hidden flex ${
          isOpenMobile ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div
          className={`fixed inset-0 bg-black/65 backdrop-blur-sm transition-opacity duration-200 ease-out ${
            isOpenMobile ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={onCloseMobile}
        />
        <div
          className={`relative flex flex-col w-72 max-w-[85vw] h-full bg-[#12151A] p-4 border-r border-white/[0.08] shadow-[12px_0_32px_rgba(0,0,0,0.5)] z-10 transition-transform duration-200 ease-out ${
            isOpenMobile ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {mobileContent}
        </div>
      </div>
    </>
  );
};
