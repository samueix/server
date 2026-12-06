import React, { useState, useEffect, useRef } from 'react';
import { ShieldAlert, Lock, Key, X, Eye, EyeOff, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useSecurityVault } from '../context/SecurityVaultContext';

export const SecurityUnlockModal: React.FC = () => {
  const { isModalOpen, modalReason, unlock, closeModal } = useSecurityVault();
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isModalOpen) {
      setPassword('');
      setError(null);
      setIsSuccess(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [isModalOpen]);

  const [loading, setLoading] = useState<boolean>(false);

  if (!isModalOpen) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!password) {
      setError('Por favor, digite a senha mestre.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const success = await unlock(password);
      if (success) {
        setIsSuccess(true);
        setError(null);
      } else {
        setError('Senha mestre incorreta. Acesso negado.');
        inputRef.current?.select();
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao validar senha com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeModal();
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm select-none glass-backdrop-enter"
      onKeyDown={handleKeyDown}
    >
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl bg-[#191C22]/95 backdrop-blur-md border border-b-0 sm:border-b border-white/[0.14] p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6 max-h-[90dvh] overflow-y-auto overscroll-contain shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] text-[#F3F4F6] relative glass-modal-enter">
        <div className="sm:hidden flex justify-center pb-2.5">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        <button
          onClick={closeModal}
          className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 min-w-[40px] min-h-[40px] flex items-center justify-center p-1 rounded-xl bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] glass-press"
          title="Fechar"
          aria-label="Fechar"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-4 pb-3 pr-12 border-b border-white/[0.1]">
          <div className="w-10 h-10 rounded-xl bg-white/[0.1] border border-white/[0.18] flex items-center justify-center text-white shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold font-title text-[#F3F4F6] flex items-center gap-2 flex-wrap">
              <span>Cofre de segurança</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35">
                Acesso restrito
              </span>
            </h3>
            <p className="text-xs text-[#A1A7B3] mt-0.5 font-medium">
              {modalReason}
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs text-[#D1D5DB] mb-4 leading-relaxed flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
          <span className="font-medium text-[#D1D5DB]">
            As senhas do sistema (SSH, AdGuard e chaves da infraestrutura) estão sob custódia criptográfica. Digite a senha mestre para desbloquear.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#E5E7EB] mb-1">
              Senha mestre do administrador
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Digite a senha mestre de acesso..."
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 pr-12 rounded-xl bg-white/[0.06] border border-white/[0.14] text-[#F3F4F6] text-base sm:text-xs focus:outline-none focus:bg-white/[0.1] focus:border-white/[0.35] focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)] font-mono transition-colors"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] sm:w-8 sm:h-8 flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white transition-colors"
                title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#FCA5A5] text-xs flex items-center gap-2 font-bold font-mono">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#F87171]" />
              <span>{error}</span>
            </div>
          )}

          {isSuccess && (
            <div className="p-3 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7] text-xs flex items-center gap-2 font-bold font-mono">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#34D399]" />
              <span>Desbloqueado com sucesso</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.1]">
            <button
              type="button"
              onClick={closeModal}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] border border-white/[0.14] hover:bg-white/[0.14] text-[#F3F4F6] text-xs font-bold glass-press flex items-center justify-center"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.18] hover:bg-white/[0.26] text-white text-xs font-bold glass-press border border-white/[0.28] flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Key className="w-3.5 h-3.5" />
              <span>{loading ? 'Verificando...' : 'Desbloquear senhas'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
