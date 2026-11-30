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
    loadData();
    const interval = setInterval(() => {
      if (!document.hidden) {
        loadData();
      }
    }, 8000);

    const handleVisibility = () => {
      if (!document.hidden) {
        loadData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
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
    <div className="space-y-6 font-sans text-[#1A1A2E]">
      {/* Header */}
      <div className="bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] rounded-xl p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#FF5A36]/15 border-2 border-[#1A1A2E] text-[#FF5A36] flex items-center justify-center shrink-0">
            <GitBranch className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-black text-[#1A1A2E] font-title">n8n Workflow Automation</h2>
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#D1FADF] border border-[#12B76A] text-[#12B76A] font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#12B76A]" />
                  Online • Porta 5678
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF0C7] border border-[#F79009] text-[#B54708] font-mono">
                  <span className="w-2 h-2 rounded-full bg-[#F79009]" />
                  Aguardando Conexão (:5678)
                </span>
              )}
            </div>
            <p className="text-xs text-[#4A4A68] mt-0.5 font-mono font-medium break-words">
              Plataforma de orquestração de fluxos, webhooks e automação em <code className="text-[#1A1A2E] font-bold break-all">{n8nUrl}</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowN8nPanel((v) => !v)}
            className={`min-h-[40px] flex items-center gap-1.5 px-3 py-2 border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] rounded-lg text-xs font-mono font-bold transition cursor-pointer active:translate-x-[1px] active:translate-y-[1px] active:shadow-none ${
              showN8nPanel ? 'bg-[#FF5A36] text-white' : 'bg-[#FFF7E8] text-[#1A1A2E] hover:bg-[#FFEECB]'
            }`}
            title="Abrir/fechar painel nativo do n8n integrado"
          >
            <PanelRightOpen className="w-3.5 h-3.5" />
            <span>{showN8nPanel ? 'Fechar Interface' : 'Abrir Interface'}</span>
          </button>

          <button
            onClick={() => setIsConfigModalOpen(true)}
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 bg-[#FFF7E8] hover:bg-[#FFEECB] border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] rounded-lg text-xs font-mono font-bold text-[#1A1A2E] transition cursor-pointer active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            title="Configurar chave da API do n8n"
          >
            <Key className="w-3.5 h-3.5 text-[#FF5A36]" />
            <span>Configurar API Key</span>
          </button>

          <button
            onClick={() => handleN8nContainer(isOnline ? 'stop' : 'start')}
            disabled={containerAction !== null}
            className={`min-h-[40px] flex items-center gap-1.5 px-3 py-2 border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] rounded-lg text-xs font-mono font-bold transition cursor-pointer active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 ${
              isOnline ? 'bg-[#FEF0C7] hover:bg-[#FEE4C7] text-[#B54708]' : 'bg-[#D1FADF] hover:bg-[#bbf7d0] text-[#027A48]'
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
            className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 bg-[#00A6FB] hover:bg-[#0095e0] text-white rounded-lg text-xs font-mono font-bold transition border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
            title="Abrir n8n Web UI em nova aba"
          >
            <span>Abrir n8n (:5678)</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 bg-[#FF5A36] hover:bg-[#e04826] border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] rounded-lg text-xs font-mono font-bold text-white transition cursor-pointer active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50"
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
        <div className="bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#4A4A68] text-xs font-bold uppercase tracking-wider">
            <span>Status do Serviço</span>
            {isOnline ? (
              <CheckCircle2 className="w-4 h-4 text-[#12B76A]" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#F79009]" />
            )}
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-2xl font-black font-title tracking-tight ${isOnline ? 'text-[#12B76A]' : 'text-[#F79009]'}`}>
              {isOnline ? 'Operacional' : 'Offline'}
            </span>
          </div>
          <div className="text-[11px] text-[#717188] mt-1 font-mono truncate font-medium">
            {isOnline ? (
              <span>Health Check: <strong className="text-[#12B76A]">/healthz (200 OK)</strong></span>
            ) : (
              <span className="text-[#F79009]">Porta 5678 fechada ou inativa</span>
            )}
          </div>
        </div>

        {/* Workflows Ativos */}
        <div className="bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#4A4A68] text-xs font-bold uppercase tracking-wider">
            <span>Fluxos Ativos</span>
            <Zap className="w-4 h-4 text-[#FFC857]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-[#1A1A2E]">
              {data?.activeWorkflowsCount ?? 0}
            </span>
            <span className="text-xs text-[#717188] font-mono font-bold">
              / {data?.totalWorkflowsCount ?? 0} total
            </span>
          </div>
          <div className="text-[11px] text-[#717188] mt-1 font-mono font-medium">
            {isOnline ? 'Sincronizados via Public API' : 'Aguardando serviço n8n'}
          </div>
        </div>

        {/* Autenticação API */}
        <div className="bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#4A4A68] text-xs font-bold uppercase tracking-wider">
            <span>Autenticação API</span>
            <Key className={`w-4 h-4 ${isApiConnected ? 'text-[#12B76A]' : 'text-[#FF5A36]'}`} />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className={`text-base font-black font-mono truncate ${isApiConnected ? 'text-[#12B76A]' : 'text-[#F79009]'}`}>
              {isApiConnected ? 'API Conectada' : (data?.hasApiKey ? 'Chave Inválida' : 'Pendente de Chave')}
            </span>
          </div>
          <div className="text-[11px] text-[#717188] mt-1 font-mono truncate font-medium">
            {isApiConnected ? (
              <span className="text-[#1A1A2E] font-bold">Permissão de leitura OK</span>
            ) : (
              <button 
                onClick={() => setIsConfigModalOpen(true)}
                className="text-[#FF5A36] hover:underline font-bold"
              >
                Inserir API Key
              </button>
            )}
          </div>
        </div>

        {/* Porta & Endpoint */}
        <div className="bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] rounded-xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-[#4A4A68] text-xs font-bold uppercase tracking-wider">
            <span>Porta / Protocolo</span>
            <Server className="w-4 h-4 text-[#00A6FB]" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-[#1A1A2E]">
              5678 / HTTP
            </span>
          </div>
          <div className="text-[11px] text-[#717188] mt-1 font-mono font-medium">
            Versão: <strong className="text-[#1A1A2E]">v{data?.version || '1.78.1'}</strong>
          </div>
        </div>
      </div>

      {/* Feedback de controle do container n8n */}
      {containerMsg && (
        <div className={`p-3 rounded-xl text-xs font-mono font-bold flex items-center gap-2 border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] ${
          containerMsg.type === 'success' ? 'bg-[#D1FADF] text-[#027A48]' : 'bg-[#FEE4E2] text-[#B42318]'
        }`}>
          {containerMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span className="flex-1">{containerMsg.text}</span>
          <button onClick={() => setContainerMsg(null)} className="underline shrink-0">Fechar</button>
        </div>
      )}

      {/* Painel nativo do n8n embutido na mesma aba */}
      {showN8nPanel && (
        <div className="bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] rounded-xl overflow-hidden">
          <div className="flex items-center justify-between flex-wrap gap-2 px-3.5 sm:px-4 py-2.5 border-b-2 border-[#1A1A2E] bg-[#FFF7E8]">
            <div className="flex items-center gap-2 min-w-0">
              <GitBranch className="w-4 h-4 text-[#FF5A36] shrink-0" />
              <span className="font-title font-bold text-sm text-[#1A1A2E] truncate">Interface do n8n (porta 5678)</span>
            </div>
            <a href={n8nPanelUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-[11px] font-mono font-bold text-[#FF5A36] hover:underline shrink-0">Abrir em nova aba</a>
          </div>
          <iframe src={n8nPanelUrl} title="n8n" className="w-full bg-white h-[65vh] sm:h-[75vh] min-h-[420px] sm:min-h-[680px] border-0" />
        </div>
      )}

      {/* Alerta de Configuração / Orientação para o Usuário */}
      {(!isOnline || !isApiConnected) && (
        <div className="p-3.5 sm:p-5 rounded-xl bg-[#FEF0C7] border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] text-[#1A1A2E] text-xs space-y-3">
          <div className="flex items-center gap-2.5 text-[#B54708] font-black text-sm font-title">
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>Como finalizar a integração da API do n8n com o Server Panel:</span>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-[#1A1A2E] leading-relaxed font-sans">
            <div className="p-4 rounded-lg bg-white border-2 border-[#1A1A2E] space-y-2 shadow-sm">
              <span className="font-bold text-[#1A1A2E] block">1. n8n desligado (economia de RAM):</span>
              <p className="text-[#4A4A68] text-xs">
                O container n8n está parado para economizar memória. Use o botão <strong>"Ligar n8n"</strong> no topo desta aba para iniciá-lo quando precisar (ou via terminal: <code className="font-mono">docker start n8n</code>). O reinício automático foi desativado.
              </p>
            </div>

            <div className="p-4 rounded-lg bg-white border-2 border-[#1A1A2E] space-y-2 shadow-sm">
              <span className="font-bold text-[#1A1A2E] block">2. Gerar a Chave da API no n8n:</span>
              <p className="text-[#4A4A68] text-xs">
                Abra <code className="text-[#FF5A36] font-mono font-bold break-all">http://192.168.100.23:5678</code>, vá em <strong>Settings &gt; n8n API</strong> e clique em <strong>Create an API Key</strong>.
              </p>
              <button
                onClick={() => setIsConfigModalOpen(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF5A36] text-white font-bold text-xs border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition cursor-pointer"
              >
                <span>Colar Chave da API</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workflows List */}
      <div className="bg-white border-2 border-[#1A1A2E] shadow-[4px_4px_0px_#1A1A2E] rounded-xl p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-[#1A1A2E]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded bg-[#FF5A36]/15 border border-[#FF5A36] flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5 text-[#FF5A36]" />
            </div>
            <h3 className="text-sm font-black text-[#1A1A2E] font-title truncate">Workflows de Automação do Servidor</h3>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#717188] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar workflows..."
              className="w-full min-h-[42px] sm:min-h-0 pl-8 pr-3 py-2 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] text-sm sm:text-xs text-[#1A1A2E] font-bold placeholder-[#717188] focus:outline-none focus:ring-2 focus:ring-[#FF5A36] font-mono shadow-[2px_2px_0px_#1A1A2E]"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filteredWorkflows.map((wf) => (
            <div 
              key={wf.id}
              className="p-4 rounded-xl bg-[#FFF7E8] border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] flex flex-col md:flex-row md:items-center justify-between gap-3"
            >
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h4 className="text-xs font-black text-[#1A1A2E] truncate font-title">{wf.name}</h4>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                    wf.active 
                      ? 'bg-[#D1FADF] border-[#12B76A] text-[#12B76A]' 
                      : 'bg-white border-[#1A1A2E] text-[#4A4A68]'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${wf.active ? 'bg-[#12B76A]' : 'bg-[#717188]'}`} />
                    {wf.active ? 'Ativo' : 'Pausado'}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs text-[#4A4A68] font-mono flex-wrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#717188]" />
                    Gatilho: <strong className="text-[#1A1A2E]">{wf.triggers?.[0] || 'Schedule'}</strong>
                  </span>
                  <span>•</span>
                  <span>{wf.nodesCount || 0} nós</span>
                  <span>•</span>
                  <span>{wf.executionsCount || 0} execuções</span>
                </div>

                {wf.tags && wf.tags.length > 0 && (
                  <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                    {wf.tags.map((tag, tIdx) => (
                      <span key={tIdx} className="px-2 py-0.5 rounded bg-white border border-[#1A1A2E] text-[10px] text-[#1A1A2E] font-bold font-mono">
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
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white hover:bg-[#FFEECB] border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] text-xs font-mono font-bold text-[#1A1A2E] transition flex items-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                >
                  <span>Abrir Fluxo</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#FF5A36]" />
                </a>
              </div>
            </div>
          ))}

          {filteredWorkflows.length === 0 && (
            <div className="py-12 text-center text-xs text-[#717188] font-mono space-y-2">
              <div className="w-10 h-10 rounded-full bg-[#FFF7E8] border-2 border-[#1A1A2E] text-[#1A1A2E] flex items-center justify-center mx-auto mb-2">
                <GitBranch className="w-5 h-5" />
              </div>
              <p className="font-black text-[#1A1A2E] text-sm font-title">
                {!isOnline 
                  ? 'Aguardando inicialização do n8n na porta 5678' 
                  : (!isApiConnected ? 'Chave de API necessária para listar workflows' : 'Nenhum workflow encontrado')}
              </p>
              <p className="text-xs text-[#4A4A68] max-w-md mx-auto font-medium">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#1A1A2E]/70 select-none">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl bg-white border-2 border-[#1A1A2E] shadow-[8px_8px_0px_#1A1A2E] p-4 sm:p-6 text-[#1A1A2E] space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-[#1A1A2E]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#FF5A36]/15 border-2 border-[#1A1A2E] flex items-center justify-center text-[#FF5A36] shrink-0">
                  <Key className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-[#1A1A2E] font-title truncate">Configurar Integração n8n</h3>
                  <p className="text-xs text-[#4A4A68] font-mono font-medium">Chave da Public API e URL</p>
                </div>
              </div>
              <button
                onClick={() => setIsConfigModalOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0 p-1 rounded-lg text-[#4A4A68] hover:text-[#1A1A2E] hover:bg-[#FFF7E8] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {configMessage && (
              <div className={`p-3 rounded-lg text-xs font-mono font-bold flex items-start gap-2 border-2 border-[#1A1A2E] ${
                configMessage.type === 'success' 
                  ? 'bg-[#D1FADF] text-[#12B76A]' 
                  : 'bg-[#FEE4E2] text-[#F04438]'
              }`}>
                {configMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#12B76A] shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-[#F04438] shrink-0 mt-0.5" />
                )}
                <span>{configMessage.text}</span>
              </div>
            )}

            <form onSubmit={handleSaveConfig} className="space-y-4 text-xs font-sans">
              <div className="space-y-1.5">
                <label className="block font-bold text-[#1A1A2E]">
                  URL do n8n
                </label>
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="http://192.168.100.23:5678 ou http://127.0.0.1:5678"
                  required
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] text-[#1A1A2E] font-mono font-bold text-sm sm:text-xs focus:outline-none focus:ring-2 focus:ring-[#FF5A36] shadow-[2px_2px_0px_#1A1A2E]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block font-bold text-[#1A1A2E]">
                  Chave da API do n8n (X-N8N-API-KEY / Bearer)
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Cole aqui a chave gerada no n8n (ex: n8n_api_...)"
                  className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 rounded-lg bg-[#FFF7E8] border-2 border-[#1A1A2E] text-[#1A1A2E] font-mono font-bold text-sm sm:text-xs focus:outline-none focus:ring-2 focus:ring-[#FF5A36] shadow-[2px_2px_0px_#1A1A2E]"
                />
                <p className="text-xs text-[#717188] font-medium">
                  Gere em: <strong>n8n &gt; Settings ⚙️ &gt; n8n API &gt; Create an API Key</strong>
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsConfigModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-white border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] text-[#1A1A2E] text-xs font-bold transition hover:bg-[#FFF7E8] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#FF5A36] hover:bg-[#e04826] border-2 border-[#1A1A2E] shadow-[2px_2px_0px_#1A1A2E] text-white text-xs font-bold transition flex items-center gap-1.5 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none disabled:opacity-50 cursor-pointer"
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
