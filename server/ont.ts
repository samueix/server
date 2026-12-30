import crypto from 'crypto';

/**
 * Cliente somente-leitura para o roteador principal (ONT/GPON V-SOL, UI Boa).
 *
 * Regras de convivência com o acesso humano:
 * - A sessão do Boa é vinculada ao IP de origem e só permite um login por conta.
 * - Fazemos login, coletamos os dados e SEMPRE encerramos a sessão (logout) em seguida.
 * - Nunca mantemos sessão aberta, nunca repetimos senha errada e nunca tentamos
 *   derrubar a sessão de outro acesso (ANOTHER_USER_LOGINED apenas gera backoff).
 * - Cache em memória + uma única coleta por vez (chamadas concorrentes compartilham
 *   a mesma promessa).
 */

export interface OntOpticalInfo {
  rxDbm: number | null;
  txDbm: number | null;
  temperatureC: number | null;
  voltageV: number | null;
  biasCurrentMa: number | null;
  ponMode: string;
  ponState: string;
  ponStateLabel: string;
  fecUpstream: string;
  fecDownstream: string;
  encryption: string;
  bytesSent: number | null;
  bytesReceived: number | null;
  packetsSent: number | null;
  packetsReceived: number | null;
  fecErrors: number | null;
  hecErrors: number | null;
}

export interface OntRouterInfo {
  model: string;
  hardware: string;
  firmware: string;
  uptime: string;
  mac: string;
  totalMem: string;
  memUsagePct: number | null;
  cpuUsagePct: number | null;
}

export interface OntWanInfo {
  service: string;
  protocol: string;
  status: string;
  ipv4: string;
  netmask: string;
  gateway: string;
  dns: string[];
  vlan: number | null;
  mac: string;
  ipv6: string;
  ipv6Prefix: string;
  ipv6Gateway: string;
  ipv6Dns: string[];
  pppoeInterface: string;
  pppoeStatus: string;
  pppoeUptime: string;
  pppoeAc: string;
}

export interface OntStatusResponse {
  ok: boolean;
  configured: boolean;
  source: string;
  fetchedAt: string | null;
  infoUpdatedAt: string | null;
  cached: boolean;
  stale: boolean;
  busy?: boolean;
  warning?: string | null;
  error?: string | null;
  retryAt?: string | null;
  durationMs?: number;
  logoutOk?: boolean;
  optical: OntOpticalInfo | null;
  router: OntRouterInfo | null;
  wan: OntWanInfo | null;
}

interface OntConfig {
  base: string;
  host: string;
  user: string;
  password: string;
}

type OntErrorCode = 'busy' | 'auth' | 'locked' | 'network' | 'session' | 'parse' | 'unexpected';

