import React, { useState, useEffect, useRef } from 'react';
import { 
  GitBranch, 
  ExternalLink, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Play, 
  Clock, 
  Zap, 
  Tag, 
  Search, 
  Key, 
  Server,
  Layers,
  HelpCircle,
  X,
  ShieldCheck,
  Terminal,
  ArrowRight,
  PanelRightOpen
} from 'lucide-react';
import { N8nStatusResponse, N8nWorkflow } from '../../types';
import { apiFetch } from '../../services/api';
import { getAuthHeaders } from '../../services/authService';

export const N8nTab: React.FC = () => {
  const [data, setData] = useState<N8nStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Modal de Configuração da API do n8n
  const [isConfigModalOpen, setIsConfigModalOpen] = useState<boolean>(false);
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [urlInput, setUrlInput] = useState<string>('http://192.168.100.23:5678');
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [configMessage, setConfigMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [containerAction, setContainerAction] = useState<'starting' | 'stopping' | null>(null);
  const [containerMsg, setContainerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const isFetchingRef = useRef<boolean>(false);

  const [showN8nPanel, setShowN8nPanel] = useState<boolean>(false);
  const n8nPanelUrl = '/n8n/'; // mesmo host via proxy Nginx (evita X-Frame-Options/mixed-origin)

  const loadData = async (manual = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (manual) setRefreshing(true);
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    try {
      const res = await apiFetch<N8nStatusResponse>('/api/n8n/status', abortControllerRef.current.signal);
      setData(res);
      setErrorMessage(null);
      if (res?.url) setUrlInput(res.url);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setErrorMessage(err.message || 'Falha ao contatar a API do n8n na porta 5678.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      isFetchingRef.current = false;
    }
  };

  useEffect(() => {
    let interval: any = null;
    const start = () => { if (!interval) interval = setInterval(() => { if (!document.hidden) loadData(); }, 8000); };
    const stop = () => { if (interval) { clearInterval(interval); interval = null; } };
    const handleVisibility = () => {
      if (!document.hidden) { loadData(); start(); }
      else { stop(); }
    };
    loadData();
    start();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setConfigMessage(null);

    try {
      const authHeaders = getAuthHeaders();
      const res = await fetch('/api/n8n/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          url: urlInput.trim(),
          apiKey: apiKeyInput.trim()
        })
      });

      const json = await res.json();
      if (res.ok && json.success) {
        setConfigMessage({
          type: 'success',
          text: json.status?.apiConnected 
            ? 'API Conectada com sucesso! Workflows sincronizados.' 
            : 'Configuração salva. Verifique se o n8n está rodando e a chave está correta.'
        });
        if (json.status) {
          setData(json.status);
        } else {
          await loadData();
        }
        setTimeout(() => {
          setIsConfigModalOpen(false);
          setConfigMessage(null);
        }, 1500);
      } else {
        setConfigMessage({
          type: 'error',
          text: json.error || json.detail || 'Falha ao validar chave de API com o n8n.'
        });
      }
    } catch (err: any) {
      setConfigMessage({
        type: 'error',
        text: err.message || 'Erro de comunicação ao salvar chave do n8n.'
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleN8nContainer = async (action: 'start' | 'stop') => {
    setContainerAction(action === 'start' ? 'starting' : 'stopping');
    setContainerMsg(null);
    try {
      const res = await fetch(`/api/n8n/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', ...getAuthHeaders() },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(json.error || json.message || `Falha ao ${action === 'start' ? 'iniciar' : 'parar'} n8n`);
      }
      setContainerMsg({ type: 'success', text: json.message || (action === 'start' ? 'n8n iniciado.' : 'n8n parado para economizar RAM.') });
      if (json.status) setData(json.status);
      // aguarda subir/subir healthz antes de recarregar
      setTimeout(() => loadData(), action === 'start' ? 2500 : 800);
    } catch (err: any) {
      setContainerMsg({ type: 'error', text: err.message || 'Erro ao controlar container n8n.' });
    } finally {
      setContainerAction(null);
    }
  };

  const isOnline = Boolean(data?.online || data?.status === 'ok');
  const isApiConnected = Boolean(data?.apiConnected);
  const n8nUrl = data?.url || 'http://192.168.100.23:5678';

  const filteredWorkflows = (data?.workflows || []).filter(w => 
    w.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (w.tags && w.tags.some(t => t.toLowerCase().includes(searchTerm.toLowerCase())))
  );

  return (
    <div className="space-y-6 font-sans text-[#F3F4F6]">
      {/* Header */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/[0.1] border border-white/[0.18] text-[#E5E7EB] flex items-center justify-center shrink-0">
            <GitBranch className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-black text-white font-title">n8n Workflow Automation</h2>
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7] font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                  Online • Porta 5678
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FDE68A] font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                  Aguardando Conexão (:5678)
                </span>
              )}
            </div>
            <p className="text-xs text-[#A1A7B3] mt-0.5 font-mono font-medium break-words">
              Plataforma de orquestração de fluxos, webhooks e automação em <code className="text-white font-bold break-all">{n8nUrl}</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowN8nPanel((v) => !v)}
            className={`min-h-[40px] flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer ${
              showN8nPanel ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.08] text-[#F3F4F6] hover:bg-white/[0.14] border-white/[0.14]'
            }`}
            title="Abrir/fechar painel nativo do n8n integrado"
          >
            <PanelRightOpen className="w-3.5 h-3.5" />
            <span>{showN8nPanel ? 'Fechar Interface' : 'Abrir Interface'}</span>
          </button>

          <button
            onClick={() => setIsConfigModalOpen(true)}
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer"
            title="Configurar chave da API do n8n"
          >
            <Key className="w-3.5 h-3.5 text-[#E5E7EB]" />
            <span>Configurar API Key</span>
          </button>

          <button
            onClick={() => handleN8nContainer(isOnline ? 'stop' : 'start')}
            disabled={containerAction !== null}
            className={`min-h-[40px] flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              isOnline ? 'bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#FDE68A] border-[#F59E0B]/35' : 'bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#6EE7B7] border-[#22C55E]/35'
            }`}
            title={isOnline ? 'Parar n8n para economizar RAM' : 'Iniciar container n8n'}
          >
            {containerAction ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            <span>{containerAction === 'starting' ? 'Iniciando...' : containerAction === 'stopping' ? 'Parando...' : (isOnline ? 'Parar n8n (RAM)' : 'Ligar n8n')}</span>
          </button>

          <a
            href={n8nPanelUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 bg-[#38BDF8]/20 hover:bg-[#38BDF8]/30 text-[#7DD3FC] rounded-xl text-xs font-mono font-bold transition-colors border border-[#38BDF8]/35"
            title="Abrir n8n Web UI em nova aba"
          >
            <span>Abrir n8n (:5678)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.24] rounded-xl text-xs font-mono font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
            title="Atualizar status"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* KPI Grid com Valores Reais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Status */}
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Status do Serviço</span>
            {isOnline ? (
              <CheckCircle2 className="w-4 h-4 text-[#6EE7B7]" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#FDE68A]" />
            )}
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-2xl font-black font-title tracking-tight ${isOnline ? 'text-[#6EE7B7]' : 'text-[#FDE68A]'}`}>
              {isOnline ? 'Operacional' : 'Offline'}
            </span>
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono truncate font-medium">
            {isOnline ? (
              <span>Health Check: <strong className="text-[#6EE7B7]">/healthz (200 OK)</strong></span>
            ) : (
              <span className="text-[#FDE68A]">Porta 5678 fechada ou inativa</span>
            )}
          </div>
        </div>

        {/* Workflows Ativos */}
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Fluxos Ativos</span>
            <Zap className="w-4 h-4 text-[#FDE68A]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-white">
              {data?.activeWorkflowsCount ?? 0}
            </span>
            <span className="text-xs text-[#9CA3AF] font-mono font-bold">
              / {data?.totalWorkflowsCount ?? 0} total
            </span>
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono font-medium">
            {isOnline ? 'Sincronizados via Public API' : 'Aguardando serviço n8n'}
          </div>
        </div>

        {/* Autenticação API */}
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Autenticação API</span>
            <Key className={`w-4 h-4 ${isApiConnected ? 'text-[#6EE7B7]' : 'text-[#FDE68A]'}`} />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-base font-black font-mono truncate ${isApiConnected ? 'text-[#6EE7B7]' : 'text-[#FDE68A]'}`}>
              {isApiConnected ? 'API Conectada' : (data?.hasApiKey ? 'Chave Inválida' : 'Pendente de Chave')}
            </span>
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono truncate font-medium">
            {isApiConnected ? (
              <span className="text-white font-bold">Permissão de leitura OK</span>
            ) : (
              <button 
                onClick={() => setIsConfigModalOpen(true)}
                className="text-[#7DD3FC] hover:underline font-bold cursor-pointer"
              >
                Inserir API Key
              </button>
            )}
          </div>
        </div>

        {/* Porta & Endpoint */}
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-bold uppercase tracking-wider">
            <span>Porta / Protocolo</span>
            <Server className="w-4 h-4 text-[#7DD3FC]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-white">
              5678 / HTTP
            </span>
          </div>
          <div className="text-[11px] text-[#9CA3AF] mt-1 font-mono font-medium">
            Versão: <strong className="text-white">v{data?.version || '1.78.1'}</strong>
          </div>
        </div>
      </div>

      {/* Feedback de controle do container n8n */}
      {containerMsg && (
        <div className={`p-3 rounded-xl text-xs font-mono font-bold flex items-center gap-2 border ${
          containerMsg.type === 'success' ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
        }`}>
          {containerMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span className="flex-1">{containerMsg.text}</span>
          <button onClick={() => setContainerMsg(null)} className="underline shrink-0 cursor-pointer">Fechar</button>
        </div>
      )}

      {/* Painel nativo do n8n embutido na mesma aba */}
      {showN8nPanel && (
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between flex-wrap gap-2 px-3.5 sm:px-4 py-2.5 border-b border-white/[0.1] bg-white/[0.04]">
            <div className="flex items-center gap-2 min-w-0">
              <GitBranch className="w-4 h-4 text-[#E5E7EB] shrink-0" />
              <span className="font-title font-bold text-sm text-white truncate">Interface do n8n (porta 5678)</span>
            </div>
            <a href={n8nPanelUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-[11px] font-mono font-bold text-[#7DD3FC] hover:underline shrink-0">Abrir em nova aba</a>
          </div>
          <iframe src={n8nPanelUrl} title="n8n" className="w-full bg-white h-[65vh] sm:h-[75vh] min-h-[420px] sm:min-h-[680px] border-0" />
        </div>
      )}

      {/* Alerta de Configuração / Orientação para o Usuário */}
      {(!isOnline || !isApiConnected) && (
        <div className="p-3.5 sm:p-5 rounded-2xl bg-[#F59E0B]/10 backdrop-blur-md border border-[#F59E0B]/30 text-[#F3F4F6] text-xs space-y-3">
          <div className="flex items-center gap-2.5 text-[#FDE68A] font-black text-sm font-title">
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>Como finalizar a integração da API do n8n com o Server Panel:</span>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#F3F4F6] leading-relaxed font-sans">
            <div className="p-4 rounded-xl bg-[#181B20]/75 border border-white/[0.12] space-y-2">
              <span className="font-bold text-white block">1. n8n desligado (economia de RAM):</span>
              <p className="text-[#A1A7B3] text-xs">
                O container n8n está parado para economizar memória. Use o botão <strong>"Ligar n8n"</strong> no topo desta aba para iniciá-lo quando precisar (ou via terminal: <code className="font-mono text-white">docker start n8n</code>). O reinício automático foi desativado.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#181B20]/75 border border-white/[0.12] space-y-2">
              <span className="font-bold text-white block">2. Gerar a Chave da API no n8n:</span>
              <p className="text-[#A1A7B3] text-xs">
                Abra <code className="text-[#7DD3FC] font-mono font-bold break-all">http://192.168.100.23:5678</code>, vá em <strong>Settings &gt; n8n API</strong> e clique em <strong>Create an API Key</strong>.
              </p>
              <button
                onClick={() => setIsConfigModalOpen(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white font-bold text-xs border border-white/[0.24] transition-colors cursor-pointer"
              >
                <span>Colar Chave da API</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workflows List */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.1]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-white/[0.1] border border-white/[0.18] flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5 text-[#E5E7EB]" />
            </div>
            <h3 className="text-sm font-black text-white font-title truncate">Workflows de Automação do Servidor</h3>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar workflows..."
              className="w-full min-h-[42px] sm:min-h-0 pl-8 pr-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm sm:text-xs text-[#F3F4F6] font-bold placeholder-[#9CA3AF]/70 focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filteredWorkflows.map((wf) => (
            <div 
              key={wf.id}
              className="p-4 rounded-xl bg-white/[0.045] border border-white/[0.1] flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h4 className="text-xs font-black text-white truncate font-title">{wf.name}</h4>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                    wf.active 
                      ? 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#6EE7B7]' 
                      : 'bg-white/[0.06] border-white/[0.14] text-[#A1A7B3]'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${wf.active ? 'bg-[#22C55E]' : 'bg-[#9CA3AF]'}`} />
                    {wf.active ? 'Ativo' : 'Pausado'}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs text-[#A1A7B3] font-mono flex-wrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#9CA3AF]" />
                    Gatilho: <strong className="text-white">{wf.triggers?.[0] || 'Schedule'}</strong>
                  </span>
                  <span>•</span>
                  <span>{wf.nodesCount || 0} nós</span>
                  <span>•</span>
                  <span>{wf.executionsCount || 0} execuções</span>
                </div>

                {wf.tags && wf.tags.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                    {wf.tags.map((tag, tIdx) => (
                      <span key={tIdx} className="px-2 py-0.5 rounded-md bg-white/[0.08] border border-white/[0.12] text-[10px] text-[#E5E7EB] font-bold font-mono">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${n8nUrl}/workflow/${wf.id}`}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.14] text-xs font-mono font-bold text-white transition-colors flex items-center gap-1.5"
                >
                  <span>Abrir Fluxo</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#7DD3FC]" />
                </a>
              </div>
            </div>
          ))}

          {filteredWorkflows.length === 0 && (
            <div className="py-12 text-center text-xs text-[#9CA3AF] font-mono space-y-2">
              <div className="w-10 h-10 rounded-full bg-white/[0.08] border border-white/[0.14] text-white flex items-center justify-center mx-auto mb-2">
                <GitBranch className="w-5 h-5" />
              </div>
              <p className="font-black text-white text-sm font-title">
                {!isOnline 
                  ? 'Aguardando inicialização do n8n na porta 5678' 
                  : (!isApiConnected ? 'Chave de API necessária para listar workflows' : 'Nenhum workflow encontrado')}
              </p>
              <p className="text-xs text-[#A1A7B3] max-w-md mx-auto font-medium">
                {!isApiConnected 
                  ? 'Gere uma chave de API no n8n para sincronizar a lista de automações aqui.' 
                  : 'Crie seu primeiro fluxo de automação dentro do n8n para vê-lo monitorado em tempo real.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Modal de Configuração da API do n8n */}
      {isConfigModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-sm select-none">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[#191C22]/94 backdrop-blur-md border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] p-4 sm:p-6 text-[#F3F4F6] space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/[0.1] border border-white/[0.18] flex items-center justify-center text-[#E5E7EB] shrink-0">
                  <Key className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-white font-title truncate">Configurar Integração n8n</h3>
                  <p className="text-xs text-[#A1A7B3] font-mono font-medium">Chave da Public API e URL</p>
                </div>
              </div>
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 p-1 rounded-xl text-[#A1A7B3] hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {configMessage && (
              <div className={`p-3 rounded-xl text-xs font-mono font-bold flex items-start gap-2 border ${
                configMessage.type === 'success' 
                  ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' 
                  : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
              }`}>
                {configMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-[#FCA5A5] shrink-0 mt-0.5" />
                )}
                <span>{configMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveConfig} className="space-y-4 text-xs font-sans">
              <div className="space-y-1.5">
                <label className="block font-bold text-[#D1D5DB]">
                  URL do n8n
                </label>
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="http://192.168.100.23:5678 ou http://127.0.0.1:5678"
                  required
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.14] text-white font-mono font-bold text-sm sm:text-xs placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-[#D1D5DB]">
                  Chave da API do n8n (X-N8N-API-KEY / Bearer)
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Cole aqui a chave gerada no n8n (ex: n8n_api_...)"
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.14] text-white font-mono font-bold text-sm sm:text-xs placeholder-[#9CA3AF]/60 focus:outline-none focus:ring-2 focus:ring-white/25"
                />
                <p className="text-xs text-[#9CA3AF] font-medium">
                  Gere em: <strong>n8n &gt; Settings ⚙️ &gt; n8n API &gt; Create an API Key</strong>
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsConfigModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.08] border border-white/[0.14] text-[#F3F4F6] text-xs font-bold transition-colors hover:bg-white/[0.14] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-white/[0.18] hover:bg-white/[0.26] border border-white/[0.26] text-white text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {savingConfig ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Testando Conexão...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Salvar &amp; Conectar</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
