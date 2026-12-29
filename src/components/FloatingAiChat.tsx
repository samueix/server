import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, Loader2, Sparkles, ShieldAlert, Compass, ArrowUpRight, RotateCcw } from 'lucide-react';
import { getAuthHeaders } from '../services/authService';
import { NavigationTab } from '../types';

interface Msg { role: 'user' | 'assistant'; content: string; }
interface Props {
  activeTab: NavigationTab;
  onNavigate?: (tab: NavigationTab) => void;
}

const TAB_LABELS: Record<NavigationTab, string> = {
  overview: 'Visão geral',
  monitoring: 'Monitoramento',
  cameras: 'Câmeras',
  mikrotik: 'MikroTik',
  files: 'Arquivos',
  security: 'Segurança & Ataques',
  credentials: 'Credenciais & APIs',
  processes: 'Processos',
  services: 'Serviços',
  network: 'Rede & MAC',
  adguard: 'AdGuard Home',
  ping: 'Ping / Latência',
  logs: 'Logs do Sistema',
  n8n: 'n8n Workflows',
  commands: 'Terminal & Shell',
  system: 'Sistema',
  documentation: 'Documentação',
  bills: 'Contas a Pagar',
  movies: 'Filmes',
};

const NAVIGABLE_TABS: Array<{ id: NavigationTab; label: string }> = (
  Object.entries(TAB_LABELS) as Array<[NavigationTab, string]>
)
  .map(([id, label]) => ({ id, label }));

function extractMentionedTabs(text: string, currentTab: NavigationTab) {
  const lower = text.toLowerCase();
  return NAVIGABLE_TABS.filter(
    (t) => t.id !== currentTab && lower.includes(t.label.toLowerCase())
  ).slice(0, 4);
}