class OntCycleError extends Error {
  code: OntErrorCode;
  retryAfterMs?: number;
  constructor(code: OntErrorCode, message: string, retryAfterMs?: number) {
    super(message);
    this.name = 'OntCycleError';
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

function envMs(name: string, fallback: number, min: number): number {
  const value = Number(process.env[name]);
  if (!Number.isFinite(value) || value < min) return fallback;
  return Math.floor(value);
}

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const CACHE_TTL_MS = envMs('ONT_CACHE_TTL_MS', 10000, 2000);
const INFO_TTL_MS = envMs('ONT_INFO_TTL_MS', 300000, 30000);
const MIN_REFRESH_MS = envMs('ONT_MIN_REFRESH_MS', 4000, 0);
const BUSY_BACKOFF_MS = envMs('ONT_BUSY_BACKOFF_MS', 20000, 2000);
const CYCLE_DEADLINE_MS = 4800;
const LOGIN_NONCE_TIMEOUT_MS = 1500;
const LOGIN_TIMEOUT_MS = 2500;
const PON_TIMEOUT_MS = 2200;
const INFO_TIMEOUT_MS = 1200;
const LOGOUT_TIMEOUT_MS = 1200;

interface OntCache {
  optical: OntOpticalInfo;
  router: OntRouterInfo | null;
  wan: OntWanInfo | null;
  fetchedAt: number;
  infoFetchedAt: number;
}

interface OntFailure {
  code: OntErrorCode;
  message: string;
  busy: boolean;
}

let cache: OntCache | null = null;
let inflight: Promise<OntStatusResponse> | null = null;
let lastAttemptAt = 0;
let nextAttemptAt = 0;
let authBlocked = false;
let lastFailure: OntFailure | null = null;

function getOntConfig(): OntConfig {
  const raw = (process.env.ONT_HOST || '192.168.100.1').trim().replace(/\/+$/, '');
  const base = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  let host = raw.replace(/^https?:\/\//i, '');
  if (!host) host = '192.168.100.1';
  return {
    base,
    host,
    user: (process.env.ONT_USER || '').trim(),
    password: process.env.ONT_PASSWORD || '',
  };
}

/**
 * Parser genérico das respostas "key=value&..." do firmware Boa.
 * Suporta tanto seções simples (`pon_info=rx-power=...&tx-power=...`) quanto
 * listas indexadas (`listWanv4[0]=servName=...&...`).
 */
export function parseBoaResponse(raw: string): Record<string, Array<Record<string, string>>> {
  const sections: Record<string, Array<Record<string, string>>> = {};
  const ensure = (name: string, idx: number): Record<string, string> => {
    if (!sections[name]) sections[name] = [];
    if (!sections[name][idx]) sections[name][idx] = {};
    return sections[name][idx];
  };

  for (const line of String(raw || '').split(/\r?\n/)) {
    let current: Record<string, string> | null = null;
    for (const token of line.split('&')) {
      if (!token) continue;
      const eq = token.indexOf('=');
      if (eq <= 0) continue;
      const key = token.slice(0, eq);
      const value = token.slice(eq + 1);
      const indexed = key.match(/^([A-Za-z0-9_.-]+)\[(\d+)\]$/);
      if (indexed) {
        current = ensure(indexed[1], Number(indexed[2]));
        const innerEq = value.indexOf('=');
        if (innerEq > 0 && /^[A-Za-z0-9_.-]+$/.test(value.slice(0, innerEq))) {
          current[value.slice(0, innerEq)] = value.slice(innerEq + 1);
        } else if (value) {
          current._raw = value;
        }
        continue;
      }
      if (!current) {
        const innerEq = value.indexOf('=');
        if (innerEq > 0 && /^[A-Za-z0-9_.-]+$/.test(value.slice(0, innerEq))) {
          current = ensure(key, 0);
          current[value.slice(0, innerEq)] = value.slice(innerEq + 1);
          continue;
        }
        current = ensure('_', 0);
      }
      current[key] = value;
    }
  }
  return sections;
}

function firstSection(sections: Record<string, Array<Record<string, string>>>): Record<string, string> | null {
  for (const list of Object.values(sections)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item && Object.keys(item).length > 0) return item;
    }
  }
  return null;
}

function parseNum(value?: string | null): number | null {
  if (value == null) return null;
  const match = String(value).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function formatMac(value?: string | null): string {
  const raw = String(value || '').trim();
  if (/^[0-9A-Fa-f]{12}$/.test(raw)) {
    return (raw.match(/.{2}/g) || []).join(':').toUpperCase();
  }
  return raw;
}

function translateBoaValue(value?: string | null): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw === 'LANG_DISABLE') return 'Desabilitado';
  if (raw === 'LANG_ENABLE') return 'Habilitado';
  return raw;
}

function formatPonState(raw?: string | null): string {
  const text = String(raw || '').trim();
  if (!text) return '';
  const match = text.match(/\((O\d)\)/i);
  if (!match) return text;
  const code = match[1].toUpperCase();
  const labels: Record<string, string> = {
    O1: 'Inicializando',
    O2: 'Standby',
    O3: 'Serial Number',
    O4: 'Ranging',
    O5: 'Operacional',
    O6: 'Power Off',
    O7: 'Emergência',
  };
  return labels[code] ? `${labels[code]} (${code})` : text;
}

