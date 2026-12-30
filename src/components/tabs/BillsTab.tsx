import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet, Plus, Calendar, CheckCircle2, AlertCircle, Clock, Trash2, Pencil, X,
  Filter, TrendingDown, Repeat, BadgeDollarSign, RefreshCw, Loader2, ChevronLeft,
  ChevronRight, PiggyBank, Target, CalendarDays, BarChart3, Settings2, ReceiptText
} from 'lucide-react';
import { getAuthHeaders } from '../../services/authService';

type BillType = 'fixed' | 'variable';
type BillStatus = 'pending' | 'paid' | 'overdue';
type DueRule = 'fixed_day' | 'fifth_business_day';

interface BillItem {
  id: string;
  name: string;
  category: string;
  type: BillType;
  amount: number;
  dueDate: string;
  dueDay?: number;
  dueRule?: DueRule;
  status: BillStatus;
  notes?: string;
  recurrence?: 'monthly' | 'once';
  isTemplate?: boolean;
  templateId?: string | null;
  monthRef?: string;
  createdAt?: string;
  updatedAt?: string;
  paidAt?: string | null;
  paidDate?: string | null;
}

interface MonthSummary {
  month: string;
  total: number;
  paid: number;
  pending: number;
  overdue: number;
  remainingToPay: number;
  nextDue: BillItem[];
  counts: { total: number; paid: number; pending: number; overdue: number };
}

interface FinanceSettings {
  monthlyIncome: number;
  initialBalance: number;
  updatedAt?: string;
}

interface BillsResponse {
  month: string;
  items: BillItem[];
  summary: MonthSummary;
  settings: FinanceSettings;
}

interface HistoryItem { month: string; total: number; paid: number; pending: number; overdue: number; count: number; }

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Accept': 'application/json', ...(getAuthHeaders() as any), ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

const fmtBRL = (n: number) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pad2 = (n: number) => String(n).padStart(2, '0');
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const monthNow = () => todayISO().slice(0, 7);
const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};
const addMonths = (ym: string, delta: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m - 1) + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
};
const daysInMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
const firstWeekday = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).getDay(); // 0=Sun
};

function statusLabel(status: BillStatus) {
  if (status === 'paid') return 'Pago';
  if (status === 'overdue') return 'Atrasado';
  return 'Pendente';
}
function statusBadge(status: BillStatus) {
  if (status === 'paid') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  if (status === 'overdue') return 'bg-red-500/15 text-red-300 border-red-500/30';
  return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
}
function statusIcon(status: BillStatus) {
  if (status === 'paid') return <CheckCircle2 className="w-3.5 h-3.5" />;
  if (status === 'overdue') return <AlertCircle className="w-3.5 h-3.5" />;
  return <Clock className="w-3.5 h-3.5" />;
}

const emptyForm = () => ({
  name: '',
  category: '',
  amount: '',
  type: 'fixed' as BillType,
  recurrence: 'monthly' as 'monthly' | 'once',
  dueRule: 'fixed_day' as DueRule,
  dueDay: '1',
  dueDate: todayISO(),
  status: 'pending' as BillStatus,
  paidDate: todayISO(),
  notes: '',
});

