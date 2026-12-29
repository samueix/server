import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { 
  Cpu, 
  Layers, 
  Search, 
  ArrowUpDown, 
  ArrowUp, 
  ArrowDown, 
  RefreshCw,
  Activity,
  User,
  Clock,
  Terminal,
  Filter
} from 'lucide-react';
import { ProcessItem } from '../../types';
import { getProcesses } from '../../services/api';

interface ProcessesTabProps {
  processes: ProcessItem[];
  isLoading: boolean;
  onRefresh: () => void;
  isRefreshing: boolean;
  isStaleData?: boolean;
}

type SortField = 'cpu_percentual' | 'memoria_percentual' | 'nome' | 'usuario' | 'pid' | 'status';

export const ProcessesTab: React.FC<ProcessesTabProps> = ({
  processes: initialProcesses,
  isLoading,
  onRefresh,
  isRefreshing,
  isStaleData: initialStale = false
}) => {
  const [sortField, setSortField] = useState<SortField>('cpu_percentual');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [localProcesses, setLocalProcesses] = useState<ProcessItem[]>(initialProcesses);
  const [isStale, setIsStale] = useState<boolean>(initialStale);
  const [secondsAgo, setSecondsAgo] = useState<number>(0);

  const abortControllerRef = useRef<AbortController | null>(null);

  const getApiSortBy = (field: SortField): 'cpu' | 'ram' | 'name' => {
    if (field === 'memoria_percentual') return 'ram';
    if (field === 'nome') return 'name';
    return 'cpu';
  };

  const fetchProcessesWithSort = useCallback(async (field: SortField) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    try {
      const apiSort = getApiSortBy(field);
      const data = await getProcesses(abortControllerRef.current.signal, apiSort, 50);
      setLocalProcesses(data);
      setIsStale(false);
      setSecondsAgo(0);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setIsStale(true);
      }
    }
  }, []);

  useEffect(() => {
    if (initialProcesses && initialProcesses.length > 0) {
      setLocalProcesses(initialProcesses);
      setSecondsAgo(0);
    }
  }, [initialProcesses]);

  useEffect(() => {
    setIsStale(initialStale);
  }, [initialStale]);

  // Contador de segundos desde a última atualização
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsAgo(s => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Polling com pausa em document.hidden e retomada imediata com AbortController
  useEffect(() => {
    let interval: any = null;
    const start = () => { if (!interval) interval = setInterval(() => { if (!document.hidden) fetchProcessesWithSort(sortField); }, 5000); };
    const stop = () => { if (interval) { clearInterval(interval); interval = null; } };
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchProcessesWithSort(sortField);
        start();
      } else {
        stop();
        if (abortControllerRef.current) abortControllerRef.current.abort();
      }
    };

    start();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [sortField, fetchProcessesWithSort]);

  const processes = localProcesses.length > 0 ? localProcesses : initialProcesses;

  // Resumos e contadores
  const summary = useMemo(() => {
    let running = 0;
    let sleeping = 0;
    let other = 0;

    processes.forEach(p => {
      const s = (p.status || '').toLowerCase();
      if (s === 'running' || s === 'r' || s === 'disk-sleep') {
        running++;
      } else if (s === 'sleeping' || s === 's' || s === 'idle') {
        sleeping++;
      } else {
        other++;
      }
    });

    // Top 5 por CPU
    const topCpu = [...processes]
      .sort((a, b) => (b.cpu_percentual ?? 0) - (a.cpu_percentual ?? 0))
      .slice(0, 5);

    // Top 5 por RAM
    const topRam = [...processes]
      .sort((a, b) => (b.memoria_percentual ?? 0) - (a.memoria_percentual ?? 0))
      .slice(0, 5);

    return {
      total: processes.length,
      running,
      sleeping,
      other,
      topCpu,
      topRam
    };
  }, [processes]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'nome' || field === 'usuario' || field === 'pid');
      fetchProcessesWithSort(field);
    }
  };

  const filteredAndSorted = useMemo(() => {
    let list = [...processes];

    // Filtro por status
    if (statusFilter !== 'all') {
      list = list.filter(p => {
        const s = (p.status || '').toLowerCase();
        if (statusFilter === 'running') return s === 'running' || s === 'r' || s === 'disk-sleep';
        if (statusFilter === 'sleeping') return s === 'sleeping' || s === 's' || s === 'idle';
        if (statusFilter === 'other') return s !== 'running' && s !== 'r' && s !== 'sleeping' && s !== 's' && s !== 'idle';
        return true;
      });
    }

    // Busca textual
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(p => 
        (p.nome || '').toLowerCase().includes(term) ||
        (p.usuario || '').toLowerCase().includes(term) ||
        (p.pid || '').toString().includes(term) ||
        (p.comando || '').toLowerCase().includes(term)
      );
    }

    // Ordenação
    list.sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (typeof valA === 'string') {
        valA = (valA || '').toLowerCase();
        valB = (valB || '').toLowerCase();
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      const numA = Number(valA || 0);
      const numB = Number(valB || 0);
      return sortAsc ? (numA - numB) : (numB - numA);
    });

    return list;
  }, [processes, sortField, sortAsc, searchTerm, statusFilter]);

  const formatMem = (mb: number) => {
    if (!mb || mb <= 0) return '0.0 MB';
    if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
    return `${mb.toFixed(1)} MB`;
  };

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* 1. Faixa de status no topo */}
      <div className="rounded-2xl backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] gap-px bg-white/[0.08] grid grid-cols-2 sm:grid-cols-4 overflow-hidden">
        <div className="p-3.5 sm:p-4 bg-[#181B20]/90">
          <span className="text-[#A1A7B3] text-xs font-bold uppercase tracking-wider block">Total de processos</span>
          <div className="text-2xl font-black text-white mt-0.5 font-mono tabular-nums">{summary.total}</div>
          <span className="text-[11px] text-[#9CA3AF] block">Monitorados</span>
        </div>

        <div className="p-3.5 sm:p-4 bg-[#22C55E]/[0.08]">
          <span className="text-[#6EE7B7] text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
            Ativos
          </span>
          <div className="text-2xl font-black text-[#6EE7B7] mt-0.5 font-mono tabular-nums">{summary.running}</div>
          <span className="text-[11px] text-[#6EE7B7]/80 font-medium block">Executando na CPU</span>
        </div>

        <div className="p-3.5 sm:p-4 bg-[#181B20]/90">
          <span className="text-[#A1A7B3] text-xs font-bold uppercase tracking-wider block">Dormindo</span>
          <div className="text-2xl font-black text-white mt-0.5 font-mono tabular-nums">{summary.sleeping}</div>
          <span className="text-[11px] text-[#9CA3AF] block">Em espera / I/O</span>
        </div>

        <div className="p-3.5 sm:p-4 bg-[#181B20]/90">
          <span className="text-[#A1A7B3] text-xs font-bold uppercase tracking-wider block">Outros estados</span>
          <div className="text-2xl font-black text-white mt-0.5 font-mono tabular-nums">{summary.other}</div>
          <span className="text-[11px] text-[#9CA3AF] block">Zumbis ou parados</span>
        </div>
      </div>

      {/* Top Processos (CPU & RAM) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Top CPU */}
        <div className="p-4 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
          <div className="text-sm font-black text-white font-title flex items-center gap-2 mb-3">
            <div className="w-6 h-6 rounded-lg bg-white/[0.1] border border-white/[0.18] flex items-center justify-center">
              <Cpu className="w-3.5 h-3.5 text-[#E5E7EB]" />
            </div>
            Maiores consumidores de CPU
          </div>
          <div className="space-y-2.5">
            {summary.topCpu.map((p, idx) => (
              <div key={idx} className="font-mono text-xs">
                <div className="flex justify-between items-center gap-2 mb-1">
                  <span className="text-[#F3F4F6] font-bold truncate min-w-0 flex-1" title={p.nome}>{p.nome}</span>
                  <span className="text-[#E5E7EB] font-black tabular-nums shrink-0">{p.cpu_percentual.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/[0.06] border border-white/[0.1] overflow-hidden">
                  <div 
                    className="h-full bg-[#E5E7EB] rounded-full" 
                    style={{ width: `${Math.min(100, Math.max(2, p.cpu_percentual))}%` }} 
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top RAM */}
        <div className="p-4 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]">
          <div className="text-sm font-black text-white font-title flex items-center gap-2 mb-3">
            <div className="w-6 h-6 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center">
              <Layers className="w-3.5 h-3.5 text-[#7DD3FC]" />
            </div>
            Maiores consumidores de memória RAM
          </div>
          <div className="space-y-2.5">
            {summary.topRam.map((p, idx) => (
              <div key={idx} className="font-mono text-xs">
                <div className="flex justify-between items-center gap-2 mb-1">
                  <span className="text-[#F3F4F6] font-bold truncate min-w-0 flex-1" title={p.nome}>{p.nome}</span>
                  <span className="text-[#7DD3FC] font-black tabular-nums shrink-0">{p.memoria_percentual.toFixed(1)}% ({formatMem(p.memoria_mb)})</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/[0.06] border border-white/[0.1] overflow-hidden">
                  <div 
                    className="h-full bg-[#38BDF8] rounded-full" 
                    style={{ width: `${Math.min(100, Math.max(2, p.memoria_percentual))}%` }} 
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Barra de busca e filtros */}
      <div className="p-3.5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, PID, usuário..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl bg-white/[0.06] border border-white/[0.14] text-base sm:text-xs text-[#F3F4F6] font-bold placeholder-[#9CA3AF]/70 focus:outline-none focus:ring-2 focus:ring-white/25 font-mono"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-between md:justify-end">
          <div className="flex items-center gap-1 bg-white/[0.045] p-1 rounded-xl border border-white/[0.12] text-xs font-mono overflow-x-auto max-w-full">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${statusFilter === 'all' ? 'bg-white/[0.18] text-white' : 'text-[#A1A7B3] hover:text-white'}`}
            >
              Todos
            </button>
            <button
              onClick={() => setStatusFilter('running')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${statusFilter === 'running' ? 'bg-[#22C55E]/25 text-[#6EE7B7] border border-[#22C55E]/35' : 'text-[#A1A7B3] hover:text-[#6EE7B7]'}`}
            >
              Ativos
            </button>
            <button
              onClick={() => setStatusFilter('sleeping')}
              className={`px-3 py-1.5 sm:py-1 rounded-lg transition-colors font-bold shrink-0 whitespace-nowrap cursor-pointer ${statusFilter === 'sleeping' ? 'bg-[#38BDF8]/25 text-[#7DD3FC] border border-[#38BDF8]/35' : 'text-[#A1A7B3] hover:text-[#7DD3FC]'}`}
            >
              Dormindo
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isStale && (
              <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/35">
                Dado em cache / desatualizado
              </span>
            )}
            <span className="text-[#D1D5DB] font-bold font-mono text-[11px] bg-white/[0.06] px-2.5 py-1 rounded-lg border border-white/[0.12]" aria-live="polite">
              Atualizado há {secondsAgo}s
            </span>
          </div>

          <button
            onClick={() => {
              if (onRefresh) onRefresh();
              fetchProcessesWithSort(sortField);
            }}
            disabled={isRefreshing}
            className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white font-bold text-xs font-mono flex items-center gap-1.5 border border-white/[0.24] transition-colors disabled:opacity-50 cursor-pointer"
            title="Atualizar lista"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* 3. Tabela Detalhada de Processos */}
      <div className="rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] overflow-hidden">
        <div className="overflow-x-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.28)_transparent]">
          <table className="w-full min-w-[980px] text-xs font-mono text-left text-[#E5E7EB]">
            <thead className="bg-white/[0.06] text-[#D1D5DB] text-xs font-bold border-b border-white/[0.1] font-sans whitespace-nowrap">
              <tr>
                <th 
                  onClick={() => handleSort('pid')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-white/[0.06] transition-colors font-bold"
                >
                  <div className="flex items-center gap-1 font-mono">
                    PID
                    {sortField === 'pid' && (sortAsc ? <ArrowUp className="w-3.5 h-3.5 text-white" /> : <ArrowDown className="w-3.5 h-3.5 text-white" />)}
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('nome')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-white/[0.06] transition-colors font-bold"
                >
                  <div className="flex items-center gap-1">
                    Nome
                    {sortField === 'nome' && (sortAsc ? <ArrowUp className="w-3.5 h-3.5 text-white" /> : <ArrowDown className="w-3.5 h-3.5 text-white" />)}
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('usuario')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-white/[0.06] transition-colors font-bold"
                >
                  <div className="flex items-center gap-1">
                    Usuário
                    {sortField === 'usuario' && (sortAsc ? <ArrowUp className="w-3.5 h-3.5 text-white" /> : <ArrowDown className="w-3.5 h-3.5 text-white" />)}
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('cpu_percentual')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-white/[0.06] transition-colors text-right font-bold"
                >
                  <div className="flex items-center justify-end gap-1">
                    CPU %
                    {sortField === 'cpu_percentual' && (sortAsc ? <ArrowUp className="w-3.5 h-3.5 text-white" /> : <ArrowDown className="w-3.5 h-3.5 text-white" />)}
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('memoria_percentual')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-white/[0.06] transition-colors text-right font-bold"
                >
                  <div className="flex items-center justify-end gap-1">
                    RAM %
                    {sortField === 'memoria_percentual' && (sortAsc ? <ArrowUp className="w-3.5 h-3.5 text-white" /> : <ArrowDown className="w-3.5 h-3.5 text-white" />)}
                  </div>
                </th>
                <th className="py-3 px-3.5 text-right font-bold">Memória</th>
                <th 
                  onClick={() => handleSort('status')}
                  className="py-3 px-3.5 cursor-pointer hover:bg-white/[0.06] transition-colors font-bold"
                >
                  <div className="flex items-center gap-1">
                    Estado
                    {sortField === 'status' && (sortAsc ? <ArrowUp className="w-3.5 h-3.5 text-white" /> : <ArrowDown className="w-3.5 h-3.5 text-white" />)}
                  </div>
                </th>
                <th className="py-3 px-3.5 font-bold">Prioridade</th>
                <th className="py-3 px-3.5 font-bold">Threads</th>
                <th className="py-3 px-3.5 font-bold">Tempo</th>
                <th className="py-3 px-3.5 font-bold">Início</th>
                <th className="py-3 px-3.5 min-w-[200px] font-bold">Comando</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.08]">
              {filteredAndSorted.length > 0 ? (
                filteredAndSorted.map((proc) => {
                  const s = (proc.status || '').toLowerCase();
                  const isRunning = s === 'running' || s === 'r' || s === 'disk-sleep';
                  const statusLabel = s === 'running' || s === 'r' ? 'Ativo' : s === 'sleeping' || s === 's' ? 'Dormindo' : s === 'idle' || s === 'i' ? 'Ocioso' : s === 'zombie' || s === 'z' ? 'Zumbi' : s === 'stopped' || s === 't' ? 'Parado' : s === 'disk-sleep' || s === 'd' ? 'Disco' : (proc.status || '—');

                  return (
                    <tr key={proc.pid} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-2.5 px-3.5 font-mono text-[#A1A7B3] font-bold tabular-nums">
                        {proc.pid}
                      </td>
                      <td className="py-2.5 px-3.5 font-black text-white font-mono">
                        {proc.nome}
                      </td>
                      <td className="py-2.5 px-3.5 text-[#A1A7B3] whitespace-nowrap">
                        {proc.usuario}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-black text-[#F3F4F6] tabular-nums whitespace-nowrap">
                        {proc.cpu_percentual.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-black text-[#7DD3FC] tabular-nums whitespace-nowrap">
                        {proc.memoria_percentual.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3.5 text-right text-[#E5E7EB] font-bold tabular-nums whitespace-nowrap">
                        {formatMem(proc.memoria_mb)}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono border ${
                          isRunning
                            ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35'
                            : 'bg-white/[0.06] text-[#A1A7B3] border-white/[0.12]'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-[#22C55E]' : 'bg-[#9CA3AF]'}`} />
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-[#A1A7B3] tabular-nums">
                        {proc.prioridade ?? 0}
                      </td>
                      <td className="py-2.5 px-3.5 text-[#A1A7B3] tabular-nums">
                        {proc.threads ?? 1}
                      </td>
                      <td className="py-2.5 px-3.5 text-[#E5E7EB] font-medium tabular-nums">
                        {proc.tempo_execucao || '--'}
                      </td>
                      <td className="py-2.5 px-3.5 text-[#A1A7B3] tabular-nums">
                        {proc.inicio || '--'}
                      </td>
                      <td className="py-2.5 px-3.5 text-[#A1A7B3] truncate max-w-xs font-mono" title={proc.comando}>
                        {proc.comando || proc.nome}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-[#9CA3AF] font-bold">
                    {searchTerm ? 'Nenhum processo encontrado para a busca informada.' : 'Nenhum processo em execução.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
