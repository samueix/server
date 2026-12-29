import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type BillType = 'fixed' | 'variable';
export type BillStatus = 'pending' | 'paid' | 'overdue';
export type DueRule = 'fixed_day' | 'fifth_business_day';

export interface BillItem {
  id: string;
  name: string;
  category: string;
  type: BillType;
  amount: number;
  dueDate: string; // YYYY-MM-DD (concrete date)
  dueDay?: number; // 1-31 for fixed-day monthly rules
  dueRule?: DueRule;
  status: BillStatus;
  notes?: string;
  recurrence?: 'monthly' | 'once';
  isTemplate?: boolean;
  templateId?: string | null;
  monthRef?: string; // YYYY-MM
  createdAt: string;
  updatedAt?: string;
  paidAt?: string | null;
  paidDate?: string | null; // YYYY-MM-DD
}

export interface FinanceSettings {
  monthlyIncome: number;
  initialBalance: number;
  updatedAt?: string;
}

export interface MonthSummary {
  month: string; // YYYY-MM
  total: number;
  paid: number;
  pending: number;
  overdue: number;
  remainingToPay: number;
  nextDue: BillItem[];
  counts: { total: number; paid: number; pending: number; overdue: number };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'bills.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'finance-settings.json');
const SUPPRESSED_FILE = path.join(DATA_DIR, 'bills-suppressed.json');

type SuppressedInstances = Record<string, string[]>;

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, '[]', 'utf-8');
  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ monthlyIncome: 0, initialBalance: 0 }, null, 2), 'utf-8');
  }
}

function readSuppressed(): SuppressedInstances {
  ensure();
  try {
    const raw = fs.readFileSync(SUPPRESSED_FILE, 'utf-8');
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const out: SuppressedInstances = {};
    for (const [templateId, months] of Object.entries(data)) {
      if (Array.isArray(months)) out[templateId] = months.filter((m): m is string => typeof m === 'string');
    }
    return out;
  } catch {
    return {};
  }
}

function writeSuppressed(data: SuppressedInstances) {
  ensure();
  const tmp = SUPPRESSED_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, SUPPRESSED_FILE);
}

function readAll(): BillItem[] {
  ensure();
  try {
    const raw = fs.readFileSync(FILE, 'utf-8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeAll(items: BillItem[]) {
  ensure();
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf-8');
  fs.renameSync(tmp, FILE);
}

export function getFinanceSettings(): FinanceSettings {
  ensure();
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf-8');
    const d = JSON.parse(raw);
    return {
      monthlyIncome: Math.max(0, Number(d?.monthlyIncome) || 0),
      initialBalance: Number(d?.initialBalance) || 0,
      updatedAt: d?.updatedAt,
    };
  } catch {
    return { monthlyIncome: 0, initialBalance: 0 };
  }
}

export function saveFinanceSettings(patch: Partial<FinanceSettings>): FinanceSettings {
  const current = getFinanceSettings();
  const next: FinanceSettings = {
    monthlyIncome: patch.monthlyIncome !== undefined ? Math.max(0, Number(patch.monthlyIncome) || 0) : current.monthlyIncome,
    initialBalance: patch.initialBalance !== undefined ? (Number(patch.initialBalance) || 0) : current.initialBalance,
    updatedAt: new Date().toISOString(),
  };
  ensure();
  const tmp = SETTINGS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmp, SETTINGS_FILE);
  return next;
}

function pad(n: number) { return String(n).padStart(2, '0'); }
function toMonthRef(dateStr: string): string { return String(dateStr || '').slice(0, 7); }
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function currentMonthRef() { return todayStr().slice(0, 7); }

function isBusinessDay(d: Date) {
  const day = d.getDay();
  return day !== 0 && day !== 6;
}

export function fifthBusinessDayOfMonth(monthRef: string): string {
  const [y, m] = monthRef.split('-').map(Number);
  if (!y || !m) return `${monthRef}-01`;
  let count = 0;
  for (let day = 1; day <= 31; day++) {
    const dt = new Date(y, m - 1, day);
    if (dt.getMonth() !== m - 1) break;
    if (isBusinessDay(dt)) {
      count++;
      if (count === 5) return `${y}-${pad(m)}-${pad(day)}`;
    }
  }
  return `${y}-${pad(m)}-05`;
}

function clampDay(year: number, month1: number, day: number) {
  const max = new Date(year, month1, 0).getDate();
  return Math.min(Math.max(1, day), max);
}

