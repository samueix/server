import fs from 'fs';
import path from 'path';

export interface AdGuardHistoryPoint {
  ts: number;
  totalQueries: number;
  totalBlocked: number;
  deltaQueries: number;
  deltaBlocked: number;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'adguard-history.json');
const MAX_POINTS = 60 * 24 * 8; // 1-min buckets, ~8 days

let buffer: AdGuardHistoryPoint[] = [];
let lastSave = 0;
let lastSample: { ts: number; totalQueries: number; totalBlocked: number } | null = null;

function ensureDir() { try { if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {} }

export function loadAdGuardHistory(): void {
  ensureDir();
  if (!fs.existsSync(FILE)) return;
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf-8'));
    const pts = Array.isArray(parsed?.points) ? parsed.points : (Array.isArray(parsed) ? parsed : []);
    buffer = pts
      .filter((p: any) => p && Number.isFinite(Number(p.ts)) && Number(p.deltaQueries) >= 0 && Number(p.deltaQueries) <= 20000)
      .slice(-MAX_POINTS);
    lastSample = parsed?.lastSample || null;
  } catch { buffer = []; lastSample = null; }
}

function persist(force = false) {
  const now = Date.now();
  if (!force && now - lastSave < 60000) return;
  lastSave = now;
  try { ensureDir(); fs.writeFileSync(FILE, JSON.stringify({ lastSample, points: buffer }), 'utf-8'); } catch {}
}

export function clearAdGuardHistoryBuffer(): void {
  buffer = [];
  lastSample = null;
  persist(true);
}

export function addAdGuardSample(totalQueries: number, totalBlocked: number): void {
  const ts = Date.now();
  const tq = Math.max(0, Number(totalQueries) || 0);
  const tb = Math.max(0, Number(totalBlocked) || 0);
  if (!lastSample) {
    lastSample = { ts, totalQueries: tq, totalBlocked: tb };
    persist(true);
    return;
  }
  const dt = ts - lastSample.ts;
  if (dt < 55 * 1000) return; // enforce ~1 min

  // Se houve lacuna grande (> 5 min sem coleta), reancora sem despejar acumulado de horas em 1 único minuto
  if (dt > 5 * 60 * 1000) {
    lastSample = { ts, totalQueries: tq, totalBlocked: tb };
    persist(true);
    return;
  }

  let deltaQueries = tq - lastSample.totalQueries;
  let deltaBlocked = tb - lastSample.totalBlocked;
  // Counter reset/stats cleared: don't dump cumulative total into one bucket
  if (deltaQueries < 0) deltaQueries = 0;
  if (deltaBlocked < 0) deltaBlocked = 0;
  // Cap absurd per-minute deltas (protect from corruption/counter jumps)
  const MAX_DELTA_PER_MIN = 20000;
  const mins = Math.max(1, Math.round(dt / 60000));
  if (deltaQueries > MAX_DELTA_PER_MIN * mins) deltaQueries = 0;
  if (deltaBlocked > MAX_DELTA_PER_MIN * mins) deltaBlocked = 0;
  if (deltaBlocked > deltaQueries) deltaBlocked = deltaQueries;

  if (mins === 1) {
    buffer.push({ ts, totalQueries: tq, totalBlocked: tb, deltaQueries, deltaBlocked });
  } else {
    // Distribui uniformemente nos minutos perdidos (2 a 5 min) para não gerar agulha artificial
    const qPerMin = Math.floor(deltaQueries / mins);
    const bPerMin = Math.floor(deltaBlocked / mins);
    let qRem = deltaQueries - qPerMin * mins;
    let bRem = deltaBlocked - bPerMin * mins;
    for (let i = mins - 1; i >= 0; i--) {
      const pointTs = ts - i * 60000;
      const dq = qPerMin + (qRem > 0 ? 1 : 0);
      const db = Math.min(dq, bPerMin + (bRem > 0 ? 1 : 0));
      if (qRem > 0) qRem--;
      if (bRem > 0) bRem--;
      buffer.push({ ts: pointTs, totalQueries: tq, totalBlocked: tb, deltaQueries: dq, deltaBlocked: db });
    }
  }

  if (buffer.length > MAX_POINTS) buffer = buffer.slice(buffer.length - MAX_POINTS);
  lastSample = { ts, totalQueries: tq, totalBlocked: tb };
  persist(true);
}

export function getAdGuardHistory(rangeMs: number): AdGuardHistoryPoint[] {
  const cutoff = Date.now() - rangeMs;
  return buffer.filter(p => p.ts >= cutoff);
}

export function getAdGuardHistoryMeta() {
  return { points: buffer.length, lastSampleTs: lastSample?.ts || null, intervalMs: 60 * 1000 };
}
