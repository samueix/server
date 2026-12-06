import React, { useState } from 'react';
import { 
  X, 
  ShieldAlert, 
  ShieldCheck, 
  HelpCircle, 
  Building2, 
  Sparkles, 
  Copy, 
  Check, 
  RefreshCw, 
  Server, 
  AlertTriangle 
} from 'lucide-react';
import { DomainAnalysisResult } from '../types';

interface DomainDetailModalProps {
  domain: DomainAnalysisResult | null;
  isOpen: boolean;
  onClose: () => void;
  onReanalyze: (domain: string) => Promise<void>;
}

export const DomainDetailModal: React.FC<DomainDetailModalProps> = ({
  domain,
  isOpen,
  onClose,
  onReanalyze
}) => {
  const [copied, setCopied] = useState(false);
  const [isReanalyzing, setIsReanalyzing] = useState(false);

  if (!isOpen || !domain) return null;

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const handleCopy = () => {
    void copyTextSafe(domain.domain);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleTriggerReanalyze = async () => {
    try {
      setIsReanalyzing(true);
      await onReanalyze(domain.domain);
    } finally {
      setIsReanalyzing(false);
    }
  };

  const getRiskBadge = (risk: string) => {
    switch (risk?.toLowerCase()) {
      case 'baixo':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35">
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
            Risco baixo
          </span>
        );
      case 'médio':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
            <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" />
            Risco médio
          </span>
        );
      case 'alto':
      case 'crítico':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35">
            <ShieldAlert className="w-3.5 h-3.5 text-[#F87171]" />
            Risco elevado
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-white/[0.08] text-[#A1A7B3] border border-white/[0.15]">
            <HelpCircle className="w-3.5 h-3.5" />
            Risco desconhecido
          </span>
        );
    }
  };

  return (
    <div 
      id="domain-modal-backdrop" 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm select-none glass-backdrop-enter"
      onClick={onClose}
    >
      <div 
        id="domain-modal-container"
        className="w-full max-w-2xl bg-[#181B21]/92 backdrop-blur-md border border-b-0 sm:border-b border-white/[0.14] rounded-t-2xl sm:rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.14)] overflow-hidden flex flex-col max-h-[90dvh] text-[#F3F4F6] relative glass-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2 pb-1 shrink-0 bg-white/[0.04]">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between flex-wrap gap-2 px-3.5 sm:px-5 py-3 border-b border-white/[0.1] bg-white/[0.04] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Server className="w-5 h-5 text-[#E5E7EB] shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm font-bold font-mono text-[#F3F4F6] break-all">{domain.domain}</h3>
                <button 
                  onClick={handleCopy}
                  className="min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1.5 rounded-lg bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] hover:bg-white/[0.16] glass-press shrink-0 cursor-pointer"
                  title="Copiar domínio"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#A1A7B3] mt-0.5 min-w-0">
                <Building2 className="w-3.5 h-3.5 text-[#A1A7B3] shrink-0" />
                <span className="font-semibold truncate">{domain.organization || 'Empresa desconhecida'}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {getRiskBadge(domain.risk)}
            <button
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center p-1.5 rounded-xl bg-white/[0.08] text-[#F3F4F6] hover:bg-[#EF4444]/80 hover:text-white border border-white/[0.14] glass-press shrink-0 cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4">
          {/* AI Explanation Box */}
          <div className="p-3.5 rounded-xl bg-white/[0.045] border border-white/[0.1]">
            <div className="flex items-center justify-between flex-wrap gap-1.5 mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F3F4F6]">
                <Sparkles className="w-3.5 h-3.5 text-[#E5E7EB]" />
                <span>Análise de IA (Gemini)</span>
              </div>
              <span className="text-[11px] font-mono text-[#A1A7B3] font-semibold">
                Origem: {domain.source === 'seed' ? 'Base verificada' : domain.source === 'cache' ? 'Cache' : 'Gemini 3.8 Flash'}
              </span>
            </div>
            <p className="text-xs text-[#D1D5DB] leading-relaxed">
              {domain.explanation || 'Nenhuma explicação disponível no momento.'}
            </p>
          </div>

          {/* Purpose & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]">
              <span className="text-xs text-[#A1A7B3] font-mono font-semibold block mb-1">Categoria</span>
              <span className="text-xs font-bold text-[#F3F4F6] px-2.5 py-0.5 rounded-lg bg-white/[0.08] border border-white/[0.14] inline-block font-mono">
                {domain.category || 'Outros'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.045] border border-white/[0.1]">
              <span className="text-xs text-[#A1A7B3] font-mono font-semibold block mb-1">Finalidade</span>
              <span className="text-xs text-[#F3F4F6] font-bold block">
                {domain.purpose || 'Não especificada'}
              </span>
            </div>
          </div>

          {/* Matrix of Boolean Classifications */}
          <div>
            <h4 className="text-xs font-bold text-[#F3F4F6] font-mono mb-2">
              Classificação comportamental
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className={`p-2.5 rounded-xl border font-mono text-xs ${domain.tracker ? 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#FDE68A]' : 'bg-white/[0.03] border-white/[0.08] text-[#A1A7B3]'}`}>
                <span className="block font-semibold">Rastreamento</span>
                <span className="font-bold mt-1 block">{domain.tracker ? 'Sim' : 'Não'}</span>
              </div>
              <div className={`p-2.5 rounded-xl border font-mono text-xs ${domain.telemetry ? 'bg-[#3B82F6]/15 border-[#3B82F6]/35 text-[#93C5FD]' : 'bg-white/[0.03] border-white/[0.08] text-[#A1A7B3]'}`}>
                <span className="block font-semibold">Telemetria</span>
                <span className="font-bold mt-1 block">{domain.telemetry ? 'Sim' : 'Não'}</span>
              </div>
              <div className={`p-2.5 rounded-xl border font-mono text-xs ${domain.analytics ? 'bg-white/[0.12] border-white/[0.24] text-[#F3F4F6]' : 'bg-white/[0.03] border-white/[0.08] text-[#A1A7B3]'}`}>
                <span className="block font-semibold">Analytics</span>
                <span className="font-bold mt-1 block">{domain.analytics ? 'Sim' : 'Não'}</span>
              </div>
              <div className={`p-2.5 rounded-xl border font-mono text-xs ${domain.malware || domain.phishing ? 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#FCA5A5]' : 'bg-white/[0.03] border-white/[0.08] text-[#A1A7B3]'}`}>
                <span className="block font-semibold">Malware</span>
                <span className="font-bold mt-1 block">{domain.malware || domain.phishing ? 'Alerta' : 'Não'}</span>
              </div>
            </div>
          </div>

          {/* AdGuard Context */}
          <div className="p-3.5 rounded-xl bg-white/[0.045] border border-white/[0.1] space-y-2">
            <h4 className="text-xs font-bold text-[#F3F4F6] font-mono">
              Status no AdGuard Home
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div>
                <span className="text-[#A1A7B3] font-semibold block">Status de bloqueio</span>
                <span className="font-bold text-[#F87171] flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F87171]" />
                  Bloqueado
                </span>
              </div>
              <div>
                <span className="text-[#A1A7B3] font-semibold block">Bloqueios registrados</span>
                <span className="font-mono font-bold text-[#F3F4F6] mt-0.5 block tabular-nums">
                  {domain.block_count || 1} ocorrências
                </span>
              </div>
              <div>
                <span className="text-[#A1A7B3] font-semibold block">Data da análise</span>
                <span className="font-mono text-[#F3F4F6] mt-0.5 block">
                  {domain.analyzed_at ? new Date(domain.analyzed_at).toLocaleString('pt-BR') : 'Recentemente'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="grid grid-cols-2 sm:flex items-center justify-between gap-2 px-3.5 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:py-3 border-t border-white/[0.1] bg-white/[0.04] shrink-0">
          <button
            onClick={handleTriggerReanalyze}
            disabled={isReanalyzing}
            className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white border border-white/[0.26] glass-press disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isReanalyzing ? 'animate-spin' : ''}`} />
            <span>{isReanalyzing ? 'Consultando...' : 'Reanalisar com IA'}</span>
          </button>

          <button
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[40px] px-4 py-2 text-xs font-bold rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] glass-press border border-white/[0.14] sm:ml-auto flex items-center justify-center cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
