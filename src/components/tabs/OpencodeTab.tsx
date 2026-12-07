import React, { useState, useEffect, useRef } from 'react';
import { 
  Bot, 
  Send, 
  Sparkles, 
  RefreshCw, 
  Terminal, 
  History, 
  BarChart3, 
  MessageSquare, 
  Trash2, 
  Copy, 
  Check, 
  Cpu, 
  ShieldAlert, 
  Zap, 
  Layers, 
  PlusCircle, 
  AlertCircle,
  ExternalLink,
  Code
} from 'lucide-react';
import { getAuthHeaders } from '../../services/authService';

interface OpencodeMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  reasoning?: string;
  tokensUsed?: number;
  promptTokens?: number;
  completionTokens?: number;
  model?: string;
  timestamp: string;
  imageDataUrl?: string;
}

interface OpencodeSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  model: string;
  source?: 'panel' | 'telegram' | 'api';
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalTokens: number;
  messageCount: number;
  lastMessagePreview?: string;
  messages?: OpencodeMessage[];
}

interface TokenQuotaMetrics {
  tokensToday: number;
  tokensTotal: number;
  promptTokensTotal?: number;
  completionTokensTotal?: number;
  dailyTokenLimit: number;
  currentRpm: number;
  maxRpm: number;
  currentTpm: number;
  maxTpm: number;
  quotaPercentUsed: number;
  sessionsCount: number;
  modelInUse: string;
  lastActive: string;
  historyByDay: { date: string; tokens: number; promptTokens?: number; completionTokens?: number; requests: number }[];
}