function parseOptical(pon: Record<string, string>): OntOpticalInfo {
  return {
    rxDbm: parseNum(pon['rx-power']),
    txDbm: parseNum(pon['tx-power']),
    temperatureC: parseNum(pon.temperature),
    voltageV: parseNum(pon.voltage),
    biasCurrentMa: parseNum(pon['bias-current']),
    ponMode: pon.pon_mode || '',
    ponState: pon.pon_connect_status || '',
    ponStateLabel: formatPonState(pon.pon_connect_status),
    fecUpstream: translateBoaValue(pon['pon-fec-us-state']),
    fecDownstream: translateBoaValue(pon['pon-fec-ds-state']),
    encryption: translateBoaValue(pon['gpon-encryption']),
    bytesSent: parseNum(pon['bytes-sent']),
    bytesReceived: parseNum(pon['bytes-received']),
    packetsSent: parseNum(pon['packets-sent']),
    packetsReceived: parseNum(pon['packets-received']),
    fecErrors: parseNum(pon['fec-errors']),
    hecErrors: parseNum(pon['hec-errors']),
  };
}

function parseRouterInfo(
  basic: Record<string, string> | null,
  resource: Record<string, string> | null,
): OntRouterInfo | null {
  if (!basic && !resource) return null;
  const firmwareRaw = String(basic?.stVer || '').replace(/_+$/, '');
  return {
    model: basic?.devModel || '',
    hardware: basic?.hdVer || '',
    firmware: firmwareRaw,
    uptime: basic?.web_uptime || '',
    mac: formatMac(basic?.mac_address),
    totalMem: basic?.totalMem || '',
    memUsagePct: parseNum(resource?.memUsage),
    cpuUsagePct: parseNum(resource?.cpUsage),
  };
}

function parseWanInfo(
  wan4: Record<string, string> | null,
  wan6: Record<string, string> | null,
  ppp: Record<string, string> | null,
): OntWanInfo | null {
  if (!wan4 && !wan6 && !ppp) return null;
  const dns = [wan4?.dns1, wan4?.dns2].map(v => String(v || '').trim()).filter(Boolean);
  const ipv6Dns = [wan6?.ipv6Dns1, wan6?.ipv6Dns2].map(v => String(v || '').trim()).filter(Boolean);
  return {
    service: wan4?.servName || wan6?.servName || '',
    protocol: wan4?.protocol || wan6?.protocol || '',
    status: wan4?.strStatus || wan6?.strStatus || '',
    ipv4: wan4?.ipAddr || '',
    netmask: wan4?.netmask || '',
    gateway: wan4?.gateway || '',
    dns,
    vlan: parseNum(wan4?.vlanId ?? wan6?.vlanId),
    mac: formatMac(wan4?.MacAddr || wan6?.MacAddr),
    ipv6: wan6?.ipv6Addr || '',
    ipv6Prefix: wan6?.ipv6Prefix || '',
    ipv6Gateway: wan6?.ipv6Gateway || '',
    ipv6Dns,
    pppoeInterface: ppp?.name || '',
    pppoeStatus: ppp?.status || '',
    pppoeUptime: ppp?.uptime || '',
    pppoeAc: ppp?.ac_name || '',
  };
}

function buildResponse(
  cfg: OntConfig,
  opts: {
    cached: boolean;
    stale: boolean;
    fetchedAt?: number;
    durationMs?: number;
    error?: string | null;
    warning?: string | null;
    busy?: boolean;
    retryAt?: number | null;
    logoutOk?: boolean;
  },
): OntStatusResponse {
  const fetchedAtMs = opts.fetchedAt ?? cache?.fetchedAt ?? 0;
  const hasData = Boolean(cache?.optical);
  return {
    ok: hasData,
    configured: Boolean(cfg.user && cfg.password),
    source: cfg.host,
    fetchedAt: fetchedAtMs ? new Date(fetchedAtMs).toISOString() : null,
    infoUpdatedAt: cache?.infoFetchedAt ? new Date(cache.infoFetchedAt).toISOString() : null,
    cached: opts.cached,
    stale: opts.stale,
    busy: opts.busy ?? false,
    warning: opts.warning ?? null,
    error: opts.error ?? null,
    retryAt: opts.retryAt ? new Date(opts.retryAt).toISOString() : null,
    durationMs: opts.durationMs,
    logoutOk: opts.logoutOk,
    optical: cache?.optical ?? null,
    router: cache?.router ?? null,
    wan: cache?.wan ?? null,
  };
}

