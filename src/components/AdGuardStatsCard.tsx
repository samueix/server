import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  ShieldAlert, 
  Ban, 
  Globe, 
  RefreshCw, 
  Server, 
  Users 
} from 'lucide-react';
import { 
  getAdGuardStats, 
  getAdGuardStatus, 
  AdGuardStats, 
  AdGuardStatus 
} from '../services/adguardService';

export const AdGuardStatsCard: React.FC = () => {
  const [stats, setStats] = useState<AdGuardStats | null>(null);
  const [status, setStatus] = useState<AdGuardStatus | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'blocked' | 'queried' | 'clients'>('blocked');

  const loadData = async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    try {
      const [statsData, statusData] = await Promise.all([
        getAdGuardStats(),
        getAdGuardStatus()
      ]);
      setStats(statsData);
      setStatus(statusData);
    } catch {
      // Falha tratada
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(() => loadData(false), 5000);
    return () => clearInterval(interval);
  }, []);

  const isOnline = Boolean(status?.online || stats?.online);

  return (
    <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] p-4 space-y-4 text-[#F3F4F6]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.1]">
        <div className="flex items-center gap-2.5">
          {isOnline ? <ShieldCheck className="w-5 h-5 text-[#34D399] shrink-0" /> : <ShieldAlert className="w-5 h-5 text-[#F87171] shrink-0" />}
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold font-title text-[#F3F4F6]">AdGuard Home</h3>
              {isOnline ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#22C55E]/15 text-[#6EE7B7] border border-[#22C55E]/35">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                  Online
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F87171]" />
                  Offline
                </span>
              )}
            </div>
            <p className="text-xs text-[#A1A7B3] mt-0.5">
              Proteção DNS ativa e bloqueio de anúncios via proxy Nginx (/adguard-api/)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => loadData(true)}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] text-xs font-bold border border-white/[0.14] transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-white' : 'text-[#D1D5DB]'}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {/* 4 Cards de Métricas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-semibold">
            <span>Taxa de bloqueio</span>
            <Ban className="w-4 h-4 text-[#F87171]" />
          </div>
          <div className="mt-1.5">
            <span className="text-lg font-bold text-[#F87171] font-mono tabular-nums">
              {isOnline && stats ? `${stats.blocked_percentage}%` : 'N/D'}
            </span>
            <span className="text-xs text-[#A1A7B3] font-mono block mt-0.5 tabular-nums">
              {isOnline && stats ? `${stats.num_blocked_filtering} bloqueadas` : 'Sem telemetria'}
            </span>
          </div>
        </div>

        <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-semibold">
            <span>Consultas DNS</span>
            <Globe className="w-4 h-4 text-[#60A5FA]" />
          </div>
          <div className="mt-1.5">
            <span className="text-lg font-bold text-[#F3F4F6] font-mono tabular-nums">
              {isOnline && stats ? stats.num_dns_queries.toLocaleString('pt-BR') : 'N/D'}
            </span>
            <span className="text-xs text-[#A1A7B3] font-mono block mt-0.5">
              {isOnline && stats ? 'Total de requisições' : 'Sem telemetria'}
            </span>
          </div>
        </div>

        <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-semibold">
            <span>Clientes ativos</span>
            <Users className="w-4 h-4 text-[#E5E7EB]" />
          </div>
          <div className="mt-1.5">
            <span className="text-lg font-bold text-[#F3F4F6] font-mono tabular-nums">
              {isOnline && stats ? stats.top_clients.length : 'N/D'}
            </span>
            <span className="text-xs text-[#A1A7B3] font-mono block mt-0.5">
              Dispositivos na rede
            </span>
          </div>
        </div>

        <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3">
          <div className="flex items-center justify-between text-[#A1A7B3] text-xs font-semibold">
            <span>Latência média</span>
            <Server className="w-4 h-4 text-[#34D399]" />
          </div>
          <div className="mt-1.5">
            <span className="text-lg font-bold text-[#34D399] font-mono tabular-nums">
              {isOnline && stats ? `${stats.avg_processing_time_ms} ms` : 'N/D'}
            </span>
            <span className="text-xs text-[#A1A7B3] font-mono block mt-0.5">
              Tempo de resolução
            </span>
          </div>
        </div>
      </div>

      {/* Tabela de Top Bloqueados / Consultados */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 border-b border-white/[0.1] pb-2 font-mono overflow-x-auto">
          <button
            onClick={() => setActiveTab('blocked')}
            className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1 rounded-full text-xs font-bold transition-colors border cursor-pointer ${
              activeTab === 'blocked' ? 'bg-white/[0.2] text-white border-white/[0.3]' : 'bg-white/[0.05] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.1] hover:text-white'
            }`}
          >
            Mais bloqueados ({stats?.top_blocked_domains.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('queried')}
            className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1 rounded-full text-xs font-bold transition-colors border cursor-pointer ${
              activeTab === 'queried' ? 'bg-white/[0.2] text-white border-white/[0.3]' : 'bg-white/[0.05] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.1] hover:text-white'
            }`}
          >
            Mais consultados ({stats?.top_queried_domains.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('clients')}
            className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1 rounded-full text-xs font-bold transition-colors border cursor-pointer ${
              activeTab === 'clients' ? 'bg-white/[0.2] text-white border-white/[0.3]' : 'bg-white/[0.05] text-[#A1A7B3] border-white/[0.12] hover:bg-white/[0.1] hover:text-white'
            }`}
          >
            Clientes ({stats?.top_clients.length || 0})
          </button>
        </div>

        <div className="divide-y divide-white/[0.08] max-h-56 overflow-y-auto font-mono text-xs">
          {!isOnline || !stats ? (
            <div className="py-6 text-center text-[#A1A7B3]">
              AdGuard Home offline
            </div>
          ) : activeTab === 'blocked' ? (
            stats.top_blocked_domains.slice(0, 6).map((item, idx) => (
              <div key={item.domain + idx} className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#F3F4F6] font-semibold truncate min-w-0 pr-2">{idx + 1}. {item.domain}</span>
                <span className="text-[#F87171] font-bold tabular-nums shrink-0">{item.count}</span>
              </div>
            ))
          ) : activeTab === 'queried' ? (
            stats.top_queried_domains.slice(0, 6).map((item, idx) => (
              <div key={item.domain + idx} className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#F3F4F6] font-semibold truncate min-w-0 pr-2">{idx + 1}. {item.domain}</span>
                <span className="text-[#60A5FA] font-bold tabular-nums shrink-0">{item.count}</span>
              </div>
            ))
          ) : (
            stats.top_clients.slice(0, 6).map((client, idx) => (
              <div key={client.ip + idx} className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#F3F4F6] font-semibold truncate min-w-0">{client.ip}</span>
                <span className="text-[#34D399] font-bold tabular-nums shrink-0">{client.count} ({client.percentage}%)</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