export const BillsTab: React.FC = () => {
  const [month, setMonth] = useState(monthNow());
  const [items, setItems] = useState<BillItem[]>([]);
  const [summary, setSummary] = useState<MonthSummary | null>(null);
  const [settings, setSettings] = useState<FinanceSettings>({ monthlyIncome: 0, initialBalance: 0 });
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [filter, setFilter] = useState<'all' | BillStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | BillType>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [view, setView] = useState<'list' | 'calendar' | 'history'>('list');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<BillItem | null>(null);
  const [form, setForm] = useState(emptyForm());
  const [showSettings, setShowSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState({ monthlyIncome: '', initialBalance: '' });
  const [payModal, setPayModal] = useState<BillItem | null>(null);
  const [payDate, setPayDate] = useState(todayISO());

  const load = async (m = month) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<BillsResponse>(`/api/bills?month=${encodeURIComponent(m)}&format=full`);
      setItems(Array.isArray(data.items) ? data.items : []);
      setSummary(data.summary || null);
      setSettings(data.settings || { monthlyIncome: 0, initialBalance: 0 });
      setSettingsForm({
        monthlyIncome: data.settings?.monthlyIncome ? String(data.settings.monthlyIncome) : '',
        initialBalance: data.settings?.initialBalance ? String(data.settings.initialBalance) : '',
      });
    } catch (e: any) {
      setError(e?.message || 'Falha ao carregar contas');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await apiJson<{ items: HistoryItem[] }>('/api/bills/history?months=6');
      setHistory(Array.isArray(res.items) ? res.items : []);
    } catch { setHistory([]); }
  };

  useEffect(() => { load(month); }, [month]);
  useEffect(() => { loadHistory(); }, [month, items.length]);

  const filtered = useMemo(() => {
    return items.filter(i => {
      if (filter !== 'all' && i.status !== filter) return false;
      if (typeFilter !== 'all' && i.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && i.category !== categoryFilter) return false;
      return true;
    });
  }, [items, filter, typeFilter, categoryFilter]);

  const categories = useMemo(() => Array.from(new Set(items.map(i => i.category).filter(Boolean))).sort(), [items]);

  const totals = useMemo(() => {
    const total = summary?.total ?? items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const paid = summary?.paid ?? items.filter(i => i.status === 'paid').reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const remaining = summary?.remainingToPay ?? Math.max(0, total - paid);
    const overdue = summary?.overdue ?? items.filter(i => i.status === 'overdue').reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const pending = summary?.pending ?? items.filter(i => i.status === 'pending').reduce((s, i) => s + (Number(i.amount) || 0), 0);
    return { total, paid, remaining, overdue, pending };
  }, [items, summary]);

  const availableBalance = useMemo(() => {
    const income = Number(settings.monthlyIncome) || 0;
    const initial = Number(settings.initialBalance) || 0;
    if (!income && !initial) return null;
    return income + initial - totals.paid;
  }, [settings, totals.paid]);

  const openCreate = () => {
    setEditing(null);
    const f = emptyForm();
    f.dueDate = `${month}-${pad2(Math.min(new Date().getDate(), daysInMonth(month)))}`;
    setForm(f);
    setShowModal(true);
  };

  const openEdit = (b: BillItem) => {
    setEditing(b);
    setForm({
      name: b.name,
      category: b.category,
      amount: String(b.amount ?? ''),
      type: b.type,
      recurrence: b.recurrence || 'monthly',
      dueRule: b.dueRule || 'fixed_day',
      dueDay: String(b.dueDay || Number((b.dueDate || '').slice(8, 10)) || 1),
      dueDate: b.dueDate?.slice(0, 10) || todayISO(),
      status: b.status === 'paid' ? 'paid' : 'pending',
      paidDate: b.paidDate?.slice(0, 10) || todayISO(),
      notes: b.notes || '',
    });
    setShowModal(true);
  };

  const save = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const amount = Number(String(form.amount).replace(',', '.')) || 0;
      const payload: any = {
        name: form.name.trim(),
        category: form.category.trim() || 'Geral',
        amount,
        type: form.type,
        recurrence: form.recurrence,
        dueRule: form.dueRule,
        dueDay: Number(form.dueDay) || 1,
        dueDate: form.recurrence === 'once' ? form.dueDate : `${month}-${pad2(Math.min(Number(form.dueDay) || 1, daysInMonth(month)))}`,
        monthRef: month,
        status: form.status,
        paidDate: form.status === 'paid' ? form.paidDate : null,
        notes: form.notes.trim(),
      };
      if (form.dueRule === 'fifth_business_day') payload.dueDay = 5;
      const saved = editing
        ? await apiJson<BillItem>(`/api/bills/${encodeURIComponent(editing.id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        : await apiJson<BillItem>('/api/bills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      setShowModal(false);
      setEditing(null);
      await load(month);
      // If created monthly template, instance is returned; ensure list refreshed
      if (!editing && saved?.templateId) { /* ok */ }
    } catch (e: any) {
      setError(e?.message || 'Falha ao salvar conta');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (b: BillItem) => {
    if (!window.confirm(`Remover "${b.name}"?${b.recurrence === 'monthly' ? ' Isso remove também as próximas ocorrências desta conta fixa.' : ''}`)) return;
    try {
      await apiJson(`/api/bills/${encodeURIComponent(b.id)}`, { method: 'DELETE' });
      await load(month);
    } catch (e: any) { setError(e?.message || 'Falha ao remover'); }
  };

  const markPaid = async (b: BillItem, date: string) => {
    try {
      await apiJson(`/api/bills/${encodeURIComponent(b.id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'paid', paidDate: date }),
      });
      setPayModal(null);
      await load(month);
    } catch (e: any) { setError(e?.message || 'Falha ao marcar pagamento'); }
  };

  const markPending = async (b: BillItem) => {
    try {
      await apiJson(`/api/bills/${encodeURIComponent(b.id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'pending', paidDate: null }),
      });
      await load(month);
    } catch (e: any) { setError(e?.message || 'Falha ao atualizar status'); }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      const payload = {
        monthlyIncome: Number(String(settingsForm.monthlyIncome).replace(',', '.')) || 0,
        initialBalance: Number(String(settingsForm.initialBalance).replace(',', '.')) || 0,
      };
      const next = await apiJson<FinanceSettings>('/api/bills/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      setSettings(next);
      setShowSettings(false);
    } catch (e: any) { setError(e?.message || 'Falha ao salvar configurações'); }
    finally { setSaving(false); }
  };

  const calendarDays = useMemo(() => {
    const dim = daysInMonth(month);
    const first = firstWeekday(month);
    const cells: Array<{ day: number | null; date?: string; items: BillItem[] }> = [];
    for (let i = 0; i < first; i++) cells.push({ day: null, items: [] });
    for (let day = 1; day <= dim; day++) {
      const date = `${month}-${pad2(day)}`;
      cells.push({ day, date, items: items.filter(b => b.dueDate === date) });
    }
    while (cells.length % 7 !== 0) cells.push({ day: null, items: [] });
    return cells;
  }, [month, items]);

  const historyMax = Math.max(1, ...history.map(h => Math.max(h.total, h.paid, h.pending + h.overdue)));

  return (
    <div className="space-y-5 sm:space-y-6 pb-4">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
              <Wallet className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold font-title text-[#F3F4F6] tracking-tight">Contas a Pagar</h1>
              <p className="text-xs sm:text-sm text-[#A1A7B3]">Controle mensal de contas fixas, variáveis, vencimentos e pagamentos.</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white/[0.05] border border-white/[0.12] rounded-xl p-1">
            <button onClick={() => setMonth(m => addMonths(m, -1))} className="w-9 h-9 rounded-lg hover:bg-white/[0.08] text-[#D1D5DB] flex items-center justify-center cursor-pointer"><ChevronLeft className="w-4 h-4" /></button>
            <div className="px-3 min-w-[170px] text-center">
              <div className="text-sm font-bold text-[#F3F4F6] capitalize">{monthLabel(month)}</div>
              <div className="text-[10px] text-[#8B909A]">{month}</div>
            </div>
            <button onClick={() => setMonth(m => addMonths(m, 1))} className="w-9 h-9 rounded-lg hover:bg-white/[0.08] text-[#D1D5DB] flex items-center justify-center cursor-pointer"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <button onClick={() => setMonth(monthNow())} className="min-h-[42px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-xs font-bold text-[#D1D5DB] cursor-pointer">Mês atual</button>
          <button onClick={() => { load(month); loadHistory(); }} className="min-h-[42px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-[#D1D5DB] cursor-pointer" title="Atualizar"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
          <button onClick={() => setShowSettings(true)} className="min-h-[42px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-[#D1D5DB] cursor-pointer inline-flex items-center gap-2 text-xs font-bold"><Settings2 className="w-4 h-4" /> Renda/Saldo</button>
          <button onClick={openCreate} className="min-h-[42px] px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors"><Plus className="w-4 h-4" /> Nova conta</button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

      <div className="grid grid-cols-2 xl:grid-cols-6 gap-3">
        <StatCard icon={<BadgeDollarSign className="w-4 h-4 text-[#E5E7EB]" />} label="Total do mês" value={fmtBRL(totals.total)} />
        <StatCard icon={<CheckCircle2 className="w-4 h-4 text-emerald-400" />} label="Pago" value={fmtBRL(totals.paid)} tone="emerald" />
        <StatCard icon={<Clock className="w-4 h-4 text-amber-400" />} label="Pendente" value={fmtBRL(totals.pending)} tone="amber" />
        <StatCard icon={<AlertCircle className="w-4 h-4 text-red-400" />} label="Atrasado" value={fmtBRL(totals.overdue)} tone="red" />
        <StatCard icon={<Target className="w-4 h-4 text-cyan-400" />} label="Falta quitar" value={fmtBRL(totals.remaining)} tone="cyan" />
        <StatCard icon={<PiggyBank className="w-4 h-4 text-violet-400" />} label="Saldo disponível" value={availableBalance === null ? 'Definir renda' : fmtBRL(availableBalance)} tone="violet" sub={availableBalance === null ? 'Cadastre renda/saldo inicial' : `Renda ${fmtBRL(settings.monthlyIncome)} - pagos`} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-2xl bg-[#14171C]/70 border border-white/[0.1] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="flex bg-white/[0.05] border border-white/[0.1] rounded-xl p-1">
                {([
                  { id: 'list', label: 'Lista', icon: ReceiptText },
                  { id: 'calendar', label: 'Calendário', icon: CalendarDays },
                  { id: 'history', label: 'Histórico', icon: BarChart3 },
                ] as const).map(t => {
                  const Icon = t.icon;
                  const active = view === t.id;
                  return (
                    <button key={t.id} onClick={() => setView(t.id)} className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${active ? 'bg-white/[0.14] text-white' : 'text-[#A1A7B3] hover:text-white hover:bg-white/[0.06]'}`}>
                      <Icon className="w-3.5 h-3.5" /> {t.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-[#8B909A]">{filtered.length} item(ns)</span>
            </div>

            {view === 'list' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Filter className="w-3.5 h-3.5 text-[#8B909A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)} className="min-h-[36px] pl-8 pr-3 rounded-lg bg-white/[0.05] border border-white/[0.12] text-xs text-[#D1D5DB]">
                    <option value="all">Todas categorias</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as any)} className="min-h-[36px] px-3 rounded-lg bg-white/[0.05] border border-white/[0.12] text-xs text-[#D1D5DB]">
                  <option value="all">Fixa + variável</option>
                  <option value="fixed">Só fixas</option>
                  <option value="variable">Só variáveis</option>
                </select>
                <select value={filter} onChange={e => setFilter(e.target.value as any)} className="min-h-[36px] px-3 rounded-lg bg-white/[0.05] border border-white/[0.12] text-xs text-[#D1D5DB]">
                  <option value="all">Todos status</option>
                  <option value="pending">Pendentes</option>
                  <option value="overdue">Atrasadas</option>
                  <option value="paid">Pagas</option>
                </select>
              </div>
            )}
          </div>

          {loading ? (
            <div className="py-14 flex items-center justify-center text-[#A1A7B3] gap-2"><Loader2 className="w-5 h-5 animate-spin" /> Carregando contas...</div>
          ) : view === 'calendar' ? (
            <div>
              <div className="grid grid-cols-7 gap-2 mb-2">
                {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => (
                  <div key={d} className="text-[11px] font-bold text-[#8B909A] text-center py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {calendarDays.map((cell, idx) => {
                  const isToday = cell.date === todayISO();
                  return (
                    <div key={idx} className={`min-h-[96px] rounded-xl border p-2 ${cell.day ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-transparent border-transparent'} ${isToday ? 'ring-1 ring-cyan-400/40 border-cyan-400/30' : ''}`}>
                      {cell.day && (
                        <>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className={`text-xs font-bold ${isToday ? 'text-cyan-300' : 'text-[#D1D5DB]'}`}>{cell.day}</span>
                            {cell.items.length > 0 && <span className="text-[10px] text-[#8B909A]">{cell.items.length}</span>}
                          </div>
                          <div className="space-y-1">
                            {cell.items.slice(0, 3).map(b => (
                              <button key={b.id} onClick={() => openEdit(b)} className={`w-full text-left px-1.5 py-1 rounded-md border text-[10px] leading-tight truncate cursor-pointer ${statusBadge(b.status)}`} title={`${b.name} - ${fmtBRL(b.amount)}`}>
                                {b.name}
                              </button>
                            ))}
                            {cell.items.length > 3 && <div className="text-[10px] text-[#8B909A] px-1">+{cell.items.length - 3} mais</div>}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#A1A7B3]">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Pago</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> Pendente</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400" /> Atrasado</span>
                <span className="ml-auto text-[#8B909A]">Regra: “5º dia útil” considera seg-sex (sem feriados).</span>
              </div>
            </div>
          ) : view === 'history' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-bold text-[#F3F4F6]">Comparação dos últimos 6 meses</p>
                  <p className="text-[11px] text-[#8B909A]">Total / Pago / Em aberto</p>
                </div>
                <div className="space-y-3">
                  {history.map(h => (
                    <div key={h.month} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#D1D5DB] font-medium capitalize">{monthLabel(h.month)}</span>
                        <span className="text-[#8B909A]">{fmtBRL(h.total)} • pago {fmtBRL(h.paid)}</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-white/[0.06] overflow-hidden flex">
                        <div className="h-full bg-emerald-500/70" style={{ width: `${(h.paid / historyMax) * 100}%` }} />
                        <div className="h-full bg-amber-500/70" style={{ width: `${((h.pending + h.overdue) / historyMax) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                  {history.length === 0 && <div className="text-sm text-[#8B909A]">Sem histórico ainda.</div>}
                </div>
              </div>

              <div className="overflow-auto rounded-xl border border-white/[0.08]">
                <table className="w-full text-sm min-w-[560px]">
                  <thead className="bg-white/[0.04] text-[#A1A7B3]">
                    <tr>
                      <th className="text-left px-3 py-2 font-semibold">Mês</th>
                      <th className="text-right px-3 py-2 font-semibold">Total</th>
                      <th className="text-right px-3 py-2 font-semibold">Pago</th>
                      <th className="text-right px-3 py-2 font-semibold">Pendente</th>
                      <th className="text-right px-3 py-2 font-semibold">Atrasado</th>
                      <th className="text-right px-3 py-2 font-semibold">Contas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map(h => (
                      <tr key={h.month} className="border-t border-white/[0.06] text-[#E5E7EB]">
                        <td className="px-3 py-2 capitalize">{monthLabel(h.month)}</td>
                        <td className="px-3 py-2 text-right">{fmtBRL(h.total)}</td>
                        <td className="px-3 py-2 text-right text-emerald-300">{fmtBRL(h.paid)}</td>
                        <td className="px-3 py-2 text-right text-amber-300">{fmtBRL(h.pending)}</td>
                        <td className="px-3 py-2 text-right text-red-300">{fmtBRL(h.overdue)}</td>
                        <td className="px-3 py-2 text-right text-[#A1A7B3]">{h.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/[0.16] bg-white/[0.03] p-8 text-center">
                  <p className="text-sm font-semibold text-[#E5E7EB]">Nenhuma conta neste filtro</p>
                  <p className="text-xs text-[#8B909A] mt-1">Cadastre uma conta fixa/variável ou ajuste os filtros.</p>
                </div>
              ) : filtered.map(b => (
                <div key={b.id} className="group rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.06] transition-colors p-3 sm:p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <button
                      onClick={() => b.status === 'paid' ? markPending(b) : setPayModal(b)}
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${b.status === 'paid' ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-white/[0.04] border-white/[0.14] text-[#9CA3AF] hover:text-emerald-300 hover:border-emerald-500/30'}`}
                      title={b.status === 'paid' ? 'Marcar como pendente' : 'Marcar como pago'}
                    >
                      {b.status === 'paid' ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-4 h-4" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`text-sm sm:text-base font-semibold truncate ${b.status === 'paid' ? 'text-[#9CA3AF] line-through' : 'text-[#F3F4F6]'}`}>{b.name}</p>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusBadge(b.status)}`}>{statusIcon(b.status)}{statusLabel(b.status)}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold bg-white/[0.05] text-[#C9CDD6] border-white/[0.12]">
                          {b.type === 'fixed' ? <Repeat className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {b.type === 'fixed' ? 'Fixa' : 'Variável'}
                        </span>
                        {b.recurrence === 'monthly' && <span className="text-[10px] px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">Mensal</span>}
                        {b.dueRule === 'fifth_business_day' && <span className="text-[10px] px-2 py-0.5 rounded-md bg-violet-500/10 text-violet-300 border border-violet-500/20">5º dia útil</span>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A1A7B3]">
                        <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Vence: {b.dueDate ? new Date(b.dueDate + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}</span>
                        <span>{b.category || 'Geral'}</span>
                        {b.paidDate && b.status === 'paid' && <span className="text-emerald-300/90">Pago em {new Date(b.paidDate + 'T00:00:00').toLocaleDateString('pt-BR')}</span>}
                        {b.notes ? <span className="truncate max-w-full sm:max-w-[340px] text-[#8B909A]">• {b.notes}</span> : null}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 sm:min-w-[220px]">
                      <div className="text-right">
                        <p className={`text-base sm:text-lg font-semibold ${b.status === 'paid' ? 'text-[#9CA3AF]' : b.status === 'overdue' ? 'text-red-300' : 'text-[#F3F4F6]'}`}>{fmtBRL(b.amount)}</p>
                        <p className="text-[10px] text-[#8B909A]">{b.recurrence === 'monthly' ? 'recorrente' : 'avulsa'}</p>
                      </div>
                      <div className="flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEdit(b)} className="w-9 h-9 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.12] text-[#D1D5DB] flex items-center justify-center cursor-pointer" title="Editar"><Pencil className="w-4 h-4" /></button>
                        <button onClick={() => remove(b)} className="w-9 h-9 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-300 flex items-center justify-center cursor-pointer" title="Remover"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl bg-[#14171C]/70 border border-white/[0.1] p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#F3F4F6]">Próximos vencimentos</h3>
              <span className="text-[11px] text-[#8B909A]">{monthLabel(month)}</span>
            </div>
            <div className="space-y-2">
              {(summary?.nextDue || []).length === 0 ? (
                <p className="text-sm text-[#8B909A]">Nenhum vencimento pendente neste mês.</p>
              ) : (summary?.nextDue || []).map(b => (
                <div key={b.id} className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.07]">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${statusBadge(b.status)}`}>{statusIcon(b.status)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-[#E5E7EB] font-medium truncate">{b.name}</p>
                    <p className="text-[11px] text-[#8B909A]">{new Date(b.dueDate + 'T00:00:00').toLocaleDateString('pt-BR')}</p>
                  </div>
                  <p className="text-sm font-bold text-[#F3F4F6]">{fmtBRL(b.amount)}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-[#14171C]/70 border border-white/[0.1] p-4 sm:p-5">
            <h3 className="text-sm font-bold text-[#F3F4F6] mb-2">Resumo rápido</h3>
            <div className="space-y-2 text-sm">
              <Row label="Contas do mês" value={String(summary?.counts.total ?? items.length)} />
              <Row label="Pagas" value={String(summary?.counts.paid ?? 0)} valueClass="text-emerald-300" />
              <Row label="Pendentes" value={String(summary?.counts.pending ?? 0)} valueClass="text-amber-300" />
              <Row label="Atrasadas" value={String(summary?.counts.overdue ?? 0)} valueClass="text-red-300" />
              <div className="pt-2 mt-2 border-t border-white/[0.08]">
                <Row label="Valor para quitar tudo" value={fmtBRL(totals.remaining)} valueClass="text-cyan-300 font-semibold" />
              </div>
            </div>
            <p className="mt-3 text-[11px] text-[#8B909A] leading-relaxed">
              Contas fixas mensais são repetidas automaticamente a cada mês. Você pode ajustar valores variáveis (água/luz) em cada mês.
            </p>
          </div>
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-auto rounded-2xl border border-white/[0.14] bg-[#14171C]/96 shadow-[0_16px_40px_rgba(0,0,0,0.45)] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-semibold font-title text-[#F3F4F6]">{editing ? 'Editar conta' : 'Nova conta'}</h2>
                <p className="text-xs text-[#A1A7B3] mt-0.5">Cadastre contas fixas/variáveis e defina vencimento e pagamento.</p>
              </div>
              <button onClick={() => setShowModal(false)} className="w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-white flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs text-[#D1D5DB] space-y-1.5 sm:col-span-2">
                <span>Nome da conta</span>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Casa, Internet, Energia..." className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6] placeholder:text-[#8B909A] focus:outline-none focus:border-white/35" />
              </label>
              <label className="text-xs text-[#D1D5DB] space-y-1.5">
                <span>Categoria</span>
                <input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="Moradia, Transporte..." className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6] placeholder:text-[#8B909A] focus:outline-none focus:border-white/35" />
              </label>
              <label className="text-xs text-[#D1D5DB] space-y-1.5">
                <span>Valor (R$)</span>
                <input value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0,00" inputMode="decimal" className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6] placeholder:text-[#8B909A] focus:outline-none focus:border-white/35" />
              </label>
              <label className="text-xs text-[#D1D5DB] space-y-1.5">
                <span>Tipo</span>
                <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as BillType }))} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]">
                  <option value="fixed">Fixa</option>
                  <option value="variable">Variável</option>
                </select>
              </label>
              <label className="text-xs text-[#D1D5DB] space-y-1.5">
                <span>Recorrência</span>
                <select value={form.recurrence} onChange={e => setForm(f => ({ ...f, recurrence: e.target.value as any }))} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]">
                  <option value="monthly">Mensal (repete todo mês)</option>
                  <option value="once">Única (avulsa)</option>
                </select>
              </label>

              {form.recurrence === 'monthly' ? (
                <>
                  <label className="text-xs text-[#D1D5DB] space-y-1.5">
                    <span>Regra de vencimento</span>
                    <select value={form.dueRule} onChange={e => setForm(f => ({ ...f, dueRule: e.target.value as DueRule }))} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]">
                      <option value="fixed_day">Dia fixo do mês</option>
                      <option value="fifth_business_day">5º dia útil</option>
                    </select>
                  </label>
                  <label className="text-xs text-[#D1D5DB] space-y-1.5">
                    <span>{form.dueRule === 'fifth_business_day' ? 'Dia (fixo em 5º dia útil)' : 'Dia do vencimento'}</span>
                    <input type="number" min={1} max={31} disabled={form.dueRule === 'fifth_business_day'} value={form.dueRule === 'fifth_business_day' ? '5' : form.dueDay} onChange={e => setForm(f => ({ ...f, dueDay: e.target.value }))} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6] disabled:opacity-60" />
                  </label>
                </>
              ) : (
                <label className="text-xs text-[#D1D5DB] space-y-1.5">
                  <span>Vencimento</span>
                  <input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]" />
                </label>
              )}

              <label className="text-xs text-[#D1D5DB] space-y-1.5">
                <span>Status</span>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as BillStatus }))} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]">
                  <option value="pending">Pendente</option>
                  <option value="paid">Pago</option>
                </select>
              </label>
              <label className="text-xs text-[#D1D5DB] space-y-1.5">
                <span>Data efetiva do pagamento</span>
                <input type="date" value={form.paidDate} disabled={form.status !== 'paid'} onChange={e => setForm(f => ({ ...f, paidDate: e.target.value }))} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6] disabled:opacity-50" />
              </label>
              <label className="text-xs text-[#D1D5DB] space-y-1.5 sm:col-span-2">
                <span>Observações (opcional)</span>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Detalhes, boleto, PIX, etc." rows={3} className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6] placeholder:text-[#8B909A] focus:outline-none focus:border-white/35 resize-y" />
              </label>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="min-h-[42px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.14] text-sm font-bold text-[#E5E7EB] cursor-pointer">Cancelar</button>
              <button onClick={save} disabled={saving || !form.name.trim()} className="min-h-[42px] px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-sm font-bold text-emerald-200 disabled:opacity-50 cursor-pointer inline-flex items-center gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {editing ? 'Salvar alterações' : 'Adicionar conta'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mark paid modal */}
      {payModal && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setPayModal(null)} />
          <div className="relative w-full max-w-md rounded-2xl border border-white/[0.14] bg-[#14171C]/96 p-5">
            <h3 className="text-base font-bold text-[#F3F4F6]">Marcar como pago</h3>
            <p className="text-sm text-[#A1A7B3] mt-1">{payModal.name} • {fmtBRL(payModal.amount)}</p>
            <label className="block mt-4 text-xs text-[#D1D5DB] space-y-1.5">
              <span>Data efetiva do pagamento</span>
              <input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]" />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setPayModal(null)} className="min-h-[40px] px-4 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm font-bold text-[#E5E7EB] cursor-pointer">Cancelar</button>
              <button onClick={() => markPaid(payModal, payDate)} className="min-h-[40px] px-4 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-sm font-bold text-emerald-200 cursor-pointer">Confirmar pagamento</button>
            </div>
          </div>
        </div>
      )}

      {/* Settings modal */}
      {showSettings && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setShowSettings(false)} />
          <div className="relative w-full max-w-md rounded-2xl border border-white/[0.14] bg-[#14171C]/96 p-5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="text-base font-bold text-[#F3F4F6]">Renda e saldo</h3>
              <button onClick={() => setShowSettings(false)} className="w-9 h-9 rounded-lg bg-white/[0.06] border border-white/[0.12] text-white flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-[#A1A7B3] mb-4">Usado para calcular o “Saldo disponível” no dashboard.</p>
            <div className="space-y-3">
              <label className="block text-xs text-[#D1D5DB] space-y-1.5">
                <span>Renda mensal (R$)</span>
                <input value={settingsForm.monthlyIncome} onChange={e => setSettingsForm(f => ({ ...f, monthlyIncome: e.target.value }))} inputMode="decimal" placeholder="0,00" className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]" />
              </label>
              <label className="block text-xs text-[#D1D5DB] space-y-1.5">
                <span>Saldo inicial disponível (R$)</span>
                <input value={settingsForm.initialBalance} onChange={e => setSettingsForm(f => ({ ...f, initialBalance: e.target.value }))} inputMode="decimal" placeholder="0,00" className="w-full min-h-[42px] px-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6]" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setShowSettings(false)} className="min-h-[40px] px-4 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm font-bold text-[#E5E7EB] cursor-pointer">Cancelar</button>
              <button onClick={saveSettings} disabled={saving} className="min-h-[40px] px-4 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-sm font-bold text-emerald-200 cursor-pointer disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function StatCard({ icon, label, value, tone = 'default', sub }: { icon: React.ReactNode; label: string; value: string; tone?: 'default' | 'emerald' | 'amber' | 'red' | 'cyan' | 'violet'; sub?: string }) {
  const toneMap: Record<string, string> = {
    default: 'bg-white/[0.05] border-white/[0.12]',
    emerald: 'bg-emerald-500/[0.08] border-emerald-500/20',
    amber: 'bg-amber-500/[0.08] border-amber-500/20',
    red: 'bg-red-500/[0.08] border-red-500/20',
    cyan: 'bg-cyan-500/[0.08] border-cyan-500/20',
    violet: 'bg-violet-500/[0.08] border-violet-500/20',
  };
  return (
    <div className={`rounded-xl border p-3.5 ${toneMap[tone]}`}>
      <div className="flex items-center gap-2 text-[#A1A7B3] mb-2">
        {icon}
        <span className="text-[11px] font-medium leading-tight">{label}</span>
      </div>
      <p className="text-lg sm:text-xl font-semibold text-[#F3F4F6] tracking-tight leading-tight">{value}</p>
      {sub ? <p className="mt-1 text-[10px] text-[#8B909A] leading-snug">{sub}</p> : null}
    </div>
  );
}

function Row({ label, value, valueClass = 'text-[#F3F4F6]' }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[#A1A7B3]">{label}</span>
      <span className={`font-semibold ${valueClass}`}>{value}</span>
    </div>
  );
}