function failureSnapshot(cfg: OntConfig, now: number): OntStatusResponse {
  const hasCache = Boolean(cache?.optical);
  const failure = lastFailure;
  const message = failure?.message
    || (authBlocked
      ? 'Credenciais do roteador recusadas; tentativas automáticas pausadas.'
      : 'Roteador principal temporariamente indisponível.');
  return buildResponse(cfg, {
    cached: hasCache,
    stale: hasCache,
    fetchedAt: cache?.fetchedAt,
    error: message,
    busy: failure?.busy ?? false,
    retryAt: !authBlocked && nextAttemptAt > now ? nextAttemptAt : null,
  });
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ms = Math.max(200, Math.min(10000, Math.floor(timeoutMs)));
  return fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
}

async function getLoginChallenge(cfg: OntConfig): Promise<{ nonce: string; password: string; nonceC: string }> {
  let res: Response;
  try {
    res = await fetchWithTimeout(`${cfg.base}/boaform/getASPdata/web_login_encrypt_info`, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': UA,
        'Accept': '*/*',
        'X-Requested-With': 'XMLHttpRequest',
        'Referer': `${cfg.base}/login.html`,
      },
    }, LOGIN_NONCE_TIMEOUT_MS);
  } catch (err) {
    throw normalizeNetworkError(err, cfg);
  }
  if (res.status !== 200) {
    try { await res.body?.cancel(); } catch {}
    throw new OntCycleError('network', `Roteador respondeu HTTP ${res.status} ao obter desafio de login.`, 10000);
  }
  const text = await res.text().catch(() => '');
  const info = parseBoaResponse(text)._?.[0] || firstSection(parseBoaResponse(text)) || {};
  const nonce = String(info.nonce_s || '').trim();
  if (!nonce) {
    throw new OntCycleError('session', 'O roteador não retornou o desafio de autenticação (nonce).', 15000);
  }
  const flag = String(info.password_encrypt_flag ?? '0').trim();
  let password = cfg.password;
  let nonceC = '';
  if (flag === '1') {
    const realm = String(info.realm || '');
    const md5 = (value: string) => crypto.createHash('md5').update(value).digest('hex');
    nonceC = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)).join('');
    const passwordEncrypt = md5(`${cfg.user}:${realm}:${cfg.password}`);
    password = md5(`${passwordEncrypt}:${nonce}:${nonceC}`);
  }
  return { nonce, password, nonceC };
}

function normalizeNetworkError(err: unknown, cfg: OntConfig): OntCycleError {
  const name = String((err as any)?.name || '');
  if (name === 'TimeoutError' || name === 'AbortError') {
    return new OntCycleError('network', `Tempo esgotado ao acessar o roteador principal (${cfg.host}).`, 10000);
  }
  return new OntCycleError('network', `Roteador principal inacessível (${cfg.host}).`, 10000);
}