export const FloatingAiChat: React.FC<Props> = ({ activeTab, onNavigate }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { role: 'assistant', content: 'Oi! Sou a IA do painel. Posso ajudar com base na aba atual, sugerir bloqueio de domínios e indicar outras abas.' }
  ]);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) setTimeout(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, 50);
  }, [open, msgs.length, loading]);

  const send = async (text?: string) => {
    const message = (text ?? input).trim();
    if (!message || loading) return;
    const nextMsgs = [...msgs, { role: 'user' as const, content: message }];
    setMsgs(nextMsgs);
    setInput('');
    setLoading(true);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          message,
          tab: activeTab,
          tabLabel: TAB_LABELS[activeTab] || activeTab,
          history: nextMsgs.slice(-12).map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Erro ${res.status}`);
      setMsgs(prev => [...prev, { role: 'assistant', content: String(data?.text || 'Sem resposta.') }]);
    } catch (e: any) {
      setMsgs(prev => [...prev, { role: 'assistant', content: `Erro: ${e?.message || 'falha ao consultar IA'}` }]);
    } finally {
      setLoading(false);
    }
  };

  const currentTabLabel = TAB_LABELS[activeTab] || activeTab;

  const quick = [
    { label: 'Resumo da aba', text: `Me dê um resumo do que devo observar na aba "${currentTabLabel}".` },
    { label: 'Bloquear domínio?', text: `Com base na aba "${currentTabLabel}", quando devo bloquear um domínio e quais cuidados tomar?` },
    { label: 'Outras abas', text: `Quais outras abas do painel devo verificar a partir da aba "${currentTabLabel}"?` },
  ];

  const clearChat = () => {
    setMsgs([{ role: 'assistant', content: 'Chat limpo. Como posso ajudar nesta aba?' }]);
    setInput('');
  };

  return (
    <>
      {open && (
        <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-6 z-[70] w-auto sm:w-[420px] h-[min(74dvh,560px)] bg-[#171A20]/95 backdrop-blur-md border border-white/[0.15] rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.18)] flex flex-col overflow-hidden glass-chat-enter">
          <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-white/[0.1] bg-white/[0.04] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/[0.14] border border-white/[0.22] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold font-title text-[#F3F4F6] leading-tight">IA do Painel</div>
                <div className="text-[10px] text-[#A1A7B3] font-mono truncate">Contexto: {currentTabLabel}</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button onClick={clearChat} className="min-w-[40px] min-h-[40px] rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] text-[#F3F4F6] flex items-center justify-center glass-press cursor-pointer" aria-label="Novo chat" title="Novo chat">
                <RotateCcw className="w-4 h-4" />
              </button>
              <button onClick={() => setOpen(false)} className="min-w-[40px] min-h-[40px] rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] text-[#F3F4F6] flex items-center justify-center glass-press cursor-pointer" aria-label="Fechar chat">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-3 py-2 border-b border-white/[0.08] bg-white/[0.03] flex gap-1.5 flex-wrap shrink-0">
            {quick.map(q => (
              <button key={q.label} onClick={() => send(q.text)} disabled={loading} className="min-h-[36px] sm:min-h-[32px] text-xs sm:text-[11px] px-2.5 py-1 rounded-full border border-white/[0.14] bg-white/[0.07] hover:bg-white/[0.14] text-[#E5E7EB] font-semibold disabled:opacity-50 cursor-pointer glass-press">
                {q.label}
              </button>
            ))}
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-2.5 bg-transparent">
            {msgs.map((m, i) => {
              const suggestedTabs = m.role === 'assistant' && onNavigate ? extractMentionedTabs(m.content, activeTab) : [];
              return (
                <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-1.5`}>
                  <div className={`max-w-[88%] whitespace-pre-wrap text-xs leading-relaxed px-3 py-2 rounded-xl border ${
                    m.role === 'user'
                      ? 'bg-white/[0.18] text-white border-white/[0.25]'
                      : 'bg-white/[0.06] text-[#F3F4F6] border-white/[0.12]'
                  }`}>
                    {m.content}
                  </div>
                  {suggestedTabs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-w-[90%]">
                      {suggestedTabs.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            onNavigate?.(t.id);
                            setOpen(false);
                          }}
                          className="min-h-[34px] sm:min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 sm:py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.16] text-[11px] font-mono font-bold text-[#F3F4F6] cursor-pointer glass-press"
                        >
                          <span>Ir para {t.label}</span>
                          <ArrowUpRight className="w-3 h-3 text-[#E5E7EB]" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {loading && (
              <div className="flex justify-start">
                <div className="px-3 py-2 rounded-xl border border-white/[0.12] bg-white/[0.06] text-xs text-[#A1A7B3] flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Pensando...
                </div>
              </div>
            )}
          </div>

          <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/[0.1] bg-white/[0.04] shrink-0">
            <div className="flex gap-2">
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder="Pergunte algo sobre esta aba..."
                className="flex-1 min-w-0 min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl border border-white/[0.14] text-base sm:text-xs text-[#F3F4F6] placeholder-[#9CA3AF]/60 bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-white/20"
              />
              <button onClick={() => send()} disabled={loading || !input.trim()} className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] px-3 py-2 rounded-xl bg-white/[0.18] hover:bg-white/[0.26] text-white border border-white/[0.25] disabled:opacity-50 flex items-center justify-center cursor-pointer glass-press shrink-0">
                <Send className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-2 flex items-center gap-3 text-[10px] text-[#9CA3AF]">
              <span className="inline-flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> sugere bloqueios com cautela</span>
              <span className="inline-flex items-center gap-1"><Compass className="w-3 h-3" /> indica outras abas</span>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen(v => !v)}
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 sm:right-5 z-[70] w-12 h-12 rounded-full bg-[#1E2128]/85 backdrop-blur-md text-white/90 border border-white/[0.16] shadow-[0_10px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] hover:bg-white/[0.18] glass-press flex items-center justify-center cursor-pointer"
        title={open ? 'Fechar IA' : 'Abrir IA do painel'}
        aria-label={open ? 'Fechar IA' : 'Abrir IA do painel'}
      >
        {open ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
      </button>
    </>
  );
};
