import React, { useEffect, useMemo, useState } from 'react';
import { Film, Search, Plus, Star, Clock, CheckCircle2, Trash2, X, Loader2, Sparkles, Eye, Calendar, Info, RefreshCw, ImageOff } from 'lucide-react';
import { getAuthHeaders } from '../../services/authService';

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

type MovieStatus = 'watchlist' | 'watched';

interface MovieItem {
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
  watchedAt?: string | null;
  source?: 'tmdb' | 'manual';
}

interface TmdbResult {
  tmdbId: number;
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  year: string;
  rating: number;
}

const DEMO_MOVIES: MovieItem[] = [
  { id: 'demo-1', tmdbId: 27205, title: 'A Origem', overview: 'Um ladrão que rouba segredos corporativos através do uso da tecnologia de compartilhamento de sonhos recebe a tarefa inversa de plantar uma ideia na mente de um CEO.', posterUrl: 'https://image.tmdb.org/t/p/w500/9e3Dz7aCANy5aRUQF745IlNloJ1.jpg', year: '2010', rating: 8.4, status: 'watchlist', addedAt: new Date().toISOString(), source: 'tmdb' },
  { id: 'demo-2', tmdbId: 155, title: 'Batman: O Cavaleiro das Trevas', overview: 'Batman enfrenta o Coringa, um criminoso anárquico que mergulha Gotham no caos e testa os limites do herói.', posterUrl: 'https://image.tmdb.org/t/p/w500/iGZX91hIqM9Uu0KGhd4MUaJ0Rtm.jpg', year: '2008', rating: 8.5, status: 'watchlist', addedAt: new Date().toISOString(), source: 'tmdb' },
  { id: 'demo-3', tmdbId: 603, title: 'Matrix', overview: 'Um hacker descobre a verdade chocante sobre sua realidade e seu papel na guerra contra seus controladores.', posterUrl: 'https://image.tmdb.org/t/p/w500/lDqMDI3xpbB9UQRyeXfei0MXhqb.jpg', year: '1999', rating: 8.2, status: 'watched', addedAt: new Date().toISOString(), watchedAt: new Date().toISOString(), source: 'tmdb' },
  { id: 'demo-4', tmdbId: 157336, title: 'Interestelar', overview: 'Uma equipe de exploradores viaja através de um buraco de minhoca no espaço na tentativa de garantir a sobrevivência da humanidade.', posterUrl: 'https://image.tmdb.org/t/p/w500/nCbkOyOMTEwlEV0LtCOvCnwEONA.jpg', year: '2014', rating: 8.5, status: 'watchlist', addedAt: new Date().toISOString(), source: 'tmdb' },
];

const panel = 'rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]';

