import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export type MovieStatus = 'watchlist' | 'watched';

export interface MovieItem {
  id: string;
  tmdbId?: number;
  title: string;
  overview: string;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  year?: string;
  rating?: number;
  status: MovieStatus;
  addedAt: string;
  updatedAt?: string;
  watchedAt?: string | null;
  source?: 'tmdb' | 'manual';
}

export interface TmdbResult {
  tmdbId: number;
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  year: string;
  rating: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'movies.json');

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, '[]', 'utf-8');
}

function readAll(): MovieItem[] {
  ensure();
  try {
    const raw = fs.readFileSync(FILE, 'utf-8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeAll(items: MovieItem[]) {
  ensure();
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf-8');
  fs.renameSync(tmp, FILE);
}

export function listMovies(): MovieItem[] {
  return readAll().sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
}

export function createMovie(input: Partial<MovieItem>): MovieItem {
  const now = new Date().toISOString();
  const items = readAll();
  const tmdbId = input.tmdbId ? Number(input.tmdbId) : undefined;
  if (tmdbId) {
    const existing = items.find(m => m.tmdbId === tmdbId);
    if (existing) {
      // Já existe: preserva o estado atual (ex.: assistido) ao adicionar novamente pela busca.
      // Alterações de status devem ser feitas via updateMovie/PATCH.
      return existing;
    }
  }
  const item: MovieItem = {
    id: crypto.randomUUID(),
    tmdbId,
    title: String(input.title || '').trim() || 'Sem título',
    overview: String(input.overview || '').trim(),
    posterUrl: input.posterUrl || null,
    backdropUrl: input.backdropUrl || null,
    year: String(input.year || '').trim(),
    rating: typeof input.rating === 'number' ? input.rating : (Number(input.rating) || undefined),
    status: input.status === 'watched' ? 'watched' : 'watchlist',
    addedAt: now,
    updatedAt: now,
    watchedAt: input.status === 'watched' ? now : null,
    source: input.source === 'manual' ? 'manual' : 'tmdb',
  };
  items.push(item);
  writeAll(items);
  return item;
}

export function updateMovie(id: string, patch: Partial<MovieItem>): MovieItem | null {
  const items = readAll();
  const idx = items.findIndex(m => m.id === id);
  if (idx === -1) return null;
  const prev = items[idx];
  const next: MovieItem = { ...prev, ...patch, id: prev.id, addedAt: prev.addedAt, updatedAt: new Date().toISOString() };
  if (patch.title !== undefined) next.title = String(patch.title).trim() || prev.title;
  if (patch.overview !== undefined) next.overview = String(patch.overview).trim();
  if (patch.status !== undefined) {
    next.status = patch.status === 'watched' ? 'watched' : 'watchlist';
    next.watchedAt = next.status === 'watched' ? (prev.watchedAt || new Date().toISOString()) : null;
  }
  items[idx] = next;
  writeAll(items);
  return next;
}

export function deleteMovie(id: string): boolean {
  const items = readAll();
  const next = items.filter(m => m.id !== id);
  if (next.length === items.length) return false;
  writeAll(next);
  return true;
}

function getTmdbAuth() {
  const bearer = (process.env.TMDB_READ_TOKEN || process.env.TMDB_BEARER_TOKEN || '').trim();
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
  return { bearer, apiKey };
}

export function getTmdbConfigStatus() {
  const { bearer, apiKey } = getTmdbAuth();
  return { configured: Boolean(bearer || apiKey), mode: bearer ? 'bearer' : apiKey ? 'api_key' : 'none' as const };
}

export async function searchMoviesTmdb(query: string): Promise<{ results: TmdbResult[]; error?: string }> {
  const q = String(query || '').trim();
  if (!q) return { results: [] };
  const { bearer, apiKey } = getTmdbAuth();
  if (!bearer && !apiKey) {
    return { results: [], error: 'TMDB não configurado. Defina TMDB_READ_TOKEN (recomendado) ou TMDB_API_KEY no ambiente do servidor.' };
  }

  const url = new URL('https://api.themoviedb.org/3/search/movie');
  url.searchParams.set('query', q);
  url.searchParams.set('include_adult', 'false');
  url.searchParams.set('language', 'pt-BR');
  url.searchParams.set('page', '1');
  if (!bearer && apiKey) url.searchParams.set('api_key', apiKey);

  const headers: Record<string, string> = { 'Accept': 'application/json' };
  if (bearer) headers['Authorization'] = `Bearer ${bearer}`;

  const res = await fetch(url.toString(), { headers, signal: AbortSignal.timeout(10000) });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    return { results: [], error: `TMDB erro ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}` };
  }
  const data: any = await res.json();
  const results: TmdbResult[] = Array.isArray(data?.results) ? data.results.slice(0, 24).map((m: any) => ({
    tmdbId: Number(m.id),
    title: String(m.title || m.original_title || 'Sem título'),
    overview: String(m.overview || ''),
    posterUrl: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : null,
    backdropUrl: m.backdrop_path ? `https://image.tmdb.org/t/p/w780${m.backdrop_path}` : null,
    year: String(m.release_date || '').slice(0, 4),
    rating: typeof m.vote_average === 'number' ? m.vote_average : 0,
  })) : [];
  return { results };
}
