import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  ScrollText, 
  RefreshCw, 
  Play, 
  Pause, 
  Search, 
  Download, 
  Copy, 
  Check, 
  Trash2, 
  AlertTriangle, 
  AlertCircle, 
  Info, 
  Terminal, 
  Server, 
  Shield, 
  Cpu, 
  FileText, 
  Radio, 
  Globe,
  ArrowDownCircle, 
  SlidersHorizontal 
} from 'lucide-react';
import { fetchSystemLogs, LogSource } from '../../services/logsService';
import { SystemLogsResponse, SystemLogEntry } from '../../types';

interface SourceOption {
  id: LogSource;
  label: string;
  sublabel: string;
  icon: React.ElementType;
  color: string;
}

const SOURCES: SourceOption[] = [
  {
    id: 'syslog',
    label: '/var/log/syslog',
    sublabel: 'Syslog Geral do Ubuntu',
    icon: FileText,
    color: 'emerald'
  },
  {
    id: 'agent',
    label: 'server-monitor',
    sublabel: 'Agente Python :8000',
    icon: Cpu,
    color: 'blue'
  },
  {
    id: 'panel',
    label: 'adguard-ai',
    sublabel: 'Painel Node.js :3000',
    icon: Terminal,
    color: 'violet'
  },
  {
    id: 'adguard',
    label: 'AdGuardHome',
    sublabel: 'DNS & Bloqueios :8081',
    icon: Shield,
    color: 'cyan'
  },
  {
    id: 'auth',
    label: '/var/log/auth.log',
    sublabel: 'Sudo, SSH & Sessões',
    icon: Server,
    color: 'amber'
  },
  {
    id: 'dmesg',
    label: 'dmesg',
    sublabel: 'Kernel & Hardware',
    icon: Radio,
    color: 'rose'
  },
  {
    id: 'mikrotik',
    label: 'MikroTik RouterOS',
    sublabel: 'Logs do roteador via API 8728',
    icon: Globe,
    color: 'sky'
  }
];

