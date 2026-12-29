import fs from 'fs';
import path from 'path';
import { getServerConfig, saveServerConfig } from './credentialsManager.js';
import {
  sendTelegramMessage,
  sendTelegramPhoto,
  sendTelegramLocation,
  editTelegramMessageText,
  deleteTelegramMessage,
  answerTelegramCallbackQuery,
  testTelegramConnection,
  getTelegramConfig,
  type InlineKeyboardButton,
  type InlineKeyboardMarkup,
} from './telegramNotifier.js';
import { getCameraStatus, cameraPtz, createCameraLiveToken } from './cameras.js';
import { askOpencodeAgent, listOpencodeModels } from './opencode.js';
import { getFullSystemSnapshot, getProcessesList } from './systemMonitor.js';
import { getAllMonitoredServices } from './servicesMonitor.js';
import { getSecurityAttackStatus } from './securityMonitor.js';
import { mikrotikGetStatus, mikrotikGetBandwidth, mikrotikRunPing, mikrotikTraceroute, mikrotikDnsLookup, mikrotikGetDnsSettings, mikrotikSetDnsServers, mikrotikGetLogs, mikrotikBlockDevice, mikrotikUnblockDevice, mikrotikMakeLeaseStatic } from './mikrotik.js';
import { listMikrotikDevices, listMikrotikEvents } from './db.js';
import { getMetricsHistory } from './metricsHistory.js';
import { renderLineChartPng, renderNetworkTopologyPng } from './chartImage.js';
import { fetchAdGuardStats, fetchAdGuardQueryLog, setAdGuardDomainBlocked } from './adguardClient.js';
import { searchMoviesTmdb, createMovie, listMovies, updateMovie, deleteMovie, getTmdbConfigStatus } from './moviesStore.js';
import { execFile, spawn } from 'child_process';
import dns from 'dns';

type BotMode = 'menu' | 'ai';

type NetTool = 'ping' | 'trace';
type PendingMovie = 'search' | 'recommend';
interface ChatState {
  mode: BotMode;
  opencodeSessionId?: string;
  aiModel?: string;
  pendingNetTool?: NetTool;
  pendingMikrotik?: 'ping' | 'trace' | 'dns' | 'block' | 'unblock' | 'makestatic' | 'dnsset';
  pendingMikrotikTarget?: string;
  pendingAdguard?: 'block' | 'unblock';
  pendingMovie?: PendingMovie;
  hideSensitive?: boolean;
}

interface BotPersisted {
  offset: number;
  chats?: Record<string, ChatState>;
}

const DATA_DIR = path.join(process.cwd(), 'data');
const STATE_FILE = path.join(DATA_DIR, 'telegram_bot.json');

const chatStates = new Map<string, ChatState>();
const detectedChats = new Map<string, any>();
let cachedModelChoices: string[] = [];
let offset = 0;
let polling = false;
let loopStarted = false;

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf-8');
      const data: BotPersisted = JSON.parse(raw);
      if (typeof data.offset === 'number') offset = data.offset;
      if (data.chats && typeof data.chats === 'object') {
        for (const [chatId, st] of Object.entries(data.chats)) {
          if (st && (st.mode === 'menu' || st.mode === 'ai')) {
            chatStates.set(chatId, {
              mode: st.mode,
              ...(st.opencodeSessionId ? { opencodeSessionId: String(st.opencodeSessionId) } : {}),
              ...(st.aiModel ? { aiModel: String(st.aiModel) } : {}),
            });
          }
        }
      }
    }
  } catch {}
}

function persistState() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const chats: Record<string, ChatState> = {};
    for (const [k, v] of chatStates.entries()) {
      chats[k] = v;
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify({ offset, chats }, null, 2), 'utf-8');
  } catch {}
}

loadState();

function getState(chatId: string): ChatState {
  if (!chatStates.has(chatId)) {
    chatStates.set(chatId, { mode: 'menu' });
  }
  const st = chatStates.get(chatId)!;
  if (st.pendingNetTool !== 'ping' && st.pendingNetTool !== 'trace') st.pendingNetTool = undefined;
  return st;
}

function maskSensitiveText(text: string): string {
  const maskIpv6 = (token: string) => {
    if (!token.includes(':')) return token;
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(token)) return token; // time
    const parts = token.split(':');
    const hasLetters = /[a-fA-F]/.test(token);
    const hasDouble = token.includes('::');
    if (!hasLetters && !hasDouble && parts.length <= 3) return token;
    return `<tg-spoiler>${token}</tg-spoiler>`;
  };
  return String(text || '')
    .replace(/\b(100(?:\.\d{1,3}){3})\b/g, '<tg-spoiler>$1</tg-spoiler>')
    .replace(/\b((?:192\.168|10\.|172\.(?:1[6-9]|2\d|3[0-1]))(?:\.\d{1,3}){1,2})\b/g, '<tg-spoiler>$1</tg-spoiler>')
    .replace(/\b([A-Fa-f0-9]{0,4}(?::[A-Fa-f0-9]{0,4}){2,7})\b/g, (m) => maskIpv6(m))
    .replace(/(ssh\s+)([^@\s<]+)@/g, '$1<tg-spoiler>$2</tg-spoiler>@');
}

function maybeMaskSensitive(chatId: string, text: string): string {
  const st = getState(chatId);
  return st.hideSensitive ? maskSensitiveText(text) : text;
}

function clearPendingInputs(st: ChatState) {
  st.pendingNetTool = undefined;
  st.pendingMikrotik = undefined;
  st.pendingMikrotikTarget = undefined;
  st.pendingAdguard = undefined;
  st.pendingMovie = undefined;
}

function getEffectiveAiModel(chatId: string): string {
  const st = getState(chatId);
  const cfg = getServerConfig() as any;
  const t = cfg.telegram || {};
  return String(
    st.aiModel || t.aiModel || process.env.TELEGRAM_AI_MODEL || 'google/gemini-3.5-flash'
  ).trim();
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmtNum(n: any, digits = 1): string {
  const v = Number(n);
  return Number.isFinite(v) ? v.toFixed(digits) : 'N/D';
}
function fmtRate(bps: any): string {
  const v = Number(bps || 0);
  if (v >= 1e9) return (v/1e9).toFixed(2)+' Gbps';
  if (v >= 1e6) return (v/1e6).toFixed(2)+' Mbps';
  if (v >= 1e3) return (v/1e3).toFixed(1)+' Kbps';
  return Math.round(v)+' bps';
}

function pickAccessInfo(net: any, hostname?: string) {
  const ifaces = Array.isArray(net?.interfaces) ? net.interfaces : [];
  let lan4 = net?.primary_ip || net?.primaryIp;
  let ts4: string | undefined;
  let global6: string | undefined;
  const global6s: string[] = [];
  let ts6: string | undefined;

  for (const i of ifaces) {
    const v4 = i.ipv4 || (i.ip && !String(i.ip).includes(':') && i.ip !== '--' ? i.ip : undefined);
    const v6Raw = (i.ipv6 || '') as string;
    const v6List = Array.isArray((i as any).ipv6s) ? (i as any).ipv6s : (v6Raw ? [v6Raw] : []);
    if (i.nome === 'tailscale0' || (v4 && String(v4).startsWith('100.'))) {
      if (v4) ts4 = v4;
      const tsV6 = v6List.find((x: string) => String(x).startsWith('fd')) || v6List[0];
      if (tsV6) ts6 = String(tsV6);
    }
    if (i.nome === 'wlo1' || (v4 && String(v4).startsWith('192.168.'))) {
      if (v4) lan4 = v4;
      for (const v6 of v6List) {
        if (v6 && /^[23]/.test(String(v6)) && !global6s.includes(String(v6))) global6s.push(String(v6));
      }
    }
    if (global6s.length === 0) {
      for (const v6 of v6List) {
        if (v6 && /^[23]/.test(String(v6)) && !global6s.includes(String(v6))) global6s.push(String(v6));
      }
    }
  }
  if (global6s.length === 0 && net?.primary_ipv6 && /^[23]/.test(net.primary_ipv6)) global6s.push(net.primary_ipv6);
  if (!ts6 && net?.primary_ipv6 && String(net.primary_ipv6).startsWith('fd')) ts6 = net.primary_ipv6;
  global6 = global6s[0];

  const host = hostname || 'samuelserver';
  const user = process.env.SUDO_USER || process.env.USER || 'samuel';
  return { lan4, ts4, global6, global6s, ts6, host, user };
}

async function askGoogleAi(prompt: string): Promise<string> {
  const cfg = getServerConfig() as any;
  const apiKey = String(cfg?.ai?.googleApiKey || process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || '').trim();
  const model = String(cfg?.ai?.model || 'gemini-2.5-flash').trim() || 'gemini-2.5-flash';
  if (!apiKey) return 'IA do Google não configurada (faltando chave em Configurações > IA / GOOGLE_API_KEY).';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }]}],
    generationConfig: { temperature: 0.7, maxOutputTokens: 700 }
  };
  const res = await fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const data: any = await res.json().catch(()=> ({}));
  if (!res.ok) {
    const msg = data?.error?.message || JSON.stringify(data).slice(0,180);
    return `Erro na IA do Google: ${msg}`;
  }
  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts) ? parts.map((p:any)=>p?.text||'').join('').trim() : '';
  return text || 'A IA não retornou resposta.';
}

function moviesMenuKeyboard(): InlineKeyboardMarkup {
  return { inline_keyboard: [
    [{ text: '🔎 Buscar filme (TMDB)', callback_data: 'movie:search' }, { text: '🤖 Pedir sugestão (IA)', callback_data: 'movie:recommend' }],
    [{ text: '📋 Minha lista', callback_data: 'movie:list:watchlist' }, { text: '✅ Assistidos', callback_data: 'movie:list:watched' }],
    [{ text: '🔄 Atualizar', callback_data: 'act:movies' }, { text: '⬅️ Menu', callback_data: 'act:menu' }],
  ]};
}

function fmtMovieLine(m: any, idx?: number): string {
  const prefix = idx != null ? `${idx + 1}. ` : '• ';
  const year = m.year ? ` (${m.year})` : '';
  const rating = m.rating ? ` ⭐${Number(m.rating).toFixed(1)}` : '';
  const status = m.status === 'watched' ? ' ✅' : '';
  return `${prefix}<b>${escapeHtml(m.title || 'Sem título')}</b>${escapeHtml(year + rating + status)}`;
}

async function sendMoviesList(chatId: string, status: 'watchlist' | 'watched', editMessageId?: number) {
  const items = listMovies().filter(m => m.status === status).slice(0, 20);
  const title = status === 'watched' ? '✅ <b>Filmes assistidos</b>' : '📋 <b>Minha lista (quero assistir)</b>';
  const emptyKb: InlineKeyboardMarkup = { inline_keyboard: [[{text:'🔎 Buscar filme', callback_data:'movie:search'}],[{text:'⬅️ Filmes', callback_data:'act:movies'}]] };
  if (items.length === 0) {
    const text = `${title}\n\nNenhum filme aqui ainda.\nUse <b>Buscar filme</b> para salvar pelo TMDB.`;
    if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: emptyKb }); if (ed.ok) return; }
    await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: emptyKb });
    return;
  }
  const lines = items.map((m, i) => fmtMovieLine(m, i));
  const keyboard: InlineKeyboardMarkup = { inline_keyboard: [
    ...items.slice(0, 8).map((m) => ([{ text: `${status==='watched'?'↩️':'✅'} ${m.title.slice(0,28)}`, callback_data: `movie:toggle:${m.id}` }])),
    [{ text: '🔎 Buscar', callback_data: 'movie:search' }, { text: status==='watched' ? '📋 Quero ver' : '✅ Assistidos', callback_data: status==='watched' ? 'movie:list:watchlist' : 'movie:list:watched' }],
    [{ text: '⬅️ Filmes', callback_data: 'act:movies' }],
  ]};
  const text = `${title}\n\n${lines.join('\n')}`;
  if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: keyboard }); if (ed.ok) return; }
  await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: keyboard });
}

async function handleMovieSearchInput(chatId: string, query: string) {
  const q = String(query || '').trim();
  if (!q) {
    await sendTelegramMessage('Digite o nome do filme para buscar. Ex: <code>Matrix</code>', { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'⬅️ Filmes', callback_data:'act:movies'}]] } });
    return;
  }
  const tmdb = getTmdbConfigStatus();
  if (!tmdb.configured) {
    await sendTelegramMessage('⚠️ TMDB não configurado no servidor. Configure TMDB_READ_TOKEN/TMDB_API_KEY.', { chatId, parseMode:'HTML' });
    return;
  }
  await sendTelegramMessage(`🔎 Buscando "<b>${escapeHtml(q)}</b>" no TMDB...`, { chatId, parseMode:'HTML' });
  const r = await searchMoviesTmdb(q);
  if (r.error) { await sendTelegramMessage(`❌ ${escapeHtml(r.error)}`, { chatId, parseMode:'HTML' }); return; }
  const results = (r.results || []).slice(0, 6);
  if (results.length === 0) {
    await sendTelegramMessage(`Nenhum filme encontrado para "<b>${escapeHtml(q)}</b>".`, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'🔎 Tentar outro', callback_data:'movie:search'}],[{text:'⬅️ Filmes', callback_data:'act:movies'}]] } });
    return;
  }
  const lines = results.map((m, i) => `${i+1}. <b>${escapeHtml(m.title)}</b>${m.year?` (${escapeHtml(m.year)})`:''}${m.rating?` ⭐${m.rating.toFixed(1)}`:''}\n   <i>${escapeHtml((m.overview||'Sem sinopse').slice(0,140))}${(m.overview||'').length>140?'…':''}</i>`);
  const kb: InlineKeyboardMarkup = { inline_keyboard: [
    ...results.map((m, i) => ([{ text: `➕ Salvar ${i+1}: ${m.title.slice(0,32)}`, callback_data: `movie:save:${m.tmdbId}` }])),
    [{ text: '🤖 Pedir sugestão IA', callback_data: 'movie:recommend' }, { text: '⬅️ Filmes', callback_data: 'act:movies' }],
  ]};
  // Cache last search results in memory by chat for save buttons
  lastMovieSearchByChat.set(chatId, { at: Date.now(), results });
  await sendTelegramMessage(`🎬 Resultados para "<b>${escapeHtml(q)}</b>":\n\n${lines.join('\n\n')}`, { chatId, parseMode:'HTML', replyMarkup: kb });
}

const lastMovieSearchByChat = new Map<string, { at: number; results: any[] }>();

async function handleMovieRecommendInput(chatId: string, prompt: string) {
  const q = String(prompt || '').trim();
  const ask = q || 'Me recomende 5 filmes populares para assistir e explique rapidamente por quê.';
  await sendTelegramMessage('🤖 Pensando recomendações...', { chatId, parseMode:'HTML' });
  const aiText = await askGoogleAi(
    `Você é um assistente de filmes dentro de um bot de Telegram. Responda em português do Brasil, de forma objetiva.
Usuário pediu: ${ask}

Regras:
- Sugira 3 a 5 filmes.
- Para cada um: título (ano), 1 frase curta do porquê, e gênero.
- Se o usuário pediu para "salvar" um filme específico, diga qual título exato ele deve buscar.
- Não invente streaming/preço.`
  );
  await sendTelegramMessage(`🎬 <b>Sugestões da IA</b>\n\n${escapeHtml(aiText).slice(0,3900)}`, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'🔎 Buscar filme', callback_data:'movie:search'}],[{text:'⬅️ Filmes', callback_data:'act:movies'}]] } });
}

function mainMenuKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: '🤖 Falar com IA', callback_data: 'act:ia' },
        { text: '🧠 Escolher IA', callback_data: 'act:models' },
      ],
      [
        { text: '📊 Status', callback_data: 'act:status' },
        { text: '🧩 Serviços', callback_data: 'act:servicos' },
      ],
      [
        { text: '🛡️ Segurança', callback_data: 'act:seguranca' },
        { text: '📡 MikroTik', callback_data: 'act:mikrotik' },
      ],
      [
        { text: '🌐 Rede', callback_data: 'act:rede' },
        { text: '💾 Disco/RAM', callback_data: 'act:disco' },
      ],
      [
        { text: '🐳 Docker', callback_data: 'act:docker' },
        { text: '⚙️ Processos', callback_data: 'act:processos' },
      ],
      [
        { text: '📡 Ping', callback_data: 'act:ping' },
        { text: '🧭 Trace', callback_data: 'act:trace' },
      ],
      [
        { text: '🎬 Filmes', callback_data: 'act:movies' },
        { text: '📷 Câmeras/PTZ', callback_data: 'act:camera' },
      ],
      [
        { text: '🗺️ Topologia', callback_data: 'act:topology' },
      ],
      [
        { text: '🔗 Acesso', callback_data: 'act:acesso' },
        { text: '🔄 Menu', callback_data: 'act:menu' },
      ],
    ],
  };
}

function reportFooterKeyboard(refreshAction: string, backAction = 'act:menu', backLabel = '⬅️ Menu', extra?: InlineKeyboardButton[]): InlineKeyboardMarkup {
  const row1: InlineKeyboardButton[] = [{ text: '🔄 Atualizar', callback_data: refreshAction }];
  if (extra?.length) row1.push(...extra);
  if (!row1.some(b => b.callback_data === 'act:ia')) {
    row1.push({ text: '🤖 IA', callback_data: 'act:ia' });
  }
  return { inline_keyboard: [row1, [{ text: backLabel, callback_data: backAction }]] };
}

function aiModeKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: '🧠 Trocar Modelo IA', callback_data: 'act:models' },
        { text: '🆕 Nova Conversa', callback_data: 'ai:new' },
      ],
      [
        { text: '📊 Status Geral', callback_data: 'act:status' },
        { text: '⬅️ Voltar ao Menu', callback_data: 'act:menu' },
      ],
    ],
  };
}


const NET_DEFAULTS = [
  { label: 'Gateway', host: '192.168.100.1' },
  { label: 'Google DNS', host: '8.8.8.8' },
  { label: 'Cloudflare', host: '1.1.1.1' },
];

function isValidHostInput(host: string): boolean {
  const h = String(host || '').trim();
  if (!h || h.length > 253) return false;
  return /^[a-zA-Z0-9._:-]+$/.test(h);
}
function isValidMac(mac: string): boolean { return /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/.test(mac.trim()); }

function netToolKeyboard(tool: NetTool): InlineKeyboardMarkup {
  const prefix = tool === 'ping' ? 'net:ping:' : 'net:trace:';
  return {
    inline_keyboard: [
      ...NET_DEFAULTS.map(d => [{ text: `${tool === 'ping' ? '📡' : '🧭'} ${d.label} (${d.host})`, callback_data: `${prefix}${d.host}` }]),
      [{ text: '✍️ Digitar IP/host', callback_data: `net:custom:${tool}` }],
      [{ text: '⬅️ Voltar ao Menu', callback_data: 'act:menu' }],
    ],
  };
}


function runSystemPing(host: string): Promise<{ ok: boolean; output: string; avgMs?: number }> {
  return new Promise((resolve) => {
    execFile('ping', ['-c', '4', '-W', '1', '-n', host], { timeout: 12000, maxBuffer: 1024 * 256 }, (err: any, stdout: string, stderr: string) => {
      const out = String(stdout || stderr || err?.message || '').trim();
      const avg = out.match(/(?:rtt|round-trip).*?=\s*[\d.]+\/([\d.]+)\/[\d.]+/i) || out.match(/avg[^0-9]*([\d.]+)/i);
      resolve({ ok: !err || /bytes from/i.test(out), output: out, avgMs: avg ? Number(avg[1]) : undefined });
    });
  });
}

async function runTelegramPing(chatId: string, host: string, editMessageId?: number): Promise<void> {
  if (!isValidHostInput(host)) {
    await sendTelegramMessage('❌ Host inválido.', { chatId, replyMarkup: netToolKeyboard('ping') });
    return;
  }
  const waiting = `📡 <b>Ping em ${escapeHtml(host)}</b>\nEnviando 4 pacotes...`;
  const markup = netToolKeyboard('ping');
  let msgId = editMessageId;
  if (msgId) {
    await editTelegramMessageText(chatId, msgId, waiting, { parseMode: 'HTML', replyMarkup: markup });
  } else {
    const sent = await sendTelegramMessage(waiting, { chatId, parseMode: 'HTML', replyMarkup: markup });
    msgId = sent?.data?.message_id;
  }
  const r = await runSystemPing(host);
  const lines = r.output.split('\n').filter(Boolean);
  const summary = lines.filter(l => /packets transmitted|rtt|round-trip|bytes from|from .*icmp_seq|unreachable|timed out/i.test(l)).slice(-8);
  const body = summary.length ? summary : lines.slice(-8);
  const text = [
    `${r.ok ? '📡' : '⚠️'} <b>Ping: ${escapeHtml(host)}</b>`,
    r.avgMs != null ? `Latência média: <b>${fmtNum(r.avgMs, 1)} ms</b>` : null,
    '',
    '<pre>' + escapeHtml(body.join('\n').slice(0, 3200) || r.output.slice(0, 3200) || 'Sem saída') + '</pre>',
  ].filter(Boolean).join('\n');
  if (msgId) {
    const edited = await editTelegramMessageText(chatId, msgId, text, { parseMode: 'HTML', replyMarkup: markup });
    if (edited.ok) return;
  }
  await sendTelegramMessage(text, { chatId, parseMode: 'HTML', replyMarkup: markup });
}

function runSystemTrace(host: string): Promise<{ ok: boolean; lines: string[]; error?: string }> {
  return new Promise((resolve) => {
    const candidates: Array<{ cmd: string; args: string[] }> = [
      { cmd: 'mtr', args: ['-n', '-r', '-c', '1', '-w', '-z', host] },
      { cmd: 'tracepath', args: ['-n', host] },
      { cmd: 'traceroute', args: ['-n', '-q', '1', '-w', '1', host] },
    ];
    let idx = 0;
    const tryNext = () => {
      if (idx >= candidates.length) return resolve({ ok: false, lines: [], error: 'Nenhum comando de traceroute disponível (mtr/tracepath/traceroute).' });
      const c = candidates[idx++];
      const p = spawn(c.cmd, c.args, { timeout: 25000 });
      let out = '';
      let err = '';
      p.stdout.on('data', (d: Buffer) => out += d.toString('utf-8'));
      p.stderr.on('data', (d: Buffer) => err += d.toString('utf-8'));
      p.on('error', () => tryNext());
      p.on('close', (code: number) => {
        const text = (out || err).trim();
        if (code === 0 || /HOST:|^\s*\d+[:| ]/m.test(text)) {
          resolve({ ok: true, lines: text.split('\n').map(l => l.trimEnd()).filter(Boolean) });
        } else if (idx < candidates.length) tryNext();
        else resolve({ ok: false, lines: text ? text.split('\n').filter(Boolean) : [], error: err || `exit ${code}` });
      });
    };
    tryNext();
  });
}