async function loginOnt(cfg: OntConfig, onPostStart: () => void): Promise<'ok' | 'have_session'> {
  const challenge = await getLoginChallenge(cfg);
  const body = new URLSearchParams({
    username: cfg.user,
    password: challenge.password,
    nonce_s: challenge.nonce,
    nonce_c: challenge.nonceC,
    csrfMask: challenge.nonce,
  }).toString();

  onPostStart();
  let res: Response;
  try {
    res = await fetchWithTimeout(`${cfg.base}/boaform/admin/formLogin`, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        'Accept': '*/*',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
        'Origin': cfg.base,
        'Referer': `${cfg.base}/login.html`,
      },
      body,
    }, LOGIN_TIMEOUT_MS);
  } catch (err) {
    throw normalizeNetworkError(err, cfg);
  }

  const text = await res.text().catch(() => '');
  if (res.status !== 200) {
    if (res.status >= 300 && res.status < 400) {
      throw new OntCycleError('session', 'Login do roteador não foi concluído (redirecionamento inesperado).', 15000);
    }
    throw new OntCycleError('network', `Roteador respondeu HTTP ${res.status} no login.`, 10000);
  }

  if (text.includes('LOGINED_ERROR_3')) {
    const match = text.match(/LOGINED_ERROR_3\s*=\s*(\d+)/);
    const seconds = match ? Number(match[1]) : 60;
    const waitMs = Math.min(3600_000, Math.max(30_000, (Number.isFinite(seconds) ? seconds : 60) * 1000 + 2500));
    throw new OntCycleError(
      'locked',
      `Roteador bloqueou temporariamente novas tentativas de login (tentativas anteriores incorretas). Aguardando ~${Math.ceil(waitMs / 1000)}s.`,
      waitMs,
    );
  }
  if (text.includes('PW_OR_NAME_FALSE') || text.includes('ADMINISTRATOR_ONLY')) {
    throw new OntCycleError(
      'auth',
      'O roteador recusou as credenciais configuradas. Verifique ONT_USER/ONT_PASSWORD no .env e reinicie o serviço; tentativas automáticas foram pausadas para evitar bloqueio.',
    );
  }
  if (text.includes('ANOTHER_USER_LOGINED') || text.includes('ANOTHER_SUSER_LOGINED')) {
    throw new OntCycleError(
      'busy',
      'Outro acesso está conectado ao roteador no momento. A leitura será retomada automaticamente.',
      BUSY_BACKOFF_MS,
    );
  }
  if (text.includes('YOU_HAVE_LOGINED')) {
    return 'have_session';
  }
  if (text.includes('DEFAULT_PASSWD') || text.includes('FIRST_BOOT_GUIDE')) {
    throw new OntCycleError(
      'unexpected',
      'O roteador está em fluxo de configuração inicial; leitura automática pausada para não alterar o equipamento.',
      300000,
    );
  }
  if (text.includes('DEFAULT_ERROR')) {
    throw new OntCycleError('unexpected', 'O roteador retornou erro de autenticação web; nova tentativa em instantes.', 60000);
  }
  if (!/<html|<!doctype/i.test(text)) {
    throw new OntCycleError('session', 'Resposta inesperada do login do roteador; sessão não confirmada.', 15000);
  }
  return 'ok';
}

async function fetchAsp(cfg: OntConfig, name: string, timeoutMs: number): Promise<string | null> {
  const res = await fetchWithTimeout(`${cfg.base}/boaform/getASPdata/${name}`, {
    method: 'GET',
    redirect: 'manual',
    headers: {
      'User-Agent': UA,
      'Accept': '*/*',
      'X-Requested-With': 'XMLHttpRequest',
      'Referer': `${cfg.base}/index.html`,
    },
  }, timeoutMs);
  if (res.status !== 200) {
    try { await res.body?.cancel(); } catch {}
    return null;
  }
  return await res.text();
}

async function logoutOnt(cfg: OntConfig): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout(`${cfg.base}/boaform/admin/formLogout`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'User-Agent': UA,
          'Accept': '*/*',
          'X-Requested-With': 'XMLHttpRequest',
          'Origin': cfg.base,
          'Referer': `${cfg.base}/index.html`,
        },
      }, LOGOUT_TIMEOUT_MS);
      try { await res.body?.cancel(); } catch {}
      if (res.status === 200 || (res.status >= 300 && res.status < 400)) return true;
    } catch {}
    if (attempt === 0) {
      await new Promise(resolve => setTimeout(resolve, 150));
    }
  }
  return false;
}