export function resolveDueDate(monthRef: string, dueDay?: number, dueRule?: DueRule, fallbackDueDate?: string): string {
  const [y, m] = monthRef.split('-').map(Number);
  if (dueRule === 'fifth_business_day') return fifthBusinessDayOfMonth(monthRef);
  if (dueDay && y && m) {
    const d = clampDay(y, m, dueDay);
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  if (fallbackDueDate) {
    const fd = String(fallbackDueDate).slice(0, 10);
    if (fd.slice(0, 7) === monthRef) return fd;
    // keep same day in target month when possible
    const day = Number(fd.slice(8, 10)) || 1;
    if (y && m) return `${y}-${pad(m)}-${pad(clampDay(y, m, day))}`;
    return fd;
  }
  return `${monthRef}-01`;
}

function normalizeStatus(item: BillItem, now = todayStr()): BillStatus {
  if (item.status === 'paid') return 'paid';
  return item.dueDate < now ? 'overdue' : 'pending';
}

function normalizeItem(raw: any): BillItem {
  const now = new Date().toISOString();
  const dueDate = String(raw?.dueDate || '').slice(0, 10) || todayStr();
  const dueRule: DueRule | undefined = raw?.dueRule === 'fifth_business_day' ? 'fifth_business_day' : (raw?.dueRule === 'fixed_day' ? 'fixed_day' : undefined);
  const dueDay = raw?.dueDay != null ? Math.max(1, Math.min(31, Number(raw.dueDay) || 1)) : (dueRule === 'fifth_business_day' ? 5 : (Number(dueDate.slice(8, 10)) || undefined));
  const recurrence = raw?.recurrence === 'once' ? 'once' : 'monthly';
  const isTemplate = Boolean(raw?.isTemplate) || (recurrence === 'monthly' && !raw?.monthRef && !raw?.templateId && raw?.isTemplate !== false && raw?.templateId !== undefined ? true : Boolean(raw?.isTemplate));
  const item: BillItem = {
    id: String(raw?.id || crypto.randomUUID()),
    name: String(raw?.name || 'Conta sem nome').trim() || 'Conta sem nome',
    category: String(raw?.category || 'Geral').trim() || 'Geral',
    type: raw?.type === 'variable' ? 'variable' : 'fixed',
    amount: Math.max(0, Number(raw?.amount) || 0),
    dueDate,
    dueDay,
    dueRule: dueRule || (recurrence === 'monthly' ? 'fixed_day' : undefined),
    status: raw?.status === 'paid' ? 'paid' : 'pending',
    notes: String(raw?.notes || '').trim(),
    recurrence,
    isTemplate,
    templateId: raw?.templateId ?? null,
    monthRef: raw?.monthRef || (isTemplate ? undefined : toMonthRef(dueDate)),
    createdAt: String(raw?.createdAt || now),
    updatedAt: String(raw?.updatedAt || raw?.createdAt || now),
    paidAt: raw?.paidAt || null,
    paidDate: raw?.paidDate || (raw?.paidAt ? String(raw.paidAt).slice(0, 10) : null),
  };
  if (!item.isTemplate) item.status = normalizeStatus(item);
  return item;
}

function seedIfNeeded(items: BillItem[]): BillItem[] {
  if (items.length > 0) return items;
  const now = new Date().toISOString();
  const mk = (p: Partial<BillItem>): BillItem => normalizeItem({
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    recurrence: 'monthly',
    isTemplate: true,
    status: 'pending',
    ...p,
  });
  return [
    mk({ name: 'Casa', category: 'Moradia', type: 'fixed', amount: 800, dueDay: 5, dueRule: 'fifth_business_day', dueDate: fifthBusinessDayOfMonth(currentMonthRef()), notes: 'Vence no 5º dia útil' }),
    mk({ name: 'Parcela da moto', category: 'Transporte', type: 'fixed', amount: 0, dueDay: 15, dueRule: 'fixed_day', dueDate: resolveDueDate(currentMonthRef(), 15, 'fixed_day'), notes: 'Valor pendente de definição' }),
    mk({ name: 'Seguro da moto', category: 'Transporte', type: 'fixed', amount: 106, dueDay: 20, dueRule: 'fixed_day', dueDate: resolveDueDate(currentMonthRef(), 20, 'fixed_day'), notes: 'Despesa separada da parcela da moto' }),
    mk({ name: 'Energia elétrica', category: 'Moradia', type: 'variable', amount: 100, dueDay: 20, dueRule: 'fixed_day', dueDate: resolveDueDate(currentMonthRef(), 20, 'fixed_day'), notes: 'Média mensal (valor pode variar)' }),
    mk({ name: 'Água', category: 'Moradia', type: 'variable', amount: 150, dueDay: 22, dueRule: 'fixed_day', dueDate: resolveDueDate(currentMonthRef(), 22, 'fixed_day'), notes: 'Média mensal (valor pode variar)' }),
    mk({ name: 'Internet NET', category: 'Serviços', type: 'fixed', amount: 100, dueDay: 25, dueRule: 'fixed_day', dueDate: resolveDueDate(currentMonthRef(), 25, 'fixed_day'), notes: '' }),
  ];
}

function ensureSeeded(): BillItem[] {
  const items = readAll().map(normalizeItem);
  if (items.length === 0) {
    const seeded = seedIfNeeded(items);
    writeAll(seeded);
    return seeded;
  }
  // migrate old monthly items (without template/instance model) into templates
  let changed = false;
  for (const it of items) {
    if (it.recurrence === 'monthly' && !it.isTemplate && !it.templateId) {
      // old-style monthly concrete item -> convert to template
      it.isTemplate = true;
      it.monthRef = undefined;
      it.dueRule = it.dueRule || (it.name.toLowerCase().includes('casa') && (it.dueDay === 5) ? 'fifth_business_day' : 'fixed_day');
      if (!it.dueDay) it.dueDay = Number(it.dueDate.slice(8, 10)) || 1;
      changed = true;
    }
    if (it.status !== 'paid') {
      const ns = normalizeStatus(it);
      if (ns !== it.status) { it.status = ns; changed = true; }
    }
  }
  if (changed) writeAll(items);
  return items;
}

export function ensureMonthInstances(monthRef: string): BillItem[] {
  const items = ensureSeeded();
  const suppressed = readSuppressed();
  const templates = items.filter(i => i.isTemplate && i.recurrence === 'monthly');
  let changed = false;
  for (const tpl of templates) {
    const exists = items.find(i => !i.isTemplate && i.templateId === tpl.id && i.monthRef === monthRef);
    const wasDeleted = (suppressed[tpl.id] || []).includes(monthRef);
    if (!exists && !wasDeleted) {
      const dueDate = resolveDueDate(monthRef, tpl.dueDay, tpl.dueRule, tpl.dueDate);
      const inst: BillItem = {
        id: crypto.randomUUID(),
        name: tpl.name,
        category: tpl.category,
        type: tpl.type,
        amount: tpl.amount,
        dueDate,
        dueDay: tpl.dueDay,
        dueRule: tpl.dueRule,
        status: 'pending',
        notes: tpl.notes || '',
        recurrence: 'monthly',
        isTemplate: false,
        templateId: tpl.id,
        monthRef,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        paidAt: null,
        paidDate: null,
      };
      inst.status = normalizeStatus(inst);
      items.push(inst);
      changed = true;
    }
  }
  if (changed) writeAll(items);
  return items;
}

export function listBillsForMonth(monthRef?: string): { month: string; items: BillItem[]; summary: MonthSummary; settings: FinanceSettings } {
  const month = (monthRef && /^\d{4}-\d{2}$/.test(monthRef)) ? monthRef : currentMonthRef();
  const all = ensureMonthInstances(month);
  const items = all
    .filter(i => !i.isTemplate && (i.monthRef === month || toMonthRef(i.dueDate) === month))
    .map(i => ({ ...i, status: normalizeStatus(i) }))
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '') || a.name.localeCompare(b.name));

  // persist status normalization for overdue transitions
  const byId = new Map(items.map(i => [i.id, i]));
  let changed = false;
  for (const it of all) {
    const norm = byId.get(it.id);
    if (norm && it.status !== norm.status) { it.status = norm.status; changed = true; }
  }
  if (changed) writeAll(all);

  const total = items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const paidItems = items.filter(i => i.status === 'paid');
  const overdueItems = items.filter(i => i.status === 'overdue');
  const pendingItems = items.filter(i => i.status === 'pending');
  const paid = paidItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const pending = pendingItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const overdue = overdueItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const remainingToPay = Math.max(0, total - paid);
  const nextDue = items.filter(i => i.status !== 'paid').sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0, 5);
  const summary: MonthSummary = {
    month,
    total,
    paid,
    pending,
    overdue,
    remainingToPay,
    nextDue,
    counts: { total: items.length, paid: paidItems.length, pending: pendingItems.length, overdue: overdueItems.length },
  };
  return { month, items, summary, settings: getFinanceSettings() };
}