async function resolveTraceMeta(ip: string): Promise<{ rdns?: string; asn?: string; org?: string; country?: string }> {
  const meta: { rdns?: string; asn?: string; org?: string; country?: string } = {};
  if (!ip || ip === '*' || ip === '???') return meta;
  try { const names = await Promise.race([dns.promises.reverse(ip), new Promise<string[]>((_,rej)=>setTimeout(()=>rej(new Error('t')),1200))]) as string[]; if (names?.[0]) meta.rdns = names[0]; } catch {}
  // ISP/AS via ip-api (free, non-commercial; best-effort)
  try {
    const r = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,as,org,isp,query`, { signal: AbortSignal.timeout(1800) });
    if (r.ok) {
      const j:any = await r.json().catch(()=>null);
      if (j?.status === 'success') {
        if (j.as) meta.asn = String(j.as).split(' ')[0];
        meta.org = String(j.isp || j.org || '').trim() || undefined;
        meta.country = String(j.country || '').trim() || undefined;
      }
    }
  } catch {}
  return meta;
}

function parseTraceHops(rawLines: string[]): Array<{ hop: string; ip: string; ms: string }> {
  const hops: Array<{ hop: string; ip: string; ms: string }> = [];
  for (const raw of rawLines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line || /^HOST:/i.test(line) || /^Start:/i.test(line)) continue;
    let m = line.match(/^(\d+)\.\|\-\-\s+(\S+)\s+([\d.]+)%\s+\d+\s+[\d.]+\s+([\d.]+)/);
    if (m) { hops.push({ hop: m[1], ip: m[2], ms: m[3] }); continue; }
    m = line.match(/^(\d+)[?:]?:\s+(\S+)(?:\s+.*?([\d.]+)\s*ms)?/i);
    if (m) { const ip=m[2]; if (ip==='no') continue; hops.push({ hop:m[1], ip, ms: m[3] || '*' }); continue; }
    m = line.match(/^(\d+)\s+(\S+)\s+([\d.]+)\s*ms/i);
    if (m) { hops.push({ hop:m[1], ip:m[2], ms:m[3] }); continue; }
    m = line.match(/^(\d+)\s+\*\s+\*\s+\*/);
    if (m) { hops.push({ hop:m[1], ip:'*', ms:'*' }); continue; }
  }
  return hops;
}

async function formatTraceForTelegram(host: string, rawLines: string[]): Promise<string> {
  const hops = parseTraceHops(rawLines);
  const ips = [...new Set(hops.map(h => h.ip).filter(ip => ip && ip !== '*' && ip !== '???'))].slice(0, 30);
  const metaEntries = await Promise.all(ips.map(async ip => [ip, await resolveTraceMeta(ip)] as const));
  const meta = new Map(metaEntries);
  const lines = hops.map(h => {
    if (h.ip === '*') return `${h.hop.padStart(2,' ')}. *`;
    const m = meta.get(h.ip) || {};
    const who = [m.asn, m.org].filter(Boolean).join(' ');
    const name = m.rdns ? ` ${m.rdns}` : '';
    const extra = who ? ` [${who}]` : '';
    return `${h.hop.padStart(2,' ')}. ${h.ip}${name}${extra}  ${h.ms} ms`;
  });
  const body = lines.length ? lines.join('\n') : rawLines.slice(0, 30).join('\n');
  return [
    `🧭 <b>Traceroute: ${escapeHtml(host)}</b>`,
    '<i>IP, nome reverso (quando existe), AS/ISP e latência</i>',
    '',
    '<pre>' + escapeHtml(body.slice(0, 3400)) + '</pre>',
  ].join('\n');
}

async function runTelegramTrace(chatId: string, host: string, editMessageId?: number): Promise<void> {
  if (!isValidHostInput(host)) {
    await sendTelegramMessage('❌ Host inválido.', { chatId, replyMarkup: netToolKeyboard('trace') });
    return;
  }
  const waiting = `🧭 <b>Traceroute em ${escapeHtml(host)}</b>\n⏳ Rastreando rota...`;
  const markup = netToolKeyboard('trace');
  let msgId = editMessageId;
  if (msgId) await editTelegramMessageText(chatId, msgId, waiting, { parseMode: 'HTML', replyMarkup: markup });
  else { const sent = await sendTelegramMessage(waiting, { chatId, parseMode: 'HTML', replyMarkup: markup }); msgId = sent?.data?.message_id; }
  const r = await runSystemTrace(host);
  const text = r.ok || r.lines.length ? await formatTraceForTelegram(host, r.lines) : `⚠️ <b>Traceroute: ${escapeHtml(host)}</b>\n\n<pre>${escapeHtml((r.error||'Falha').slice(0,1000))}</pre>`;
  if (msgId) { const edited = await editTelegramMessageText(chatId, msgId, text, { parseMode: 'HTML', replyMarkup: markup }); if (edited.ok) return; }
  await sendTelegramMessage(text, { chatId, parseMode: 'HTML', replyMarkup: markup });
}
async function sendNetToolPrompt(chatId: string, tool: NetTool, editMessageId?: number): Promise<void> {
  const st = getState(chatId);
  st.pendingNetTool = tool;
  st.mode = 'menu';
  persistState();
  const title = tool === 'ping' ? '📡 <b>Ping</b>' : '🧭 <b>Traceroute</b>';
  const text = [
    title,
    tool === 'ping'
      ? 'Escolha um alvo padrão ou toque em <b>Digitar IP/host</b> para informar outro.'
      : 'Escolha um alvo padrão ou toque em <b>Digitar IP/host</b> para informar outro. O resultado vai mostrar cada salto com IP e latência.',
  ].join('\n');
  const markup = netToolKeyboard(tool);
  if (editMessageId) {
    const edited = await editTelegramMessageText(chatId, editMessageId, text, { parseMode: 'HTML', replyMarkup: markup });
    if (edited.ok) return;
  }
  await sendTelegramMessage(text, { chatId, parseMode: 'HTML', replyMarkup: markup });
}
function buildMainMenuText(receivedMessage?: string): string {
  const lines: string[] = [];
  if (receivedMessage) {
    lines.push(`💬 Mensagem recebida: <i>"${escapeHtml(receivedMessage.slice(0, 120))}"</i>`, '');
  }
  lines.push(
    '🤖 <b>Server Panel Bot — Painel Rápido</b>',
    'Escolha uma ação abaixo ou use comandos:',
    '<code>/status</code> <code>/cameras</code> <code>/mikrotik</code> <code>/rede</code> <code>/alertas</code> <code>/ping</code> <code>/trace</code>'
  );
  return lines.join('\n');
}

function formatModelLabel(model: string, activeModel: string): string {
  const shortName = model.includes('/') ? model.split('/').slice(1).join('/') : model;
  const isGoogle = model.startsWith('google/');
  const isOpenCode = model.startsWith('opencode/');
  const icon = model === activeModel ? '✅' : isGoogle ? '✨' : isOpenCode ? '🧠' : '🤖';
  const label = `${icon} ${shortName}`;
  return label.length > 26 ? label.slice(0, 25) + '…' : label;
}

async function buildModelsKeyboard(activeModel: string): Promise<InlineKeyboardMarkup> {
  let models: string[] = [];
  try {
    models = await listOpencodeModels();
  } catch {}
  const merged = Array.from(new Set([activeModel, ...models].filter(Boolean)));
  cachedModelChoices = merged.slice(0, 16);

  const rows: InlineKeyboardButton[][] = [];
  for (let i = 0; i < cachedModelChoices.length; i += 2) {
    const row: InlineKeyboardButton[] = [
      {
        text: formatModelLabel(cachedModelChoices[i], activeModel),
        callback_data: `mod:${i}`,
      },
    ];
    if (i + 1 < cachedModelChoices.length) {
      row.push({
        text: formatModelLabel(cachedModelChoices[i + 1], activeModel),
        callback_data: `mod:${i + 1}`,
      });
    }
    rows.push(row);
  }
  rows.push([
    { text: '💬 Ir para Chat IA', callback_data: 'act:ia' },
    { text: '⬅️ Voltar ao Menu', callback_data: 'act:menu' },
  ]);
  return { inline_keyboard: rows };
}

async function buildStatusText(): Promise<string> {
  try {
    const s: any = getFullSystemSnapshot();
    const cpu = s.cpu || {};
    const mem = s.memory?.ram || s.memory || s.memoria || {};
    const disk = s.disk?.root || s.disk || s.disco || {};
    const uptime = s.uptime || {};
    const net = s.network || s.rede || {};
    const temp = s.temperature || s.temperatura || {};
    const cpuPct = cpu.usage_percent ?? cpu.uso_percentual ?? cpu.percent;
    const memPct = mem.usage_percent ?? mem.uso_percentual ?? mem.percent;
    const diskPct = disk.usage_percent ?? disk.uso_percentual ?? disk.percent;
    const host = s.system?.hostname || s.sistema?.hostname || 'samuelserver';
    const acc = pickAccessInfo(net, host);
    const loadObj = cpu.load_average || cpu.load || {};
    const loadStr =
      typeof loadObj === 'object' && loadObj !== null
        ? `${loadObj['1m'] ?? '?'} / ${loadObj['5m'] ?? '?'} / ${loadObj['15m'] ?? '?'}`
        : String(loadObj);
    const rawTemp = temp?.temperatura_c ?? temp?.cpu_temp ?? temp?.sensores;
    const tempStr =
      typeof rawTemp === 'number'
        ? `${rawTemp.toFixed(1)}°C`
        : rawTemp != null
        ? String(rawTemp)
        : 'N/D';

    const lines = [
      '📊 <b>Status Geral do Servidor</b>',
      `<b>Host:</b> <code>${escapeHtml(host)}</code>`,
      `<b>Uptime:</b> ${escapeHtml(uptime.uptime_human || uptime.uptime || 'N/D')}`,
      `<b>CPU:</b> ${fmtNum(cpuPct)}% | <b>Load:</b> <code>${escapeHtml(loadStr)}</code>`,
      `<b>RAM:</b> ${fmtNum(memPct)}% (${fmtNum(mem.used_gb ?? mem.usada_gb)} / ${fmtNum(mem.total_gb)} GB)`,
      `<b>Disco (/):</b> ${fmtNum(diskPct)}% (${fmtNum(disk.used_gb ?? disk.usado_gb)} / ${fmtNum(disk.total_gb)} GB)`,
      `<b>Temperatura:</b> ${escapeHtml(tempStr)}`,
      `<b>Interface:</b> <code>${escapeHtml(net.primary_interface || net.primaryInterface || 'N/D')}</code>`,
      `<b>IPv4 LAN:</b> <code>${escapeHtml(acc.lan4 || net.primary_ip || net.primaryIp || 'N/D')}</code>`,
    ];
    if (acc.global6) lines.push(`<b>IPv6:</b> <code>${escapeHtml(acc.global6)}</code>`);
    if (acc.ts4) {
      lines.push(
        `<b>Tailscale:</b> <code>${escapeHtml(acc.ts4)}</code>${
          acc.ts6 ? ` (<code>${escapeHtml(acc.ts6)}</code>)` : ''
        }`
      );
    }
    lines.push(
      `<b>Tráfego:</b> ↓${net.download_bytes_sec ?? 0} B/s ↑${net.upload_bytes_sec ?? 0} B/s`,
      '',
      '🔗 <b>Acesso rápido:</b>'
    );
    if (acc.lan4) lines.push(`• LAN: http://${escapeHtml(acc.lan4)}/`);
    if (acc.ts4) lines.push(`• Tailscale: http://${escapeHtml(acc.ts4)}/`);
    if (acc.global6s?.length) acc.global6s.forEach((ip:string)=>lines.push(`• IPv6: http://[${escapeHtml(ip)}]/`));
    return lines.join('\n');
  } catch (e: any) {
    return `❌ Erro ao obter status: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildServicesText(): Promise<string> {
  try {
    const svcs = (getAllMonitoredServices() || []) as any[];
    const lines = svcs.slice(0, 40).map((s) => {
      const st = s.status || (s.ativo ? 'ONLINE' : 'OFFLINE');
      const icon = st === 'ONLINE' ? '🟢' : st === 'ERRO' ? '🔴' : '⚪';
      return `${icon} <b>${escapeHtml(s.name || s.nome)}:</b> ${escapeHtml(st)}${
        s.porta ? ` <code>(porta ${escapeHtml(s.porta)})</code>` : ''
      }`;
    });
    return ['🧩 <b>Serviços Monitorados</b>', '', ...lines].join('\n');
  } catch (e: any) {
    return `❌ Erro ao obter serviços: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildSecurityText(): Promise<string> {
  try {
    const sec: any = await getSecurityAttackStatus();
    const lines = [
      '🛡️ <b>Segurança &amp; Ataques</b>',
      `<b>Nível:</b> ${escapeHtml(sec.threatLevel || 'N/D')}${
        sec.isUnderAttack ? ' 🚨 <b>(SOB ATAQUE)</b>' : ''
      }`,
      `<b>Falhas 24h:</b> ${sec.totalFailedAttempts24h ?? 0} | <b>Última hora:</b> ${sec.failedAttemptsLastHour ?? 0}`,
      `<b>Scans detectados:</b> ${sec.totalScansDetected ?? 0}`,
      `<b>SSH:</b> ${escapeHtml(sec.sshStatus || 'N/D')} | <b>Nginx:</b> ${escapeHtml(sec.nginxStatus || 'N/D')}`,
      `<b>Ameaças externas:</b> ${sec.externalThreatsCount ?? 0} | <b>LAN:</b> ${sec.lanAttemptsCount ?? 0}`,
      `<b>IPs bloqueados (UFW):</b> ${(sec.blockedIpsInUfw || []).length}`,
    ];
    const top = (sec.attackSources || []).slice(0, 5);
    if (top.length) {
      lines.push('', '<b>Top origens:</b>');
      for (const a of top) {
        lines.push(`• <code>${escapeHtml(a.ip)}</code> (${a.count}x) ${escapeHtml(a.country || '')} ${escapeHtml(a.status || '')}`.trim());
      }
    }
    try {
      const ag: any = await fetchAdGuardStats();
      if (ag && !ag.error) lines.push('', `<b>AdGuard:</b> ${ag.num_dns_queries||0} queries | ${ag.num_blocked_filtering||0} bloqueadas (${ag.blocked_percentage||0}%)`);
    } catch {}
    return lines.join('\n');
  } catch (e: any) {
    return `❌ Erro ao obter segurança: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildProcessesText(): Promise<string> {
  try {
    const info: any = getProcessesList('cpu', 0);
    const procs = Array.isArray(info?.processes) ? info.processes : [];
    const topCpu = [...procs].sort((a, b) => (b.cpu_percent || 0) - (a.cpu_percent || 0)).slice(0, 8);
    const topMem = [...procs]
      .sort(
        (a, b) =>
          (b.memory_percent || b.mem_percent || 0) - (a.memory_percent || a.mem_percent || 0)
      )
      .slice(0, 8);
    const fmt = (p: any) =>
      `• <code>PID ${p.pid}</code> ${escapeHtml(p.user || p.usuario || '')} | CPU <b>${fmtNum(
        p.cpu_percent || 0
      )}%</b> | RAM <b>${fmtNum(p.memory_percent || p.mem_percent || 0)}%</b> — <code>${escapeHtml(
        String(p.comando || p.command || p.name || '').slice(0, 38)
      )}</code>`;
    return [
      '⚙️ <b>Processos Ativos</b>',
      `Total: <b>${info.count ?? procs.length}</b> (running ${info.running ?? '?'}, sleeping ${info.sleeping ?? '?'})`,
      '',
      '<b>Top CPU:</b>',
      ...topCpu.map(fmt),
      '',
      '<b>Top RAM:</b>',
      ...topMem.map(fmt),
    ].join('\n');
  } catch (e: any) {
    return `❌ Erro ao obter processos: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildNetworkText(): Promise<string> {
  try {
    const s: any = getFullSystemSnapshot();
    const net = s.network || s.rede || {};
    const ifaces = net.interfaces || net.ifaces || [];
    const host = s.system?.hostname || s.sistema?.hostname || 'samuelserver';
    const acc = pickAccessInfo(net, host);
    const lines = ['🌐 <b>Rede &amp; Interfaces</b>', ''];
    if (Array.isArray(ifaces) && ifaces.length) {
      for (const i of ifaces.slice(0, 12)) {
        const parts = [`• <b>${escapeHtml(i.name || i.nome)}:</b> ${escapeHtml(i.state || i.status || '')}`.trim()];
        if (i.ipv4) parts.push(`IPv4 <code>${escapeHtml(i.ipv4)}</code>`);
        if (i.ipv6) parts.push(`IPv6 <code>${escapeHtml(i.ipv6)}</code>`);
        if (!i.ipv4 && !i.ipv6 && i.ip && i.ip !== '--') parts.push(`<code>${escapeHtml(i.ip)}</code>`);
        lines.push(parts.join(' | '));
      }
    } else {
      lines.push(`<b>Interface:</b> <code>${escapeHtml(net.primary_interface || net.primaryInterface || 'N/D')}</code>`);
      lines.push(`<b>IPv4:</b> <code>${escapeHtml(acc.lan4 || net.primary_ip || net.primaryIp || 'N/D')}</code>`);
      if (acc.global6s?.length) lines.push(`<b>IPv6 (global):</b> ${acc.global6s.map((ip:string)=>`<code>${escapeHtml(ip)}</code>`).join(' | ')}`);
      if (acc.ts4) {
        lines.push(
          `<b>Tailscale:</b> <code>${escapeHtml(acc.ts4)}</code>${
            acc.ts6 ? ` (<code>${escapeHtml(acc.ts6)}</code>)` : ''
          }`
        );
      }
    }
    lines.push(
      `<b>RX:</b> ${escapeHtml(net.total_received_formatted || net.bytes_recv || 'N/D')} | <b>TX:</b> ${escapeHtml(
        net.total_sent_formatted || net.bytes_sent || 'N/D'
      )}`,
      '',
      '🔗 <b>Links diretos (navegador):</b>'
    );
    if (acc.lan4) lines.push(`• LAN: http://${escapeHtml(acc.lan4)}/`);
    if (acc.ts4) lines.push(`• Tailscale: http://${escapeHtml(acc.ts4)}/`);
    if (acc.global6s?.length) acc.global6s.forEach((ip:string)=>lines.push(`• IPv6: http://[${escapeHtml(ip)}]/`));
    if (!acc.global6s?.length) lines.push('• IPv6 global: não detectado na interface principal.');
    return lines.join('\n');
  } catch (e: any) {
    return `❌ Erro ao obter rede: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildDiskText(): Promise<string> {
  try {
    const s: any = getFullSystemSnapshot();
    const mem = s.memory?.ram || s.memory || s.memoria || {};
    const swap = mem.swap || s.memory?.swap;
    const disk = s.disk?.root || s.disk || s.disco || {};
    const swapText =
      swap && typeof swap === 'object'
        ? `${fmtNum(swap.used_gb)} / ${fmtNum(swap.total_gb)} GB (${fmtNum(swap.usage_percent)}%)`
        : String(swap ?? 'N/D');
    return [
      '💾 <b>Disco &amp; Memória</b>',
      `<b>RAM:</b> usada ${fmtNum(mem.used_gb ?? mem.usada_gb)} / ${fmtNum(mem.total_gb)} GB (<b>${fmtNum(
        mem.usage_percent ?? mem.uso_percentual
      )}%</b>) | disp ${fmtNum(mem.available_gb ?? mem.disponivel_gb)} GB`,
      `<b>Swap:</b> ${escapeHtml(swapText)}`,
      `<b>Disco (/):</b> usado ${fmtNum(disk.used_gb ?? disk.usado_gb)} / ${fmtNum(disk.total_gb)} GB (<b>${fmtNum(
        disk.usage_percent ?? disk.uso_percentual
      )}%</b>) | livre ${fmtNum(disk.free_gb ?? disk.livre_gb)} GB`,
    ].join('\n');
  } catch (e: any) {
    return `❌ Erro ao obter disco/memória: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildPrintText(): Promise<string> {
  try {
    const s: any = getFullSystemSnapshot();
    const cpu = s?.cpu || {};
    const mem = s?.memory?.ram || s?.memory || {};
    const disk = s?.disk?.root || s?.disk?.[0] || {};
    const up = s?.uptime?.uptime_human || 'N/D';
    const temp = s?.temperature?.disponivel ? `${fmtNum(s.temperature.temperatura_c, 0)}°C` : 'N/D';
    const ip = s?.network?.primary_ip || 'N/D';
    return [
      '🖨 <b>Print Rápido do Sistema</b>',
      '',
      `• <b>Uptime:</b> ${escapeHtml(up)}`,
      `• <b>CPU:</b> ${fmtNum(cpu.uso_percentual ?? cpu.usage_percent)}% | <b>Temp:</b> ${escapeHtml(temp)}`,
      `• <b>RAM:</b> ${fmtNum(mem.uso_percentual ?? mem.usage_percent)}%`,
      `• <b>Disco:</b> ${fmtNum(disk.uso_percentual ?? disk.usage_percent)}%`,
      `• <b>IP:</b> <code>${escapeHtml(ip)}</code>`,
      `• <b>Gerado:</b> ${new Date().toLocaleString('pt-BR')}`,
    ].join('\n');
  } catch (e: any) {
    return `❌ Erro ao gerar resumo: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildAccessText(): Promise<string> {
  try {
    const s: any = getFullSystemSnapshot();
    const net = s.network || s.rede || {};
    const host = s.system?.hostname || s.sistema?.hostname || 'samuelserver';
    const acc = pickAccessInfo(net, host);
    const lines = ['🔗 <b>Acesso ao Painel &amp; SSH</b>', '', '<b>Painel no navegador:</b>'];
    if (acc.lan4) lines.push(`• LAN: http://${escapeHtml(acc.lan4)}/`);
    if (acc.ts4) lines.push(`• Tailscale: http://${escapeHtml(acc.ts4)}/`);
    if (acc.global6s?.length) acc.global6s.forEach((ip:string)=>lines.push(`• IPv6: http://[${escapeHtml(ip)}]/`));
    lines.push(`• Hostname: http://${escapeHtml(acc.host)}/`, '', '<b>Acesso SSH (terminal):</b>');
    if (acc.lan4) lines.push(`• LAN: <code>ssh ${escapeHtml(acc.user)}@${escapeHtml(acc.lan4)}</code>`);
    if (acc.ts4) lines.push(`• Tailscale: <code>ssh ${escapeHtml(acc.user)}@${escapeHtml(acc.ts4)}</code>`);
    if (acc.global6s?.length) acc.global6s.forEach((ip:string)=>lines.push(`• IPv6: <code>ssh ${escapeHtml(acc.user)}@${escapeHtml(ip)}</code>`));
    lines.push(`• Hostname: <code>ssh ${escapeHtml(acc.user)}@${escapeHtml(acc.host)}</code>`);
    lines.push('', '<b>Dicas rápidas:</b>');
    lines.push('• Na mesma rede use LAN; fora de casa use Tailscale (100.x).');
    lines.push('• Em links IPv6 use colchetes: <code>http://[IPv6]/</code>');
    lines.push(`• Copiar arquivo: <code>scp arquivo.txt ${escapeHtml(acc.user)}@${escapeHtml(acc.lan4 || acc.host)}:</code>`);
    return lines.join('\n');
  } catch (e: any) {
    return `❌ Erro ao montar informações de acesso: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildDockerText(): Promise<string> {
  try {
    const { execFile } = await import('child_process');
    const util = await import('util');
    const pexec = util.promisify(execFile);
    let out = '';
    try {
      const r = await pexec('docker', ['ps', '-a', '--format', '{{.Names}}\t{{.Status}}\t{{.Image}}'], {
        timeout: 8000,
      });
      out = (r.stdout || '').trim();
    } catch (e: any) {
      const raw = String(e?.stderr || e?.message || e || '');
      const friendly = /docker\.sock|No such file or directory|Cannot connect to the Docker daemon|Is the docker daemon running/i.test(raw)
        ? 'Docker indisponível neste servidor (daemon/socket não encontrado ou sem permissão).'
        : raw.slice(0, 220);
      return `🐳 <b>Docker</b>\n⚠️ ${escapeHtml(friendly)}`;
    }
    if (!out) return '🐳 <b>Docker</b>\nNenhum container encontrado.';
    const lines = out.split('\n').slice(0, 20).map((l) => {
      const [name, status, image] = l.split('\t');
      const icon = /Up/i.test(status || '') ? '🟢' : '⚪';
      return `${icon} <b>${escapeHtml(name)}:</b> ${escapeHtml(status)} (<code>${escapeHtml(image || '')}</code>)`;
    });
    return ['🐳 <b>Docker Containers</b>', '', ...lines].join('\n');
  } catch (e: any) {
    return `❌ Erro ao consultar Docker: ${escapeHtml(e?.message || e)}`;
  }
}



function mikrotikMenuKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '📊 Status', callback_data: 'mk:status' }, { text: '📱 Dispositivos', callback_data: 'mk:devices' }],
      [{ text: '📈 Banda', callback_data: 'mk:bw' }, { text: '🧾 Eventos', callback_data: 'mk:events' }],
      [{ text: '🌐 DNS', callback_data: 'mk:dns' }, { text: '🛠 Set DNS', callback_data: 'mk:dnsset' }],
      [{ text: '📡 Ping', callback_data: 'mk:ping' }, { text: '🧭 Trace', callback_data: 'mk:trace' }],
      [{ text: '🔎 Lookup', callback_data: 'mk:lookup' }, { text: '📜 Logs', callback_data: 'mk:logs' }],
      [{ text: '🔒 Bloquear', callback_data: 'mk:block' }, { text: '🔓 Desbloquear', callback_data: 'mk:unblock' }],
      [{ text: '📌 Make Static', callback_data: 'mk:makestatic' }, { text: '⬅️ Menu', callback_data: 'act:menu' }],
    ],
  };
}

function mikrotikNetToolKeyboard(tool: 'ping'|'trace'): InlineKeyboardMarkup {
  const prefix = tool === 'ping' ? 'mkping:run:' : 'mktrace:run:';
  return {
    inline_keyboard: [
      ...NET_DEFAULTS.map(d => [{ text: `${tool === 'ping' ? '📡' : '🧭'} ${d.label} (${d.host})`, callback_data: `${prefix}${d.host}` }]),
      [{ text: '✍️ Digitar IP/host', callback_data: `mk:prompt:${tool}` }],
      [{ text: '⬅️ MikroTik', callback_data: 'act:mikrotik' }],
    ],
  };
}

async function buildMikrotikStatusText(): Promise<string> {
  try {
    const [live, devices, bw] = await Promise.all([mikrotikGetStatus(), Promise.resolve(listMikrotikDevices()), mikrotikGetBandwidth(listMikrotikDevices().map((d:any)=>d.ip||d.last_ip).filter(Boolean))]);
    const r: any = live.resource || {};
    const total = Number(r['total-memory'] || 0); const free = Number(r['free-memory'] || 0);
    const memPct = total ? Math.round(((total - free) / total) * 100) : 0;
    const online = devices.filter((d:any)=>Number(d.online)).length;
    const topBw = (bw.devices || []).map((b:any)=>{ const d=devices.find((x:any)=>String(x.ip||x.last_ip)===String(b.ip)); return { name:d?.nickname||d?.hostname||b.ip, ip:b.ip, rx:Number(b.rx_bps||0), tx:Number(b.tx_bps||0), total:Number(b.rx_bps||0)+Number(b.tx_bps||0)}; }).sort((a:any,b:any)=>b.total-a.total).slice(0,5);
    const lines = [
      '📡 <b>MikroTik RouterOS</b>',
      `<b>Host:</b> <code>${escapeHtml(live.host || '')}</code> | <b>ID:</b> <code>${escapeHtml(live.identity?.name || '')}</code>`,
      `<b>Versão:</b> ${escapeHtml(r.version || '')} | <b>Board:</b> ${escapeHtml(r['board-name'] || '')}`,
      `<b>Uptime:</b> ${escapeHtml(r.uptime || '')} | <b>CPU:</b> ${fmtNum(r['cpu-load'])}% | <b>RAM:</b> ${memPct}%`,
      `<b>Dispositivos:</b> ${devices.length} (${online} online)`,
      `<b>DNS:</b> <code>${escapeHtml(String((live.dns as any)?.servers || ''))}</code>`,
    ];
    if (topBw.length) {
      lines.push('', '<b>Top banda:</b>');
      for (const b of topBw) lines.push(`• ${escapeHtml(b.name)}: ↓${escapeHtml(fmtRate(b.rx))} ↑${escapeHtml(fmtRate(b.tx))}`);
    }
    return lines.join('\n');
  } catch (e:any) {
    return `❌ Erro MikroTik: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildMikrotikDevicesText(): Promise<string> {
  try {
    const devices = listMikrotikDevices().slice(0, 20);
    if (!devices.length) return '📱 Nenhum dispositivo no inventário MikroTik.';
    const lines = ['📱 <b>Dispositivos MikroTik</b>', ''];
    for (const d of devices as any[]) {
      const icon = Number(d.online) ? '🟢' : '⚪';
      lines.push(`${icon} <b>${escapeHtml(d.nickname || d.hostname || d.mac)}</b>`);
      lines.push(`   <code>${escapeHtml(d.ip || d.last_ip || '-')}</code> | <code>${escapeHtml(d.mac)}</code> | ${escapeHtml(d.connection || d.interface || '-')}`);
    }
    return lines.join('\n').slice(0, 3900);
  } catch (e:any) {
    return `❌ Erro: ${escapeHtml(e?.message || e)}`;
  }
}

async function buildMikrotikBandwidthText(): Promise<string> {
  try {
    const devices = listMikrotikDevices();
    const bw = await mikrotikGetBandwidth(devices.map((d:any)=>d.ip||d.last_ip).filter(Boolean));
    const rows = (bw.devices || []).map((b:any)=>{ const d=devices.find((x:any)=>String(x.ip||x.last_ip)===String(b.ip)); return { name:d?.nickname||d?.hostname||b.ip, rx:Number(b.rx_bps||0), tx:Number(b.tx_bps||0), total:Number(b.rx_bps||0)+Number(b.tx_bps||0), conns:Number(b.connections||0) }; }).sort((a:any,b:any)=>b.total-a.total).slice(0,15);
    if (!rows.length) return '📈 Sem tráfego ativo por dispositivo (connection tracking).';
    const lines = ['📈 <b>Banda por dispositivo</b>', ''];
    for (const r of rows) lines.push(`• <b>${escapeHtml(r.name)}</b>: ↓${escapeHtml(fmtRate(r.rx))} ↑${escapeHtml(fmtRate(r.tx))}${r.conns?` (${r.conns} conn)`:''}`);
    return lines.join('\n');
  } catch (e:any) { return `❌ Erro: ${escapeHtml(e?.message || e)}`; }
}

async function buildMikrotikEventsText(): Promise<string> {
  try {
    const ev = listMikrotikEvents(15);
    if (!ev.length) return '🧾 Sem eventos MikroTik.';
    const lines = ['🧾 <b>Eventos MikroTik</b>', ''];
    for (const e of ev as any[]) lines.push(`• <code>${escapeHtml(String(e.ts||'').slice(11,19))}</code> <b>${escapeHtml(e.event_type||'')}</b> ${escapeHtml([e.hostname,e.ip,e.mac].filter(Boolean).join(' '))} — ${escapeHtml(String(e.details||'').slice(0,80))}`);
    return lines.join('\n').slice(0,3900);
  } catch (e:any) { return `❌ Erro: ${escapeHtml(e?.message || e)}`; }
}

async function buildMikrotikDnsText(): Promise<string> {
  try {
    const s = await mikrotikGetDnsSettings();
    const dns: any = s.dns || {};
    const dhcp = (s.dhcpNetworks || []).map((n:any)=>`${n.name}: ${n['dns-server']||'-'}`).join(', ');
    return [`🌐 <b>DNS MikroTik</b>`, `<b>Servers:</b> <code>${escapeHtml(String(dns.servers||''))}</code>`, `<b>Allow remote:</b> ${escapeHtml(String(dns['allow-remote-requests']||''))}`, `<b>DHCP DNS:</b> <code>${escapeHtml(dhcp||'-')}</code>`].join('\n');
  } catch (e:any) { return `❌ Erro: ${escapeHtml(e?.message || e)}`; }
}

function isNoisyMikrotikLog(l: any): boolean {
  const msg = String(l?.message || '');
  const topics = String(l?.topics || l?.topic || '').toLowerCase();
  return /logged (in|out)/i.test(msg) && (/via api/i.test(msg) || /192\.168\.100\.23/.test(msg) || topics.includes('account'));
}

async function buildMikrotikLogsText(): Promise<string> {
  try {
    const r: any = await mikrotikGetLogs(60);
    const logsRaw = Array.isArray(r?.logs) ? r.logs : [];
    const logs = logsRaw.filter((l: any) => !isNoisyMikrotikLog(l));
    if (!logs.length) return '📜 Sem logs MikroTik relevantes (logins da API foram filtrados).';
    return ['📜 <b>Logs MikroTik</b> <i>(filtrados: sem logins da API)</i>', '', ...logs.slice(-20).map((l:any)=>`• <code>${escapeHtml(String(l.time || l.timestamp || '').slice(-8))}</code> [${escapeHtml(String(l.topics || l.process || ''))}] ${escapeHtml(String(l.message||'').slice(0,140))}`)].join('\n').slice(0,3900);
  } catch (e:any) { return `❌ Erro: ${escapeHtml(e?.message || e)}`; }
}

async function runMikrotikNetTool(chatId: string, kind: 'ping'|'trace', host: string, editMessageId?: number): Promise<void> {
  if (!isValidHostInput(host)) { await sendTelegramMessage('❌ Host inválido.', { chatId, replyMarkup: mikrotikNetToolKeyboard(kind) }); return; }
  const waiting = kind === 'ping'
    ? `📡 <b>Ping MikroTik → ${escapeHtml(host)}</b>\n⏳ Enviando pacotes pelo roteador...`
    : `🧭 <b>Traceroute MikroTik → ${escapeHtml(host)}</b>\n⏳ Rastreando rota pelo roteador...`;
  const markup = mikrotikNetToolKeyboard(kind);
  let msgId = editMessageId;
  if (msgId) await editTelegramMessageText(chatId, msgId, waiting, { parseMode:'HTML', replyMarkup: markup });
  else { const sent = await sendTelegramMessage(waiting, { chatId, parseMode:'HTML', replyMarkup: markup }); msgId = sent?.data?.message_id; }

  try {
    if (kind === 'ping') {
      const r: any = await mikrotikRunPing(host, 4);
      const rows = Array.isArray(r?.results) ? r.results : (Array.isArray(r) ? r : []);
      const replies = rows.filter((x:any) => x && (x.time || x.avg || x['avg-rtt'] || x.host || x.seq != null));
      const summary = rows.find((x:any)=>x && (x.sent != null || x['packet-loss'] != null || x.received != null));
      const lines = [`${replies.length ? '📡' : '⚠️'} <b>Ping MikroTik</b> <code>${escapeHtml(host)}</code>`];
      if (replies.length) {
        for (const row of replies.slice(0,6)) {
          const seq = row.seq ?? row['.id']?.replace('*','') ?? '';
          const time = row.time ?? row['avg-rtt'] ?? row.avg ?? '-';
          const ttl = row.ttl ?? '-';
          const from = row.host || row.address || host;
          const status = row.status ? ` ${escapeHtml(String(row.status))}` : '';
          lines.push(`• seq=${escapeHtml(String(seq))} from=${escapeHtml(String(from))} ttl=${escapeHtml(String(ttl))} time=${escapeHtml(String(time))}${status}`);
        }
      } else {
        lines.push('• Nenhuma resposta recebida.');
      }
      if (summary) {
        const sentN = summary.sent ?? '-';
        const recvN = summary.received ?? '-';
        const loss = summary['packet-loss'] ?? summary.loss ?? '-';
        const avg = summary['avg-rtt'] ?? summary.avg ?? '-';
        lines.push('', `<b>Resumo:</b> sent=${escapeHtml(String(sentN))} recv=${escapeHtml(String(recvN))} loss=${escapeHtml(String(loss))} avg=${escapeHtml(String(avg))}`);
      }
      const text = lines.join('\n').slice(0,3900);
      if (msgId) { const ed = await editTelegramMessageText(chatId, msgId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return; }
      await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: markup });
      return;
    }

    // trace
    const r: any = await mikrotikTraceroute(host);
    const rows = Array.isArray(r?.results) ? r.results : (Array.isArray(r) ? r : []);
    const lines = [`🧭 <b>Traceroute MikroTik</b> <code>${escapeHtml(host)}</code>`];
    if (!rows.length) lines.push('• Sem resposta/rota.');
    for (const row of rows.slice(0,25)) {
      const hop = row.hop ?? row['#'] ?? row.seq ?? '';
      const addr = row.address || row.last || '*';
      const avg = row.avg ?? row.last ?? row.time ?? '';
      const loss = (row.loss != null && row.loss !== 0) ? ` loss=${row.loss}` : '';
      const status = row.status ? ` ${row.status}` : '';
      lines.push(`• ${escapeHtml(String(hop))} ${escapeHtml(String(addr))} ${escapeHtml(String(avg))}${escapeHtml(String(loss))}${escapeHtml(String(status))}`.trim());
    }
    const text = lines.join('\n').slice(0,3900);
    if (msgId) { const ed = await editTelegramMessageText(chatId, msgId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return; }
    await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: markup });
  } catch (e:any) {
    const text = `❌ MikroTik ${kind}: ${escapeHtml(e?.message || e)}`;
    if (msgId) { const ed = await editTelegramMessageText(chatId, msgId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return; }
    await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: markup });
  }
}

async function sendMikrotikMenu(chatId: string, editMessageId?: number): Promise<void> {
  const text = '📡 <b>Network Center / MikroTik</b>\nEscolha uma ação:';
  const markup = mikrotikMenuKeyboard();
  if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return; }
  await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: markup });
}

async function promptMikrotikInput(chatId: string, kind: 'ping'|'dns'|'block'|'unblock'|'makestatic'|'dnsset', editMessageId?: number): Promise<void> {
  const st = getState(chatId); st.pendingMikrotik = kind; st.pendingNetTool = undefined; st.mode = 'menu'; persistState();
  const label = kind==='ping'?'IP/host para ping no roteador':kind==='dns'?'Nome para lookup DNS no roteador':kind==='block'?'MAC para bloquear (ex: AA:BB:CC:DD:EE:FF)':kind==='unblock'?'MAC para desbloquear':kind==='makestatic'?'MAC para tornar lease estático (ex: AA:BB:CC:DD:EE:FF)':'DNS servers (ex: 1.1.1.1,8.8.8.8)';
  const text = `✍️ <b>MikroTik ${kind}</b>\nEnvie: ${label}`;
  const markup: InlineKeyboardMarkup = { inline_keyboard: [[{ text:'⬅️ MikroTik', callback_data:'act:mikrotik' }]] };
  if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return; }
  await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: markup });
}