export const LogsTab: React.FC = () => {
  const [selectedSource, setSelectedSource] = useState<LogSource>('syslog');
  const [lineCount, setLineCount] = useState<number>(50);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [levelFilter, setLevelFilter] = useState<'all' | 'error' | 'warn' | 'info'>('all');
  
  // Streaming em tempo real
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [streamInterval, setStreamInterval] = useState<number>(2000); // 2 segundos padrão
  
  const [logsData, setLogsData] = useState<SystemLogsResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoScroll, setAutoScroll] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const terminalContainerRef = useRef<HTMLDivElement | null>(null);
  const terminalEndRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isFetchingRef = useRef<boolean>(false);

  // Carrega os logs
  const loadLogs = useCallback(async (isManual = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;

    if (isManual) {
      setIsRefreshing(true);
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      const data = await fetchSystemLogs(
        selectedSource,
        lineCount,
        '',
        abortControllerRef.current.signal
      );
      setLogsData(data);
      setErrorMessage(null);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setErrorMessage(err.message || 'Erro ao obter logs');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      isFetchingRef.current = false;
    }
  }, [selectedSource, lineCount]);

  const [secondsAgo, setSecondsAgo] = useState<number>(0);

  useEffect(() => {
    setSecondsAgo(0);
    const interval = setInterval(() => {
      setSecondsAgo(s => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [logsData]);

  // Carrega ao mudar fonte ou quantidade de linhas
  useEffect(() => {
    setIsLoading(true);
    loadLogs();
  }, [loadLogs]);

  // Timer para streaming em tempo real com pausa em document.hidden e retomada imediata
  useEffect(() => {
    if (!isStreaming) return;

    let timer: any = null;
    const start = () => { if (!timer) timer = setInterval(() => { if (!document.hidden) loadLogs(); }, streamInterval); };
    const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
    const handleVisibility = () => {
      if (!document.hidden) { loadLogs(); start(); }
      else { stop(); if (abortControllerRef.current) abortControllerRef.current.abort(); }
    };

    start();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isStreaming, streamInterval, loadLogs]);

  // Auto-scroll contido exclusivamente dentro do container do terminal (sem rolar a página inteira)
  useEffect(() => {
    if (autoScroll && terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop = terminalContainerRef.current.scrollHeight;
    }
  }, [logsData, autoScroll]);

  // Filtra logs localmente para máxima responsividade
  const filteredLogs = useMemo(() => {
    if (!logsData || !logsData.logs) return [];

    return logsData.logs.filter(entry => {
      // Filtro de nível
      if (levelFilter !== 'all' && entry.level !== levelFilter) {
        return false;
      }

      // Filtro de texto de busca
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const raw = entry.raw.toLowerCase();
        const msg = entry.message.toLowerCase();
        const proc = (entry.process || '').toLowerCase();
        return raw.includes(query) || msg.includes(query) || proc.includes(query);
      }

      return true;
    });
  }, [logsData, levelFilter, searchTerm]);

  // Contadores de estatísticas rápidas
  const stats = useMemo(() => {
    if (!logsData || !logsData.logs) return { total: 0, errors: 0, warns: 0, infos: 0 };
    let errors = 0;
    let warns = 0;
    let infos = 0;
    for (const log of logsData.logs) {
      if (log.level === 'error') errors++;
      else if (log.level === 'warn') warns++;
      else infos++;
    }
    return {
      total: logsData.logs.length,
      errors,
      warns,
      infos
    };
  }, [logsData]);

  // Copia logs para área de transferência
  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
      document.body.appendChild(ta); ta.focus(); ta.select(); const ok = document.execCommand('copy'); document.body.removeChild(ta); return ok;
    } catch { return false; }
  };

  const handleCopyLogs = () => {
    if (!filteredLogs.length) return;
    const text = filteredLogs.map(l => l.raw).join('\n');
    void copyTextSafe(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Faz download do arquivo de log formatado
  const handleDownloadLog = () => {
    if (!filteredLogs.length) return;
    const text = filteredLogs.map(l => l.raw).join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedSource}-${new Date().toISOString().slice(0, 10)}.log`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Limpa a tela localmente
  const handleClearView = () => {
    if (logsData) {
      setLogsData({
        ...logsData,
        logs: [],
        raw_lines: []
      });
    }
  };

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Top Banner & Header */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-3.5 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/[0.1] border border-white/[0.18] flex items-center justify-center text-[#E5E7EB] shrink-0">
            <ScrollText className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-black text-white font-title">Logs de Sistema em Tempo Real</h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7]">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                Root / Administrador
              </span>
            </div>
            <p className="text-xs text-[#A1A7B3] font-medium mt-1">
              Visualização contínua das últimas {lineCount} linhas de <code className="text-white bg-white/[0.08] px-1.5 py-0.5 rounded border border-white/[0.14] font-mono font-bold">/var/log/syslog</code>, daemons do Ubuntu e serviços systemd.
            </p>
          </div>
        </div>

        {/* Live Controls */}
        <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto justify-between sm:justify-end">
          <div className="flex items-center gap-2 flex-wrap">
            {Boolean(errorMessage) && (
              <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                Dado em cache / desatualizado
              </span>
            )}
            <span className="text-[#D1D5DB] font-bold font-mono text-[11px] bg-white/[0.06] px-2.5 py-1 rounded-lg border border-white/[0.12]" aria-live="polite">
              Atualizado há {secondsAgo}s
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Streaming Toggle */}
            <button
              onClick={() => setIsStreaming(!isStreaming)}
              className={`flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl text-xs font-mono font-bold transition-colors border cursor-pointer ${
                isStreaming
                  ? 'bg-[#22C55E]/20 text-[#6EE7B7] border-[#22C55E]/35'
                  : 'bg-white/[0.06] text-[#A1A7B3] hover:text-white border-white/[0.12]'
              }`}
              title={isStreaming ? 'Pausar streaming ao vivo' : 'Iniciar streaming ao vivo'}
            >
              {isStreaming ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Streaming Ativo ({streamInterval / 1000}s)</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-white" />
                  <span>Streaming Pausado</span>
                </>
              )}
            </button>

            {/* Refresh manual */}
            <button
              onClick={() => loadLogs(true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.24] rounded-xl text-xs font-mono font-bold text-white transition-colors disabled:opacity-50 cursor-pointer"
              title="Atualizar logs agora"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Sources Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {SOURCES.map((src) => {
          const Icon = src.icon;
          const isSelected = selectedSource === src.id;

          return (
            <button
              key={src.id}
              onClick={() => setSelectedSource(src.id)}
              className={`p-3.5 rounded-2xl border text-left transition-colors flex flex-col justify-between cursor-pointer ${
                isSelected
                  ? 'bg-white/[0.16] text-white border-white/[0.28] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                  : 'bg-[#181B20]/72 hover:bg-white/[0.08] text-[#D1D5DB] border-white/[0.12]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <Icon className={`w-4 h-4 ${isSelected ? 'text-white' : 'text-[#9CA3AF]'}`} />
                {isSelected && (
                  <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                )}
              </div>
              <div>
                <div className={`text-xs font-black font-mono truncate ${isSelected ? 'text-white' : 'text-[#F3F4F6]'}`}>
                  {src.label}
                </div>
                <div className={`text-[10px] mt-0.5 truncate font-medium ${isSelected ? 'text-[#E5E7EB]' : 'text-[#9CA3AF]'}`}>
                  {src.sublabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Stats and Filter Bar */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-3.5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 text-xs">
        {/* Search Input */}
        <div className="relative flex-1 max-w-none md:max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Pesquisar mensagens, processos, PIDs, erros..."
            className="w-full pl-9 pr-8 py-2 min-h-[44px] sm:min-h-[38px] bg-white/[0.06] border border-white/[0.14] rounded-xl text-[#F3F4F6] placeholder-[#9CA3AF]/70 text-base sm:text-xs font-bold focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-white text-sm font-bold px-1.5 py-1 cursor-pointer"
            >
              ×
            </button>
          )}
        </div>

        {/* Level Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setLevelFilter('all')}
            className={`px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl text-xs font-mono font-bold transition-colors border cursor-pointer ${
              levelFilter === 'all'
                ? 'bg-white/[0.18] text-white border-white/[0.28]'
                : 'bg-white/[0.06] text-[#A1A7B3] hover:text-white border-white/[0.12]'
            }`}
          >
            Todos ({stats.total})
          </button>
          <button
            onClick={() => setLevelFilter('error')}
            className={`px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl text-xs font-mono font-bold flex items-center gap-1 transition-colors border cursor-pointer ${
              levelFilter === 'error'
                ? 'bg-[#EF4444]/85 text-white border-[#EF4444]'
                : 'bg-[#EF4444]/15 text-[#FCA5A5] hover:bg-[#EF4444]/25 border-[#EF4444]/35'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Erros ({stats.errors})</span>
          </button>
          <button
            onClick={() => setLevelFilter('warn')}
            className={`px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl text-xs font-mono font-bold flex items-center gap-1 transition-colors border cursor-pointer ${
              levelFilter === 'warn'
                ? 'bg-[#F59E0B]/85 text-white border-[#F59E0B]'
                : 'bg-[#F59E0B]/15 text-[#FDE68A] hover:bg-[#F59E0B]/25 border-[#F59E0B]/35'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Avisos ({stats.warns})</span>
          </button>
          <button
            onClick={() => setLevelFilter('info')}
            className={`px-3 py-1.5 min-h-[36px] shrink-0 whitespace-nowrap rounded-xl text-xs font-mono font-bold flex items-center gap-1 transition-colors border cursor-pointer ${
              levelFilter === 'info'
                ? 'bg-[#38BDF8]/80 text-white border-[#38BDF8]'
                : 'bg-[#38BDF8]/15 text-[#7DD3FC] hover:bg-[#38BDF8]/25 border-[#38BDF8]/35'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Info ({stats.infos})</span>
          </button>
        </div>

        {/* Line Count Selector & Speed Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-white/[0.045] border border-white/[0.12] rounded-xl px-2 py-1">
            <span className="text-[11px] text-[#9CA3AF] font-bold font-sans">Linhas:</span>
            {[50, 100, 200].map((num) => (
              <button
                key={num}
                onClick={() => setLineCount(num)}
                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors min-h-[30px] cursor-pointer ${
                  lineCount === num
                    ? 'bg-white/[0.18] text-white'
                    : 'text-[#A1A7B3] hover:text-white'
                }`}
              >
                {num}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-white/[0.045] border border-white/[0.12] rounded-xl px-2 py-1">
            <span className="text-[11px] text-[#9CA3AF] font-bold font-sans">Taxa:</span>
            {[1000, 2000, 5000].map((ms) => (
              <button
                key={ms}
                onClick={() => {
                  setStreamInterval(ms);
                  setIsStreaming(true);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold transition-colors min-h-[30px] cursor-pointer ${
                  streamInterval === ms && isStreaming
                    ? 'bg-[#38BDF8]/25 text-[#7DD3FC] border border-[#38BDF8]/35'
                    : 'text-[#A1A7B3] hover:text-white'
                }`}
              >
                {ms / 1000}s
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Terminal Console View */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl overflow-hidden shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
        {/* Terminal Header */}
        <div className="bg-white/[0.04] border-b border-white/[0.1] px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="w-3 h-3 rounded-full bg-[#EF4444]/85" />
              <div className="w-3 h-3 rounded-full bg-[#F59E0B]/85" />
              <div className="w-3 h-3 rounded-full bg-[#22C55E]/85" />
            </div>
            <span className="text-white/20 text-xs ml-1 sm:ml-2 font-bold hidden sm:inline">|</span>
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-white min-w-0">
              <Terminal className="w-3.5 h-3.5 text-[#E5E7EB] shrink-0" />
              <span className="truncate">{logsData?.source_path || selectedSource}</span>
              {logsData?.file_exists && (
                <span className="text-[10px] text-[#6EE7B7] bg-[#22C55E]/15 px-2 py-0.5 rounded-full border border-[#22C55E]/35 shrink-0">
                  arquivo nativo
                </span>
              )}
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Auto-scroll toggle */}
            <button
              onClick={() => setAutoScroll(!autoScroll)}
              className={`flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-xl text-[11px] font-mono font-bold transition-colors border cursor-pointer ${
                autoScroll
                  ? 'bg-[#38BDF8]/25 text-[#7DD3FC] border-[#38BDF8]/40'
                  : 'bg-white/[0.06] text-[#A1A7B3] hover:text-white border-white/[0.12]'
              }`}
              title="Rolar automaticamente para novas linhas"
            >
              <ArrowDownCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Auto-scroll</span>
            </button>

            {/* Copy button */}
            <button
              onClick={handleCopyLogs}
              className="flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-[11px] font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer"
              title="Copiar logs exibidos"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span className="text-[#6EE7B7]">Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#E5E7EB]" />
                  <span className="hidden sm:inline">Copiar</span>
                </>
              )}
            </button>

            {/* Download button */}
            <button
              onClick={handleDownloadLog}
              className="flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-[11px] font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer"
              title="Baixar arquivo de log (.log)"
            >
              <Download className="w-3.5 h-3.5 text-[#E5E7EB]" />
              <span className="hidden sm:inline">Baixar</span>
            </button>

            {/* Clear View button */}
            <button
              onClick={handleClearView}
              className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#FCA5A5] border border-[#EF4444]/35 rounded-xl transition-colors cursor-pointer"
              title="Limpar tela"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="p-3 bg-[#EF4444]/15 border-b border-[#EF4444]/35 text-[#FCA5A5] text-xs flex flex-wrap items-center justify-between gap-2 font-bold">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#FCA5A5] shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => loadLogs(true)}
              className="text-xs text-[#FCA5A5] underline hover:text-white shrink-0 cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {/* Terminal Body */}
        <div ref={terminalContainerRef} className="p-3 sm:p-4 overflow-y-auto overflow-x-auto max-h-[60vh] sm:max-h-[560px] min-h-[280px] sm:min-h-[380px] font-mono text-xs leading-relaxed selection:bg-white/25 bg-[#0D0F13]/92 text-[#E5E7EB]">
          {isLoading && !logsData ? (
            <div className="flex flex-col items-center justify-center py-20 text-[#9CA3AF] gap-3">
              <RefreshCw className="w-6 h-6 animate-spin text-[#E5E7EB]" />
              <span className="font-bold">Conectando ao daemon de logs do Ubuntu ({selectedSource})...</span>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-[#9CA3AF] gap-2 px-4 text-center">
              <SlidersHorizontal className="w-6 h-6 text-[#9CA3AF]" />
              <span className="text-white font-black font-title">Nenhum registro encontrado</span>
              {searchTerm ? (
                <span className="text-xs text-[#9CA3AF]">
                  Nenhuma linha corresponde ao termo de busca "{searchTerm}".
                </span>
              ) : (
                <>
                  <span className="text-xs text-[#9CA3AF] font-mono">
                    Fonte: {logsData?.source_path || selectedSource} {logsData?.file_exists ? '(disponível)' : '(fallback/journal)'}
                  </span>
                  <span className="text-xs text-[#A1A7B3] max-w-xl">
                    {selectedSource === 'adguard'
                      ? 'Sem linhas recentes retornadas do AdGuard Home. Verifique se o serviço está ativo e gerando logs (journalctl -u AdGuardHome.service) ou se o arquivo de log existe.'
                      : 'A fonte não retornou linhas no momento. Tente atualizar, aumentar o número de linhas ou verificar o serviço.'}
                  </span>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredLogs.map((entry, idx) => {
                const lineNum = idx + 1;
                const isError = entry.level === 'error';
                const isWarn = entry.level === 'warn';

                return (
                  <div
                    key={entry.id || idx}
                    className={`group flex items-start gap-3 py-1 px-2.5 rounded-lg transition-colors ${
                      isError
                        ? 'bg-[#EF4444]/15 border-l-4 border-[#EF4444] text-[#FCA5A5]'
                        : isWarn
                        ? 'bg-[#F59E0B]/15 border-l-4 border-[#F59E0B] text-[#FDE68A]'
                        : 'hover:bg-white/[0.045] text-[#E5E7EB]'
                    }`}
                  >
                    {/* Line Number */}
                    <span className="w-8 shrink-0 text-right select-none text-[11px] text-[#6B7280] group-hover:text-[#D1D5DB] font-mono font-bold">
                      {lineNum}
                    </span>

                    {/* Timestamp */}
                    {entry.timestamp && (
                      <span className="text-[#9CA3AF] font-bold shrink-0 select-none text-[11px]">
                        {entry.timestamp}
                      </span>
                    )}

                    {/* Host & Process if parsed */}
                    {entry.process && (
                      <span className="text-[#7DD3FC] font-bold shrink-0 select-none text-[11px]">
                        {entry.process}
                        {entry.pid && <span className="text-[#A1A7B3] font-normal">[{entry.pid}]</span>}:
                      </span>
                    )}

                    {/* Message / Raw text */}
                    <span className="break-all whitespace-pre-wrap flex-1 font-medium">
                      {entry.message || entry.raw}
                    </span>
                  </div>
                );
              })}
              <div ref={terminalEndRef} />
            </div>
          )}
        </div>

        {/* Terminal Footer */}
        <div className="bg-white/[0.04] border-t border-white/[0.1] px-4 py-2.5 flex flex-col sm:flex-row items-center justify-between text-[11px] text-[#A1A7B3] font-mono font-bold gap-2">
          <div className="flex items-center gap-3">
            <span>Total retornado: <strong className="text-white">{filteredLogs.length}</strong> de {logsData?.total_lines || 0}</span>
            <span>•</span>
            <span>Última leitura: <span className="text-white">{logsData?.last_updated || '--:--:--'}</span></span>
          </div>

          <div className="flex items-center gap-3 text-[#A1A7B3]">
            <span className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${isStreaming ? 'bg-[#22C55E]' : 'bg-[#9CA3AF]'}`} />
              {isStreaming ? `Tempo real (${streamInterval / 1000}s)` : 'Pausado'}
            </span>
            <span>•</span>
            <span className="text-white">Servidor Linux</span>
          </div>
        </div>
      </div>
    </div>
  );
};