function Poster({ url, title, className = '' }: { url?: string | null; title: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (!url || broken) {
    return (
      <div className={`bg-gradient-to-br from-[#2a2f3a] to-[#14171c] flex flex-col items-center justify-center text-[#9CA3AF] ${className}`}>
        <ImageOff className="w-8 h-8 mb-2 opacity-60" />
        <span className="text-[10px] font-mono px-3 text-center line-clamp-2">{title}</span>
      </div>
    );
  }
  return <img src={url} alt={title} className={className} loading="lazy" onError={() => setBroken(true)} />;
}

export const MoviesTab: React.FC = () => {
  const [items, setItems] = useState<MovieItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<TmdbResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MovieItem | null>(null);
  const [activeView, setActiveView] = useState<'watchlist' | 'watched'>('watchlist');
  const [notice, setNotice] = useState<string | null>(null);
  const [usingDemo, setUsingDemo] = useState(false);
  const [addingId, setAddingId] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiJson<MovieItem[]>('/api/movies');
      if (Array.isArray(data) && data.length > 0) {
        setItems(data);
        setUsingDemo(false);
      } else {
        // show demo visuals so user can see layout
        setItems(DEMO_MOVIES);
        setUsingDemo(true);
      }
    } catch {
      setItems(DEMO_MOVIES);
      setUsingDemo(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const watchlist = useMemo(() => items.filter(i => i.status === 'watchlist'), [items]);
  const watched = useMemo(() => items.filter(i => i.status === 'watched'), [items]);
  const visible = activeView === 'watchlist' ? watchlist : watched;

  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) { setResults([]); return; }
    setSearching(true);
    setSearchError(null);
    try {
      const data = await apiJson<{ results: TmdbResult[]; error?: string }>(`/api/movies/search?q=${encodeURIComponent(q)}`);
      setResults(Array.isArray(data?.results) ? data.results : []);
      if ((data as any)?.error) setSearchError((data as any).error);
    } catch (err: any) {
      setSearchError(err?.message || 'Falha ao buscar filmes.');
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const addMovie = async (r: TmdbResult) => {
    setAddingId(r.tmdbId);
    try {
      const payload = { tmdbId: r.tmdbId, title: r.title, overview: r.overview, posterUrl: r.posterUrl, backdropUrl: r.backdropUrl, year: r.year, rating: r.rating, status: 'watchlist' as MovieStatus };
      const saved = await apiJson<MovieItem>('/api/movies', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      setItems(prev => {
        const base = usingDemo ? [] : prev;
        const exists = base.some(m => m.tmdbId && m.tmdbId === r.tmdbId);
        if (exists) return base;
        return [saved || { ...payload, id: `local-${Date.now()}`, addedAt: new Date().toISOString(), source: 'tmdb' }, ...base];
      });
      setUsingDemo(false);
      setNotice(`"${r.title}" adicionado à sua lista.`);
      setTimeout(() => setNotice(null), 2500);
    } catch (err: any) {
      // fallback local
      const local: MovieItem = { id: `local-${Date.now()}`, tmdbId: r.tmdbId, title: r.title, overview: r.overview, posterUrl: r.posterUrl, backdropUrl: r.backdropUrl, year: r.year, rating: r.rating, status: 'watchlist', addedAt: new Date().toISOString(), source: 'tmdb' };
      setItems(prev => { const base = usingDemo ? [] : prev; return base.some(m=>m.tmdbId===r.tmdbId)?base:[local, ...base]; });
      setUsingDemo(false);
      setNotice(`"${r.title}" adicionado localmente (API indisponível).`);
      setTimeout(() => setNotice(null), 3000);
    } finally {
      setAddingId(null);
    }
  };

  const markWatched = async (movie: MovieItem) => {
    const nextStatus: MovieStatus = movie.status === 'watched' ? 'watchlist' : 'watched';
    const optimistic = { ...movie, status: nextStatus, watchedAt: nextStatus === 'watched' ? new Date().toISOString() : null };
    setItems(prev => prev.map(m => m.id === movie.id ? optimistic : m));
    setSelected(s => s && s.id === movie.id ? optimistic : s);
    if (movie.id.startsWith('demo-') || movie.id.startsWith('local-')) return;
    try {
      await apiJson(`/api/movies/${encodeURIComponent(movie.id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: nextStatus }) });
    } catch { /* optimistic */ }
  };

  const removeMovie = async (movie: MovieItem) => {
    setItems(prev => prev.filter(m => m.id !== movie.id));
    setSelected(s => s && s.id === movie.id ? null : s);
    if (movie.id.startsWith('demo-') || movie.id.startsWith('local-')) return;
    try { await apiJson(`/api/movies/${encodeURIComponent(movie.id)}`, { method: 'DELETE' }); } catch { /* ignore */ }
  };

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      <div className={`${panel} p-4 sm:p-5`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
              <Film className="w-5 h-5 text-[#E5E7EB]" />
            </div>
            <div>
              <h1 className="text-xl font-black font-title tracking-tight text-[#F3F4F6]">Filmes</h1>
              <p className="text-xs text-[#A1A7B3] mt-0.5">Sua lista para assistir, com capa e sinopse. Adicione por busca (TMDB).</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-white/[0.07] border border-white/[0.12] text-[#D1D5DB]">{watchlist.length} na lista</span>
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#22C55E]/10 border border-[#22C55E]/25 text-[#86EFAC]">{watched.length} {watched.length === 1 ? 'assistido' : 'assistidos'}</span>
            <button onClick={load} className="min-h-[40px] px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"><RefreshCw className={`w-3.5 h-3.5 ${loading?'animate-spin':''}`} />Atualizar</button>
          </div>
        </div>

        <form onSubmit={runSearch} className="mt-4 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar filme por nome (ex: Matrix, Interestelar...)" className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-white/[0.06] border border-white/[0.14] text-sm text-[#F3F4F6] placeholder:text-[#8B909A] focus:outline-none focus:border-white/35 focus:bg-white/[0.09] transition-colors" />
          </div>
          <button type="submit" disabled={searching} className="min-h-[44px] px-4 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.24] text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer transition-colors">
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />} Buscar
          </button>
        </form>

        {searchError && <div className="mt-3 text-xs text-[#FCD34D] bg-[#F59E0B]/10 border border-[#F59E0B]/25 rounded-xl px-3 py-2">{searchError}</div>}
        {notice && <div className="mt-3 text-xs text-[#86EFAC] bg-[#22C55E]/10 border border-[#22C55E]/25 rounded-xl px-3 py-2">{notice}</div>}

        {results.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-bold text-[#F3F4F6] flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#D1D5DB]" />Resultados da busca</h2>
              <button onClick={() => setResults([])} className="text-xs text-[#A1A7B3] hover:text-white cursor-pointer">Limpar</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
              {results.map(r => (
                <div key={r.tmdbId} className="group rounded-xl bg-white/[0.05] border border-white/[0.12] overflow-hidden hover:border-white/[0.28] hover:bg-white/[0.08] transition-all">
                  <div className="aspect-[2/3] relative overflow-hidden bg-[#111318]">
                    <Poster url={r.posterUrl} title={r.title} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <button onClick={() => addMovie(r)} disabled={addingId === r.tmdbId} className="absolute bottom-2 left-2 right-2 min-h-[36px] rounded-lg bg-white/90 hover:bg-white text-[#111318] text-[11px] font-bold flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-all cursor-pointer disabled:opacity-60">
                      {addingId === r.tmdbId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Adicionar
                    </button>
                  </div>
                  <div className="p-2.5">
                    <p className="text-xs font-bold text-[#F3F4F6] line-clamp-2 leading-snug">{r.title}</p>
                    <div className="flex items-center justify-between mt-1.5 text-[10px] text-[#A1A7B3] font-mono">
                      <span>{r.year || '—'}</span>
                      <span className="flex items-center gap-1"><Star className="w-3 h-3 text-[#FBBF24]" />{r.rating ? r.rating.toFixed(1) : '—'}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className={`${panel} p-4 sm:p-5`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <button onClick={() => setActiveView('watchlist')} className={`min-h-[40px] px-4 rounded-xl text-sm font-bold border transition-colors cursor-pointer ${activeView==='watchlist' ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.05] text-[#D1D5DB] border-white/[0.12] hover:bg-white/[0.1]'}`}>
              <span className="inline-flex items-center gap-2"><Clock className="w-4 h-4" />Quero assistir ({watchlist.length})</span>
            </button>
            <button onClick={() => setActiveView('watched')} className={`min-h-[40px] px-4 rounded-xl text-sm font-bold border transition-colors cursor-pointer ${activeView==='watched' ? 'bg-white/[0.18] text-white border-white/[0.28]' : 'bg-white/[0.05] text-[#D1D5DB] border-white/[0.12] hover:bg-white/[0.1]'}`}>
              <span className="inline-flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />Assistidos ({watched.length})</span>
            </button>
          </div>
          {usingDemo && <span className="text-[10px] font-mono px-2 py-1 rounded-lg bg-[#F59E0B]/10 text-[#FCD34D] border border-[#F59E0B]/25">Exemplos visuais (adicione o primeiro filme para salvar sua lista)</span>}
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-[#A1A7B3]">
            <Loader2 className="w-7 h-7 animate-spin mb-3" />
            <p className="text-sm">Carregando filmes...</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center mb-4">
              <Film className="w-7 h-7 text-[#9CA3AF]" />
            </div>
            <p className="text-base font-bold text-[#F3F4F6]">{activeView === 'watchlist' ? 'Nenhum filme na sua lista' : 'Nenhum filme assistido ainda'}</p>
            <p className="text-sm text-[#A1A7B3] mt-1 max-w-md">Use a busca acima para encontrar um filme e adicionar à sua lista. A capa e a sinopse serão preenchidas automaticamente.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {visible.map(movie => (
              <button key={movie.id} onClick={() => setSelected(movie)} className="group text-left rounded-2xl bg-white/[0.04] border border-white/[0.1] overflow-hidden hover:border-white/[0.28] hover:bg-white/[0.07] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                <div className="aspect-[2/3] relative overflow-hidden bg-[#111318]">
                  <Poster url={movie.posterUrl} title={movie.title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                  <div className="absolute top-2 right-2">
                    <span className={`text-[9px] font-bold px-2 py-1 rounded-full border backdrop-blur-sm ${movie.status === 'watched' ? 'bg-[#22C55E]/20 text-[#86EFAC] border-[#22C55E]/35' : 'bg-black/50 text-white border-white/20'}`}>
                      {movie.status === 'watched' ? 'ASSISTIDO' : 'NA LISTA'}
                    </span>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    <p className="text-sm font-bold text-white line-clamp-2 leading-snug drop-shadow">{movie.title}</p>
                    <div className="flex items-center gap-2 mt-1 text-[10px] text-[#E5E7EB]/90 font-mono">
                      <span>{movie.year || '—'}</span>
                      {movie.rating ? <span className="flex items-center gap-1"><Star className="w-3 h-3 text-[#FBBF24] fill-[#FBBF24]" />{movie.rating.toFixed(1)}</span> : null}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={() => setSelected(null)} />
          <div className="relative w-full max-w-2xl max-h-[85vh] overflow-auto rounded-2xl border border-white/[0.12] bg-[#16191F]/98 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
            <div className="flex items-start gap-4 p-4 sm:p-5">
              <div className="w-28 sm:w-36 shrink-0">
                <div className="aspect-[2/3] rounded-xl overflow-hidden bg-[#0f1116] border border-white/[0.08]">
                  <Poster url={selected.posterUrl} title={selected.title} className="w-full h-full object-cover" />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2 pr-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${selected.status === 'watched' ? 'bg-[#22C55E]/15 text-[#86EFAC] border-[#22C55E]/30' : 'bg-white/[0.08] text-[#E5E7EB] border-white/[0.16]'}`}>
                        {selected.status === 'watched' ? 'ASSISTIDO' : 'NA LISTA'}
                      </span>
                      {selected.year && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-[#D1D5DB] border border-white/[0.12] inline-flex items-center gap-1"><Calendar className="w-3 h-3" />{selected.year}</span>}
                      {selected.rating ? <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#FBBF24]/10 text-[#FDE68A] border border-[#FBBF24]/25 inline-flex items-center gap-1"><Star className="w-3 h-3 fill-[#FBBF24]" />{selected.rating.toFixed(1)}</span> : null}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black font-title text-[#F3F4F6] leading-tight">{selected.title}</h2>
                  </div>
                  <button onClick={() => setSelected(null)} className="w-9 h-9 shrink-0 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-white flex items-center justify-center cursor-pointer" aria-label="Fechar">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <p className="mt-3 text-sm text-[#C9CDD6] leading-relaxed whitespace-pre-line max-h-[28vh] overflow-auto pr-1">{selected.overview || 'Sem sinopse disponível.'}</p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button onClick={() => markWatched(selected)} className={`min-h-[38px] px-3.5 rounded-xl text-sm font-bold border flex items-center gap-2 cursor-pointer transition-colors ${selected.status === 'watched' ? 'bg-white/[0.08] hover:bg-white/[0.14] text-white border-white/[0.16]' : 'bg-[#22C55E]/18 hover:bg-[#22C55E]/28 text-[#D1FAE5] border-[#22C55E]/35'}`}>
                    {selected.status === 'watched' ? <><Clock className="w-4 h-4" />Voltar para lista</> : <><CheckCircle2 className="w-4 h-4" />Marcar como assistido</>}
                  </button>
                  <button onClick={() => removeMovie(selected)} className="min-h-[38px] px-3.5 rounded-xl text-sm font-bold bg-[#EF4444]/10 hover:bg-[#EF4444]/18 text-[#FCA5A5] border border-[#EF4444]/25 flex items-center gap-2 cursor-pointer transition-colors">
                    <Trash2 className="w-4 h-4" />Remover
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#8B909A]">
                  <span className="inline-flex items-center gap-1.5"><Info className="w-3.5 h-3.5" />Adicionado: {new Date(selected.addedAt).toLocaleString('pt-BR')}</span>
                  {selected.watchedAt && <span className="inline-flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" />Assistido: {new Date(selected.watchedAt).toLocaleString('pt-BR')}</span>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