function cameraPtzKeyboard(camId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text:'⬆️', callback_data:`cam:ptz:${camId}:up` }],
      [{ text:'⬅️', callback_data:`cam:ptz:${camId}:left` }, { text:'⏹', callback_data:`cam:ptz:${camId}:stop` }, { text:'➡️', callback_data:`cam:ptz:${camId}:right` }],
      [{ text:'⬇️', callback_data:`cam:ptz:${camId}:down` }],
      [{ text:'📷 Snapshot', callback_data:`cam:snap:${camId}` }, { text:'⬅️ Câmeras', callback_data:'act:camera' }],
    ],
  };
}

async function sendMetricsChart(chatId: string, kind: 'cpu'|'temp'|'ram'|'all', editMessageId?: number): Promise<void> {
  try {
    const hist = getMetricsHistory(6 * 60 * 60 * 1000).slice(-120);
    if (hist.length < 2) { await sendTelegramMessage('📈 Sem histórico suficiente para gráfico ainda.', { chatId, replyMarkup: reportFooterKeyboard('act:status') }); return; }
    const labels = hist.map(p => new Date(p.ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}));
    const series:any[] = [];
    if (kind==='cpu'||kind==='all') series.push({ name:'CPU %', color:[239,68,68], values: hist.map(p=>p.cpu) });
    if (kind==='temp'||kind==='all') series.push({ name:'Temp C', color:[245,158,11], values: hist.map(p=>p.temp) });
    if (kind==='ram'||kind==='all') series.push({ name:'RAM %', color:[59,130,246], values: hist.map(p=>p.ram) });
    const title = kind==='cpu'?'CPU (6h)':kind==='temp'?'Temperatura (6h)':kind==='ram'?'RAM (6h)':'CPU / Temp / RAM (6h)';
    const png = await renderLineChartPng({ title, series, labels, yMin: 0, yMax: kind==='temp'?100:100, ySuffix: kind==='temp'?'C':'%' });
    const sent = await sendTelegramPhoto(png, `📈 ${title}`, { chatId, replyMarkup: { inline_keyboard: [[{text:'CPU',callback_data:'chart:cpu'},{text:'Temp',callback_data:'chart:temp'},{text:'RAM',callback_data:'chart:ram'},{text:'Tudo',callback_data:'chart:all'}],[{text:'⬅️ Status',callback_data:'act:status'}]] } });
    if (!sent.ok) await sendTelegramMessage(`❌ Não consegui enviar gráfico: ${escapeHtml(sent.error||'erro')}`, { chatId, parseMode:'HTML' });
  } catch (e:any) {
    console.warn('[telegramBot] metrics chart error', e?.message||e);
    try { await sendTelegramMessage(`❌ Erro gráfico: ${escapeHtml(String(e?.message||e)).slice(0,300)}`, { chatId, parseMode:'HTML', replyMarkup: reportFooterKeyboard('act:status') }); } catch {}
  }
}