export function listBills(): BillItem[] {
  return ensureSeeded().sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
}

export function createBill(input: Partial<BillItem>): BillItem {
  const now = new Date().toISOString();
  const items = ensureSeeded();
  const recurrence = input.recurrence === 'once' ? 'once' : 'monthly';
  const dueRule: DueRule | undefined = input.dueRule === 'fifth_business_day' ? 'fifth_business_day' : (input.dueRule === 'fixed_day' ? 'fixed_day' : undefined);
  const dueDateRaw = String(input.dueDate || '').slice(0, 10) || todayStr();
  const monthRef = input.monthRef || toMonthRef(dueDateRaw) || currentMonthRef();
  const dueDay = input.dueDay != null ? Math.max(1, Math.min(31, Number(input.dueDay) || 1)) : (dueRule === 'fifth_business_day' ? 5 : (Number(dueDateRaw.slice(8,10)) || 1));
  const resolvedDueDate = resolveDueDate(monthRef, dueDay, dueRule || 'fixed_day', dueDateRaw);

  if (recurrence === 'monthly') {
    // create template + ensure current/target month instance
    const template: BillItem = {
      id: crypto.randomUUID(),
      name: String(input.name || '').trim() || 'Conta sem nome',
      category: String(input.category || 'Geral').trim() || 'Geral',
      type: input.type === 'variable' ? 'variable' : 'fixed',
      amount: Math.max(0, Number(input.amount) || 0),
      dueDate: resolvedDueDate,
      dueDay,
      dueRule: dueRule || 'fixed_day',
      status: 'pending',
      notes: String(input.notes || '').trim(),
      recurrence: 'monthly',
      isTemplate: true,
      templateId: null,
      monthRef: undefined,
      createdAt: now,
      updatedAt: now,
      paidAt: null,
      paidDate: null,
    };
    items.push(template);
    // create instance for requested month
    const instance: BillItem = {
      ...template,
      id: crypto.randomUUID(),
      isTemplate: false,
      templateId: template.id,
      monthRef,
      dueDate: resolveDueDate(monthRef, dueDay, template.dueRule, dueDateRaw),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      paidAt: null,
      paidDate: null,
    };
    if (input.status === 'paid') {
      instance.status = 'paid';
      instance.paidDate = String(input.paidDate || todayStr()).slice(0, 10);
      instance.paidAt = input.paidAt || new Date().toISOString();
    } else {
      instance.status = normalizeStatus(instance);
    }
    items.push(instance);
    writeAll(items);
    return instance;
  }

  const item: BillItem = {
    id: crypto.randomUUID(),
    name: String(input.name || '').trim() || 'Conta sem nome',
    category: String(input.category || 'Geral').trim() || 'Geral',
    type: input.type === 'variable' ? 'variable' : 'fixed',
    amount: Math.max(0, Number(input.amount) || 0),
    dueDate: dueDateRaw,
    dueDay,
    dueRule: dueRule || 'fixed_day',
    status: input.status === 'paid' ? 'paid' : 'pending',
    notes: String(input.notes || '').trim(),
    recurrence: 'once',
    isTemplate: false,
    templateId: null,
    monthRef,
    createdAt: now,
    updatedAt: now,
    paidAt: input.status === 'paid' ? (input.paidAt || now) : null,
    paidDate: input.status === 'paid' ? String(input.paidDate || todayStr()).slice(0, 10) : null,
  };
  item.status = normalizeStatus(item);
  items.push(item);
  writeAll(items);
  return item;
}

