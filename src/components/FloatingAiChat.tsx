import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, MessageSquare, Loader2, Sparkles, ShieldAlert, Compass } from 'lucide-react';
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
  opencode: 'Lux e Opencode',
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
};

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

  const quick = [
    { label: 'Resumo da aba', text: `Me dê um resumo do que devo observar na aba "${TAB_LABELS[activeTab]}".` },
    { label: 'Bloquear domínio?', text: `Com base na aba "${TAB_LABELS[activeTab]}", quando devo bloquear um domínio e quais cuidados tomar?` },
    { label: 'Outras abas', text: `Quais outras abas do painel devo verificar a partir da aba "${TAB_LABELS[activeTab]}"?` },
  ];

  return (
    <>
      {open && (
        <div className="fixed bottom-20 right-4 sm:right-6 z-[70] w-[min(92vw,420px)] h-[min(70vh,560px)] bg-[#FFFDF8] border-2 border-[#1A1A2E] rounded-2xl shadow-[6px_6px_0px_#1A1A2E] flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b-2 border-[#1A1A2E] bg-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#FF5A36] border-2 border-[#1A1A2E] flex items-center justify-center shadow-[2px_2px_0px_#1A1A2E]">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold font-title text-[#1A1A2E] leading-tight">IA do Painel</div>
                <div className="text-[10px] text-[#4A4A68] font-mono truncate">Contexto: {TAB_LABELS[activeTab]}</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="w-8 h-8 rounded-md border-2 border-[#1A1A2E] bg-[#FFF7E8] hover:bg-[#FFE0D6] flex items-center justify-center" aria-label="Fechar chat">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-3 py-2 border-b border-[#1A1A2E]/15 bg-[#FFF7E8] flex gap-1.5 flex-wrap">
            {quick.map(q => (
              <button key={q.label} onClick={() => send(q.text)} disabled={loading} className="text-[10px] px-2 py-1 rounded-md border border-[#1A1A2E]/30 bg-white hover:bg-[#FFFDF8] text-[#1A1A2E] font-semibold disabled:opacity-50">
                {q.label}
              </button>
            ))}
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto p-3 space-y-2 bg-[#FFFDF8]">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] whitespace-pre-wrap text-xs leading-relaxed px-3 py-2 rounded-xl border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] ${m.role === 'user' ? 'bg-[#FF5A36] text-white' : 'bg-white text-[#1A1A2E]'}`}>
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="px-3 py-2 rounded-xl border-2 border-[#1A1A2E] bg-white shadow-[2px_2px_0px_#1A1A2E] text-xs text-[#4A4A68] flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Pensando...
                </div>
              </div>
            )}
          </div>

          <div className="p-3 border-t-2 border-[#1A1A2E] bg-white">
            <div className="flex gap-2">
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder="Pergunte algo sobre esta aba..."
                className="flex-1 min-w-0 px-3 py-2 rounded-lg border-2 border-[#1A1A2E] text-xs text-[#1A1A2E] bg-[#FFFDF8] focus:outline-none focus:ring-2 focus:ring-[#FF5A36]/30"
              />
              <button onClick={() => send()} disabled={loading || !input.trim()} className="px-3 py-2 rounded-lg bg-[#FF5A36] text-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] disabled:opacity-50 flex items-center justify-center">
                <Send className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-2 flex items-center gap-3 text-[10px] text-[#717188]">
              <span className="inline-flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> sugere bloqueios com cautela</span>
              <span className="inline-flex items-center gap-1"><Compass className="w-3 h-3" /> indica outras abas</span>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen(v => !v)}
        className="fixed bottom-4 right-4 sm:right-6 z-[70] w-14 h-14 rounded-2xl bg-[#FF5A36] text-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] hover:bg-[#E04522] active:translate-y-[1px] active:shadow-[2px_2px_0px_#1A1A2E] transition flex items-center justify-center"
        aria-label={open ? 'Fechar IA' : 'Abrir IA do painel'}
        title="IA do painel"
      >
        {open ? <X className="w-6 h-6" /> : <Sparkles className="w-6 h-6" />}
      </button>
    </>
  );
};