export const OpencodeTab: React.FC = () => {
  const [metrics, setMetrics] = useState<TokenQuotaMetrics | null>(null);
  const [sessions, setSessions] = useState<OpencodeSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<OpencodeMessage[]>([]);
  
  // Modelos disponíveis via CLI opencode
  const [models, setModels] = useState<string[]>(['opencode/big-pickle']);
  const [defaultModel, setDefaultModel] = useState<string>('opencode/big-pickle');
  const [selectedModel, setSelectedModel] = useState<string>('opencode/big-pickle');

  const [prompt, setPrompt] = useState<string>('');
  const [sending, setSending] = useState<boolean>(false);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const fetchModels = async () => {
    try {
      const res = await fetch('/api/opencode/models', {
        headers: { 'Accept': 'application/json', ...getAuthHeaders() }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ao listar modelos Opencode`);
      const json = await res.json();
      if (Array.isArray(json.models) && json.models.length > 0) {
        setModels(json.models);
      }
      if (json.defaultModel) {
        setDefaultModel(json.defaultModel);
        setSelectedModel(prev => prev || json.defaultModel);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Falha ao consultar modelos do Opencode.');
    }
  };

  const fetchMetrics = async () => {
    try {
      const res = await fetch('/api/opencode/tokens', {
        headers: { 'Accept': 'application/json', ...getAuthHeaders() }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar quota de tokens`);
      const json = await res.json();
      setMetrics(json);
    } catch (e: any) {
      setErrorMsg(prev => prev || e?.message || 'Falha ao carregar métricas de tokens.');
    }
  };

  const fetchSessions = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/opencode/sessions', {
        headers: { 'Accept': 'application/json', ...getAuthHeaders() }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ao carregar sessões`);
      const json: OpencodeSession[] = await res.json();
      const panelSessions = json.filter(s => s.source !== 'telegram');
      setSessions(panelSessions);
      if (!currentSessionId && panelSessions.length > 0) {
        loadSessionMessages(panelSessions[0].id, panelSessions[0].model);
      } else if (currentSessionId && !panelSessions.some(s => s.id === currentSessionId)) {
        setMessages([]);
        setCurrentSessionId('');
        if (panelSessions.length > 0) loadSessionMessages(panelSessions[0].id, panelSessions[0].model);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Falha ao carregar histórico de sessões.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const loadSessionMessages = async (sessionId: string, sessionModel?: string) => {
    setCurrentSessionId(sessionId);
    if (sessionModel) {
      setSelectedModel(sessionModel);
    } else {
      const found = sessions.find(s => s.id === sessionId);
      if (found?.model) setSelectedModel(found.model);
    }
    try {
      const res = await fetch(`/api/opencode/sessions/${sessionId}`, {
        headers: { 'Accept': 'application/json', ...getAuthHeaders() }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ao abrir sessão`);
      const json = await res.json();
      setMessages(json.messages || []);
      if (json.session?.model) {
        setSelectedModel(json.session.model);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Falha ao carregar mensagens da sessão.');
    }
  };

  const handleModelChange = async (newModel: string) => {
    setSelectedModel(newModel);
    if (currentSessionId) {
      try {
        const res = await fetch(`/api/opencode/sessions/${currentSessionId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({ model: newModel })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.session) {
          setSessions(prev => prev.map(s => s.id === currentSessionId ? { ...s, model: newModel } : s));
        }
      } catch (e: any) {
        setErrorMsg(e?.message || 'Falha ao alterar modelo da sessão.');
      }
    }
  };

  const handleStartNewSession = async () => {
    try {
      const res = await fetch('/api/opencode/sessions/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ title: 'Nova Sessão com Lux e Opencode', model: selectedModel })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ao criar sessão`);
      const newSess = await res.json();
      setSessions(prev => [newSess, ...prev]);
      setCurrentSessionId(newSess.id);
      if (newSess.model) setSelectedModel(newSess.model);
      setMessages([]);
      setErrorMsg(null);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Falha ao criar nova conversa.');
    }
  };

  const handleDeleteSession = async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/opencode/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: { ...getAuthHeaders() }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      if (currentSessionId === sessionId) {
        setMessages([]);
        setCurrentSessionId('');
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Falha ao remover sessão.');
    }
  };

  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = (customPrompt || prompt).trim();
    if (!textToSend || sending) return;

    setSending(true);
    setErrorMsg(null);
    setPrompt('');

    // Adiciona temporariamente mensagem local do usuário
    const tempUserMsg: OpencodeMessage = {
      id: 'temp_' + Date.now(),
      sessionId: currentSessionId,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempUserMsg]);

    try {
      const res = await fetch('/api/opencode/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          sessionId: currentSessionId,
          prompt: textToSend,
          model: selectedModel
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Erro ${res.status} ao comunicar com o agente.`);
      }

      const json = await res.json();
      setCurrentSessionId(json.session.id);
      if (json.session?.model) {
        setSelectedModel(json.session.model);
      }
      setMessages(prev => {
        const withoutTemp = prev.filter(m => !m.id.startsWith('temp_'));
        return [...withoutTemp, tempUserMsg, json.reply];
      });
      setMetrics(json.metrics);
      fetchSessions();
    } catch (err: any) {
      setErrorMsg(err.message || 'Falha ao obter resposta do agente.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    fetchModels();
    fetchMetrics();
    fetchSessions();
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending]);

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const copyToClipboard = (text: string, id: string) => {
    void copyTextSafe(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };


  const QUICK_PROMPTS = [
    { label: 'Todos os processos (top CPU/RAM)', prompt: 'Liste todos os processos em execução agora, destacando os que mais consomem CPU e memória (com PID, usuário, % e comando).' },
    { label: 'Diagnóstico completo do servidor', prompt: 'Faça um diagnóstico completo deste servidor (CPU, RAM, disco, rede, serviços, portas, docker e processos) com base no estado real atual.' },
    { label: 'Captura de tela do navegador', prompt: 'Me envie uma captura de tela (foto/print) do navegador remoto do painel agora. Inclua o marcador [SCREENSHOT] na resposta.' },
    { label: 'Verificar portas e firewall', prompt: 'Quais portas estão em escuta e qual o status do firewall/serviços de rede neste servidor?' }
  ];

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Top Banner */}
      <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/35 flex items-center justify-center text-[#7DD3FC] shrink-0">
            <Bot className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base font-black text-white font-title">
                Lux e Opencode — Agente IA do Ubuntu Server
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7]">
                <Sparkles className="w-3 h-3" />
                {selectedModel}
              </span>
            </div>
            <p className="text-xs text-[#A1A7B3] font-medium mt-0.5">
              Assistente inteligente Lux integrado ao Opencode CLI no host samuelserver para diagnóstico de rede, AdGuard DNS, UFW e automações.
              Console interativo do Agente Opencode (sessões do Telegram ficam separadas no bot, sem espelhamento aqui).
            </p>
          </div>
        </div>
      </div>

      {/* AGENTE INTERATIVO */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Coluna Central do Chat */}
          <div className="lg:col-span-8 flex flex-col h-[70vh] min-h-[440px] max-h-[680px] lg:h-[680px] bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl overflow-hidden">
            {/* Header do Chat */}
            <div className="p-3 sm:p-3.5 bg-white/[0.04] border-b border-white/[0.1] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] animate-pulse shrink-0" />
                <span className="text-xs font-bold font-title text-white truncate">
                  Sessão Ativa: {sessions.find(s => s.id === currentSessionId)?.title || 'Nova Conversa'}
                </span>
                {sessions.find(s => s.id === currentSessionId)?.source === 'telegram' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#38BDF8]/15 text-[#7DD3FC] border border-[#38BDF8]/35 shrink-0">
                    Telegram
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {/* Seletor de Modelo de IA */}
                <div className="flex items-center gap-1.5 bg-[#1F242C] border border-white/[0.14] rounded-xl px-2.5 py-1 min-h-[36px]">
                  <Sparkles className="w-3.5 h-3.5 text-[#E5E7EB] shrink-0" />
                  <label htmlFor="model-select" className="sr-only">Modelo de IA</label>
                  <select
                    id="model-select"
                    aria-label="Modelo de IA"
                    value={selectedModel}
                    onChange={(e) => handleModelChange(e.target.value)}
                    className="bg-transparent text-base sm:text-xs font-mono font-bold text-[#F3F4F6] focus:outline-none cursor-pointer max-w-[190px] sm:max-w-none truncate"
                  >
                    {models.map((m) => (
                      <option key={m} value={m} className="bg-[#181B20] text-[#F3F4F6]">
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={handleStartNewSession}
                  className="min-h-[36px] flex items-center gap-1 px-3 py-1.5 bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-white transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-[#E5E7EB]" />
                  <span>Nova Conversa</span>
                </button>
              </div>
            </div>

            {/* Lista de Mensagens */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#0D0F13]/85">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#38BDF8]/15 border border-[#38BDF8]/35 flex items-center justify-center text-[#7DD3FC]">
                    <Bot className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-base font-black font-title text-white">
                      Olá, Samuel! Como posso ajudar em seu servidor?
                    </h3>
                    <p className="text-xs text-[#A1A7B3] max-w-md mt-1 font-medium">
                      Sou seu agente de engenharia DevOps. Posso auxiliar no monitoramento, scripts bash, diagnósticos de rede e configurações do AdGuard.
                    </p>
                  </div>

                  {/* Sugestões Rápidas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg pt-2">
                    {QUICK_PROMPTS.map((q, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSendMessage(q.prompt)}
                        className="min-h-[42px] p-2.5 text-left bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] rounded-xl text-xs font-mono text-[#F3F4F6] font-bold transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                        <span>{q.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[85%] rounded-2xl p-3 sm:p-3.5 border break-words ${
                        msg.role === 'user'
                          ? 'bg-white/[0.16] border-white/[0.24] text-white font-mono text-xs'
                          : (sessions.find(s => s.id === currentSessionId)?.source === 'telegram'
                              ? 'bg-[#38BDF8]/10 text-[#F3F4F6] space-y-2 border-[#38BDF8]/30'
                              : 'bg-white/[0.05] text-[#F3F4F6] space-y-2 border-white/[0.12]')
                      }`}
                    >
                      {/* Assistant Header com Badge de Tokens e Raciocínio */}
                      {msg.role === 'assistant' && (
                        <div className="flex items-center justify-between gap-2 border-b border-white/[0.1] pb-1.5 text-[11px] font-mono text-[#A1A7B3] flex-wrap">
                          <span className="font-bold flex items-center gap-1 text-[#7DD3FC]">
                            <Sparkles className="w-3 h-3" />
                            Lux (Opencode)
                          </span>
                          <div className="flex items-center gap-2 flex-wrap">
                            {msg.tokensUsed != null && (
                              <span className="bg-white/[0.08] px-2 py-0.5 rounded-md border border-white/[0.14] text-[10px] font-bold text-[#E5E7EB]">
                                {msg.promptTokens != null ? `P: ${msg.promptTokens} · R: ${msg.completionTokens} · ` : ''}{msg.tokensUsed} tokens
                              </span>
                            )}
                            <button
                              onClick={() => copyToClipboard(msg.content, msg.id)}
                              className="hover:text-white cursor-pointer"
                              title="Copiar resposta"
                            >
                              {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      )}

                      {msg.reasoning && (
                        <div className="border border-[#F59E0B]/30 rounded-xl bg-[#F59E0B]/10 p-2.5 text-[11px] font-mono text-[#E5E7EB] leading-relaxed whitespace-pre-wrap">
                          <span className="font-bold text-[#FDE68A] block mb-1">Raciocínio técnico</span>
                          {msg.reasoning}
                        </div>
                      )}

                      {/* Conteúdo da Mensagem */}
                      <div className="text-xs font-mono whitespace-pre-wrap leading-relaxed select-text">
                        {msg.content}
                      </div>

                      {msg.imageDataUrl && (
                        <div className="mt-2">
                          <img
                            src={msg.imageDataUrl}
                            alt="Captura enviada pelo agente"
                            className="max-w-full rounded-xl border border-white/[0.14] bg-[#0D0F13]"
                            loading="lazy"
                          />
                          <div className="text-[10px] font-mono text-[#9CA3AF] mt-1">Captura (navegador remoto do painel)</div>
                        </div>
                      )}

                      {/* Timestamp */}
                      <span className={`text-[10px] font-mono block text-right mt-1 ${
                        msg.role === 'user' ? 'text-white/75' : 'text-[#9CA3AF]'
                      }`}>
                        {new Date(msg.timestamp).toLocaleTimeString('pt-BR')}
                      </span>
                    </div>
                  </div>
                ))
              )}

              {sending && (
                <div className="flex items-center gap-2 p-3 bg-white/[0.06] border border-white/[0.14] rounded-xl max-w-xs text-xs font-mono font-bold text-[#A1A7B3]">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#E5E7EB]" />
                  <span>Lux e Opencode processando sua solicitação...</span>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Error Banner */}
            {errorMsg && (
              <div className="p-2.5 bg-[#EF4444]/15 border-t border-[#EF4444]/35 text-[#FCA5A5] text-xs font-mono font-bold flex items-center justify-between">
                <span>{errorMsg}</span>
                <button onClick={() => setErrorMsg(null)} className="underline cursor-pointer">Fechar</button>
              </div>
            )}

            {/* Input Bar */}
            <div className="p-3 bg-white/[0.04] border-t border-white/[0.1]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Pergunte ao Lux e Opencode sobre seu servidor Ubuntu, Nginx, AdGuard ou Tailscale..."
                  className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] p-2.5 bg-white/[0.06] border border-white/[0.14] rounded-xl text-base sm:text-xs font-mono font-bold text-white placeholder-[#9CA3AF]/70 focus:outline-none focus:ring-2 focus:ring-white/25"
                />
                <button
                  type="submit"
                  disabled={sending || !prompt.trim()}
                  className="min-h-[44px] sm:min-h-[40px] flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 bg-white/[0.18] hover:bg-white/[0.26] text-white text-xs font-mono font-bold rounded-xl border border-white/[0.26] transition-colors disabled:opacity-50 shrink-0 cursor-pointer glass-press"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar</span>
                </button>
              </form>
            </div>
          </div>

          {/* Coluna Lateral: Resumo de Tokens & Status do Agente */}
          <div className="lg:col-span-4 space-y-4">
            {/* Widget Rápido de Quota de Tokens */}
            <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-3.5">
              <div className="flex items-center justify-between border-b border-white/[0.1] pb-2.5">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#E5E7EB]" />
                  <h3 className="text-xs font-black font-title uppercase tracking-wider text-white">
                    Consumo de Tokens Hoje
                  </h3>
                </div>
                <button onClick={fetchMetrics} className="p-1.5 text-[#A1A7B3] hover:text-white cursor-pointer" title="Atualizar quota" aria-label="Atualizar quota">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <div className="flex items-baseline justify-between font-mono">
                  <span className="text-2xl font-black text-white">
                    {metrics ? metrics.tokensToday.toLocaleString('pt-BR') : '--'}
                  </span>
                  <span className="text-xs text-[#9CA3AF] font-bold">
                    / 4.000.000 max
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full h-3 bg-white/[0.06] border border-white/[0.12] rounded-full overflow-hidden mt-2">
                  <div
                    style={{ width: `${metrics ? metrics.quotaPercentUsed : 0}%` }}
                    className="h-full bg-[#22C55E] transition-all"
                  />
                </div>
                <div className="flex justify-between flex-wrap gap-1 text-[10px] font-mono font-bold text-[#9CA3AF] mt-1">
                  <span>{metrics ? `${metrics.quotaPercentUsed}% utilizado` : '0%'}</span>
                  <span>Total histórico: {metrics ? metrics.tokensTotal.toLocaleString('pt-BR') : '--'}</span>
                </div>
              </div>

              <div className="p-3 bg-white/[0.045] border border-white/[0.1] rounded-xl space-y-2 text-[11px] font-mono">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-[#9CA3AF]">Modelo Ativo:</span>
                  <select
                    aria-label="Modelo de IA no resumo lateral"
                    value={selectedModel}
                    onChange={(e) => handleModelChange(e.target.value)}
                    className="font-bold text-[#F3F4F6] bg-[#1F242C] border border-white/[0.14] rounded-lg px-2 py-1 text-[10px] focus:outline-none cursor-pointer max-w-[170px] truncate"
                  >
                    {models.map((m) => (
                      <option key={m} value={m} className="bg-[#181B20] text-[#F3F4F6]">{m}</option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9CA3AF]">Limite RPM (Req/Min):</span>
                  <span className="font-bold text-[#6EE7B7]">15 RPM</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9CA3AF]">Limite TPM (Tokens/Min):</span>
                  <span className="font-bold text-[#6EE7B7]">1.000.000 TPM</span>
                </div>
              </div>
            </div>

            {/* Contexto do Servidor (Injetado no Prompt) */}
            <div className="p-3.5 sm:p-5 bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl space-y-2.5">
              <div className="flex items-center gap-2 border-b border-white/[0.1] pb-2">
                <Cpu className="w-4 h-4 text-[#7DD3FC]" />
                <h3 className="text-xs font-black font-title uppercase tracking-wider text-white">
                  Contexto Ativo do Host
                </h3>
              </div>
              <ul className="text-xs font-mono space-y-1 text-[#A1A7B3]">
                <li>• Host: <strong className="text-white">samuelserver</strong> (Ubuntu Server)</li>
                <li>• CPU: Intel Core i5-9500T (6 cores)</li>
                <li>• RAM: 19 GB (SSD ~190 GB livre)</li>
                <li>• Tailscale: <strong className="text-[#6EE7B7]">100.97.208.102</strong> (Ativo)</li>
                <li>• Loopback: AdGuard :8081 / n8n :5678</li>
              </ul>
            </div>
          </div>
        </div>
    </div>
  );
};