async function sendBlocksChart(chatId: string): Promise<void> {
  try {
    const ag: any = await fetchAdGuardStats().catch(()=>null);
    const log: any[] = await fetchAdGuardQueryLog(200).catch(()=>[]);
    const blocked = log.filter((x:any)=>x.status==='BLOCKED');
    // bucket last 12 hours
    const now = Date.now();
    const buckets = Array.from({length:12}, (_,i)=>{ const start = now - (11-i)*60*60*1000; return { start, label: new Date(start).toLocaleTimeString('pt-BR',{hour:'2-digit'}), count:0 }; });
    for (const b of blocked) {
      const t = new Date(b.time).getTime();
      const idx = buckets.findIndex((bk,i)=> t>=bk.start && (i===buckets.length-1 || t < buckets[i+1].start));
      if (idx>=0) buckets[idx].count++;
    }
    const top = Object.entries(blocked.reduce((acc:any,b:any)=>{ const d=String(b.domain||''); acc[d]=(acc[d]||0)+1; return acc; },{})).sort((a:any,b:any)=>b[1]-a[1]).slice(0,5);
    const labels = buckets.map(b=>b.label);
    const png = await renderLineChartPng({ title:'AdGuard Bloqueios (12h)', series:[{name:'Bloqueios',color:[239,68,68],values:buckets.map(b=>b.count)}], labels, yMin:0, ySuffix:'' });
    const lines = ['📈 <b>AdGuard - Bloqueios recentes</b>'];
    if (ag && !ag.error) lines.push(`<b>Total:</b> ${ag.num_blocked_filtering||0} bloqueadas / ${ag.num_dns_queries||0} queries (${ag.blocked_percentage||0}%)`);
    if (top.length) { lines.push('', '<b>Top bloqueados:</b>'); for (const [d,c] of top as any[]) lines.push(`• <code>${escapeHtml(String(d))}</code> — ${c}`); }
    const sent = await sendTelegramPhoto(png, lines.join('\n').slice(0,1024), { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'🔄 Atualizar',callback_data:'chart:blocks'},{text:'⬅️ Segurança',callback_data:'act:seguranca'}]] } });
    if (!sent.ok) await sendTelegramMessage(`❌ Não consegui enviar gráfico: ${escapeHtml(sent.error||'erro')}`, { chatId, parseMode:'HTML' });
  } catch (e:any) {
    console.warn('[telegramBot] blocks chart error', e?.message||e);
    try { await sendTelegramMessage(`❌ Erro gráfico bloqueios: ${escapeHtml(String(e?.message||e)).slice(0,300)}`, { chatId, parseMode:'HTML', replyMarkup: reportFooterKeyboard('act:seguranca') }); } catch {}
  }
}

async function sendTopologyToTelegram(chatId: string, editMessageId?: number): Promise<void> {
  try {
    const live: any = await mikrotikGetStatus();
    const devices = (listMikrotikDevices() as any[]).slice(0, 24).map(d => ({
      name: d.nickname || d.hostname || d.mac || d.ip || 'device',
      ip: d.ip || d.last_ip || '',
      mac: d.mac || '',
      online: Number(d.online) === 1,
      type: d.device_type || '',
      conn: d.connection || d.interface || '',
    }));
    const wan = (live.addresses || []).find((a:any)=>a.interface==='ether1')?.address || '';
    const upstreamIp = (live.routes || []).find((r:any)=>r['dst-address']==='0.0.0.0/0')?.gateway || '192.168.100.1';
    const neighbors = (live.neighbors || []).map((n:any)=>({ name: n.identity || n['mac-address'] || 'vizinho', ip: n.address || '', iface: n.interface || '', platform: n.platform || '' }));
    const png = await renderNetworkTopologyPng({
      routerName: live.identity?.name || 'MikroTik',
      routerIp: live.host || process.env.MIKROTIK_HOST || '192.168.100.20',
      wanIp: wan,
      upstreamIp,
      upstreamLabel: 'UPSTREAM',
      neighbors,
      devices,
    });
    const caption = `🗺️ <b>Topologia da Rede (tempo real)</b>\n${escapeHtml(live.identity?.name||'MikroTik')} • ${devices.length} dispositivos • ${neighbors.length} vizinhos\nGerado: ${new Date().toLocaleString('pt-BR')}`;
    const markup: InlineKeyboardMarkup = { inline_keyboard: [[{ text:'🔄 Atualizar', callback_data:'act:topology' }, { text:'⬅️ Menu', callback_data:'act:menu' }]] };
    const sent = await sendTelegramPhoto(png, caption, { chatId, parseMode:'HTML', replyMarkup: markup });
    if (!sent.ok) await sendTelegramMessage(`❌ Não consegui enviar topologia: ${escapeHtml(sent.error||'erro')}`, { chatId, parseMode:'HTML', replyMarkup: markup });
  } catch (e:any) {
    await sendTelegramMessage(`❌ Erro topologia: ${escapeHtml(e?.message||e)}`, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard:[[{text:'⬅️ Menu',callback_data:'act:menu'}]] } });
  }
}

async function sendMikrotikChart(chatId: string, kind: 'status'|'bw'): Promise<void> {
  try {
    if (kind === 'status') {
      const { listMikrotikSnapshots } = await import('./db.js');
      const cutoff = Date.now() - 6*60*60*1000;
      const snaps = (listMikrotikSnapshots(500) as any[]).filter((s:any)=>new Date(s.ts).getTime() >= cutoff).slice().reverse();
      if (snaps.length < 2) { await sendTelegramMessage('📈 Sem snapshots MikroTik suficientes.', { chatId, replyMarkup: mikrotikMenuKeyboard() }); return; }
      const labels = snaps.map(s=>new Date(s.ts).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}));
      const cpuVals = snaps.map((s:any)=>Number(s.resource?.['cpu-load'] ?? s.cpu_load ?? 0));
      const ramVals = snaps.map((s:any)=>{ const t=Number(s.resource?.['total-memory'] ?? s.total_memory ?? 0), f=Number(s.resource?.['free-memory'] ?? s.free_memory ?? 0); return t?Math.round(((t-f)/t)*100):0; });
      const png = await renderLineChartPng({ title:'MikroTik CPU/RAM (6h)', series:[{name:'CPU %',color:[239,68,68],values:cpuVals},{name:'RAM %',color:[59,130,246],values:ramVals}], labels, yMin:0, yMax:100, ySuffix:'%' });
      const sent = await sendTelegramPhoto(png, '📈 MikroTik CPU/RAM (6h)', { chatId, replyMarkup: { inline_keyboard: [[{text:'⬅️ MikroTik',callback_data:'act:mikrotik'}]] } });
      if (!sent.ok) await sendTelegramMessage(`❌ Não consegui enviar gráfico: ${escapeHtml(sent.error||'erro')}`, { chatId, parseMode:'HTML' });
      return;
    }
    const devices = listMikrotikDevices();
    const bw = await mikrotikGetBandwidth(devices.map((d:any)=>d.ip||d.last_ip).filter(Boolean));
    const top = (bw.devices||[]).map((b:any)=>{const d=devices.find((x:any)=>String(x.ip||x.last_ip)===String(b.ip)); return {name:d?.nickname||d?.hostname||b.ip, rx:Number(b.rx_bps||0), tx:Number(b.tx_bps||0)};}).sort((a:any,b:any)=>(b.rx+b.tx)-(a.rx+a.tx)).slice(0,8);
    if (!top.length) { await sendTelegramMessage('📈 Sem tráfego ativo.', { chatId, replyMarkup: mikrotikMenuKeyboard() }); return; }
    // render as simple line chart using index labels (bar-like via two series over categories not ideal; reuse line chart with points)
    const labels = top.map((_,i)=>String(i+1));
    const png = await renderLineChartPng({ title:'MikroTik Top Banda (Mbps)', series:[{name:'RX Mbps',color:[34,197,94],values:top.map(t=>+(t.rx/1e6).toFixed(2))},{name:'TX Mbps',color:[59,130,246],values:top.map(t=>+(t.tx/1e6).toFixed(2))}], labels, yMin:0, ySuffix:'M' });
    const caption = ['📈 <b>Top banda</b>', ...top.map((t,i)=>`${i+1}. ${escapeHtml(t.name)} ↓${fmtRate(t.rx)} ↑${fmtRate(t.tx)}`)].join('\n').slice(0,1024);
    const sent = await sendTelegramPhoto(png, caption, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'⬅️ MikroTik',callback_data:'act:mikrotik'}]] } });
    if (!sent.ok) await sendTelegramMessage(`❌ Não consegui enviar gráfico: ${escapeHtml(sent.error||'erro')}`, { chatId, parseMode:'HTML' });
  } catch (e:any) {
    console.warn('[telegramBot] mikrotik chart error', e?.message||e);
    try { await sendTelegramMessage(`❌ Erro gráfico: ${escapeHtml(String(e?.message||e)).slice(0,300)}`, { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() }); } catch {}
  }
}

async function sendCameraMenu(chatId: string, editMessageId?: number): Promise<void> {
  try {
    const st = await getCameraStatus();
    const cams = Array.isArray(st?.cameras) ? st.cameras : [];
    if (!cams.length) { await sendTelegramMessage('📷 Nenhuma câmera configurada.', { chatId, replyMarkup: reportFooterKeyboard('act:camera') }); return; }
    const rows: InlineKeyboardButton[][] = cams.slice(0,8).map((c:any)=>[
      { text:`📷 ${c.name}`, callback_data:`cam:snap:${c.id}` },
      { text:'🕹 PTZ', callback_data:`cam:ctl:${c.id}` },
      { text:'🎥 Live 5m', callback_data:`cam:live:${c.id}` },
    ]);
    rows.push([{ text:'⬅️ Menu', callback_data:'act:menu' }]);
    const text = ['📷 <b>Câmeras / PTZ</b>', '', ...cams.map((c:any)=>`• <b>${escapeHtml(c.name)}</b> <code>${escapeHtml(c.ip)}</code> ${c.online?'🟢':'⚪'}`)].join('\n');
    const markup = { inline_keyboard: rows };
    if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return; }
    await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: markup });
  } catch (e:any) {
    await sendTelegramMessage(`❌ Erro câmeras: ${escapeHtml(e?.message||e)}`, { chatId, parseMode:'HTML' });
  }
}

async function handleCameraSnapshot(chatId: string, camId?: string, editMessageId?: number): Promise<void> {
  try {
    const st = await getCameraStatus();
    const cams = Array.isArray(st?.cameras) ? st.cameras : [];
    if (!cams.length) {
      await sendTelegramMessage('📷 Nenhuma câmera configurada.', { chatId, replyMarkup: reportFooterKeyboard('act:camera') });
      return;
    }
    const cam = camId ? cams.find((c:any)=>String(c.id)===String(camId)) : cams[0];
    if (!cam) {
      await sendTelegramMessage('📷 Câmera não encontrada.', { chatId, replyMarkup: reportFooterKeyboard('act:camera') });
      return;
    }
    const url = `http://127.0.0.1:${process.env.PORT || 3000}/api/cameras/${cam.id}/stream/sub/frame.jpeg?t=${Date.now()}`;
    const cfg = getServerConfig() as any;
    const user = String(process.env.ADMIN_USERNAME || cfg.auth?.adminUser || 'admin');
    const pass = String(process.env.ADMIN_PASSWORD || cfg.auth?.adminPass || '');
    const auth = Buffer.from(`${user}:${pass}`).toString('base64');
    let buf: Buffer | null = null;
    try {
      const res = await fetch(url, { headers: { Authorization: `Basic ${auth}` }, signal: AbortSignal.timeout(12000) });
      if (res.ok) buf = Buffer.from(await res.arrayBuffer());
      else throw new Error(`HTTP ${res.status}`);
    } catch {
      // fallback: capture directly via ffmpeg from RTSP
      const { execFile: ef } = await import('child_process');
      const { promisify: p } = await import('util');
      const efAsync = p(ef);
      const camCfg = (await import('./cameras.js')).loadCameraConfigs().find((c:any)=>String(c.id)===String(cam.id));
      if (!camCfg) throw new Error('Config da câmera não encontrada');
      const rtsp = `rtsp://${encodeURIComponent(camCfg.username)}:${encodeURIComponent(camCfg.password)}@${camCfg.ip}:${camCfg.rtspPort||554}/onvif2`;
      const tmp = `/tmp/tg-cam-${cam.id}-${Date.now()}.jpg`;
      await efAsync('ffmpeg', ['-hide_banner','-loglevel','error','-rtsp_transport','tcp','-y','-i',rtsp,'-frames:v','1','-q:v','3',tmp], { timeout: 12000 });
      buf = fs.readFileSync(tmp);
      try { fs.unlinkSync(tmp); } catch {}
    }
    if (!buf || !buf.length) throw new Error('Imagem vazia');
    const cap = `📷 ${cam.name} (${cam.ip}) - ${new Date().toLocaleString('pt-BR')}`;
    const rows: InlineKeyboardButton[][] = cams.slice(0,6).map((c:any)=>[{ text: `📷 ${c.name}`, callback_data: `cam:snap:${c.id}` }]);
    rows.push([{ text: '⬅️ Voltar ao Menu', callback_data: 'act:menu' }]);
    const sent = await sendTelegramPhoto(buf, cap, { chatId, replyMarkup: { inline_keyboard: rows } });
    if (!sent.ok) throw new Error(sent.error || 'Falha no sendPhoto');
  } catch (e:any) {
    console.error('[telegramBot] camera snapshot error', e);
    await sendTelegramMessage(`❌ Erro ao capturar câmera: ${escapeHtml(e?.message || e)}`, { chatId, parseMode:'HTML', replyMarkup: reportFooterKeyboard('act:camera') });
  }
}

async function sendMainMenu(chatId: string, receivedMessage?: string, editMessageId?: number): Promise<void> {
  const st = getState(chatId);
  st.mode = 'menu';
  persistState();
  const text = buildMainMenuText(receivedMessage);
  const markup = mainMenuKeyboard();
  if (editMessageId) {
    const edited = await editTelegramMessageText(chatId, editMessageId, text, {
      parseMode: 'HTML',
      replyMarkup: markup,
    });
    if (edited.ok) return;
  }
  await sendTelegramMessage(text, {
    chatId,
    parseMode: 'HTML',
    replyMarkup: markup,
  });
}

