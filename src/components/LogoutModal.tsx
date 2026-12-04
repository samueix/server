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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#1A1A2E]/60 glass:bg-black/70 glass:backdrop-blur-sm select-none">
      <div className="w-full max-w-md rounded-xl glass:rounded-2xl bg-white glass:bg-[#191C22]/90 glass:backdrop-blur-2xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[6px_6px_0px_#1A1A2E] glass:shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] p-4 sm:p-6 max-h-[92vh] overflow-y-auto text-[#1A1A2E] glass:text-[#F3F4F6] relative animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between gap-2 pb-3 border-b-2 glass:border-b border-[#1A1A2E] glass:border-white/[0.1]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md glass:rounded-xl bg-[#FEE4E2] glass:bg-[#EF4444]/18 border-2 glass:border border-[#1A1A2E] glass:border-[#EF4444]/35 shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center text-[#F04438] glass:text-[#FCA5A5] shrink-0">
              <LogOut className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold font-title text-[#1A1A2E] glass:text-[#F3F4F6] truncate">Deslogar do servidor</h3>
              <p className="text-xs text-[#4A4A68] glass:text-[#A1A7B3] font-mono truncate">Encerrar sessão de telemetria</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center p-1 rounded-md glass:rounded-xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] hover:bg-[#FFF7E8] glass:hover:bg-white/[0.12] transition shadow-[1px_1px_0px_#1A1A2E] glass:shadow-none shrink-0"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-4 space-y-3 text-xs">
          <p className="text-[#4A4A68] glass:text-[#D1D5DB] font-medium leading-relaxed">
            Tem certeza de que deseja encerrar a sessão? As credenciais salvas neste navegador serão removidas e você precisará se autenticar novamente para visualizar o painel.
          </p>

          <div className="p-3.5 rounded-lg glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.05] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.1] space-y-1.5 font-mono text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[#4A4A68] glass:text-[#A1A7B3] shrink-0">Usuário:</span>
              <span className="text-[#1A1A2E] glass:text-[#F3F4F6] font-bold truncate text-right">{session?.user || 'admin'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#4A4A68] glass:text-[#A1A7B3] shrink-0">Tipo de autenticação:</span>
              <span className="text-[#FF5A36] glass:text-[#E5E7EB] font-bold truncate text-right">
                {session?.authType === 'basic' ? 'Usuário / Senha (Basic)' : 'Chave de API / Bearer'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#4A4A68] glass:text-[#A1A7B3] shrink-0">Servidor alvo:</span>
              <span className="text-[#1A1A2E] glass:text-[#F3F4F6] font-bold truncate text-right">{serverIp}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end flex-wrap gap-2.5 pt-3 border-t-2 glass:border-t border-[#1A1A2E]/20 glass:border-white/[0.1]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-3.5 py-2 rounded-md glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.08] hover:bg-white glass:hover:bg-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-bold transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirmLogout}
            className="min-h-[40px] px-4 py-2 rounded-md glass:rounded-xl bg-[#F04438] glass:bg-[#EF4444]/85 hover:bg-[#d63428] glass:hover:bg-[#EF4444] text-white text-xs font-bold transition border-2 glass:border border-[#1A1A2E] glass:border-[#EF4444]/50 shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Confirmar e deslogar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
