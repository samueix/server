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
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#1A1A2E]/60 glass:bg-black/70 glass:backdrop-blur-sm select-none"
      onKeyDown={handleKeyDown}
    >
      <div 
        className="w-full max-w-md rounded-xl glass:rounded-2xl bg-white glass:bg-[#191C22]/90 glass:backdrop-blur-2xl border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] p-4 sm:p-6 max-h-[92vh] overflow-y-auto shadow-[6px_6px_0px_#1A1A2E] glass:shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] text-[#1A1A2E] glass:text-[#F3F4F6] relative animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Close button */}
        <button
          onClick={closeModal}
          className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5 min-w-[36px] min-h-[36px] flex items-center justify-center p-1 rounded-md glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.08] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] hover:bg-white glass:hover:bg-white/[0.16] transition shadow-[1px_1px_0px_#1A1A2E] glass:shadow-none"
          title="Fechar"
          aria-label="Fechar"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-4 pb-3 pr-10 border-b-2 glass:border-b border-[#1A1A2E] glass:border-white/[0.1]">
          <div className="w-10 h-10 rounded-lg glass:rounded-xl bg-[#FFC857] glass:bg-white/[0.1] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.18] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center justify-center text-[#1A1A2E] glass:text-white shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold font-title text-[#1A1A2E] glass:text-[#F3F4F6] flex items-center gap-2 flex-wrap">
              <span>Cofre de segurança</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#FEE4E2] glass:bg-[#EF4444]/15 text-[#F04438] glass:text-[#FCA5A5] border border-[#F04438] glass:border-[#EF4444]/35">
                Acesso restrito
              </span>
            </h3>
            <p className="text-xs text-[#4A4A68] glass:text-[#A1A7B3] mt-0.5 font-medium">
              {modalReason}
            </p>
          </div>
        </div>

        {/* Informational warning */}
        <div className="p-3.5 rounded-lg glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.05] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.1] text-xs text-[#1A1A2E] glass:text-[#D1D5DB] mb-4 leading-relaxed flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#F79009] glass:text-[#FBBF24] shrink-0 mt-0.5" />
          <span className="font-medium text-[#4A4A68] glass:text-[#D1D5DB]">
            As senhas do sistema (SSH, AdGuard e chaves da infraestrutura) estão sob custódia criptográfica. Digite a senha mestre para desbloquear.
          </span>
        </div>

        {/* Password Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#1A1A2E] glass:text-[#E5E7EB] mb-1">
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
                className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 pr-11 rounded-md glass:rounded-xl bg-[#FFF7E8]/40 glass:bg-white/[0.06] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] text-sm sm:text-xs focus:outline-none focus:bg-white glass:focus:bg-white/[0.1] focus:border-[#FF5A36] glass:focus:border-white/[0.35] focus:shadow-[2px_2px_0px_#FF5A36] glass:focus:shadow-[0_0_0_3px_rgba(255,255,255,0.08)] font-mono transition"
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded text-[#4A4A68] glass:text-[#9CA3AF] hover:text-[#1A1A2E] glass:hover:text-white transition"
                title={showPassword ? 'Ocultar senha' : 'Exibir senha'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Feedback Messages */}
          {error && (
            <div className="p-3 rounded-lg glass:rounded-xl bg-[#FEE4E2] glass:bg-[#EF4444]/15 border-2 glass:border border-[#F04438] glass:border-[#EF4444]/35 text-[#F04438] glass:text-[#FCA5A5] text-xs flex items-center gap-2 font-bold font-mono">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#F04438] glass:text-[#F87171]" />
              <span>{error}</span>
            </div>
          )}

          {isSuccess && (
            <div className="p-3 rounded-lg glass:rounded-xl bg-[#D1FADF] glass:bg-[#22C55E]/15 border-2 glass:border border-[#12B76A] glass:border-[#22C55E]/35 text-[#12B76A] glass:text-[#6EE7B7] text-xs flex items-center gap-2 font-bold font-mono">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#12B76A] glass:text-[#34D399]" />
              <span>Desbloqueado com sucesso</span>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-end flex-wrap gap-2.5 pt-3 border-t-2 glass:border-t border-[#1A1A2E]/20 glass:border-white/[0.1]">
            <button
              type="button"
              onClick={closeModal}
              className="min-h-[40px] px-3.5 py-2 rounded-md glass:rounded-xl bg-[#FFF7E8] glass:bg-white/[0.08] border-2 glass:border border-[#1A1A2E] glass:border-white/[0.14] hover:bg-white glass:hover:bg-white/[0.14] text-[#1A1A2E] glass:text-[#F3F4F6] text-xs font-bold transition shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[40px] px-4 py-2 rounded-md glass:rounded-xl bg-[#FF5A36] glass:bg-white/[0.18] hover:bg-[#E04522] glass:hover:bg-white/[0.26] text-white text-xs font-bold transition border-2 glass:border border-[#1A1A2E] glass:border-white/[0.28] shadow-[2px_2px_0px_#1A1A2E] glass:shadow-none flex items-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none glass:active:translate-x-0 disabled:opacity-50"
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
