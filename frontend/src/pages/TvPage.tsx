import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Maximize2,
  Mic2,
  Play,
  RotateCcw,
  SkipForward,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, ApiError } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';
import { EqualizerBars } from '../components/EqualizerBars';
import { useGroupRealtime } from '../hooks/useGroupRealtime';
import type { GroupDetail, GroupMember, QueueState, RealtimeEvent } from '../types/api';
import { formatDuration } from '../utils/format';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadYouTubeIframeApi(): Promise<void> {
  return new Promise((resolve) => {
    if (window.YT && window.YT.Player) {
      resolve();
      return;
    }
    const existing = document.getElementById('yt-iframe-api');
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'yt-iframe-api';
      script.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(script);
    }
  });
}

export function TvPage() {
  const { groupId: groupIdParam } = useParams();
  const groupId = Number(groupIdParam);

  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Browser autoplay unlock screen ("Iniciar karaokê")
  const [stageUnlocked, setStageUnlocked] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const [countdownTotal, setCountdownTotal] = useState<number>(10);
  const [restartNonce, setRestartNonce] = useState<number>(0);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const currentItemIdRef = useRef<number | null>(null);
  const finishingItemIdRef = useRef<number | null>(null);
  const readyToPlayItemIdRef = useRef<number | null>(null);
  const previousSongIdRef = useRef<number | null>(null);

  const loadState = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) {
      setError('Grupo inválido.');
      setLoading(false);
      return;
    }
    try {
      const [g, q, m] = await Promise.all([
        api.groups.get(groupId),
        api.queue.get(groupId),
        api.groups.members(groupId),
      ]);
      setGroup(g);
      setQueue(q);
      setMembers(m);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao conectar à sala.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const configuredTransitionRef = useRef<number>(10);
  configuredTransitionRef.current = group?.settings.songTransitionSeconds ?? 10;

  const triggerRestartFromCountdown = useCallback(() => {
    if (playerRef.current) {
      try {
        playerRef.current.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
      loadedVideoIdRef.current = null;
    }
    setPlayerError(null);
    const secs = configuredTransitionRef.current;
    if (secs > 0) {
      readyToPlayItemIdRef.current = null;
      setCountdownTotal(secs);
      setCountdownSeconds(secs);
    } else {
      setCountdownSeconds(null);
    }
    setRestartNonce((n) => n + 1);
  }, []);

  const handleRealtimeEvent = useCallback(
    (event: RealtimeEvent) => {
      if (event.payload && typeof event.payload === 'object' && 'upcomingSongs' in event.payload) {
        setQueue(event.payload as QueueState);
      } else {
        api.queue.get(groupId).then(setQueue).catch(() => {});
      }
      if (event.type === 'SONG_RESTARTED') {
        triggerRestartFromCountdown();
      }
      if (event.type === 'MEMBER_JOINED' || event.type === 'MEMBER_LEFT') {
        api.groups.members(groupId).then(setMembers).catch(() => {});
      }
      if (event.type === 'QUEUE_UPDATED') {
        api.groups.get(groupId).then(setGroup).catch(() => {});
      }
    },
    [groupId, triggerRestartFromCountdown]
  );

  const connectionState = useGroupRealtime({
    groupId: group ? group.id : null,
    onEvent: handleRealtimeEvent,
    onReconnected: () => {
      loadState().catch(() => {});
    },
  });

  const handleSongEnded = useCallback(async () => {
    const itemId = currentItemIdRef.current;
    if (!itemId || finishingItemIdRef.current === itemId) return;
    finishingItemIdRef.current = itemId;
    try {
      const nextState = await api.queue.finish(groupId, itemId);
      setQueue(nextState);
      setPlayerError(null);
    } catch {
      // Retry recovery via state refresh
      loadState().catch(() => {});
    } finally {
      finishingItemIdRef.current = null;
    }
  }, [groupId, loadState]);

  const handlePlayerFailure = useCallback(
    async (ytErrorCode: number) => {
      const itemId = currentItemIdRef.current;
      const reason =
        ytErrorCode === 101 || ytErrorCode === 150
          ? 'O proprietário deste vídeo desativou a incorporação no YouTube.'
          : ytErrorCode === 100
          ? 'Vídeo removido ou privado no YouTube.'
          : `Erro ao reproduzir vídeo (código ${ytErrorCode}).`;

      setPlayerError(reason);
      if (itemId) {
        try {
          await api.queue.reportError(groupId, itemId, reason);
        } catch {
          // ignore
        }
      }
    },
    [groupId]
  );

  // Auto-start first waiting song if TV stage is unlocked and nothing is playing
  useEffect(() => {
    if (!stageUnlocked || !queue) return;
    if (!queue.currentSong && queue.upcomingSongs.length > 0 && !playerError) {
      api.queue
        .start(groupId)
        .then(setQueue)
        .catch(() => {});
    }
  }, [stageUnlocked, queue, groupId, playerError]);

  // Mount & sync YouTube IFrame Player whenever currentSong changes
  const currentSong = queue?.currentSong ?? null;
  currentItemIdRef.current = currentSong?.id ?? null;
  const configuredTransition = group?.settings.songTransitionSeconds ?? 10;

  // Trigger preparation countdown when switching to a new song
  useEffect(() => {
    if (!stageUnlocked) return;

    if (!currentSong) {
      previousSongIdRef.current = null;
      readyToPlayItemIdRef.current = null;
      setCountdownSeconds(null);
      return;
    }

    if (previousSongIdRef.current !== currentSong.id) {
      previousSongIdRef.current = currentSong.id;

      if (configuredTransition > 0) {
        // Destroy active player immediately so old video stops cleanly during countdown
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // ignore
          }
          playerRef.current = null;
          loadedVideoIdRef.current = null;
        }
        readyToPlayItemIdRef.current = null;
        setCountdownTotal(configuredTransition);
        setCountdownSeconds(configuredTransition);
      } else {
        readyToPlayItemIdRef.current = currentSong.id;
        setCountdownSeconds(null);
      }
    }
  }, [stageUnlocked, currentSong, configuredTransition]);

  // Countdown tick timer
  useEffect(() => {
    if (countdownSeconds === null) return;
    if (countdownSeconds <= 0) {
      if (currentSong) {
        readyToPlayItemIdRef.current = currentSong.id;
      }
      setCountdownSeconds(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdownSeconds((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdownSeconds, currentSong]);

  const isCountingDown = countdownSeconds !== null && countdownSeconds > 0;

  useEffect(() => {
    if (!stageUnlocked || !currentSong || isCountingDown) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        loadedVideoIdRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setPlayerError(null);

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !playerContainerRef.current || !window.YT) return;

      if (playerRef.current && loadedVideoIdRef.current === currentSong.videoId) {
        return;
      }

      if (playerRef.current) {
        loadedVideoIdRef.current = currentSong.videoId;
        playerRef.current.loadVideoById(currentSong.videoId);
        return;
      }

      playerContainerRef.current.innerHTML = '';
      const hostEl = document.createElement('div');
      playerContainerRef.current.appendChild(hostEl);
      loadedVideoIdRef.current = currentSong.videoId;

      playerRef.current = new window.YT.Player(hostEl, {
        videoId: currentSong.videoId,
        playerVars: {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            playerRef.current?.playVideo();
          },
          onStateChange: (ev) => {
            if (ev.data === 0) {
              handleSongEnded();
            }
          },
          onError: (ev) => {
            handlePlayerFailure(ev.data);
          },
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [stageUnlocked, currentSong, isCountingDown, restartNonce, handleSongEnded, handlePlayerFailure]);

  const handleUnlockStage = async () => {
    setStageUnlocked(true);
    setPlayerError(null);
    if (queue && !queue.currentSong && queue.upcomingSongs.length > 0) {
      try {
        const started = await api.queue.start(groupId);
        setQueue(started);
      } catch {
        // ignore
      }
    }
  };

  const handleRestartCurrent = async () => {
    try {
      const updated = await api.queue.restart(groupId);
      setQueue(updated);
      triggerRestartFromCountdown();
    } catch {
      await loadState();
    }
  };

  const handleAdvanceAfterError = async () => {
    setAdvancing(true);
    setPlayerError(null);
    try {
      const next =
        group?.myRole === 'ADMIN'
          ? await api.queue.skip(groupId)
          : await api.queue.start(groupId);
      setQueue(next);
    } catch {
      await loadState();
    } finally {
      setAdvancing(false);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07070B] flex items-center justify-center">
        <BrandLogo size="lg" />
      </div>
    );
  }

  if (error || !group || !queue) {
    return (
      <div className="min-h-screen bg-[#07070B] text-white flex items-center justify-center p-8">
        <div className="max-w-lg text-center space-y-4">
          <BrandLogo size="lg" />
          <p className="text-lg text-zinc-300">{error ?? 'Sala indisponível.'}</p>
        </div>
      </div>
    );
  }

  const shareUrl = `${window.location.origin}/?invite=${group.inviteCode}`;

  // Preparation screen to unlock browser autoplay policy
  if (!stageUnlocked) {
    return (
      <div className="min-h-screen bg-[#07070B] text-white flex flex-col items-center justify-center p-8 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[480px] w-[480px] rounded-full bg-[#7C3AED]/20 blur-3xl" />

        <div className="relative z-10 max-w-2xl w-full text-center space-y-8">
          <BrandLogo size="lg" />

          <div className="space-y-3">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-violet-400">
              Modo Televisão • {group.name}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-white tracking-tight">
              Tudo pronto para começar o karaokê
            </h1>
            <p className="text-base text-zinc-400 max-w-lg mx-auto">
              Clique no botão abaixo para liberar a reprodução automática com áudio na televisão.
            </p>
          </div>

          <button
            type="button"
            onClick={handleUnlockStage}
            className="inline-flex items-center gap-3 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] px-10 py-5 text-lg font-display font-bold text-white shadow-2xl shadow-violet-600/35 transition-all hover:scale-[1.02] cursor-pointer"
          >
            <Play className="h-6 w-6 fill-current" />
            Iniciar karaokê
          </button>

          <div className="pt-4 flex items-center justify-center gap-6 text-sm text-zinc-400">
            <span>Código: <strong className="font-mono text-white">{group.inviteCode}</strong></span>
            <span>•</span>
            <span>{queue.totalPending + (queue.currentSong ? 1 : 0)} música(s) na programação</span>
            <span>•</span>
            <span>{members.length} participante(s)</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#07070B] text-white flex flex-col">
      {/* MAIN STAGE: Full-width cinema player maximizing karaoke lyrics space */}
      <div className="flex-1 min-h-0 flex flex-col px-4 pt-3 pb-2 gap-2.5">
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="relative h-full w-full max-w-[calc((100vh-205px)*16/9)] rounded-2xl overflow-hidden bg-black border border-white/[0.08] shadow-2xl">
            {currentSong && isCountingDown ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#0F0E19] relative overflow-hidden">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.22),transparent_65%)]" />
                <div className="relative z-10 max-w-2xl w-full flex flex-col items-center space-y-5">
                  <span className="inline-flex items-center gap-2 rounded-full border border-fuchsia-500/35 bg-fuchsia-500/15 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-200">
                    <Mic2 className="h-4 w-4" />
                    Prepare-se para cantar
                  </span>

                  <h2 className="font-display text-4xl sm:text-5xl xl:text-6xl font-extrabold text-white tracking-tight">
                    {currentSong.requestedByDisplayName}
                  </h2>

                  <div className="flex items-center gap-4 rounded-2xl border border-white/[0.1] bg-white/[0.04] px-5 py-3 max-w-xl w-full text-left">
                    <img
                      src={currentSong.thumbnailUrl}
                      alt={currentSong.title}
                      className="h-14 w-24 rounded-xl object-cover bg-black shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">
                        Próxima música
                      </p>
                      <p className="font-display text-lg font-bold text-white line-clamp-2 leading-snug">
                        {currentSong.title}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-3 pt-1">
                    <div className="h-24 w-24 rounded-full border-4 border-[#8B5CF6] bg-[#7C3AED]/20 flex items-center justify-center shadow-2xl shadow-violet-600/30">
                      <span className="font-display text-5xl font-extrabold text-white tabular-nums">
                        {countdownSeconds}
                      </span>
                    </div>
                    <div className="w-64 h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#EC4899] transition-all duration-1000 ease-linear"
                        style={{
                          width: `${Math.max(0, Math.min(100, ((countdownSeconds ?? 0) / Math.max(1, countdownTotal)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      readyToPlayItemIdRef.current = currentSong.id;
                      setCountdownSeconds(null);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/[0.1] hover:bg-[#7C3AED] border border-white/[0.15] px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Começar agora
                  </button>
                </div>
              </div>
            ) : currentSong && !playerError ? (
              <div ref={playerContainerRef} className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full" />
            ) : playerError ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#14111E] space-y-5">
                <div className="h-16 w-16 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                  <AlertTriangle className="h-8 w-8" />
                </div>
                <div className="space-y-2 max-w-md">
                  <h2 className="font-display text-2xl font-bold text-white">
                    Este vídeo não pôde ser reproduzido na TV
                  </h2>
                  <p className="text-sm text-zinc-400">{playerError}</p>
                </div>
                <button
                  type="button"
                  disabled={advancing}
                  onClick={handleAdvanceAfterError}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-6 py-3 text-sm font-bold text-white cursor-pointer"
                >
                  <SkipForward className="h-4 w-4" />
                  Avançar para a próxima música
                </button>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#10101A] space-y-4">
                <div className="h-16 w-16 rounded-2xl bg-violet-500/15 text-violet-400 flex items-center justify-center">
                  <Mic2 className="h-8 w-8" />
                </div>
                <h2 className="font-display text-3xl font-extrabold text-white">
                  Aguardando a próxima música
                </h2>
                <p className="text-base text-zinc-400 max-w-md">
                  Escaneie o QR Code no rodapé ou digite o código{' '}
                  <span className="font-mono font-bold text-fuchsia-300">{group.inviteCode}</span> no celular
                  para escolher a próxima música.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Compact Now Playing Strip */}
        <div className="flex items-center justify-between gap-4 px-2">
          <div className="flex items-center gap-3 min-w-0">
            {currentSong ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-400 shrink-0">
                  <EqualizerBars />
                  Tocando
                </span>
                <h1 className="font-display text-lg xl:text-xl font-extrabold text-white truncate">
                  {currentSong.title}
                </h1>
                <span className="text-sm text-zinc-400 shrink-0 hidden sm:inline">
                  • <strong className="text-zinc-200">{currentSong.requestedByDisplayName}</strong>
                </span>
              </>
            ) : (
              <p className="font-display text-base font-bold text-zinc-400">
                Palco livre — escolha uma música pelo celular
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {group.myRole === 'ADMIN' && currentSong && (
              <>
                <button
                  type="button"
                  onClick={handleRestartCurrent}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  title="Reiniciar música a partir do contador"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reiniciar
                </button>
                <button
                  type="button"
                  onClick={handleAdvanceAfterError}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Pular
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white cursor-pointer"
              title="Tela cheia"
              aria-label="Alternar tela cheia"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* HORIZONTAL UP NEXT STRIP */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#12121C] px-4 py-2.5 flex items-center gap-4">
          <div className="shrink-0 flex flex-col justify-center pr-3 border-r border-white/[0.08]">
            <span className="text-[10px] font-bold uppercase tracking-widest text-violet-400">
              Próximas
            </span>
            <span className="font-display text-sm font-extrabold text-white">
              {queue.totalPending} na fila
            </span>
          </div>

          <div className="flex-1 flex items-center gap-3 overflow-x-auto pb-0.5">
            {queue.upcomingSongs.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Fila vazia — escaneie o QR Code ao lado para adicionar a próxima música.
              </p>
            ) : (
              queue.upcomingSongs.map((item, idx) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 shrink-0 w-64 xl:w-72 transition-all ${
                    idx === 0
                      ? 'border-fuchsia-500/45 bg-fuchsia-500/[0.1]'
                      : 'border-white/[0.07] bg-[#191926]'
                  }`}
                >
                  <span
                    className={`font-display text-lg font-extrabold w-5 text-center shrink-0 ${
                      idx === 0 ? 'text-fuchsia-400' : 'text-zinc-500'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="h-10 w-16 rounded-lg object-cover bg-black shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-zinc-300 truncate mt-0.5">
                      {idx === 0 && (
                        <span className="text-fuchsia-300 font-semibold mr-1.5">PRÓXIMA •</span>
                      )}
                      {item.requestedByDisplayName}
                      {item.durationSeconds ? ` • ${formatDuration(item.durationSeconds)}` : ''}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* SLIM FOOTER: Group Name, Participants, QR Code, Access URL, Connection Status */}
      <footer className="border-t border-white/[0.08] bg-[#0D0D14] px-5 py-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <BrandLogo size="sm" />
          <div className="h-5 w-px bg-white/10" />
          <div className="flex items-center gap-3 min-w-0 text-xs text-zinc-400">
            <span className="font-display text-sm font-bold text-white truncate">{group.name}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1 shrink-0">
              <Users className="h-3.5 w-3.5 text-violet-400" />
              {members.length}
            </span>
            <span>•</span>
            <span
              className={`inline-flex items-center gap-1 font-medium shrink-0 ${
                connectionState === 'connected' ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {connectionState === 'connected' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {connectionState === 'connected' ? 'Ao vivo' : 'Reconectando...'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right hidden sm:block">
            <p className="text-[11px] text-zinc-400">Escaneie para escolher sua música</p>
            <p className="text-xs font-semibold text-white">
              {window.location.host}{' '}
              <span className="ml-1.5 font-mono text-fuchsia-300">#{group.inviteCode}</span>
            </p>
          </div>
          <div className="rounded-lg bg-white p-1 shadow-lg">
            <QRCodeSVG value={shareUrl} size={44} level="M" />
          </div>
        </div>
      </footer>
    </div>
  );
}