export function updateBill(id: string, patch: Partial<BillItem>): BillItem | null {
  const items = ensureSeeded();
  const idx = items.findIndex(b => b.id === id);
  if (idx === -1) return null;
  const prev = items[idx];
  const next: BillItem = { ...prev, ...patch, id: prev.id, createdAt: prev.createdAt, updatedAt: new Date().toISOString() };

  if (patch.name !== undefined) next.name = String(patch.name).trim() || prev.name;
  if (patch.category !== undefined) next.category = String(patch.category).trim() || 'Geral';
  if (patch.type !== undefined) next.type = patch.type === 'variable' ? 'variable' : 'fixed';
  if (patch.amount !== undefined) next.amount = Math.max(0, Number(patch.amount) || 0);
  if (patch.notes !== undefined) next.notes = String(patch.notes).trim();
  if (patch.recurrence !== undefined) next.recurrence = patch.recurrence === 'once' ? 'once' : 'monthly';
  if (patch.dueRule !== undefined) next.dueRule = patch.dueRule === 'fifth_business_day' ? 'fifth_business_day' : 'fixed_day';
  if (patch.dueDay !== undefined) next.dueDay = Math.max(1, Math.min(31, Number(patch.dueDay) || 1));
  if (patch.dueDate !== undefined) {
    next.dueDate = String(patch.dueDate).slice(0, 10);
    next.monthRef = next.monthRef || toMonthRef(next.dueDate);
    if (!patch.dueDay && next.dueRule !== 'fifth_business_day') next.dueDay = Number(next.dueDate.slice(8,10)) || next.dueDay;
  }
  if (next.dueRule === 'fifth_business_day') next.dueDay = 5;

  // if monthly template edited, update template fields and optionally propagate to future/current month instance
  if (prev.isTemplate) {
    next.isTemplate = true;
    next.templateId = null;
    next.monthRef = undefined;
    // keep template dueDate as reference
    next.dueDate = resolveDueDate(currentMonthRef(), next.dueDay, next.dueRule, next.dueDate);
  } else {
    next.isTemplate = false;
    if (patch.monthRef !== undefined) next.monthRef = String(patch.monthRef).slice(0, 7);
    if (!next.monthRef) next.monthRef = toMonthRef(next.dueDate);
    // if dueDay/rule changed, recompute dueDate within month
    if ((patch.dueDay !== undefined || patch.dueRule !== undefined) && next.monthRef) {
      next.dueDate = resolveDueDate(next.monthRef, next.dueDay, next.dueRule, next.dueDate);
    }
  }

  if (patch.status !== undefined) {
    next.status = patch.status === 'paid' ? 'paid' : 'pending';
    if (next.status === 'paid') {
      next.paidDate = String(patch.paidDate || prev.paidDate || todayStr()).slice(0, 10);
      next.paidAt = patch.paidAt || prev.paidAt || new Date().toISOString();
    } else {
      next.paidDate = null;
      next.paidAt = null;
    }
  }
  if (patch.paidDate !== undefined && next.status === 'paid') {
    next.paidDate = patch.paidDate ? String(patch.paidDate).slice(0, 10) : null;
    if (next.paidDate) next.paidAt = next.paidAt || new Date().toISOString();
  }

  if (!next.isTemplate) next.status = normalizeStatus(next);

  items[idx] = next;

  // Propagate template edits to non-paid instances in current/future months
  if (next.isTemplate && next.recurrence === 'monthly') {
    const cm = currentMonthRef();
    for (const it of items) {
      if (it.templateId === next.id && !it.isTemplate) {
        if ((it.monthRef || toMonthRef(it.dueDate)) >= cm && it.status !== 'paid') {
          it.name = next.name;
          it.category = next.category;
          it.type = next.type;
          it.notes = next.notes;
          it.dueDay = next.dueDay;
          it.dueRule = next.dueRule;
          // only override amount if not manually diverged? keep simple: follow template when user edits template
          it.amount = next.amount;
          it.dueDate = resolveDueDate(it.monthRef || cm, next.dueDay, next.dueRule, it.dueDate);
          it.updatedAt = new Date().toISOString();
          it.status = normalizeStatus(it);
        }
      }
    }
  }

  writeAll(items);
  return next;
}