async function runCycle(cfg: OntConfig, force: boolean): Promise<OntStatusResponse> {
  const started = Date.now();
  const deadline = started + CYCLE_DEADLINE_MS;
  lastAttemptAt = started;

  let postAttempted = false;
  let confirmedRejected = false;
  let haveSession = false;
  let logoutOk: boolean | undefined;
  let result: OntStatusResponse | null = null;
  let failure: unknown = null;

  try {
    try {
      await loginOnt(cfg, () => { postAttempted = true; });
      haveSession = true;
    } catch (err) {
      if (err instanceof OntCycleError && ['auth', 'busy', 'locked', 'unexpected'].includes(err.code)) {
        confirmedRejected = true;
      }
      throw err;
    }

    const ponTimeout = Math.min(PON_TIMEOUT_MS, Math.max(500, deadline - Date.now() - 1000));
    let ponText: string | null;
    try {
      ponText = await fetchAsp(cfg, 'ponGetStatus', ponTimeout);
    } catch (err) {
      throw normalizeNetworkError(err, cfg);
    }
    if (ponText == null) {
      throw new OntCycleError('session', 'Não foi possível confirmar a sessão no roteador para ler os dados ópticos.', 15000);
    }

    const ponSections = parseBoaResponse(ponText);
    const pon = ponSections.pon_info?.[0]
      || Object.values(ponSections).flat().find(item => item && ('rx-power' in item || 'tx-power' in item || 'pon_mode' in item))
      || null;
    if (!pon || (!('rx-power' in pon) && !('tx-power' in pon) && !('pon_mode' in pon))) {
      throw new OntCycleError('parse', 'Resposta de status óptico inválida do roteador.', 30000);
    }
    const optical = parseOptical(pon);

    let router = cache?.router ?? null;
    let wan = cache?.wan ?? null;
    let infoFetchedAt = cache?.infoFetchedAt ?? 0;
    const needInfo = force || !cache || !cache.router || !cache.wan || (Date.now() - cache.infoFetchedAt > INFO_TTL_MS);

    if (needInfo) {
      const fetchOptional = async (name: string): Promise<Record<string, string> | null> => {
        const remaining = deadline - Date.now() - 1300; // reserva para o logout
        if (remaining < 350) return null;
        try {
          const text = await fetchAsp(cfg, name, Math.min(INFO_TIMEOUT_MS, remaining));
          if (!text) return null;
          return firstSection(parseBoaResponse(text));
        } catch {
          return null;
        }
      };
      const basic = await fetchOptional('dev_basic_info');
      const resource = await fetchOptional('dev_resource_info');
      const wan4 = await fetchOptional('listWanConfig');
      const wan6 = await fetchOptional('listWanConfigIpv6');
      const ppp = await fetchOptional('get_pppoe_status');
      const newRouter = parseRouterInfo(basic, resource);
      const newWan = parseWanInfo(wan4, wan6, ppp);
      if (newRouter) router = newRouter;
      if (newWan) wan = newWan;
      if (newRouter || newWan) infoFetchedAt = Date.now();
    }

    const now = Date.now();
    cache = {
      optical,
      router,
      wan,
      fetchedAt: now,
      infoFetchedAt: infoFetchedAt || cache?.infoFetchedAt || now,
    };
    lastFailure = null;
    nextAttemptAt = 0;
    result = buildResponse(cfg, { cached: false, stale: false, fetchedAt: now, durationMs: Date.now() - started });
  } catch (err) {
    failure = err;
  } finally {
    // Se houve sessão (ou o POST de login pode ter criado uma), encerra sempre.
    if (haveSession || (postAttempted && !confirmedRejected)) {
      logoutOk = await logoutOnt(cfg);
      if (!logoutOk) {
        console.warn('[ONT] logout não confirmado; a sessão expira pelo timeout do roteador');
      }
    }
  }

  if (result) {
    result.logoutOk = logoutOk;
    result.durationMs = Date.now() - started;
    if (logoutOk === false) {
      result.warning = 'A leitura foi obtida, mas o logout não foi confirmado; a sessão expira automaticamente no roteador.';
    }
    return result;
  }

  return handleFailure(cfg, failure, logoutOk, started);
}

