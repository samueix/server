import React, { useState, useRef, useEffect } from 'react';
import { 
  Terminal as TerminalIcon, 
  Play, 
  Copy, 
  Check, 
  Trash2, 
  Server, 
  Shield, 
  Network, 
  HardDrive, 
  Cpu, 
  CheckCircle2, 
  AlertCircle,
  Sparkles,
  GitPullRequest,
  BookOpen,
  ArrowRight,
  AlertTriangle,
  RefreshCw,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { executeTerminalCommand, TerminalExecResponse } from '../../services/terminalService';
import { CommandAnatomyModal } from '../CommandAnatomyModal';

export const GIT_UPDATE_COMMAND = `cd /opt/server-panel && git fetch origin main && git checkout main && git pull origin main && chmod +x deploy-update.sh && ./deploy-update.sh`;

interface PracticalCommand {
  command: string;
  desc: string;
}

interface CommandCategory {
  id: string;
  name: string;
  icon: React.ElementType;
  commands: PracticalCommand[];
}

const COMMAND_CATEGORIES: CommandCategory[] = [
  {
    id: 'sistema',
    name: 'Sistema & Carga',
    icon: Server,
    commands: [
      { command: 'uptime', desc: 'Exibe tempo de atividade e carga média (load average).' },
      { command: 'free -h', desc: 'Exibe uso atual da memória RAM e swap em formato legível.' },
      { command: 'hostnamectl', desc: 'Exibe informações do sistema, hostname e kernel.' },
      { command: 'uname -a', desc: 'Detalhes completos da versão do kernel Linux.' }
    ]
  },
  {
    id: 'armazenamento',
    name: 'Armazenamento & Disco',
    icon: HardDrive,
    commands: [
      { command: 'df -h', desc: 'Exibe uso de espaço em disco de todas as partições montadas.' },
      { command: 'lsblk', desc: 'Lista em árvore todos os dispositivos de bloco e partições.' },
      { command: 'df -Th', desc: 'Mostra o sistema de arquivos (ext4, vfat) e espaço livre.' }
    ]
  },
  {
    id: 'servicos',
    name: 'Serviços & Daemons',
    icon: Shield,
    commands: [
      { command: 'sudo systemctl status AdGuardHome --no-pager', desc: 'Status operacional do AdGuard Home.' },
      { command: 'sudo systemctl status nginx --no-pager', desc: 'Status do servidor web e proxy reverso Nginx.' },
      { command: 'sudo systemctl status ssh --no-pager', desc: 'Status do serviço OpenSSH Server.' }
    ]
  },
  {
    id: 'rede',
    name: 'Rede & Portas',
    icon: Network,
    commands: [
      { command: 'ip addr', desc: 'Exibe todos os endereços IPv4 das interfaces locais.' },
      { command: 'ip -6 addr', desc: 'Exibe os endereços IPv6 globais e de rotação da rede.' },
      { command: 'ss -lntp', desc: 'Lista todas as portas TCP em modo de escuta (listening).' }
    ]
  },
  {
    id: 'processos',
    name: 'Processos & Logs',
    icon: Cpu,
    commands: [
      { command: 'ps aux --sort=-%cpu | head -n 12', desc: 'Top 10 processos que mais consomem CPU no momento.' },
      { command: 'ps aux --sort=-%mem | head -n 12', desc: 'Top 10 processos que mais consomem memória RAM.' },
      { command: 'sudo journalctl -n 25 --no-pager', desc: 'Últimas 25 linhas de log do sistema operacional.' }
    ]
  }
];

interface CommandHistoryEntry {
  id: string;
  command: string;
  result: TerminalExecResponse;
  timestamp: string;
}

export const CommandsTab: React.FC = () => {
  const [commandInput, setCommandInput] = useState<string>('uptime');
  const [currentCwd, setCurrentCwd] = useState<string>('/home/samuel');
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [history, setHistory] = useState<CommandHistoryEntry[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Estado visual de tela cheia expandida
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);

  // Estados de confirmação dupla (Etapa 1 e Etapa 2)
  const [pendingCommand, setPendingCommand] = useState<string | null>(null);
  const [confirmStage, setConfirmStage] = useState<1 | 2 | null>(null);

  // Estado do modal de anatomia e ensino do código
  const [anatomyCommand, setAnatomyCommand] = useState<string | null>(null);

  const terminalEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Auto-ajuste de altura da área de digitação de comandos
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollH = textareaRef.current.scrollHeight;
      const newHeight = Math.min(Math.max(scrollH, 42), 160);
      textareaRef.current.style.height = `${newHeight}px`;
    }
  }, [commandInput]);

  // Tecla ESC para fechar tela cheia
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullScreen) {
        setIsFullScreen(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isFullScreen]);

  // Inicia o processo de confirmação dupla antes de executar
  const requestExecution = (cmdToRun?: string) => {
    const raw = (cmdToRun || commandInput).trim();
    // Limpa contra-barras seguidas de espaços/quebras que causam erro "\ git: command not found" no bash
    const targetCommand = raw
      .replace(/\\\s*[\r\n]+\s*/g, ' ')
      .trim();

    if (!targetCommand || isExecuting) return;

    setPendingCommand(targetCommand);
    setConfirmStage(1); // Abre Etapa 1
  };

  // Avança para a Etapa 2 de confirmação
  const handleProceedToStage2 = () => {
    setConfirmStage(2);
  };

  // Cancela a execução
  const handleCancelExecution = () => {
    setPendingCommand(null);
    setConfirmStage(null);
  };

  // Executa definitivamente após passar pelas duas confirmações
  const handleConfirmedExecution = async () => {
    if (!pendingCommand || isExecuting) return;
    const targetCommand = pendingCommand;
    setConfirmStage(null);
    setPendingCommand(null);

    setIsExecuting(true);
    try {
      const result = await executeTerminalCommand(targetCommand, currentCwd);
      const newEntry: CommandHistoryEntry = {
        id: `${Date.now()}-${Math.random()}`,
        command: targetCommand,
        result,
        timestamp: new Date().toLocaleTimeString('pt-BR')
      };

      if (result.cwd) {
        setCurrentCwd(result.cwd);
      }

      // Limita em 1000 entradas para não sobrecarregar memória do navegador
      setHistory(prev => [...prev, newEntry].slice(-1000));
      if (targetCommand === commandInput.trim()) {
        setCommandInput('');
      }
    } catch (err: any) {
      const failEntry: CommandHistoryEntry = {
        id: `${Date.now()}-${Math.random()}`,
        command: targetCommand,
        result: {
          success: false,
          command: targetCommand,
          stdout: '',
          stderr: err.message || 'Erro de comunicação ao executar comando.',
          exitCode: 1,
          cwd: currentCwd,
          executionTimeMs: 0
        },
        timestamp: new Date().toLocaleTimeString('pt-BR')
      };
      setHistory(prev => [...prev, failEntry].slice(-1000));
    } finally {
      setIsExecuting(false);
      setTimeout(() => {
        terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const isMultiLine = commandInput.includes('\n');
    if (e.key === 'Enter') {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        requestExecution();
      } else if (!isMultiLine && !e.shiftKey) {
        e.preventDefault();
        requestExecution();
      }
      // Se for multi-linha e apenas Enter (sem Ctrl/Cmd), permite quebra de linha normal
    }
  };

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

  const clearTerminal = () => {
    setHistory([]);
  };

  return (
    <div className="space-y-5 font-sans text-[#F3F4F6]">
      {/* Top Banner Header */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-white/[0.1] text-[#E5E7EB] border border-white/[0.18] flex items-center justify-center shrink-0">
            <TerminalIcon className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-white font-title">Terminal & Shell com Proteção Dupla</h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7]">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                Bash Seguro Ativo
              </span>
            </div>
            <p className="text-xs text-[#A1A7B3] font-medium mt-0.5">
              Execute comandos do Ubuntu Server com dupla confirmação e clique nos códigos para dissecar a anatomia de cada letra, barra e parâmetro.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            onClick={() => setAnatomyCommand(commandInput || 'uptime')}
            className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30"
            title="Aprender como o comando digitado funciona"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#7DD3FC]" />
            <span>Anatomia do Código</span>
          </button>

          <button
            onClick={clearTerminal}
            className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/35 rounded-xl text-xs font-mono font-bold text-[#FCA5A5] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#EF4444]"
            title="Limpar saídas do terminal"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#FCA5A5]" />
            <span>Limpar Console</span>
          </button>
        </div>
      </div>

      {/* CARD: ATUALIZAÇÃO DIRETA DO GIT NO SHELL */}
      <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2 pb-2.5 border-b border-white/[0.1]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/[0.1] text-[#E5E7EB] flex items-center justify-center border border-white/[0.18]">
              <GitPullRequest className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white font-title">
                Atualizar Painel Direto do Git no Servidor
              </h3>
              <span className="text-[11px] font-mono text-[#9CA3AF] font-bold">
                Script unificado de deploy, build e reload do Nginx
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setAnatomyCommand(GIT_UPDATE_COMMAND)}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30"
              title="Aprender detalhadamente cada parte deste script"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#7DD3FC]" />
              <span>Dissecar Script</span>
            </button>

            <button
              onClick={() => copyToClipboard(GIT_UPDATE_COMMAND, 'git-update-cmd')}
              className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30"
              title="Copiar comando completo"
            >
              {copiedId === 'git-update-cmd' ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId === 'git-update-cmd' ? 'Copiado!' : 'Copiar'}</span>
            </button>

            <button
              onClick={() => requestExecution(GIT_UPDATE_COMMAND)}
              disabled={isExecuting}
              className="min-h-[38px] flex items-center gap-1.5 px-4 py-1.5 bg-white/[0.18] hover:bg-white/[0.26] disabled:opacity-50 text-white border border-white/[0.26] rounded-xl text-xs font-mono font-black transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30"
              title="Executar atualização com dupla confirmação"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              <span>Executar Atualização</span>
            </button>
          </div>
        </div>

        {/* Bloco de Código com cursor interativo */}
        <div 
          onClick={() => setAnatomyCommand(GIT_UPDATE_COMMAND)}
          className="p-3 bg-[#0D0F13]/85 text-[#E5E7EB] rounded-xl border border-white/[0.12] font-mono text-xs overflow-x-hidden break-words whitespace-pre-wrap leading-relaxed cursor-pointer hover:border-white/[0.28] transition-colors relative group"
          title="Clique aqui para abrir o dicionário e aprender a função de cada letra e barra"
        >
          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition bg-[#1F242C] text-white text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg border border-white/[0.2]">
            Clique para dissecar código
          </div>
          <code>{GIT_UPDATE_COMMAND}</code>
        </div>
      </div>

      {/* TERMINAL CONSOLE WINDOW */}
      <div 
        className={isFullScreen 
          ? "fixed inset-0 z-50 p-2 sm:p-4 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center motion-reduce:transition-none"
          : "w-full"
        }
      >
        <div 
          className={isFullScreen
            ? "w-full h-full max-w-full bg-[#0D0F13]/95 border border-white/[0.16] shadow-[0_24px_60px_rgba(0,0,0,0.65)] rounded-2xl overflow-hidden flex flex-col font-mono text-[13px] md:text-[14px] leading-relaxed"
            : "w-full h-[58vh] min-h-[380px] md:h-[70vh] md:min-h-[480px] bg-[#0D0F13]/95 border border-white/[0.14] shadow-[0_16px_40px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)] rounded-2xl overflow-hidden flex flex-col font-mono text-[13px] md:text-[14px] leading-relaxed transition-colors motion-reduce:transition-none"
          }
        >
          {/* Terminal Titlebar */}
          <div className="bg-[#161920] px-3 sm:px-4 py-2.5 sm:py-3 border-b border-white/[0.1] flex items-center justify-between flex-wrap gap-2 text-[#F1F5F9] shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="w-3 h-3 rounded-full bg-[#EF4444]/85 shrink-0" />
              <span className="w-3 h-3 rounded-full bg-[#F59E0B]/85 shrink-0" />
              <span className="w-3 h-3 rounded-full bg-[#22C55E]/85 shrink-0" />
              <span className="text-xs md:text-sm font-bold text-[#F1F5F9] ml-1.5 sm:ml-2 truncate">
                samuel@samuelserver ({currentCwd})
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono font-bold text-[#9CA3AF] hidden sm:inline">
                Bash Interativo Seguro
              </span>

              {/* Botão Expandir / Tela Cheia */}
              <button
                onClick={() => setIsFullScreen(!isFullScreen)}
                className="min-h-[36px] shrink-0 flex items-center gap-1.5 px-2.5 py-1 bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F1F5F9] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30"
                title={isFullScreen ? "Sair da Tela Cheia (ESC)" : "Expandir Terminal (Tela Cheia)"}
              >
                {isFullScreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5 text-[#E5E7EB]" />
                    <span>Sair da Tela Cheia (ESC)</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5 text-[#E5E7EB]" />
                    <span>Tela Cheia</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Terminal Output Area */}
          <div className="flex-1 p-3 sm:p-4 md:p-5 overflow-y-auto space-y-4 bg-[#0D0F13] text-[#E5E7EB] font-mono text-[13px] md:text-[14px] leading-relaxed">
            {history.length === 0 ? (
              <div className="text-[#9CA3AF] py-12 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full bg-white/[0.06] border border-white/[0.14] flex items-center justify-center">
                  <TerminalIcon className="w-6 h-6 text-[#6EE7B7]" />
                </div>
                <h4 className="text-sm font-bold text-[#F1F5F9]">Terminal preto pronto para execução</h4>
                <p className="text-xs max-w-md mx-auto text-[#9CA3AF]">
                  Console shell com dupla confirmação e política de allowlist ativa para proteção do servidor Ubuntu.
                </p>
                <div className="inline-block bg-white/[0.06] px-3.5 py-1.5 rounded-xl border border-white/[0.12] text-xs font-mono font-bold text-[#FDE68A]">
                  Dica: Digite <code className="text-[#6EE7B7]">uptime</code>, <code className="text-[#6EE7B7]">df -h</code> ou <code className="text-[#6EE7B7]">free -h</code> e aperte Enter.
                </div>
              </div>
            ) : (
              history.map((entry) => (
                <div key={entry.id} className="space-y-2 border-b border-white/[0.08] pb-4">
                  {/* Command Prompt Line */}
                  <div className="flex items-center justify-between flex-wrap gap-2 text-xs md:text-sm">
                    <div className="flex items-center gap-2 flex-wrap font-bold">
                      <span className="text-[#6EE7B7]">➜</span>
                      <span className="text-[#7DD3FC]">samuel@samuelserver</span>
                      <span className="text-[#9CA3AF]">:</span>
                      <span className="text-[#FDE68A]">{entry.result.cwd || '~'}</span>
                      <span className="text-[#6EE7B7]">$</span>
                      <span 
                        onClick={() => setAnatomyCommand(entry.command)}
                        className="text-white font-black hover:text-[#6EE7B7] hover:underline cursor-pointer break-all"
                        title="Clique para dissecar a anatomia deste comando"
                      >
                        {entry.command}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-[#9CA3AF] shrink-0 font-mono">
                      <span>{entry.result.executionTimeMs}ms</span>
                      <span>{entry.timestamp}</span>
                      <button
                        onClick={() => copyToClipboard(entry.result.stdout || entry.result.stderr, entry.id)}
                        className="p-1 hover:text-white transition-colors rounded hover:bg-white/[0.08] cursor-pointer"
                        title="Copiar saída do comando"
                      >
                        {copiedId === entry.id ? <Check className="w-3.5 h-3.5 text-[#6EE7B7]" /> : <Copy className="w-3.5 h-3.5 text-[#9CA3AF]" />}
                      </button>
                    </div>
                  </div>

                  {/* Output Text */}
                  {entry.result.stdout && (
                    <pre className="text-[#E5E7EB] whitespace-pre-wrap break-words leading-relaxed pl-3.5 pr-2 py-2.5 border-l-4 border-[#22C55E] bg-white/[0.04] rounded-r-lg font-mono text-[13px] md:text-[14px] overflow-x-hidden">
                      {entry.result.stdout}
                    </pre>
                  )}

                  {/* Stderr Error Output */}
                  {entry.result.stderr && (
                    <pre className="text-[#FCA5A5] whitespace-pre-wrap break-words leading-relaxed pl-3.5 pr-2 py-2.5 border-l-4 border-[#EF4444] bg-[#EF4444]/12 rounded-r-lg font-mono text-[13px] md:text-[14px] font-semibold overflow-x-hidden">
                      {entry.result.stderr}
                    </pre>
                  )}

                  {/* Exit Status Badge */}
                  <div className="flex items-center gap-2 text-xs font-mono font-bold">
                    {entry.result.success ? (
                      <span className="text-[#6EE7B7] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Exit code: 0 (Sucesso)
                      </span>
                    ) : (
                      <span className="text-[#FCA5A5] flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5" />
                        Exit code: {entry.result.exitCode} (Erro)
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={terminalEndRef} />
          </div>

          {/* Command Input Prompt Bar Escuro */}
          <div className="bg-[#161920] border-t border-white/[0.1] shrink-0">
            {/* Banner de Bloco Multi-Linha Detectado */}
            {commandInput.includes('\n') && (
              <div className="bg-white/[0.04] px-3.5 py-1.5 border-b border-white/[0.08] flex items-center justify-between flex-wrap gap-1.5 text-xs font-mono text-[#9CA3AF]">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                  <span className="text-[#F1F5F9] font-bold">Bloco de Comandos:</span>
                  <span className="text-[#7DD3FC]">
                    {commandInput.split('\n').filter(l => l.trim() && !l.trim().startsWith('#')).length} comando(s)
                  </span>
                  <span className="text-[#6B7280] hidden sm:inline">({commandInput.split('\n').length} linhas)</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] text-[#9CA3AF] hidden sm:inline">
                    Pressione <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] text-[#F1F5F9] border border-white/[0.16] text-[10px]">Ctrl+Enter</kbd> para rodar bloco
                  </span>
                  <button
                    onClick={() => setCommandInput('')}
                    className="text-[#FCA5A5] hover:text-white text-[11px] font-bold hover:underline ml-2 cursor-pointer"
                  >
                    Limpar Bloco
                  </button>
                </div>
              </div>
            )}

            <div className="p-2.5 sm:p-3 md:p-3.5 flex items-start flex-wrap sm:flex-nowrap gap-2">
              <div className="flex items-center gap-1 text-[#6EE7B7] font-black text-sm md:text-base shrink-0 select-none pt-2">
                <span>$</span>
              </div>

              <textarea
                ref={textareaRef}
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isExecuting}
                rows={1}
                placeholder="Digite ou cole comandos bash (ex: uptime, df -h ou cole um bloco de comandos completo)..."
                className="flex-1 min-w-0 min-h-[44px] sm:min-h-[42px] bg-[#0D0F13] px-3 py-2 border border-white/[0.14] rounded-xl text-[#F1F5F9] text-base sm:text-[14px] font-mono font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 placeholder-[#6B7280] resize-none overflow-y-auto leading-relaxed"
              />

              <button
                onClick={() => setAnatomyCommand(commandInput)}
                disabled={!commandInput.trim()}
                className="min-h-[44px] min-w-[44px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center p-2.5 bg-white/[0.08] hover:bg-white/[0.16] disabled:opacity-30 text-[#F1F5F9] border border-white/[0.14] rounded-xl transition-colors shrink-0 focus-visible:ring-2 focus-visible:ring-white/30 mt-0.5 cursor-pointer glass-press"
                title="Aprender sobre o comando antes de rodar"
              >
                <BookOpen className="w-4 h-4 text-[#7DD3FC]" />
              </button>

              <button
                onClick={() => requestExecution()}
                disabled={isExecuting || !commandInput.trim()}
                className="min-h-[44px] sm:min-h-[42px] flex items-center gap-1.5 px-4 py-2.5 bg-white/[0.18] hover:bg-white/[0.26] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs md:text-sm font-mono font-black rounded-xl border border-white/[0.26] transition-colors shrink-0 focus-visible:ring-2 focus-visible:ring-white/30 mt-0.5 cursor-pointer glass-press"
              >
                {isExecuting ? (
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Rodando...</span>
                  </span>
                ) : commandInput.includes('\n') ? (
                  <span className="flex items-center gap-1.5">
                    <Play className="w-4 h-4 fill-white" />
                    <span>Executar Bloco ({commandInput.split('\n').filter(l => l.trim() && !l.trim().startsWith('#')).length})</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <Play className="w-4 h-4 fill-white" />
                    <span>Executar</span>
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* QUICK PRESET COMMANDS EM LINHA COM QUEBRA (FLEX-WRAP) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#E5E7EB]" />
            <h3 className="text-xs font-black text-white font-title uppercase tracking-wider">
              Comandos Rápidos do Ubuntu
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#9CA3AF] font-bold">
            Clique no código para aprender sua anatomia ou no botão para executar
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {COMMAND_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <div 
                key={cat.id} 
                className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] rounded-2xl p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.1] mb-3">
                    <Icon className="w-4 h-4 text-[#E5E7EB]" />
                    <span className="text-xs font-bold font-title uppercase tracking-wider text-white">
                      {cat.name}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {cat.commands.map((cmd, idx) => (
                      <div 
                        key={cmd.command + idx}
                        className="p-2.5 rounded-xl bg-white/[0.045] border border-white/[0.1] hover:border-white/[0.22] transition-colors flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <code 
                            onClick={() => setAnatomyCommand(cmd.command)}
                            className="text-xs font-mono font-bold text-white truncate cursor-pointer hover:text-[#7DD3FC] hover:underline"
                            title="Clique para dissecar e aprender este comando"
                          >
                            {cmd.command}
                          </code>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => setAnatomyCommand(cmd.command)}
                              className="min-h-[32px] min-w-[32px] flex items-center justify-center p-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-[#A1A7B3] hover:text-white border border-white/[0.12] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30"
                              title="Anatomia do código"
                            >
                              <BookOpen className="w-3 h-3" />
                            </button>

                            <button
                              onClick={() => requestExecution(cmd.command)}
                              disabled={isExecuting}
                              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/[0.14] hover:bg-white/[0.22] text-white text-[11px] font-mono font-black border border-white/[0.2] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30"
                              title="Executar no terminal com dupla confirmação"
                            >
                              Rodar
                            </button>
                          </div>
                        </div>
                        <span className="text-[10px] text-[#9CA3AF] leading-tight font-medium">
                          {cmd.desc}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* MODAL DE CONFIRMAÇÃO EM DUAS ETAPAS */}
      {confirmStage !== null && pendingCommand && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 glass-backdrop-enter">
          <div className="bg-[#191C22]/94 backdrop-blur-md border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] rounded-t-2xl sm:rounded-2xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 font-sans text-[#F3F4F6] glass-modal-enter">
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/25 mx-auto -mt-1 mb-1" aria-hidden="true" />
            
            {/* Header da Confirmação */}
            <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/[0.1]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  confirmStage === 1 ? 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#FDE68A]' : 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#FCA5A5]'
                }`}>
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-white font-title">
                    {confirmStage === 1 
                      ? 'Confirmação 1 de 2: Executar Comando?' 
                      : 'Confirmação 2 de 2: Confirmação Definitiva!'}
                  </h3>
                  <span className="text-[11px] font-mono text-[#9CA3AF] font-bold">
                    {confirmStage === 1 
                      ? 'Primeira etapa de verificação de segurança' 
                      : 'O comando será enviado ao terminal do sistema'}
                  </span>
                </div>
              </div>

              <span className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold border shrink-0 ${
                confirmStage === 1 
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#FDE68A]' 
                  : 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#FCA5A5]'
              }`}>
                Etapa {confirmStage}/2
              </span>
            </div>

            {/* Comando a ser executado */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono text-[#A1A7B3] font-bold">
                  Comando que será executado:
                </span>
                {pendingCommand.includes('\n') && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7]">
                    Bloco com {pendingCommand.split('\n').filter(l => l.trim() && !l.trim().startsWith('#')).length} comandos ativos ({pendingCommand.split('\n').length} linhas)
                  </span>
                )}
              </div>
              <div className="p-3 bg-[#0D0F13]/90 text-[#E5E7EB] rounded-xl border border-white/[0.12] font-mono text-xs overflow-x-hidden break-words whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                {pendingCommand}
              </div>
            </div>

            {/* Mensagem da etapa */}
            {confirmStage === 1 ? (
              <p className="text-xs text-[#D1D5DB] leading-relaxed">
                Você solicitou a execução deste comando no servidor Ubuntu. Para evitar execuções acidentais, clique abaixo para avançar para a confirmação final.
              </p>
            ) : (
              <div className="p-3 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/35 text-xs text-[#FCA5A5] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-[#FCA5A5]" />
                  Atenção: Ação real no sistema operacional!
                </div>
                <p>
                  Esta é a confirmação final. Tem certeza absoluta que deseja prosseguir e disparar o processo no shell?
                </p>
              </div>
            )}

            {/* Ações */}
            <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2.5 pt-3 border-t border-white/[0.1]">
              <button
                onClick={handleCancelExecution}
                className="min-h-[44px] sm:min-h-[40px] px-4 py-2 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl text-xs font-mono font-bold text-[#F3F4F6] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-white/30 glass-press"
              >
                Cancelar
              </button>

              {confirmStage === 1 ? (
                <button
                  onClick={handleProceedToStage2}
                  className="min-h-[44px] sm:min-h-[40px] flex items-center justify-center gap-1.5 px-4 py-2 bg-[#F59E0B]/20 hover:bg-[#F59E0B]/30 border border-[#F59E0B]/40 rounded-xl text-xs font-mono font-black text-[#FDE68A] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#F59E0B] glass-press"
                >
                  <span>Avançar para Etapa 2</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  onClick={handleConfirmedExecution}
                  className="min-h-[44px] sm:min-h-[40px] flex items-center justify-center gap-1.5 px-4 py-2 bg-[#EF4444]/85 hover:bg-[#EF4444] text-white border border-[#EF4444]/50 rounded-xl text-xs font-mono font-black transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#EF4444] glass-press"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Sim, Executar Definitivamente</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE ANATOMIA DO CÓDIGO */}
      {anatomyCommand && (
        <CommandAnatomyModal
          command={anatomyCommand}
          onClose={() => setAnatomyCommand(null)}
          onExecuteNow={() => requestExecution(anatomyCommand)}
        />
      )}
    </div>
  );
};