async function sendModelPicker(chatId: string, editMessageId?: number): Promise<void> {
  const activeModel = getEffectiveAiModel(chatId);
  const markup = await buildModelsKeyboard(activeModel);
  const text = [
    '🤖 <b>Escolha o modelo de IA para conversar no Telegram:</b>',
    `Modelo ativo: <code>${escapeHtml(activeModel)}</code>`,
  ].join('\n');

  if (editMessageId) {
    const edited = await editTelegramMessageText(chatId, editMessageId, text, {
      parseMode: 'HTML',
      replyMarkup: markup,
    });
    if (edited.ok) return;
  }
  await sendTelegramMessage(text, {
    chatId,
    parseMode: 'HTML',
    replyMarkup: markup,
  });
}

async function sendAiIntro(chatId: string, editMessageId?: number): Promise<void> {
  const st = getState(chatId);
  st.mode = 'ai';
  persistState();
  const activeModel = getEffectiveAiModel(chatId);
  const text = [
    '💬 <b>Modo IA ativado</b>',
    `Modelo: <code>${escapeHtml(activeModel)}</code>`,
    '',
    'Envie sua pergunta aqui no chat ou use os botões abaixo:',
  ].join('\n');
  const markup = aiModeKeyboard();
  if (editMessageId) {
    const edited = await editTelegramMessageText(chatId, editMessageId, text, {
      parseMode: 'HTML',
      replyMarkup: markup,
    });
    if (edited.ok) return;
  }
  await sendTelegramMessage(text, {
    chatId,
    parseMode: 'HTML',
    replyMarkup: markup,
  });
}

async function sendOrEditReport(
  chatId: string,
  actionKey: string,
  builder: () => Promise<string>,
  editMessageId?: number,
  opts?: { backAction?: string; backLabel?: string; extra?: InlineKeyboardButton[] }
): Promise<boolean> {
  const st = getState(chatId);
  st.mode = 'menu';
  persistState();
  const text = await builder();
  const markup = reportFooterKeyboard(actionKey, opts?.backAction, opts?.backLabel, opts?.extra);
  if (editMessageId) {
    const edited = await editTelegramMessageText(chatId, editMessageId, text, {
      parseMode: 'HTML',
      replyMarkup: markup,
    });
    if (edited.ok) return true;
    if (/message is not modified/i.test(edited.error || '')) return false;
  }
  await sendTelegramMessage(text, { chatId, parseMode: 'HTML', replyMarkup: markup });
  return true;
}



async function handleAiMessage(chatId: string, text: string): Promise<void> {
  const model = getEffectiveAiModel(chatId);
  const st = getState(chatId);
  st.mode = 'ai';
  let placeholderMsgId: number | undefined;

  try {

    const pending = await sendTelegramMessage(`⏳ Consultando IA (<code>${escapeHtml(model)}</code>)...`, {
      chatId,
      parseMode: 'HTML',
    });
    placeholderMsgId = pending?.data?.message_id;

    let res = await askOpencodeAgent(st.opencodeSessionId || '', text, model, 'telegram');
    let reply = res?.reply?.content || 'Sem resposta.';
    const failed = /\[Opencode\]\s*Não foi possível obter resposta|temporariamente indisponível/i.test(reply);
    if (failed && model.startsWith('google/')) {
      const fallback = 'opencode/big-pickle';
      try {
        const res2 = await askOpencodeAgent(st.opencodeSessionId || res?.session?.id || '', text, fallback, 'telegram');
        if (res2?.reply?.content && !/\[Opencode\]\s*Não foi possível obter resposta/i.test(res2.reply.content)) {
          res = res2;
          reply = res2.reply.content + `\n\n(fallback automático: ${fallback} pois ${model} estava indisponível)`;
        }
      } catch {}
    }
    if (res?.session?.id) {
      st.opencodeSessionId = res.session.id;
    }
    persistState();

    const footerMarkup = aiModeKeyboard();
    const finalText = (reply || 'Sem resposta.').slice(0, 3900) + (reply.length > 3900 ? '\n...[resposta truncada]' : '');
    if (placeholderMsgId) {
      const edited = await editTelegramMessageText(chatId, placeholderMsgId, finalText, {
        replyMarkup: footerMarkup,
      });
      if (edited.ok) return;
    }
    await sendTelegramMessage(finalText, {
      chatId,
      replyMarkup: footerMarkup,
    });
  } catch (e: any) {
    const errText = `❌ Erro ao falar com IA: ${e?.message || e}`;
    if (placeholderMsgId) {
      const edited = await editTelegramMessageText(chatId, placeholderMsgId, errText, {
        replyMarkup: aiModeKeyboard(),
      });
      if (edited.ok) return;
    }
    await sendTelegramMessage(errText, {
      chatId,
      replyMarkup: aiModeKeyboard(),
    });
  }
}

async function handleAction(
  chatId: string,
  action: string,
  editMessageId?: number
): Promise<{ toast?: string }> {
  const st = getState(chatId);

  if (action === 'act:menu') {
    clearPendingInputs(st); st.mode='menu'; persistState();
    await sendMainMenu(chatId, undefined, editMessageId);
    return {};
  }
  if (action === 'act:ia') {
    clearPendingInputs(st);
    await sendAiIntro(chatId, editMessageId);
    return {};
  }
  if (action === 'act:models') {
    await sendModelPicker(chatId, editMessageId);
    return {};
  }
  if (action === 'ai:new') {
    st.opencodeSessionId = undefined;
    st.mode = 'ai';
    persistState();
    await sendAiIntro(chatId, editMessageId);
    return { toast: 'Nova conversa iniciada!' };
  }
  if (action.startsWith('mod:')) {
    const idx = Number(action.slice(4));
    const chosen = Number.isInteger(idx) ? cachedModelChoices[idx] : undefined;
    if (!chosen) {
      await sendModelPicker(chatId, editMessageId);
      return { toast: 'Lista atualizada, toque novamente no modelo.' };
    }
    st.aiModel = chosen;
    st.mode = 'ai';
    persistState();
    const text = [
      `✅ <b>Modelo selecionado:</b> <code>${escapeHtml(chosen)}</code>`,
      '💬 Modo IA ativado! Envie sua pergunta aqui no chat.',
    ].join('\n');
    if (editMessageId) {
      const edited = await editTelegramMessageText(chatId, editMessageId, text, {
        parseMode: 'HTML',
        replyMarkup: aiModeKeyboard(),
      });
      if (edited.ok) return { toast: `Modelo: ${chosen}` };
    }
    await sendTelegramMessage(text, {
      chatId,
      parseMode: 'HTML',
      replyMarkup: aiModeKeyboard(),
    });
    return { toast: `Modelo: ${chosen}` };
  }

  if (action === 'act:movies') {
    clearPendingInputs(st); st.mode = 'menu'; persistState();
    const tmdb = getTmdbConfigStatus();
    const total = listMovies().length;
    const watched = listMovies().filter(m=>m.status==='watched').length;
    const text = [
      '🎬 <b>Filmes</b>',
      '',
      `TMDB: ${tmdb.configured ? '✅ configurado' : '⚠️ não configurado'}`,
      `Salvos: <b>${total}</b> (assistidos: ${watched})`,
      '',
      'Você pode:',
      '• Buscar e salvar filme do TMDB',
      '• Pedir sugestão para a IA do Google',
      '• Ver sua lista / assistidos',
      '',
      'Dica: envie <code>/filme matrix</code> ou clique em "Buscar filme".',
    ].join('\n');
    if (editMessageId) {
      const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: moviesMenuKeyboard() });
      if (ed.ok) return {};
    }
    await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: moviesMenuKeyboard() });
    return {};
  }
  if (action === 'movie:search') {
    clearPendingInputs(st);
    st.pendingMovie = 'search';
    st.mode = 'menu';
    persistState();
    await sendTelegramMessage('🔎 Envie o nome do filme para buscar no TMDB.\nExemplo: <code>Interestelar</code>\n\n(ou use <code>/filme nome</code>)', { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'⬅️ Filmes', callback_data:'act:movies'}]] } });
    return { toast: 'Digite o nome do filme' };
  }
  if (action === 'movie:recommend') {
    clearPendingInputs(st);
    st.pendingMovie = 'recommend';
    st.mode = 'menu';
    persistState();
    await sendTelegramMessage('🤖 Diga que tipo de filme você quer (gênero, clima, parecido com...).\nExemplo: <code>um suspense tipo Ilha do Medo</code>', { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'⬅️ Filmes', callback_data:'act:movies'}]] } });
    return { toast: 'Digite o que você quer assistir' };
  }
  if (action === 'movie:list:watchlist') {
    await sendMoviesList(chatId, 'watchlist', editMessageId);
    return {};
  }
  if (action === 'movie:list:watched') {
    await sendMoviesList(chatId, 'watched', editMessageId);
    return {};
  }
  if (action.startsWith('movie:toggle:')) {
    const id = action.slice('movie:toggle:'.length);
    const all = listMovies();
    const item = all.find(m => m.id === id);
    if (!item) return { toast: 'Filme não encontrado' };
    const next = item.status === 'watched' ? 'watchlist' : 'watched';
    updateMovie(id, { status: next as any });
    await sendMoviesList(chatId, next === 'watched' ? 'watched' : 'watchlist', editMessageId);
    return { toast: next === 'watched' ? 'Marcado como assistido' : 'Voltou para lista' };
  }
  if (action.startsWith('movie:save:')) {
    const tmdbId = Number(action.slice('movie:save:'.length));
    const cache = lastMovieSearchByChat.get(chatId);
    const found = cache?.results?.find((r:any) => Number(r.tmdbId) === tmdbId);
    if (!found) return { toast: 'Faça a busca novamente' };
    const saved = createMovie({
      tmdbId: found.tmdbId,
      title: found.title,
      overview: found.overview,
      posterUrl: found.posterUrl,
      backdropUrl: found.backdropUrl,
      year: found.year,
      rating: found.rating,
      status: 'watchlist',
      source: 'tmdb',
    });
    const msg = `✅ <b>${escapeHtml(saved.title)}</b> salvo na sua lista de filmes.`;
    await sendTelegramMessage(msg, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{text:'📋 Ver lista', callback_data:'movie:list:watchlist'}],[{text:'🔎 Buscar outro', callback_data:'movie:search'}],[{text:'⬅️ Filmes', callback_data:'act:movies'}]] } });
    return { toast: 'Filme salvo!' };
  }
  if (action === 'act:status') {
    const updated = await sendOrEditReport(chatId, 'act:status', () => buildStatusText().then(t=>maybeMaskSensitive(chatId,t)), editMessageId, { extra:[{text:'📈 Gráfico', callback_data:'chart:all'},{text:'🤖 IA', callback_data:'act:ia'}] });
    return updated ? {} : { toast: 'Status já está atualizado.' };
  }
  if (action === 'act:servicos') {
    const updated = await sendOrEditReport(chatId, 'act:servicos', buildServicesText, editMessageId);
    return updated ? {} : { toast: 'Serviços já estão atualizados.' };
  }
  if (action === 'act:seguranca') {
    const updated = await sendOrEditReport(chatId, 'act:seguranca', buildSecurityText, editMessageId, { extra:[{text:'📈 Bloqueios', callback_data:'chart:blocks'}] });
    return updated ? {} : { toast: 'Segurança já está atualizada.' };
  }
  if (action === 'act:processos') {
    const updated = await sendOrEditReport(chatId, 'act:processos', buildProcessesText, editMessageId, { extra:[{text:'📈 CPU', callback_data:'chart:cpu'}] });
    return updated ? {} : { toast: 'Processos já estão atualizados.' };
  }
  if (action === 'act:rede') {
    const updated = await sendOrEditReport(chatId, 'act:rede', () => buildNetworkText().then(t=>maybeMaskSensitive(chatId,t)), editMessageId);
    return updated ? {} : { toast: 'Rede já está atualizada.' };
  }
  if (action === 'act:disco') {
    const updated = await sendOrEditReport(chatId, 'act:disco', buildDiskText, editMessageId, { extra:[{text:'📈 RAM', callback_data:'chart:ram'}] });
    return updated ? {} : { toast: 'Disco e RAM já estão atualizados.' };
  }
  if (action === 'act:docker') {
    const updated = await sendOrEditReport(chatId, 'act:docker', buildDockerText, editMessageId);
    return updated ? {} : { toast: 'Docker já está atualizado.' };
  }
  if (action === 'act:acesso') {
    const hide = !!getState(chatId).hideSensitive;
    const updated = await sendOrEditReport(chatId, 'act:acesso', () => buildAccessText().then(t=>maybeMaskSensitive(chatId,t)), editMessageId, { extra:[{text: hide ? '👁️ Mostrar IPs' : '🙈 Ocultar IPs', callback_data:'act:toggle_sensitive'}] });
    return updated ? {} : { toast: 'Links de acesso já estão atualizados.' };
  }
  if (action === 'act:toggle_sensitive') {
    const stt = getState(chatId); stt.hideSensitive = !stt.hideSensitive; persistState();
    return handleAction(chatId, 'act:acesso', editMessageId);
  }
  if (action === 'act:ping') {
    await sendNetToolPrompt(chatId, 'ping', editMessageId);
    return {};
  }
  if (action === 'act:trace') {
    await sendNetToolPrompt(chatId, 'trace', editMessageId);
    return {};
  }
  if (action.startsWith('net:custom:')) {
    const tool = action.split(':')[2] as NetTool;
    if (tool === 'ping' || tool === 'trace') {
      st.pendingNetTool = tool;
      st.mode = 'menu';
      persistState();
      const txt = tool === 'ping'
        ? '✍️ <b>Ping</b>\nEnvie o IP ou hostname que deseja testar. Ex: <code>8.8.8.8</code>, <code>192.168.100.1</code>, <code>google.com</code>'
        : '✍️ <b>Traceroute</b>\nEnvie o IP ou hostname para rastrear a rota. Ex: <code>1.1.1.1</code>, <code>192.168.100.1</code>, <code>google.com</code>';
      if (editMessageId) {
        const edited = await editTelegramMessageText(chatId, editMessageId, txt, { parseMode: 'HTML', replyMarkup: netToolKeyboard(tool) });
        if (edited.ok) return { toast: 'Digite o IP/host no chat' };
      }
      await sendTelegramMessage(txt, { chatId, parseMode: 'HTML', replyMarkup: netToolKeyboard(tool) });
      return { toast: 'Digite o IP/host no chat' };
    }
  }
  if (action.startsWith('net:ping:') || action.startsWith('net:trace:')) {
    const tool: NetTool = action.startsWith('net:ping:') ? 'ping' : 'trace';
    const host = action.slice(tool === 'ping' ? 'net:ping:'.length : 'net:trace:'.length).trim();
    st.pendingNetTool = undefined;
    persistState();
    if (tool === 'ping') await runTelegramPing(chatId, host, editMessageId);
    else await runTelegramTrace(chatId, host, editMessageId);
    return {};
  }

  if (action === 'act:print') {
    const text = await buildPrintText();
    await sendTelegramMessage(text, { chatId, parseMode: 'HTML', replyMarkup: reportFooterKeyboard('act:print') });
    return {};
  }
  if (action === 'act:topology') {
    if (editMessageId) await editTelegramMessageText(chatId, editMessageId, '🗺️ <b>Topologia da Rede</b>\n⏳ Gerando mapa em tempo real...', { parseMode:'HTML' });
    await sendTopologyToTelegram(chatId, editMessageId);
    return {};
  }
  if (action === 'act:camera') { await sendCameraMenu(chatId, editMessageId); return {}; }
  if (action.startsWith('cam:snap:')) { await handleCameraSnapshot(chatId, action.slice('cam:snap:'.length), editMessageId); return {}; }
  if (action.startsWith('cam:live:')) {
    const camId = action.slice('cam:live:'.length);
    try {
      const tok = createCameraLiveToken(camId, 'sub', 5*60*1000);
      const snap = await Promise.resolve(getFullSystemSnapshot()).catch(()=>null as any);
      const acc = pickAccessInfo((snap as any)?.network, (snap as any)?.hostname);
      const host = acc.ts4 || acc.lan4 || acc.global6 || '127.0.0.1';
      const base = host.includes(':') ? `http://[${host}]:3000` : `http://${host}:3000`;
      const url = `${base}${tok.path}`;
      const exp = new Date(tok.expiresAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
      const text = `🎥 <b>Live temporário (5 min)</b>\nCâmera: <code>${escapeHtml(camId)}</code>\nExpira: <b>${escapeHtml(exp)}</b>\n\n<a href="${escapeHtml(url)}">Abrir stream MJPEG</a>\n<code>${escapeHtml(url)}</code>`;
      if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: { inline_keyboard:[[{text:'🔄 Novo link',callback_data:`cam:live:${camId}`},{text:'⬅️ Câmeras',callback_data:'act:camera'}]] } }); if (ed.ok) return {}; }
      await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard:[[{text:'🔄 Novo link',callback_data:`cam:live:${camId}`},{text:'⬅️ Câmeras',callback_data:'act:camera'}]] } });
    } catch (e:any) {
      await sendTelegramMessage(`❌ Live link: ${escapeHtml(e?.message||e)}`, { chatId, parseMode:'HTML' });
    }
    return {};
  }
  if (action.startsWith('cam:ctl:')) {
    const camId = action.slice('cam:ctl:'.length);
    const text = `🕹 <b>Controle PTZ</b>\nCâmera: <code>${escapeHtml(camId)}</code>\nUse os botões para mover.`;
    const markup = cameraPtzKeyboard(camId);
    if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return {}; }
    await sendTelegramMessage(text, { chatId, parseMode:'HTML', replyMarkup: markup });
    return {};
  }
  if (action.startsWith('cam:ptz:')) {
    const [, , camId, dir] = action.split(':');
    try {
      const r = await cameraPtz(camId, dir as any, 0.5);
      return { toast: r?.ok ? `PTZ ${dir}` : `PTZ: ${String((r as any)?.error || 'falha').slice(0,40)}` };
    } catch (e:any) {
      return { toast: `PTZ erro: ${String(e?.message||e).slice(0,40)}` };
    }
  }

  if (action === 'act:mikrotik') { await sendMikrotikMenu(chatId, editMessageId); return {}; }
  const mkBack = { backAction: 'act:mikrotik', backLabel: '⬅️ MikroTik' };
  if (action === 'mk:status') { const updated = await sendOrEditReport(chatId, 'mk:status', buildMikrotikStatusText, editMessageId, { ...mkBack, extra:[{text:'📈 Gráfico', callback_data:'mk:chart:status'}] }); return updated ? {} : { toast:'Já atualizado' }; }
  if (action === 'mk:devices') { const updated = await sendOrEditReport(chatId, 'mk:devices', buildMikrotikDevicesText, editMessageId, mkBack); return updated ? {} : { toast:'Já atualizado' }; }
  if (action === 'mk:bw') { const updated = await sendOrEditReport(chatId, 'mk:bw', buildMikrotikBandwidthText, editMessageId, { ...mkBack, extra:[{text:'📈 Gráfico', callback_data:'mk:chart:bw'}] }); return updated ? {} : { toast:'Já atualizado' }; }
  if (action === 'mk:events') { const updated = await sendOrEditReport(chatId, 'mk:events', buildMikrotikEventsText, editMessageId, mkBack); return updated ? {} : { toast:'Já atualizado' }; }
  if (action === 'mk:dns') { const updated = await sendOrEditReport(chatId, 'mk:dns', buildMikrotikDnsText, editMessageId, mkBack); return updated ? {} : { toast:'Já atualizado' }; }
  if (action === 'mk:logs') { const updated = await sendOrEditReport(chatId, 'mk:logs', buildMikrotikLogsText, editMessageId, mkBack); return updated ? {} : { toast:'Já atualizado' }; }
  if (action === 'mk:dnsset') { await promptMikrotikInput(chatId, 'dnsset', editMessageId); return { toast:'Envie DNS' }; }
  if (action === 'mk:makestatic') { await promptMikrotikInput(chatId, 'makestatic', editMessageId); return { toast:'Envie MAC' }; }
  if (action === 'mk:ping') {
    clearPendingInputs(st); st.pendingMikrotik = 'ping'; st.mode='menu'; persistState();
    const text='📡 <b>Ping (MikroTik)</b>\nEscolha um alvo ou digite o IP/host.';
    const markup=mikrotikNetToolKeyboard('ping');
    if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return {}; }
    await sendTelegramMessage(text,{chatId,parseMode:'HTML',replyMarkup:markup}); return {};
  }
  if (action === 'mk:trace') {
    clearPendingInputs(st); st.pendingMikrotik = 'trace'; st.mode='menu'; persistState();
    const text='🧭 <b>Traceroute (MikroTik)</b>\nEscolha um alvo ou digite o IP/host.';
    const markup=mikrotikNetToolKeyboard('trace');
    if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return {}; }
    await sendTelegramMessage(text,{chatId,parseMode:'HTML',replyMarkup:markup}); return {};
  }
  if (action === 'mk:prompt:ping' || action === 'mk:prompt:trace') {
    const kind = action.endsWith('trace') ? 'trace' : 'ping';
    clearPendingInputs(st); st.pendingMikrotik = kind as any; st.mode='menu'; persistState();
    const text = kind==='ping' ? '✍️ <b>Ping MikroTik</b>\nEnvie o IP/host para ping pelo roteador.' : '✍️ <b>Traceroute MikroTik</b>\nEnvie o IP/host para rastrear pelo roteador.';
    const markup = mikrotikNetToolKeyboard(kind as any);
    if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, text, { parseMode:'HTML', replyMarkup: markup }); if (ed.ok) return { toast:'Digite o IP/host' }; }
    await sendTelegramMessage(text,{chatId,parseMode:'HTML',replyMarkup:markup}); return { toast:'Digite o IP/host' };
  }
  if (action.startsWith('mkping:run:') || action.startsWith('mktrace:run:')) {
    const kind = action.startsWith('mkping:run:') ? 'ping' : 'trace';
    const host = action.slice((kind==='ping'?'mkping:run:':'mktrace:run:').length).trim();
    clearPendingInputs(st); persistState();
    if (!isValidHostInput(host)) return { toast:'Host inválido' };
    await runMikrotikNetTool(chatId, kind as any, host, editMessageId);
    return {};
  }
  if (action === 'mk:lookup') { await promptMikrotikInput(chatId, 'dns', editMessageId); return { toast:'Envie nome DNS' }; }
  if (action === 'mk:block') { await promptMikrotikInput(chatId, 'block', editMessageId); return { toast:'Envie MAC' }; }
  if (action === 'mk:unblock') { await promptMikrotikInput(chatId, 'unblock', editMessageId); return { toast:'Envie MAC' }; }
  if (action.startsWith('mk:do:block:') || action.startsWith('mk:do:unblock:')) {
    const unblock = action.startsWith('mk:do:unblock:');
    const mac = action.slice(unblock ? 'mk:do:unblock:'.length : 'mk:do:block:'.length);
    try {
      const r: any = unblock ? await mikrotikUnblockDevice(mac) : await mikrotikBlockDevice(mac);
      const msg = `${r?.ok!==false?'✅':'❌'} ${unblock?'Desbloqueio':'Bloqueio'} <code>${escapeHtml(mac)}</code>`;
      if (editMessageId) { const ed = await editTelegramMessageText(chatId, editMessageId, msg, { parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() }); if (ed.ok) return {}; }
      await sendTelegramMessage(msg, { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() });
    } catch (e:any) {
      await sendTelegramMessage(`❌ Erro: ${escapeHtml(e?.message||e)}`, { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() });
    }
    return {};
  }
  if (action.startsWith('mk:do:dnsset:')) {
    const servers = decodeURIComponent(action.slice('mk:do:dnsset:'.length)).split(',').map(s=>s.trim()).filter(Boolean);
    try { await mikrotikSetDnsServers(servers); const msg = `✅ DNS MikroTik atualizado: <code>${escapeHtml(servers.join(','))}</code>`; if (editMessageId){const ed=await editTelegramMessageText(chatId,editMessageId,msg,{parseMode:'HTML',replyMarkup:mikrotikMenuKeyboard()}); if(ed.ok) return {}; } await sendTelegramMessage(msg,{chatId,parseMode:'HTML',replyMarkup:mikrotikMenuKeyboard()}); } catch(e:any){ await sendTelegramMessage(`❌ DNS: ${escapeHtml(e?.message||e)}`, {chatId,parseMode:'HTML',replyMarkup:mikrotikMenuKeyboard()}); }
    return {};
  }
  if (action.startsWith('mk:do:makestatic:')) {
    const mac = decodeURIComponent(action.slice('mk:do:makestatic:'.length));
    try { await mikrotikMakeLeaseStatic(mac); const msg = `✅ Lease estático: <code>${escapeHtml(mac)}</code>`; if (editMessageId){const ed=await editTelegramMessageText(chatId,editMessageId,msg,{parseMode:'HTML',replyMarkup:mikrotikMenuKeyboard()}); if(ed.ok) return {}; } await sendTelegramMessage(msg,{chatId,parseMode:'HTML',replyMarkup:mikrotikMenuKeyboard()}); } catch(e:any){ await sendTelegramMessage(`❌ Make static: ${escapeHtml(e?.message||e)}`, {chatId,parseMode:'HTML',replyMarkup:mikrotikMenuKeyboard()}); }
    return {};
  }
  if (action.startsWith('mk:chart:')) { await sendMikrotikChart(chatId, action.endsWith('bw') ? 'bw' : 'status'); return {}; }
  if (action === 'chart:blocks') { await sendBlocksChart(chatId); return {}; }
  if (action.startsWith('chart:')) { const k = action.slice('chart:'.length) as any; await sendMetricsChart(chatId, ['cpu','temp','ram','all'].includes(k)?k:'all'); return {}; }

  await sendMainMenu(chatId);
  return {};
}