function handleFailure(cfg: OntConfig, err: unknown, logoutOk: boolean | undefined, started: number): OntStatusResponse {
  let code: OntErrorCode = 'unexpected';
  let message = 'Falha inesperada ao consultar o roteador principal.';
  let retryAfterMs = 60000;

  if (err instanceof OntCycleError) {
    code = err.code;
    message = err.message;
    retryAfterMs = err.retryAfterMs ?? (code === 'auth' ? 0 : 60000);
  } else if (err && typeof err === 'object' && ['TimeoutError', 'AbortError'].includes(String((err as any).name || ''))) {
    code = 'network';
    message = `Tempo esgotado ao acessar o roteador principal (${cfg.host}).`;
    retryAfterMs = 10000;
  } else if (err instanceof TypeError || /fetch failed|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|socket/i.test(String((err as any)?.message || err))) {
    code = 'network';
    message = `Roteador principal inacessível (${cfg.host}).`;
    retryAfterMs = 10000;
  }

  let busy = false;
  if (code === 'auth') {
    // Nunca repetir automaticamente uma senha rejeitada: evita o bloqueio de 3 tentativas.
    authBlocked = true;
    nextAttemptAt = 0;
  } else {
    nextAttemptAt = Date.now() + Math.max(1000, retryAfterMs);
    busy = code === 'busy';
  }
  lastFailure = { code, message, busy };

  const response = buildResponse(cfg, {
    cached: Boolean(cache),
    stale: Boolean(cache),
    fetchedAt: cache?.fetchedAt,
    durationMs: Date.now() - started,
    error: message,
    busy,
    retryAt: !authBlocked && nextAttemptAt > Date.now() ? nextAttemptAt : null,
    logoutOk,
  });
  if (logoutOk === false) {
    response.warning = 'Logout do roteador não confirmado; a sessão expira automaticamente no roteador.';
  }
  return response;
}

export async function getOntStatus(options: { force?: boolean } = {}): Promise<OntStatusResponse> {
  const cfg = getOntConfig();
  if (!cfg.user || !cfg.password) {
    return buildResponse(cfg, {
      cached: false,
      stale: false,
      error: 'Credenciais do roteador principal não configuradas no backend (ONT_USER/ONT_PASSWORD).',
    });
  }

  if (inflight) return inflight;

  const now = Date.now();
  const force = Boolean(options.force);
  const cacheFresh = Boolean(cache && now - cache.fetchedAt < CACHE_TTL_MS);

  if (cache && !force && cacheFresh) {
    const hasIssue = authBlocked || Boolean(lastFailure);
    return buildResponse(cfg, {
      cached: true,
      stale: hasIssue || now < nextAttemptAt,
      fetchedAt: cache.fetchedAt,
      error: lastFailure?.message ?? null,
      busy: lastFailure?.busy ?? false,
      retryAt: !authBlocked && nextAttemptAt > now ? nextAttemptAt : null,
    });
  }

  if (force && cache && now - lastAttemptAt < MIN_REFRESH_MS) {
    const hasIssue = authBlocked || Boolean(lastFailure);
    return buildResponse(cfg, {
      cached: true,
      stale: hasIssue || now < nextAttemptAt,
      fetchedAt: cache.fetchedAt,
      error: lastFailure?.message ?? null,
      busy: lastFailure?.busy ?? false,
      retryAt: !authBlocked && nextAttemptAt > now ? nextAttemptAt : null,
    });
  }

  if (authBlocked) return failureSnapshot(cfg, now);
  if (now < nextAttemptAt) return failureSnapshot(cfg, now);

  const promise = runCycle(cfg, force).finally(() => {
    if (inflight === promise) inflight = null;
  });
  inflight = promise;
  return promise;
}