export function deleteBill(id: string, opts?: { deleteTemplate?: boolean }): boolean {
  const items = ensureSeeded();
  const target = items.find(b => b.id === id);
  if (!target) return false;
  let next = items.filter(b => b.id !== id);
  // if deleting a template, also delete its instances (default true)
  if (target.isTemplate && opts?.deleteTemplate !== false) {
    next = next.filter(b => b.templateId !== target.id);
    const suppressed = readSuppressed();
    if (suppressed[target.id]) {
      delete suppressed[target.id];
      writeSuppressed(suppressed);
    }
  } else if (!target.isTemplate && target.templateId) {
    // Deleting a single monthly instance must not be recreated by ensureMonthInstances.
    const month = target.monthRef || toMonthRef(target.dueDate);
    if (month) {
      const suppressed = readSuppressed();
      const months = suppressed[target.templateId] || [];
      if (!months.includes(month)) {
        months.push(month);
        suppressed[target.templateId] = months;
        writeSuppressed(suppressed);
      }
    }
  }
  if (next.length === items.length) return false;
  writeAll(next);
  return true;
}

export function getBillsHistory(months = 6): Array<{ month: string; total: number; paid: number; pending: number; overdue: number; count: number }> {
  const now = new Date();
  const result: Array<{ month: string; total: number; paid: number; pending: number; overdue: number; count: number }> = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const { summary } = listBillsForMonth(month);
    result.push({ month, total: summary.total, paid: summary.paid, pending: summary.pending, overdue: summary.overdue, count: summary.counts.total });
  }
  return result;
}