async function handleCommand(chatId: string, raw: string): Promise<void> {
  const text = (raw || '').trim();
  const lower = text.toLowerCase();
  const st = getState(chatId);

  // Global commands that always work regardless of mode
  if (['/start', '/menu', 'menu', '0', '/ajuda', 'ajuda', 'voltar', '/voltar', 'sair', '/sair', 'exit'].includes(lower)) {
    await sendMainMenu(chatId);
    return;
  }
  if (lower === '/modelo' || lower === '/modelos' || lower === 'modelos') {
    await sendModelPicker(chatId);
    return;
  }
  if (lower === '/ping' || lower === 'ping') { await sendNetToolPrompt(chatId, 'ping'); return; }
  if (lower.startsWith('/ping ')) { const h=text.split(/\s+/)[1]; if(h&&isValidHostInput(h)) return runTelegramPing(chatId,h); }
  if (lower === '/trace' || lower === '/traceroute' || lower === 'traceroute' || lower === 'trace') { await sendNetToolPrompt(chatId, 'trace'); return; }
  if (lower.startsWith('/trace ') || lower.startsWith('/traceroute ')) { const h=text.split(/\s+/)[1]; if(h&&isValidHostInput(h)) return runTelegramTrace(chatId,h); }

  // Atalhos de filmes funcionam mesmo fora do menu filmes
  if (lower === '/filmes' || lower === 'filmes' || lower === '/movies' || lower === 'movies') { await handleAction(chatId, 'act:movies'); return; }
  if (lower.startsWith('/filme ') || lower.startsWith('filme ')) {
    const q = text.replace(/^\/?filme\s+/i, '').trim();
    if (q) { clearPendingInputs(st); st.mode='menu'; persistState(); await handleMovieSearchInput(chatId, q); return; }
    await handleAction(chatId, 'act:movies'); return;
  }
  if (lower.startsWith('/recomendar ') || lower === '/recomendar' || lower.startsWith('recomendar filme')) {
    const q = text.replace(/^\/?recomendar(\s+filme)?\s*/i, '').trim();
    clearPendingInputs(st); st.mode='menu'; persistState();
    await handleMovieRecommendInput(chatId, q || 'me recomende bons filmes para assistir'); return;
  }

  if (st.mode === 'ai') {
    if (
      ['/status', '/servicos', '/seguranca', '/processos', '/rede', '/disco', '/docker', '/acesso', '/print'].includes(
        lower
      )
    ) {
      st.mode = 'menu';
      persistState();
      return handleCommand(chatId, text);
    }
    await handleAiMessage(chatId, text);
    return;
  }

  // Menu shortcuts
  if (lower === '1' || lower === '/ia' || lower === 'ia' || lower.startsWith('/ia ') || /^1[\s,.:;!?]+/i.test(text)) {
    st.mode = 'ai';
    persistState();
    const rest = text.replace(/^\/ia\s*/i, '').replace(/^1[\s,.:;!?]+/i, '').trim();
    if (!rest) {
      await sendAiIntro(chatId);
    } else {
      await handleAiMessage(chatId, rest);
    }
    return;
  }
  if (lower === '2' || lower === '/status' || lower === 'status') {
    await handleAction(chatId, 'act:status');
    return;
  }
  if (lower === '3' || lower === '/servicos' || lower === 'servicos' || lower === 'serviços') {
    await handleAction(chatId, 'act:servicos');
    return;
  }
  if (lower === '4' || lower === '/seguranca' || lower === 'seguranca' || lower === 'segurança') {
    await handleAction(chatId, 'act:seguranca');
    return;
  }
  if (lower === '5' || lower === '/processos' || lower === 'processos') {
    await handleAction(chatId, 'act:processos');
    return;
  }
  if (lower === '6' || lower === '/rede' || lower === 'rede') {
    await handleAction(chatId, 'act:rede');
    return;
  }
  if (lower === '7' || lower === '/disco' || lower === 'disco') {
    await handleAction(chatId, 'act:disco');
    return;
  }
  if (lower === '8' || lower === '/docker' || lower === 'docker') {
    await handleAction(chatId, 'act:docker');
    return;
  }
  if (
    lower === '9' ||
    lower === '/acesso' ||
    lower === 'acesso' ||
    lower === '/links' ||
    lower === 'links' ||
    lower === '/ssh' ||
    lower === 'ssh'
  ) {
    await handleAction(chatId, 'act:acesso');
    return;
  }
  if (lower === '/print' || lower === 'print') {
    await handleAction(chatId, 'act:print');
    return;
  }
  if (lower === '/topologia' || lower === 'topologia' || lower === '/topology' || lower === 'topology' || lower === 'mapa' || lower === '/mapa') {
    await handleAction(chatId, 'act:topology');
    return;
  }
  if (lower === '/camera' || lower === '/cameras' || lower === 'camera' || lower === 'cameras' || lower === 'câmera' || lower === 'câmeras' || lower === 'foto camera' || lower === 'foto câmera') {
    await handleAction(chatId, 'act:camera');
    return;
  }
  if (lower === '/mikrotik' || lower === 'mikrotik' || lower === 'mikrotik status') { await handleAction(chatId, 'act:mikrotik'); return; }
  if (lower === '/alertas' || lower === 'alertas') {
    await sendTelegramMessage('🔔 <b>Alertas automáticos</b>\n\nAtivos quando o bot está configurado:\n• Câmera ficou <b>offline</b> / voltou <b>online</b>\n• MikroTik ficou <b>offline/sem conexão</b> / voltou <b>online</b>\n\nVerificação automática a cada ~90s (após inicialização).', { chatId, parseMode: 'HTML', replyMarkup: mainMenuKeyboard() });
    return;
  }

  // Filmes (comandos rápidos)
  if (lower === '/filmes' || lower === 'filmes' || lower === '/movies' || lower === 'movies') {
    await handleAction(chatId, 'act:movies');
    return;
  }
  if (lower.startsWith('/filme ' ) || lower.startsWith('filme ')) {
    const q = text.replace(/^\/?filme\s+/i, '').trim();
    if (!q) { await handleAction(chatId, 'act:movies'); return; }
    clearPendingInputs(st); st.mode='menu'; persistState();
    await handleMovieSearchInput(chatId, q);
    return;
  }
  if (lower.startsWith('/recomendar ' ) || lower.startsWith('recomendar filme')) {
    const q = text.replace(/^\/?recomendar(\s+filme)?\s*/i, '').trim();
    clearPendingInputs(st); st.mode='menu'; persistState();
    await handleMovieRecommendInput(chatId, q || 'me recomende bons filmes');
    return;
  }

  // Intenções rápidas no modo menu (evita ecoar mensagem sem ação)


  // Fluxo pendente de filmes
  if (st.pendingMovie) {
    const kind = st.pendingMovie;
    st.pendingMovie = undefined;
    persistState();
    if (kind === 'search') { await handleMovieSearchInput(chatId, text.trim()); return; }
    if (kind === 'recommend') { await handleMovieRecommendInput(chatId, text.trim()); return; }
  }

  // Se usuário escolheu digitar IP/host para ping/trace
  if (st.pendingNetTool) {
    const host = text.trim().split(/\s+/)[0];
    const tool = st.pendingNetTool;
    st.pendingNetTool = undefined;
    persistState();
    if (!isValidHostInput(host)) {
      await sendTelegramMessage('❌ IP/host inválido. Use apenas letras, números, ponto, hífen, dois-pontos. Ex: <code>8.8.8.8</code> ou <code>google.com</code>', { chatId, parseMode: 'HTML', replyMarkup: netToolKeyboard(tool) });
      return;
    }
    if (tool === 'ping') await runTelegramPing(chatId, host);
    else await runTelegramTrace(chatId, host);
    return;
  }

  if (st.pendingMikrotik) {
    const kind = st.pendingMikrotik;
    st.pendingMikrotik = undefined;
    persistState();
    const arg = text.trim().split(/\s+/)[0];
    try {
      if (kind === 'ping' || kind === 'trace') {
        if (!isValidHostInput(arg)) { await sendTelegramMessage('❌ IP/host inválido.', { chatId, replyMarkup: mikrotikNetToolKeyboard(kind) }); return; }
        await runMikrotikNetTool(chatId, kind, arg);
        return;
      }
      if (kind === 'dns') {
        if (!isValidHostInput(arg)) { await sendTelegramMessage('❌ Nome inválido.', { chatId, replyMarkup: mikrotikMenuKeyboard() }); return; }
        const r: any = await mikrotikDnsLookup(arg);
        const rows = Array.isArray(r) ? r : [r];
        const lines = [`🔎 <b>DNS Lookup MikroTik</b> <code>${escapeHtml(arg)}</code>`];
        for (const row of rows.slice(0,15)) lines.push(`• ${escapeHtml(String(row.name??arg))} → ${escapeHtml(String(row.address||row.data||row.status||'-'))}`);
        await sendTelegramMessage(lines.join('\n').slice(0,3900), { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() }); return;
      }
      if (kind === 'block' || kind === 'unblock') {
        if (!isValidMac(arg)) { await sendTelegramMessage('❌ MAC inválido. Ex: <code>AA:BB:CC:DD:EE:FF</code>', { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() }); return; }
        const act = kind === 'block' ? 'mk:do:block' : 'mk:do:unblock';
        await sendTelegramMessage(`⚠️ Confirmar <b>${kind}</b> para <code>${escapeHtml(arg)}</code>?`, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{ text: '✅ Confirmar', callback_data: `${act}:${arg}` }, { text: '❌ Cancelar', callback_data: 'act:mikrotik' }]] } });
        return;
      }
      if (kind === 'makestatic') {
        if (!isValidMac(arg)) { await sendTelegramMessage('❌ MAC inválido.', { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() }); return; }
        await sendTelegramMessage(`⚠️ Tornar lease estático para <code>${escapeHtml(arg)}</code>?`, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{ text:'✅ Confirmar', callback_data:`mk:do:makestatic:${encodeURIComponent(arg)}` }, { text:'❌ Cancelar', callback_data:'act:mikrotik' }]] } });
        return;
      }
      if (kind === 'dnsset') {
        const servers = text.split(/[,\s]+/).map(s=>s.trim()).filter(Boolean);
        if (!servers.length || !servers.every(isValidHostInput)) { await sendTelegramMessage('❌ DNS inválido. Ex: <code>1.1.1.1,8.8.8.8</code>', { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() }); return; }
        await sendTelegramMessage(`⚠️ Definir DNS MikroTik para <code>${escapeHtml(servers.join(','))}</code>?`, { chatId, parseMode:'HTML', replyMarkup: { inline_keyboard: [[{ text:'✅ Confirmar', callback_data:`mk:do:dnsset:${encodeURIComponent(servers.join(','))}` }, { text:'❌ Cancelar', callback_data:'act:mikrotik' }]] } });
        return;
      }
    } catch (e:any) {
      await sendTelegramMessage(`❌ MikroTik ${kind}: ${escapeHtml(e?.message||e)}`, { chatId, parseMode:'HTML', replyMarkup: mikrotikMenuKeyboard() });
      return;
    }
  }

  // Unrecognized text in menu mode -> present clean inline button panel echoing the message
  await sendMainMenu(chatId, text);
}

