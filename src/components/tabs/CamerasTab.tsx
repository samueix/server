import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  RefreshCw,
  Maximize2,
  Minimize2,
  WifiOff,
  Activity,
  HardDrive,
  Shield,
  AlertTriangle,
  Info,
  Film,
  Gamepad2,
  Volume2,
  VolumeX,
  Lightbulb,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Square,
  ZoomIn,
  ZoomOut,
  RotateCcw
} from 'lucide-react';
import { getAuthHeaders, getAuthQueryParam } from '../../services/authService';
import { UbuntuRoundelLogo } from '../UbuntuRoundelLogo';

interface CamStatus {
  id: string;
  name: string;
  ip: string;
  mac?: string;
  nvrEnabled?: boolean;
  brand?: string;
  model?: string;
  onvifPort?: number;
  rtspPort?: number;
  mainPath: string;
  subPath: string;
  streamNameMain: string;
  streamNameSub: string;
  online: boolean;
  error: string | null;
  latencyMs: number | null;
}


const CameraCard: React.FC<{
  cam: CamStatus;
  onRefresh: () => void;
  active: boolean;
  onActivate: () => void;
  onRemove?: () => void;
  removing?: boolean;
  onConfirmRemove?: () => void;
  onCancelRemove?: () => void;
}> = ({ cam, onRefresh, active, onActivate, onRemove, removing, onConfirmRemove, onCancelRemove }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const moveTimer = useRef<any>(null);
  const keysDown = useRef<Set<string>>(new Set());
  const reconnectTimer = useRef<any>(null);

  const [fullscreen, setFullscreen] = useState(false);
  const [liveState, setLiveState] = useState<'connecting' | 'live' | 'error'>('connecting');
  const liveStateRef = useRef<'connecting' | 'live' | 'error'>('connecting');
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [details, setDetails] = useState<any>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [rec, setRec] = useState<any>(null);
  const [recLoading, setRecLoading] = useState(false);
  const [ptzBusy, setPtzBusy] = useState('');
  const [audioOn, setAudioOn] = useState(false);
  const [ledMsg, setLedMsg] = useState<string | null>(null);
  const [ptzSpeed, setPtzSpeed] = useState(1);
  const [quality, setQuality] = useState<'sd' | 'hd'>('sd');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panDrag = useRef<{ dragging: boolean; startX: number; startY: number; baseX: number; baseY: number }>({ dragging: false, startX: 0, startY: 0, baseX: 0, baseY: 0 });
  const retryCountRef = useRef<number>(0);
  const MAX_AUTO_RETRIES = 4;
  const activePath = quality === 'hd' ? cam.mainPath : cam.subPath;

  const setLive = (s: 'connecting' | 'live' | 'error') => {
    liveStateRef.current = s;
    setLiveState(s);
  };

  const audioAbortRef = useRef<AbortController | null>(null);
  const suppressAudioErrorRef = useRef(false);
  const ptzHeldRef = useRef(false);
  const stopAudio = useCallback(() => {
    suppressAudioErrorRef.current = true;
    audioAbortRef.current?.abort();
    audioAbortRef.current = null;
    const el = audioRef.current;
    if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
    if (audioBlobRef.current) { URL.revokeObjectURL(audioBlobRef.current); audioBlobRef.current=null; }
  }, []);

  const stopStream = useCallback(() => {
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const startStream = useCallback(async (manual = false) => {
    stopStream();
    if (manual) retryCountRef.current = 0;
    setLive('connecting');
    setPlayerError(null);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await fetch(`${activePath}/stream.mjpeg`, {
        headers: getAuthHeaders(),
        signal: ac.signal,
        cache: 'no-store',
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      let buf = new Uint8Array(0);
      const findSeq = (arr: Uint8Array, a: number, b: number, from = 0) => {
        for (let i = from; i < arr.length - 1; i++) {
          if (arr[i] === a && arr[i + 1] === b) return i;
        }
        return -1;
      };
      const concat = (a: Uint8Array, b: Uint8Array) => {
        const c = new Uint8Array(a.length + b.length);
        c.set(a, 0);
        c.set(b, a.length);
        return c;
      };
      while (!ac.signal.aborted) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        buf = concat(buf, value);
        let soi = findSeq(buf, 0xff, 0xd8);
        while (soi !== -1) {
          const eoi = findSeq(buf, 0xff, 0xd9, soi + 2);
          if (eoi === -1) {
            if (soi > 0) buf = buf.slice(soi);
            break;
          }
          const frame = buf.slice(soi, eoi + 2);
          buf = buf.slice(eoi + 2);
          const url = URL.createObjectURL(new Blob([frame], { type: 'image/jpeg' }));
          const old = objectUrlRef.current;
          objectUrlRef.current = url;
          if (imgRef.current) imgRef.current.src = url;
          if (old) URL.revokeObjectURL(old);
          retryCountRef.current = 0;
          if (liveStateRef.current !== 'live') setLive('live');
          soi = findSeq(buf, 0xff, 0xd8);
        }
        if (buf.length > 2_000_000) buf = buf.slice(-1_000_000);
      }
      if (!ac.signal.aborted) throw new Error('stream encerrado');
    } catch (e: any) {
      if (ac.signal.aborted) return;
      retryCountRef.current += 1;
      setLive('error');
      const maxAttempts = cam.online ? MAX_AUTO_RETRIES : 1;
      if (retryCountRef.current < maxAttempts) {
        const delayMs = Math.min(10000, 1500 * Math.pow(2, retryCountRef.current - 1));
        setPlayerError(`${e?.message || 'Falha no stream'} (tentativa ${retryCountRef.current}/${maxAttempts})`);
        reconnectTimer.current = setTimeout(() => {
          if (!ac.signal.aborted) void startStream(false);
        }, delayMs);
      } else {
        setPlayerError(
          cam.online
            ? `${e?.message || 'Falha no stream ao vivo'}. Limite automático atingido.`
            : 'Câmera sem sinal na rede. Verifique alimentação/IP e clique em Reconectar.'
        );
      }
    }
  }, [activePath, cam.online, stopStream]);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/cameras/${cam.id}/details`, { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((d) => { if (mounted) setDetails(d); })
      .catch(() => {});
    return () => { mounted = false; };
  }, [cam.id]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => {
        const next = Math.min(4, Math.max(1, +(z + (e.deltaY < 0 ? 0.2 : -0.2)).toFixed(2)));
        if (next === 1) setPan({ x: 0, y: 0 });
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    startStream();
    const onVis = () => {
      if (document.visibilityState === 'visible') startStream();
      else stopStream();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      stopStream();
      stopAudio();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [startStream, stopStream, stopAudio]);

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) await el.requestFullscreen?.();
    else await document.exitFullscreen?.();
  };

  const sendPtz = useCallback(async (action: string, speed?: number) => {
    setPtzBusy(action);
    try {
      await fetch(`/api/cameras/${cam.id}/ptz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ action, speed: speed ?? ptzSpeed }),
      });
    } finally {
      setPtzBusy('');
    }
  }, [cam.id, ptzSpeed]);


  const doPtz = useCallback(
    async (action: string) => {
      if (moveTimer.current) {
        clearTimeout(moveTimer.current);
        moveTimer.current = null;
      }
      await sendPtz(action);
    },
    [sendPtz]
  );

  const startHoldPtz = useCallback((action: string) => {
    if (moveTimer.current) { clearInterval(moveTimer.current); moveTimer.current = null; }
    ptzHeldRef.current = true;
    void sendPtz(action);
    moveTimer.current = setInterval(() => {
      if (!ptzHeldRef.current) return;
      void sendPtz(action);
    }, 450);
  }, [sendPtz]);

  const endHoldPtz = useCallback(() => {
    if (!ptzHeldRef.current) return;
    ptzHeldRef.current = false;
    if (moveTimer.current) { clearInterval(moveTimer.current); moveTimer.current = null; }
    void sendPtz('stop');
  }, [sendPtz]);

  useEffect(() => {
    if (!active) return;
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      const tag = el?.tagName?.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el?.isContentEditable;
    };
    const keyMap: Record<string, string> = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
    };
    const onDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const action = keyMap[e.key];
      if (!action) return;
      e.preventDefault();
      if (keysDown.current.has(e.key)) return;
      keysDown.current.add(e.key);
      void doPtz(action);
    };
    const onUp = (e: KeyboardEvent) => {
      const action = keyMap[e.key];
      if (!action) return;
      e.preventDefault();
      keysDown.current.delete(e.key);
      if (keysDown.current.size === 0) void doPtz('stop');
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      keysDown.current.clear();
    };
  }, [active, doPtz]);

  const loadDetails = async () => {
    setDetailsOpen((v) => !v);
    if (details) return;
    try {
      const r = await fetch(`/api/cameras/${cam.id}/details`, { headers: getAuthHeaders() });
      setDetails(await r.json());
    } catch (e: any) {
      setDetails({ ok: false, error: e?.message || String(e) });
    }
  };

  const probeRecordings = async () => {
    setRecLoading(true);
    try {
      const r = await fetch(`/api/cameras/${cam.id}/recordings`, { headers: getAuthHeaders() });
      setRec(await r.json());
    } catch (e: any) {
      setRec({ ok: false, error: e?.message || String(e) });
    } finally {
      setRecLoading(false);
    }
  };

  const [audioErr, setAudioErr] = useState<string | null>(null);

  const toggleAudio = async () => {
    const next = !audioOn;
    setAudioErr(null);
    setAudioOn(next);
    const el = audioRef.current;
    if (!el) return;
    if (!next) { stopAudio(); return; }
    try {
      stopAudio();
      suppressAudioErrorRef.current = false;
      const MS = (window as any).MediaSource;
      const canMS = !!MS && MS.isTypeSupported?.('audio/mpeg');
      if (canMS) {
        const mediaSource = new MS();
        const objUrl = URL.createObjectURL(mediaSource);
        audioBlobRef.current = objUrl;
        el.src = objUrl;
        el.load();
        const ac = new AbortController();
        audioAbortRef.current = ac;
        await new Promise<void>((resolve, reject) => {
          mediaSource.addEventListener('sourceopen', async () => {
            try {
              const sb = mediaSource.addSourceBuffer('audio/mpeg');
              const res = await fetch(`/api/cameras/${cam.id}/audio.mp3?t=${Date.now()}`, { headers: getAuthHeaders(), cache: 'no-store', signal: ac.signal });
              if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
              const reader = res.body.getReader();
              const pump = async (): Promise<void> => {
                if (ac.signal.aborted) { resolve(); return; }
                const { value, done } = await reader.read();
                if (done) { try { if (mediaSource.readyState==='open') mediaSource.endOfStream(); } catch {} resolve(); return; }
                if (value?.length) {
                  await new Promise<void>((r2, j2) => {
                    const onEnd = () => { sb.removeEventListener('updateend', onEnd); sb.removeEventListener('error', onErr); r2(); };
                    const onErr = () => { sb.removeEventListener('updateend', onEnd); sb.removeEventListener('error', onErr); j2(new Error('sourcebuffer error')); };
                    sb.addEventListener('updateend', onEnd); sb.addEventListener('error', onErr);
                    try { sb.appendBuffer(value.buffer.slice(value.byteOffset, value.byteOffset+value.byteLength)); } catch (e) { onErr(); }
                  });
                  if (el.paused) { try { await el.play(); resolve(); } catch {} }
                }
                return pump();
              };
              pump().catch(reject);
            } catch (e) { reject(e); }
          }, { once: true });
        });
      } else {
        const q = getAuthQueryParam();
        el.src = `/api/cameras/${cam.id}/audio.mp3?t=${Date.now()}${q ? `&${q}` : ''}`;
        el.load();
        await el.play();
      }
    } catch (e:any) {
      if (String(e?.name) === 'AbortError') return;
      setAudioOn(false);
      setAudioErr(e?.message || 'Falha ao reproduzir áudio');
      stopAudio();
    }
  };

  const setLed = async (mode: 'on' | 'off' | 'auto') => {
    setLedMsg('...');
    try {
      const r = await fetch(`/api/cameras/${cam.id}/led`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ mode }),
      });
      const d = await r.json();
      setLedMsg(d.error || d.message || (d.ok ? 'OK' : 'Não suportado'));
    } catch (e: any) {
      setLedMsg(e?.message || 'falha');
    }
  };

  return (
    <div
      onClick={onActivate}
      className={`rounded-2xl bg-[#181B20]/72 backdrop-blur-md border shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] overflow-hidden transition-colors ${
        active ? 'border-white/[0.3] ring-1 ring-white/25' : 'border-white/[0.12]'
      }`}
    >
      {/* Cabeçalho do Card da Câmera */}
      <div className="p-3 sm:p-4 bg-white/[0.04] border-b border-white/[0.1] flex items-center justify-between gap-2.5 sm:gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-7 h-7 rounded-lg bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-[#E5E7EB]" />
            </div>
            <h3 className="font-black font-title text-base text-white truncate">{cam.name}</h3>
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                cam.online ? 'bg-[#22C55E]/15 text-[#6EE7B7] border-[#22C55E]/35' : 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35'
              }`}
            >
              {cam.online ? 'ONLINE' : 'OFFLINE'}
            </span>
            {active && (
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white/[0.16] text-white border border-white/[0.24]">
                TECLADO ATIVO
              </span>
            )}
          </div>
          <div className="text-xs text-[#9CA3AF] mt-1 font-mono font-semibold truncate">
            {cam.ip} {cam.mac ? `• ${cam.mac}` : ''}
            {cam.latencyMs !== null ? ` • ${cam.latencyMs} ms` : ''}
            {details?.device?.manufacturer || details?.device?.model
              ? ` • ONVIF: ${[details.device.manufacturer, details.device.model].filter(Boolean).join(' ')}`
              : cam.brand || cam.model
              ? ` • Config: ${[cam.brand, cam.model].filter(Boolean).join(' ')}`
              : ''}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleAudio();
            }}
            aria-label="Alternar áudio da câmera"
            title="Áudio"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
              audioOn
                ? 'bg-white/[0.2] text-white border-white/[0.3]'
                : 'bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] border-white/[0.14]'
            }`}
          >
            {audioOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setQuality((q) => (q === 'hd' ? 'sd' : 'hd'));
            }}
            aria-label={quality === 'hd' ? 'Mudar rota para SD' : 'Mudar rota para HD'}
            title="Rota solicitada (backend transmite MJPEG em SD subStream para estabilidade)"
            className="min-w-[44px] h-9 px-2 rounded-xl border flex items-center justify-center cursor-pointer transition-colors text-[11px] font-mono font-bold bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] border-white/[0.14]"
          >
            {quality === 'hd' ? 'SD (MJPEG)' : 'SD'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void startStream(true);
              onRefresh();
            }}
            aria-label="Reconectar câmera"
            title="Reconectar"
            className="w-9 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] border border-white/[0.14] flex items-center justify-center cursor-pointer transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              loadDetails();
            }}
            aria-label="Informações da câmera"
            title="Informações"
            className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
              detailsOpen
                ? 'bg-[#38BDF8]/20 text-[#7DD3FC] border-[#38BDF8]/40'
                : 'bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] border-white/[0.14]'
            }`}
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFullscreen();
            }}
            aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            title="Tela cheia"
            className="w-9 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] border border-white/[0.14] flex items-center justify-center cursor-pointer transition-colors"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          {onRemove && !removing && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRemove(); }}
              className="min-h-[36px] text-[11px] font-mono px-3 py-1 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-[#EF4444]/20 hover:text-[#FCA5A5] hover:border-[#EF4444]/35 text-[#D1D5DB] cursor-pointer transition-colors"
              title="Remover câmera"
              aria-label="Remover câmera"
            >
              Remover
            </button>
          )}
          {removing && (
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={(e) => { e.stopPropagation(); onConfirmRemove?.(); }} className="min-h-[36px] text-[11px] font-mono font-bold px-2.5 py-1 rounded-xl border border-[#EF4444]/45 bg-[#EF4444]/85 hover:bg-[#EF4444] text-white cursor-pointer">Remover</button>
              <button type="button" onClick={(e) => { e.stopPropagation(); onCancelRemove?.(); }} className="min-h-[36px] text-[11px] font-mono px-2.5 py-1 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.15] text-[#F3F4F6] cursor-pointer">Cancelar</button>
            </div>
          )}
        </div>
      </div>

      {/* Corpo Principal: Câmera à esquerda + Controles Laterais à direita */}
      <div className="p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(290px,360px)] gap-3 items-start">
        {/* Coluna Esquerda: Vídeo + Status + Avisos */}
        <div className="min-w-0 space-y-3">
          {/* Viewport do Stream MJPEG */}
          <div
            ref={containerRef}
            className={`relative bg-[#0D0F13] flex items-center justify-center overflow-hidden border border-white/[0.14] ${fullscreen ? 'w-full h-full' : 'aspect-video max-h-[52vh] sm:max-h-[58vh] rounded-xl'}`}
            onPointerDown={(e) => {
              if (zoom <= 1) return;
              if ((e.target as HTMLElement).closest('button,input')) return;
              panDrag.current = { dragging: true, startX: e.clientX, startY: e.clientY, baseX: pan.x, baseY: pan.y };
              (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!panDrag.current.dragging) return;
              const dx = e.clientX - panDrag.current.startX;
              const dy = e.clientY - panDrag.current.startY;
              setPan({ x: panDrag.current.baseX + dx, y: panDrag.current.baseY + dy });
            }}
            onPointerUp={() => { panDrag.current.dragging = false; }}
            onPointerLeave={() => { panDrag.current.dragging = false; }}
            onDoubleClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
          >
            <img
              ref={imgRef}
              alt={cam.name}
              draggable={false}
              className={`w-full h-full object-contain bg-[#0D0F13] transition-opacity duration-200 select-none ${
                liveState === 'live' ? 'opacity-100' : 'opacity-25'
              } ${zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}
            />
            {liveState !== 'live' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center bg-[#0D0F13]/75">
                <div className="p-2.5 rounded-2xl bg-white/[0.08] border border-white/[0.16]">
                  <UbuntuRoundelLogo size="lg" />
                </div>
                <div className="text-sm text-white font-bold font-title">
                  {liveState === 'connecting'
                    ? 'Conectando à câmera...'
                    : cam.online
                    ? 'Falha temporária no stream ao vivo'
                    : 'Câmera offline'}
                </div>
                <div className="text-[11px] font-mono text-[#A1A7B3] max-w-sm">
                  {liveState === 'connecting'
                    ? `Iniciando stream MJPEG (${cam.streamNameSub || quality.toUpperCase()}), aguarde alguns segundos...`
                    : (playerError || cam.error || 'Sem resposta RTSP no momento.')}
                </div>
                {liveState === 'error' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void startStream(true);
                      onRefresh();
                    }}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white border border-white/[0.24] text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reconectar agora
                  </button>
                )}
              </div>
            )}
            <audio
              ref={audioRef}
              playsInline
              onError={() => {
                if (suppressAudioErrorRef.current || !audioRef.current?.getAttribute('src')) return;
                setAudioOn(false);
                setAudioErr('Stream de áudio indisponível nesta câmera/codec.');
              }}
            />
            <div className="absolute left-2 top-2 sm:left-3 sm:top-3 z-10 flex items-center gap-1.5">
              <button type="button" onClick={(e)=>{e.stopPropagation(); setZoom((z)=>{ const n=Math.min(4, +(z+0.25).toFixed(2)); return n; });}} className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/75 text-white border border-white/[0.2] backdrop-blur-sm flex items-center justify-center cursor-pointer" aria-label="Mais zoom" title="Mais zoom">
                <ZoomIn className="w-4 h-4" />
              </button>
              <button type="button" onClick={(e)=>{e.stopPropagation(); setZoom((z)=>{ const n=Math.max(1, +(z-0.25).toFixed(2)); if(n===1) setPan({x:0,y:0}); return n; });}} className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/75 text-white border border-white/[0.2] backdrop-blur-sm flex items-center justify-center cursor-pointer" aria-label="Menos zoom" title="Menos zoom">
                <ZoomOut className="w-4 h-4" />
              </button>
              <button type="button" onClick={(e)=>{e.stopPropagation(); setZoom(1); setPan({x:0,y:0});}} className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/75 text-white border border-white/[0.2] backdrop-blur-sm flex items-center justify-center cursor-pointer" aria-label="Resetar zoom" title="Resetar zoom">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              {zoom > 1 && <span className="px-2 py-0.5 rounded-lg bg-black/55 text-[#F3F4F6] border border-white/[0.2] backdrop-blur-sm text-[10px] font-mono font-bold">{Math.round(zoom*100)}%</span>}
            </div>

            <div className="absolute left-2 bottom-2 sm:left-3 sm:bottom-3 flex items-center gap-1.5 sm:gap-2 text-[11px] font-mono font-bold flex-wrap z-10 max-w-[calc(100%-1rem)]">
              <span className={`px-2.5 py-0.5 rounded-lg border backdrop-blur-sm ${liveState === 'live' ? 'bg-[#22C55E]/25 text-[#6EE7B7] border-[#22C55E]/40' : liveState === 'connecting' ? 'bg-[#F59E0B]/25 text-[#FDE68A] border-[#F59E0B]/40' : 'bg-[#EF4444]/25 text-[#FCA5A5] border-[#EF4444]/40'}`}>
                {liveState === 'live' ? 'AO VIVO' : liveState === 'connecting' ? 'CONECTANDO' : 'ERRO'}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg border backdrop-blur-sm bg-black/55 text-[#F3F4F6] border-white/[0.2]" title="Backend transcodifica o sub-stream RTSP para MJPEG para estabilidade no navegador">
                SD ({cam.streamNameSub || 'sub'})
              </span>
              {audioOn && <span className="px-2.5 py-0.5 rounded-lg bg-white/[0.22] text-white border border-white/[0.3] backdrop-blur-sm">ÁUDIO</span>}
              {audioErr && <span className="px-2.5 py-0.5 rounded-lg bg-[#EF4444]/25 text-[#FCA5A5] border border-[#EF4444]/40 backdrop-blur-sm">{audioErr}</span>}
            </div>

            {fullscreen && (
              <div className="absolute right-2.5 bottom-2.5 sm:right-4 sm:bottom-4 z-20 select-none touch-none" onClick={(e)=>e.stopPropagation()}>
                <div className="bg-[#181B20]/90 backdrop-blur-md border border-white/[0.16] rounded-2xl p-2.5 sm:p-3 shadow-lg">
                  <div className="text-[10px] font-mono font-bold text-[#A1A7B3] text-center mb-2">PTZ {ptzSpeed.toFixed(1)}x</div>
                  <div className="grid grid-cols-3 gap-1.5 w-[152px] sm:w-[168px]">
                    <div />
                    <button type="button" aria-label="Mover câmera para cima" title="Cima" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('up');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl bg-white/[0.12] hover:bg-white/[0.22] text-white border border-white/[0.18] flex items-center justify-center cursor-pointer transition-colors"><ChevronUp className="w-6 h-6" strokeWidth={2.5} /></button>
                    <div />
                    <button type="button" aria-label="Mover câmera para esquerda" title="Esquerda" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('left');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl bg-white/[0.12] hover:bg-white/[0.22] text-white border border-white/[0.18] flex items-center justify-center cursor-pointer transition-colors"><ChevronLeft className="w-6 h-6" strokeWidth={2.5} /></button>
                    <button type="button" aria-label="Parar movimento PTZ" title="Parar" onClick={()=>{ptzHeldRef.current=false; if(moveTimer.current){clearInterval(moveTimer.current); moveTimer.current=null;} void doPtz('stop');}} className="h-12 rounded-xl bg-[#EF4444]/20 hover:bg-[#EF4444]/35 text-[#FCA5A5] border border-[#EF4444]/40 flex items-center justify-center cursor-pointer transition-colors"><Square className="w-5 h-5 fill-current" /></button>
                    <button type="button" aria-label="Mover câmera para direita" title="Direita" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('right');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl bg-white/[0.12] hover:bg-white/[0.22] text-white border border-white/[0.18] flex items-center justify-center cursor-pointer transition-colors"><ChevronRight className="w-6 h-6" strokeWidth={2.5} /></button>
                    <div />
                    <button type="button" aria-label="Mover câmera para baixo" title="Baixo" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('down');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl bg-white/[0.12] hover:bg-white/[0.22] text-white border border-white/[0.18] flex items-center justify-center cursor-pointer transition-colors"><ChevronDown className="w-6 h-6" strokeWidth={2.5} /></button>
                    <div />
                  </div>
                  <input type="range" min="0.2" max="1" step="0.1" value={ptzSpeed} onChange={(e)=>setPtzSpeed(Number(e.target.value))} aria-label="Velocidade PTZ" className="w-full mt-2 accent-white" />
                  <div className="text-[10px] text-[#9CA3AF] text-center mt-1">Segure para mover</div>
                </div>
              </div>
            )}

            {fullscreen && (
              <button type="button" onClick={(e)=>{e.stopPropagation(); toggleFullscreen();}} className="absolute top-4 right-4 z-20 w-10 h-10 rounded-xl bg-[#181B20]/85 hover:bg-white/[0.18] text-white border border-white/[0.2] flex items-center justify-center cursor-pointer transition-colors" aria-label="Sair da tela cheia" title="Sair da tela cheia">
                <Minimize2 className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl px-2.5 py-2"><div className="text-[#9CA3AF] font-bold">Status</div><div className={`font-mono font-extrabold ${cam.online?'text-[#6EE7B7]':'text-[#FCA5A5]'}`}>{cam.online?'Online':'Sem sinal'}</div></div>
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl px-2.5 py-2"><div className="text-[#9CA3AF] font-bold">Fonte MJPEG</div><div className="font-mono font-extrabold text-[#F3F4F6]">RTSP {cam.streamNameSub || 'SD'}</div></div>
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl px-2.5 py-2"><div className="text-[#9CA3AF] font-bold">NVR</div><div className="font-mono font-extrabold text-[#F3F4F6]">{cam.nvrEnabled?'microSD':'Desativado'}</div></div>
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl px-2.5 py-2"><div className="text-[#9CA3AF] font-bold">Servidor</div><div className="font-mono font-extrabold text-[#6EE7B7]">Sem gravação local</div></div>
          </div>

          {(playerError || cam.error) && (
            <div className="text-xs text-[#FDE68A] bg-[#F59E0B]/15 border border-[#F59E0B]/35 rounded-xl p-3 flex gap-2 items-start">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#FDE68A]" />
              <div>
                <div className="font-bold">Aviso</div>
                <div className="mt-0.5 font-mono text-[11px]">{playerError || cam.error}</div>
              </div>
            </div>
          )}
        </div>

        {/* Coluna Lateral Direita: PTZ, LED / Controles, Gravações microSD e Detalhes */}
        <aside className="space-y-3 min-w-0" aria-label={`Controles da câmera ${cam.name}`}>
          <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3.5">
            <div className="flex items-center justify-between mb-2.5">
              <div className="text-xs font-black font-title text-white flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-[#E5E7EB]" /> PTZ
                {ptzBusy && <span className="text-[10px] font-mono text-[#D1D5DB] uppercase">({ptzBusy})</span>}
              </div>
              <div className="text-[10px] font-mono font-bold text-[#9CA3AF]">{ptzSpeed.toFixed(1)}x</div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 w-[168px] mx-auto select-none touch-none">
              <div />
              <button type="button" aria-label="Mover câmera para cima" title="Cima" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('up');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center cursor-pointer transition-colors"><ChevronUp className="w-6 h-6" strokeWidth={2.5} /></button>
              <div />
              <button type="button" aria-label="Mover câmera para esquerda" title="Esquerda" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('left');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center cursor-pointer transition-colors"><ChevronLeft className="w-6 h-6" strokeWidth={2.5} /></button>
              <button type="button" aria-label="Parar movimento PTZ" title="Parar" onClick={(e)=>{e.stopPropagation(); ptzHeldRef.current = false; if (moveTimer.current) { clearInterval(moveTimer.current); moveTimer.current = null; } void doPtz('stop');}} className="h-12 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#FCA5A5] flex items-center justify-center cursor-pointer transition-colors"><Square className="w-5 h-5 fill-current" /></button>
              <button type="button" aria-label="Mover câmera para direita" title="Direita" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('right');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center cursor-pointer transition-colors"><ChevronRight className="w-6 h-6" strokeWidth={2.5} /></button>
              <div />
              <button type="button" aria-label="Mover câmera para baixo" title="Baixo" onPointerDown={(e)=>{e.preventDefault(); startHoldPtz('down');}} onPointerUp={endHoldPtz} onPointerLeave={endHoldPtz} onPointerCancel={endHoldPtz} className="h-12 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.16] text-white flex items-center justify-center cursor-pointer transition-colors"><ChevronDown className="w-6 h-6" strokeWidth={2.5} /></button>
              <div />
            </div>
            <input type="range" min="0.2" max="1" step="0.1" value={ptzSpeed} onChange={(e)=>setPtzSpeed(Number(e.target.value))} aria-label="Velocidade PTZ" className="w-full mt-2.5 accent-white" />
            <div className="text-[10px] text-[#9CA3AF] text-center mt-1 font-semibold">Segure para mover • solte para parar</div>
          </div>

          <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3.5">
            <div className="text-xs font-black font-title text-white mb-2.5 flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-[#E5E7EB]" /> LED / Controles
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLed('on');
                }}
                className="min-h-[34px] px-3 py-1 text-xs font-mono font-bold rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-[#F3F4F6] cursor-pointer transition-colors"
              >
                LED On
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLed('off');
                }}
                className="min-h-[34px] px-3 py-1 text-xs font-mono font-bold rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-[#F3F4F6] cursor-pointer transition-colors"
              >
                LED Off
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLed('auto');
                }}
                className="min-h-[34px] px-3 py-1 text-xs font-mono font-bold rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-[#F3F4F6] cursor-pointer transition-colors"
              >
                Auto
              </button>
            </div>
            {ledMsg && (
              <div className="text-[11px] font-mono font-semibold text-[#D1D5DB] mt-2 bg-white/[0.06] px-2.5 py-1 rounded-lg border border-white/[0.1] inline-block">
                {ledMsg}
              </div>
            )}
          </div>

          <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="text-xs font-black font-title text-white flex items-center gap-2">
                <Film className="w-4 h-4 text-[#E5E7EB]" /> Gravações microSD
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  probeRecordings();
                }}
                className="min-h-[32px] text-[11px] font-mono font-bold px-2.5 py-1 bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] rounded-xl text-[#F3F4F6] cursor-pointer transition-colors"
              >
                {recLoading ? 'Sondando...' : 'Sondar'}
              </button>
            </div>
            {!rec && (
              <div className="text-[11px] text-[#9CA3AF] leading-relaxed">
                {cam.brand === 'yoosee'
                  ? 'Câmera Yoosee geralmente não expõe replay ONVIF padrão. Clique em Sondar para verificar o suporte real.'
                  : 'Clique em Sondar para verificar armazenamento/replay ONVIF exposto pela câmera conectada.'}
              </div>
            )}
            {rec && (
              <div className="text-[11px] text-[#F3F4F6] space-y-1 max-h-28 overflow-auto bg-white/[0.05] p-2.5 rounded-xl border border-white/[0.1]">
                <div className={`font-bold ${rec.supported ? 'text-[#6EE7B7]' : 'text-[#FDE68A]'}`}>
                  {rec.supported ? 'Armazenamento detectado' : 'Sem replay padrão detectado'}
                </div>
                <div className="text-[#A1A7B3]">{rec.reason}</div>
                {rec.storage && (
                  <div className="text-[#A1A7B3]">Storage ONVIF: {rec.storage.supported ? 'suportado' : 'não exposto'} {rec.storage.source ? `(${rec.storage.source})` : ''}</div>
                )}
                {Array.isArray(rec.storage?.items) && rec.storage.items.length>0 && rec.storage.items.map((it:any,i:number)=>(
                  <div key={`s${i}`} className="font-mono text-[#9CA3AF]">SD: {it.state||it.type||'item'} total={it.total||'-'} free={it.free||'-'}</div>
                ))}
                {Array.isArray(rec.findings) &&
                  rec.findings.slice(0, 8).map((f: any, i: number) => (
                    <div key={i} className="font-mono text-[#9CA3AF]">
                      {f.path}: {f.ok ? 'ok' : String(f.error || '').slice(0, 80)}
                    </div>
                  ))}
              </div>
            )}
          </div>

          {detailsOpen && (
            <div className="bg-white/[0.045] border border-white/[0.1] rounded-xl p-3.5 text-xs text-[#F3F4F6]">
              <div className="font-black font-title text-white mb-2">Dispositivo Conectado vs Configurado</div>
              {!details ? <div className="text-[#9CA3AF] font-medium">Carregando...</div> : details.error ? <div className="text-[#FCA5A5] font-semibold">{details.error}</div> : (
                <div className="grid grid-cols-1 gap-1.5 font-mono text-[11px]">
                  <div className="text-[#9CA3AF]">IP conectado: <span className="text-[#F3F4F6] font-bold">{details.network?.ip || cam.ip}</span>{details.network?.mac ? ` (${details.network.mac})` : ''}</div>
                  <div className="text-[#9CA3AF]">Configuração: <span className="text-[#F3F4F6] font-bold">{[cam.brand, cam.model].filter(Boolean).join(' / ') || 'Não especificado'}</span></div>
                  <div className="text-[#9CA3AF]">ONVIF Fabricante: <span className="text-[#F3F4F6] font-bold">{details.device?.manufacturer || '—'}</span></div>
                  <div className="text-[#9CA3AF]">ONVIF Modelo: <span className="text-[#F3F4F6] font-bold">{details.device?.model || '—'}</span></div>
                  <div className="text-[#9CA3AF]">Firmware: <span className="text-[#F3F4F6] font-bold">{details.device?.firmware || '—'}</span></div>
                  <div className="text-[#9CA3AF]">Serial: <span className="text-[#F3F4F6] font-bold">{details.device?.serial || '—'}</span></div>
                  <div className="text-[#9CA3AF]">LED: {details.controls?.led?.note}</div>
                  <div className="text-[#9CA3AF]">Replay: {details.controls?.recordingPlayback?.note}</div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export const CamerasTab: React.FC = () => {
  const [cameras, setCameras] = useState<CamStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCam, setActiveCam] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addMsg, setAddMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState({ name:'', ip:'', username:'admin', password:'', brand:'generic', rtspPort:'554', onvifPort:'5000', mainStream:'/onvif1', subStream:'/onvif2', model:'' });

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/cameras', { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${res.status}`);
      const cams = Array.isArray(data.cameras) ? data.cameras : [];
      setCameras(cams);
      setActiveCam((prev) => (prev && cams.some((c: CamStatus) => c.id === prev) ? prev : cams[0]?.id ?? null));
      setError(data?.go2rtc?.error || null);
    } catch (e: any) {
      setError(e?.message || 'Falha ao carregar câmeras');
    } finally {
      setLoading(false);
    }
  }, []);

  const addCamera = async () => {
    setAddBusy(true); setAddMsg(null);
    try {
      const body = { ...form, rtspPort: Number(form.rtspPort)||554, onvifPort: Number(form.onvifPort)||5000 };
      const res = await fetch('/api/cameras/config', { method:'POST', headers:{ ...getAuthHeaders(), 'Content-Type':'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(()=>null);
      if (!res.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${res.status}`);
      setAddMsg(`Câmera adicionada: ${data?.camera?.name || form.name || form.ip}`);
      setForm({ name:'', ip:'', username:'admin', password:'', brand:form.brand, rtspPort:'554', onvifPort:'5000', mainStream:'/onvif1', subStream:'/onvif2', model:'' });
      setShowAdd(false);
      await refresh();
    } catch (e:any) { setAddMsg(e?.message || 'Falha ao adicionar câmera'); }
    finally { setAddBusy(false); }
  };

  const removeCamera = async (id: string) => {
    try {
      const res = await fetch(`/api/cameras/${encodeURIComponent(id)}/config`, { method:'DELETE', headers:getAuthHeaders() });
      const data = await res.json().catch(()=>null);
      if (!res.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${res.status}`);
      setConfirmDeleteId(null);
      await refresh();
    } catch (e:any) { setError(e?.message || 'Falha ao remover câmera'); }
  };

  useEffect(() => {
    let id: any = null;
    const start = () => { if (!id) id = setInterval(() => { if (!document.hidden) refresh(); }, 15000); };
    const stop = () => { if (id) { clearInterval(id); id = null; } };
    const onVis = () => { if (document.hidden) stop(); else { refresh(); start(); } };
    refresh(); start(); document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [refresh]);

  return (
    <div className="space-y-4 font-sans text-[#F3F4F6]">
      {/* Cabeçalho da Aba Câmeras */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5 text-[#E5E7EB]" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black font-title text-white tracking-tight">
              Central de Câmeras
            </h2>
            <p className="text-xs sm:text-sm text-[#A1A7B3] font-medium mt-0.5">
              Ao vivo HD/SD (HD = melhor definição), zoom digital, PTZ, áudio e diagnóstico. Sem gravação no servidor Ubuntu.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="text-xs font-mono font-bold text-[#D1D5DB] bg-white/[0.06] border border-white/[0.12] rounded-xl px-3 py-2">
            HD/SD • ao vivo • zoom
          </div>
          <button type="button" onClick={()=>setShowAdd(v=>!v)} className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F3F4F6] font-bold text-xs sm:text-sm cursor-pointer transition-colors glass-press">{showAdd?'Fechar':'Adicionar câmera'}</button>
          <button
            type="button"
            onClick={refresh}
            className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] border border-white/[0.24] text-white font-bold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors glass-press"
          >
            <RefreshCw className="w-4 h-4" />
            Atualizar
          </button>
        </div>
      </div>

      {showAdd && (
        <div className="p-4 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] shadow-[0_12px_30px_rgba(0,0,0,0.35)] space-y-3 glass-modal-enter">
          <div className="font-black font-title text-white">Adicionar câmera (RTSP/ONVIF)</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {[
              ['name','Nome'],['ip','IP *'],['username','Usuário'],['password','Senha *'],['model','Modelo'],['mainStream','Stream principal'],['subStream','Stream SD'],
            ].map(([k,l]) => (
              <label key={k} className="text-xs font-bold text-[#A1A7B3]">{l}
                <input value={(form as any)[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))} type={k==='password'?'password':'text'} className="mt-1 w-full min-h-[44px] sm:min-h-[38px] px-2.5 rounded-xl border border-white/[0.14] bg-white/[0.06] text-[#F3F4F6] font-mono text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-white/25" />
              </label>
            ))}
            <label className="text-xs font-bold text-[#A1A7B3]">Marca
              <select value={form.brand} onChange={e=>setForm(f=>({...f,brand:e.target.value}))} className="mt-1 w-full min-h-[44px] sm:min-h-[38px] px-2.5 rounded-xl border border-white/[0.14] bg-[#1F242C] text-[#F3F4F6] font-mono text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-white/25">
                <option value="generic" className="bg-[#181B20]">Genérica RTSP/ONVIF</option><option value="yoosee" className="bg-[#181B20]">Yoosee</option><option value="icsee" className="bg-[#181B20]">iCSee</option><option value="v380" className="bg-[#181B20]">V380</option><option value="camhi" className="bg-[#181B20]">CamHi</option><option value="custom" className="bg-[#181B20]">Custom</option>
              </select>
            </label>
            <label className="text-xs font-bold text-[#A1A7B3]">RTSP porta<input value={form.rtspPort} onChange={e=>setForm(f=>({...f,rtspPort:e.target.value}))} className="mt-1 w-full min-h-[44px] sm:min-h-[38px] px-2.5 rounded-xl border border-white/[0.14] bg-white/[0.06] text-[#F3F4F6] font-mono text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-white/25"/></label>
            <label className="text-xs font-bold text-[#A1A7B3]">ONVIF porta<input value={form.onvifPort} onChange={e=>setForm(f=>({...f,onvifPort:e.target.value}))} className="mt-1 w-full min-h-[44px] sm:min-h-[38px] px-2.5 rounded-xl border border-white/[0.14] bg-white/[0.06] text-[#F3F4F6] font-mono text-base sm:text-xs focus:outline-none focus:ring-2 focus:ring-white/25"/></label>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <button type="button" disabled={addBusy} onClick={addCamera} className="min-h-[44px] sm:min-h-[38px] w-full sm:w-auto px-4 py-2 rounded-xl bg-white/[0.16] hover:bg-white/[0.24] text-white border border-white/[0.24] font-bold text-xs disabled:opacity-50 cursor-pointer transition-colors glass-press">{addBusy?'Salvando...':'Salvar câmera'}</button>
            {addMsg && <div className="text-xs font-mono text-[#A1A7B3]">{addMsg}</div>}
          </div>
          <div className="text-[11px] text-[#9CA3AF]">Suporta RTSP/ONVIF genérico. Yoosee: ao vivo OK; PTZ/LED/SD podem exigir protocolo proprietário.</div>
        </div>
      )}

      {addMsg && !showAdd && (
        <div className="p-3 rounded-2xl bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#6EE7B7] text-xs font-mono font-bold flex items-center justify-between gap-3">
          <span>{addMsg}</span>
          <button type="button" onClick={() => setAddMsg(null)} className="px-2.5 py-1 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] border border-white/[0.16] text-white cursor-pointer transition-colors">Fechar</button>
        </div>
      )}

      {/* Erro do Serviço de Câmera */}
      {error && (
        <div className="bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#FCA5A5] rounded-2xl p-4 text-sm flex items-start gap-2.5">
          <WifiOff className="w-4 h-4 mt-0.5 shrink-0" />
          <div>
            <div className="font-bold">Erro no serviço de câmera</div>
            <div className="text-xs font-mono mt-0.5">{error}</div>
          </div>
        </div>
      )}

      {/* Lista de Câmeras / Carregando / Vazio */}
      {loading ? (
        <div className="p-8 rounded-2xl bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] text-center text-sm font-semibold text-[#A1A7B3]">
          Carregando câmeras...
        </div>
      ) : cameras.length === 0 ? (
        <div className="bg-[#181B20]/72 backdrop-blur-md border border-white/[0.12] rounded-2xl p-8 text-[#F3F4F6]">
          <div className="font-black font-title text-base mb-2 text-white">Nenhuma câmera configurada</div>
          <div className="text-sm text-[#A1A7B3]">
            Adicione credenciais em{' '}
            <code className="font-mono font-bold text-[#F3F4F6] bg-white/[0.08] px-1.5 py-0.5 rounded border border-white/[0.14]">
              /opt/server-panel/.camera-secrets.json
            </code>
            .
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {cameras.map((cam) => (
            <div key={cam.id}>
              <CameraCard
                cam={cam}
                onRefresh={refresh}
                active={activeCam === cam.id}
                onActivate={() => setActiveCam(cam.id)}
                onRemove={() => setConfirmDeleteId(cam.id)}
                removing={confirmDeleteId === cam.id}
                onConfirmRemove={() => removeCamera(cam.id)}
                onCancelRemove={() => setConfirmDeleteId(null)}
              />
            </div>
          ))}
        </div>
      )}

      {/* Rodapé de Notas */}
      <div className="text-xs text-[#A1A7B3] border border-white/[0.12] rounded-2xl p-3.5 bg-white/[0.045]">
        <span className="font-bold text-[#F3F4F6]">Notas:</span> Live MJPEG utiliza sub-stream SD para baixa latência e estabilidade no navegador. Zoom digital no player, PTZ/áudio via RTSP/ONVIF e leitura de identidade ONVIF comparada à câmera configurada.
      </div>
    </div>
  );
};

export default CamerasTab;
