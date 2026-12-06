import React from 'react';
import { LogOut, X } from 'lucide-react';
import { AuthSession } from '../services/authService';

interface LogoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmLogout: () => void;
  session: AuthSession | null;
  serverIp: string;
}

export const LogoutModal: React.FC<LogoutModalProps> = ({
  isOpen,
  onClose,
  onConfirmLogout,
  session,
  serverIp
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm select-none glass-backdrop-enter">
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-[#191C22]/95 backdrop-blur-md border border-b-0 sm:border-b border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6 max-h-[90dvh] overflow-y-auto overscroll-contain text-[#F3F4F6] relative glass-modal-enter">
        <div className="sm:hidden flex justify-center pb-2.5">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.1]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EF4444]/18 border border-[#EF4444]/35 flex items-center justify-center text-[#FCA5A5] shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold font-title text-[#F3F4F6] truncate">Deslogar do servidor</h3>
              <p className="text-xs text-[#A1A7B3] font-mono truncate">Encerrar sessão de telemetria</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center p-1 rounded-xl border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.12] glass-press shrink-0"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-3 text-xs">
          <p className="text-[#D1D5DB] font-medium leading-relaxed">
            Tem certeza de que deseja encerrar a sessão? As credenciais salvas neste navegador serão removidas e você precisará se autenticar novamente para visualizar o painel.
          </p>

          <div className="p-3.5 rounded-xl bg-white/[0.05] border border-white/[0.1] space-y-1.5 font-mono text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[#A1A7B3] shrink-0">Usuário:</span>
              <span className="text-[#F3F4F6] font-bold truncate text-right">{session?.user || 'admin'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#A1A7B3] shrink-0">Tipo de autenticação:</span>
              <span className="text-[#E5E7EB] font-bold truncate text-right">
                {session?.authType === 'basic' ? 'Usuário / Senha (Basic)' : 'Chave de API / Bearer'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#A1A7B3] shrink-0">Servidor alvo:</span>
              <span className="text-[#F3F4F6] font-bold truncate text-right">{serverIp}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.1]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-[#F3F4F6] text-xs font-bold glass-press border border-white/[0.14] flex items-center justify-center"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirmLogout}
            className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-[#EF4444]/85 hover:bg-[#EF4444] text-white text-xs font-bold glass-press border border-[#EF4444]/50 flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Confirmar e deslogar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