async function authorizeAndBindChat(chat: any): Promise<string | null> {
  if (!chat?.id) return null;
  const chatId = String(chat.id);
  detectedChats.set(chatId, {
    id: chatId,
    type: chat.type,
    title: chat.title,
    username: chat.username,
    first_name: chat.first_name,
    last_name: chat.last_name,
  });

  try {
    const cfg = getServerConfig() as any;
    const t = cfg.telegram || {};
    if (!t.chatId) {
      saveServerConfig({ telegram: { ...t, chatId, enabled: true } });
      await sendTelegramMessage(`✅ Chat vinculado ao Server Panel (chatId ${chatId}).`, { chatId });
    } else if (String(t.chatId) !== chatId) {
      return null;
    }
    return chatId;
  } catch {
    return null;
  }
}

async function processUpdate(update: any) {
  const cb = update?.callback_query;
  if (cb) {
    const chat = cb.message?.chat;
    const chatId = await authorizeAndBindChat(chat);
    if (!chatId) {
      await answerTelegramCallbackQuery(cb.id, { text: 'Chat não autorizado.' });
      return;
    }
    const data = typeof cb.data === 'string' ? cb.data : '';
    const messageId = typeof cb.message?.message_id === 'number' ? cb.message.message_id : undefined;
    const isSlowAction =
      data === 'act:models' || data === 'act:print' || data === 'act:docker' || data === 'act:seguranca' || data === 'act:topology' ||
      data.startsWith('chart:') || data.startsWith('mk:') || data.startsWith('cam:');
    if (isSlowAction) {
      await answerTelegramCallbackQuery(cb.id, { text: '⏳...' });
      handleAction(chatId, data, messageId).catch(async (e:any)=>{ console.warn('[telegramBot] action error', data, e?.message||e); try{ await sendTelegramMessage(`❌ ${escapeHtml(String(e?.message||e)).slice(0,500)}`, {chatId, parseMode:'HTML'});}catch{} });
      return;
    }
    let toast: string | undefined;
    try {
      const res = await handleAction(chatId, data, messageId);
      toast = res.toast;
    } finally {
      await answerTelegramCallbackQuery(cb.id, toast ? { text: toast } : undefined);
    }
    return;
  }

  const msg = update?.message || update?.edited_message;
  if (!msg) return;
  const chatId = await authorizeAndBindChat(msg.chat);
  if (!chatId) return;

  const text = typeof msg.text === 'string' ? msg.text : '';
  if (!text) return;

  await handleCommand(chatId, text);
}

async function pollOnce(): Promise<void> {
  const cfg = getTelegramConfig();
  if (!cfg.enabled || !cfg.botToken) return;
  const url = `https://api.telegram.org/bot${cfg.botToken}/getUpdates`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        offset,
        timeout: 20,
        allowed_updates: ['message', 'callback_query'],
      }),
      signal: AbortSignal.timeout(30000),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || data?.ok === false) return;
    const updates = Array.isArray(data.result) ? data.result : [];
    for (const u of updates) {
      try {
        await processUpdate(u);
      } catch (e) {
        console.warn('[telegramBot] update error', e);
      }
      if (typeof u.update_id === 'number') {
        offset = u.update_id + 1;
        persistState();
      }
    }
  } catch {}
}

type MonitorState = {
  initialized: boolean;
  cameras: Record<string, { online: boolean; name: string; ip: string }>;
  mikrotikOnline: boolean | null;
  mikrotikFailCount: number;
  mikrotikOkCount: number;
  mikrotikDownSince: number | null;
  mikrotikLastError: string;
  mikrotikOfflineNotified: boolean;
  mikrotikLastAlertAt: number;
};

const monitorState: MonitorState = {
  initialized: false,
  cameras: {},
  mikrotikOnline: null,
  mikrotikFailCount: 0,
  mikrotikOkCount: 0,
  mikrotikDownSince: null,
  mikrotikLastError: '',
  mikrotikOfflineNotified: false,
  mikrotikLastAlertAt: 0,
};

// Histerese: evita alertas em oscilações curtas do roteador.
const MIKROTIK_FAIL_THRESHOLD = 3; // 3 checagens consecutivas (~3–4,5 min)
const MIKROTIK_RECOVERY_THRESHOLD = 2; // 2 checagens OK consecutivas
const MIKROTIK_ALERT_COOLDOWN_MS = 15 * 60 * 1000; // intervalo mínimo entre novos ciclos de alerta

function formatAlertDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}min`;
  if (m > 0) return `${m}min`;
  return `${s}s`;
}

async function sendMonitorAlert(text: string): Promise<boolean> {
  const cfg = getTelegramConfig();
  if (!cfg.enabled || !cfg.botToken || !cfg.chatId) return false;
  try {
    const res = await sendTelegramMessage(text, { chatId: String(cfg.chatId), parseMode: 'HTML', disableNotification: false });
    if (!res?.ok) console.warn('[telegramBot] alert send failed:', res?.error || 'erro desconhecido');
    return !!res?.ok;
  } catch (e: any) {
    console.warn('[telegramBot] alert send error:', e?.message || e);
    return false;
  }
}

async function checkInfraAlerts() {
  const cfg = getTelegramConfig();
  if (!cfg.enabled || !cfg.botToken || !cfg.chatId) return;

  // Cameras
  try {
    const st = await getCameraStatus();
    const cams = Array.isArray((st as any)?.cameras) ? (st as any).cameras : [];
    const seen = new Set<string>();
    for (const cam of cams) {
      const id = String(cam?.id || cam?.ip || cam?.name || '');
      if (!id) continue;
      seen.add(id);
      const online = !!cam?.online;
      const name = String(cam?.name || id);
      const ip = String(cam?.ip || '');
      const prev = monitorState.cameras[id];
      if (monitorState.initialized && prev && prev.online !== online) {
        if (!online) {
          await sendMonitorAlert(`🔴 <b>Câmera offline</b>\n<b>${escapeHtml(name)}</b>${ip ? `\nIP: <code>${escapeHtml(ip)}</code>` : ''}\n${cam?.error ? `Erro: <code>${escapeHtml(cam.error)}</code>` : 'Sem resposta/stream ativo.'}`);
        } else {
          await sendMonitorAlert(`🟢 <b>Câmera voltou online</b>\n<b>${escapeHtml(name)}</b>${ip ? `\nIP: <code>${escapeHtml(ip)}</code>` : ''}`);
        }
      }
      monitorState.cameras[id] = { online, name, ip };
    }
    // remove cameras that no longer exist
    for (const id of Object.keys(monitorState.cameras)) {
      if (!seen.has(id)) delete monitorState.cameras[id];
    }
  } catch (e: any) {
    // don't spam on transient checker errors
  }

  // MikroTik
  try {
    await mikrotikGetStatus();
    monitorState.mikrotikFailCount = 0;
    monitorState.mikrotikLastError = '';
    if (monitorState.mikrotikOnline === null) {
      monitorState.mikrotikOnline = true;
      monitorState.mikrotikOkCount = 0;
    } else if (monitorState.mikrotikOnline === false) {
      monitorState.mikrotikOkCount += 1;
      if (monitorState.mikrotikOkCount >= MIKROTIK_RECOVERY_THRESHOLD) {
        let canReset = true;
        if (monitorState.mikrotikOfflineNotified) {
          const downSince = monitorState.mikrotikDownSince;
          const duration = downSince ? formatAlertDuration(Date.now() - downSince) : '';
          canReset = await sendMonitorAlert(`🟢 <b>MikroTik voltou online</b>\nConexão com o roteador restabelecida${duration ? ` após <b>${escapeHtml(duration)}</b>` : ''}.`);
          if (canReset) monitorState.mikrotikLastAlertAt = Date.now();
        }
        if (canReset) {
          monitorState.mikrotikOnline = true;
          monitorState.mikrotikOkCount = 0;
          monitorState.mikrotikDownSince = null;
          monitorState.mikrotikOfflineNotified = false;
        }
      }
    } else {
      monitorState.mikrotikOkCount = 0;
    }
  } catch (e: any) {
    const now = Date.now();
    monitorState.mikrotikOkCount = 0;
    monitorState.mikrotikFailCount += 1;
    monitorState.mikrotikLastError = String(e?.message || e);
    if (monitorState.mikrotikDownSince == null) monitorState.mikrotikDownSince = now;
    if (monitorState.mikrotikOnline !== false && monitorState.mikrotikFailCount >= MIKROTIK_FAIL_THRESHOLD) {
      monitorState.mikrotikOnline = false;
    }
    if (monitorState.mikrotikOnline === false && !monitorState.mikrotikOfflineNotified && monitorState.mikrotikFailCount >= MIKROTIK_FAIL_THRESHOLD) {
      if (now - monitorState.mikrotikLastAlertAt >= MIKROTIK_ALERT_COOLDOWN_MS) {
        const since = monitorState.mikrotikDownSince;
        const sinceText = since ? new Date(since).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
        const sent = await sendMonitorAlert(`🔴 <b>MikroTik offline/sem conexão</b>\nSem resposta do roteador${sinceText ? ` desde <b>${escapeHtml(sinceText)}</b>` : ''}.\nErro: <code>${escapeHtml(monitorState.mikrotikLastError)}</code>`);
        if (sent) {
          monitorState.mikrotikOfflineNotified = true;
          monitorState.mikrotikLastAlertAt = now;
        }
      }
    }
  }

  monitorState.initialized = true;
}

function startInfraMonitor() {
  // initial delayed check to record baseline without spamming boot
  setTimeout(() => {
    checkInfraAlerts().catch(() => {});
    setInterval(() => { checkInfraAlerts().catch(() => {}); }, 90_000);
  }, 20_000);
}

export function startTelegramBotPolling() {
  if (loopStarted) return;
  loopStarted = true;
  startInfraMonitor();
  (async () => {
    while (true) {
      try {
        if (!polling) {
          polling = true;
          await pollOnce();
          polling = false;
        }
      } catch {
        polling = false;
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  })();
}

export function getDetectedTelegramChats() {
  return Array.from(detectedChats.values());
}

export async function getTelegramBotStatus() {
  const c = getTelegramConfig();
  const me = await testTelegramConnection();
  return {
    enabled: c.enabled,
    hasToken: !!c.botToken,
    chatId: c.chatId,
    bot: me.ok ? me.bot : null,
    ok: me.ok,
    error: me.error,
  };
}
