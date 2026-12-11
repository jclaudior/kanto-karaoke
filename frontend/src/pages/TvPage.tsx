import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Disc3,
  Maximize2,
  Mic2,
  Music4,
  Play,
  RotateCcw,
  SkipForward,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, ApiError } from '../api/client';
import { impostorApi } from '../api/impostorClient';
import { BrandLogo } from '../components/BrandLogo';
import { EqualizerBars } from '../components/EqualizerBars';
import { TvGarticStage } from '../components/TvGarticStage';
import { TvImpostorStage } from '../components/TvImpostorStage';
import { TvPasswordStage } from '../components/TvPasswordStage';
import { useGarticRealtime } from '../hooks/useGarticRealtime';
import { useGroupRealtime } from '../hooks/useGroupRealtime';
import { useImpostorRealtime } from '../hooks/useImpostorRealtime';
import { usePasswordRealtime } from '../hooks/usePasswordRealtime';
import type { ImpostorPublicGameState, ImpostorRealtimeEvent } from '../types/impostor';
import type {
  GarticRealtimeEvent,
  GarticState,
  GroupDetail,
  GroupMember,
  PasswordPublicState,
  PasswordRealtimeEvent,
  QueueMode,
  QueueState,
  RealtimeEvent,
  TvControlState,
} from '../types/api';
import { formatDuration } from '../utils/format';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  destroy: () => void;
  getVolume?: () => number;
  setVolume?: (volume: number) => void;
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
  const [karaokeQueue, setKaraokeQueue] = useState<QueueState | null>(null);
  const [playlistQueue, setPlaylistQueue] = useState<QueueState | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [garticState, setGarticState] = useState<GarticState | null>(null);
  const [passwordState, setPasswordState] = useState<PasswordPublicState | null>(null);
  const [passwordOverlayDismissedMatchId, setPasswordOverlayDismissedMatchId] = useState<number | null>(null);
  const [impostorState, setImpostorState] = useState<ImpostorPublicGameState | null>(null);
  const [impostorDismissedGameId, setImpostorDismissedGameId] = useState<number | null>(null);
  const [tvControl, setTvControl] = useState<TvControlState>({ paused: false, showGamesOnTv: true });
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
  const previousEffectiveModeRef = useRef<QueueMode | null>(null);
  const startingModeRef = useRef<QueueMode | null>(null);
  const savedMusicVolumeRef = useRef<number | null>(null);
  const duckRestoreTimerRef = useRef<number | null>(null);

  // Audio ducking: abaixa temporariamente o volume do YouTube durante sons do jogo na TV e restaura suavemente (sem pausar a música!)
  const duckMusicForSound = useCallback((durationMs = 2000) => {
    const player = playerRef.current;
    if (!player || typeof player.setVolume !== 'function') return;
    try {
      if (savedMusicVolumeRef.current === null) {
        const currentVol = typeof player.getVolume === 'function' ? player.getVolume() : 100;
        savedMusicVolumeRef.current = currentVol > 20 ? currentVol : 100;
      }
      player.setVolume(15);
      if (duckRestoreTimerRef.current !== null) {
        window.clearTimeout(duckRestoreTimerRef.current);
      }
      duckRestoreTimerRef.current = window.setTimeout(() => {
        const target = savedMusicVolumeRef.current ?? 100;
        const steps = [0.4, 0.7, 1.0];
        steps.forEach((ratio, idx) => {
          window.setTimeout(() => {
            try {
              playerRef.current?.setVolume?.(Math.round(15 + (target - 15) * ratio));
            } catch {
              // ignore
            }
            if (idx === steps.length - 1) {
              savedMusicVolumeRef.current = null;
            }
          }, idx * 140);
        });
        duckRestoreTimerRef.current = null;
      }, Math.max(800, durationMs));
    } catch {
      // ignore
    }
  }, []);

  const loadState = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) {
      setError('Grupo inválido.');
      setLoading(false);
      return;
    }
    try {
      const [g, kq, pq, m, tvc] = await Promise.all([
        api.groups.get(groupId),
        api.queue.get(groupId, 'KARAOKE'),
        api.queue.get(groupId, 'PLAYLIST'),
        api.groups.members(groupId),
        api.tvControl.get(groupId).catch(() => ({ paused: false, showGamesOnTv: true })),
      ]);
      setGroup(g);
      setKaraokeQueue(kq);
      setPlaylistQueue(pq);
      setMembers(m);
      if (tvc && typeof tvc.paused === 'boolean' && typeof tvc.showGamesOnTv === 'boolean') {
        setTvControl(tvc);
      }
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

  const loadGarticState = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) return;
    try {
      const gs = await api.gartic.getState(groupId);
      setGarticState(gs);
    } catch {
      // ignore — never affect TV music playback
    }
  }, [groupId]);

  useEffect(() => {
    loadGarticState();
  }, [loadGarticState]);

  const handleGarticEvent = useCallback((event: GarticRealtimeEvent) => {
    if (event.type === 'STATE_UPDATED' && event.state) {
      setGarticState(event.state);
    } else if (event.type === 'STROKE_ADDED' && event.stroke) {
      const stroke = event.stroke;
      setGarticState((prev) =>
        prev ? { ...prev, strokes: [...prev.strokes, stroke] } : prev
      );
    } else if (event.type === 'GUESS_ADDED' && event.guess) {
      const guess = event.guess;
      setGarticState((prev) =>
        prev ? { ...prev, guesses: [...prev.guesses.slice(-44), guess] } : prev
      );
    }
  }, []);

  useGarticRealtime({
    groupId: group ? group.id : null,
    onEvent: handleGarticEvent,
    onReconnected: () => {
      loadGarticState().catch(() => {});
    },
  });

  const loadPasswordState = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) return;
    try {
      const ps = await api.password.getCurrent(groupId);
      // Only auto-show IN_PROGRESS matches on initial TV load (avoid showing old finished matches)
      if (ps && ps.status === 'IN_PROGRESS') {
        setPasswordState(ps);
      } else {
        setPasswordState(null);
      }
    } catch {
      // ignore — never affect TV music playback
    }
  }, [groupId]);

  useEffect(() => {
    loadPasswordState();
  }, [loadPasswordState]);

  const handlePasswordEvent = useCallback((event: PasswordRealtimeEvent) => {
    if (event.state) {
      setPasswordState(event.state);
      if (event.type === 'PASSWORD_GAME_STARTED') {
        setPasswordOverlayDismissedMatchId(null);
      }
    }
  }, []);

  usePasswordRealtime({
    groupId: group ? group.id : null,
    onEvent: handlePasswordEvent,
    onReconnected: () => {
      loadPasswordState().catch(() => {});
    },
  });

  const loadImpostorState = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) return;
    try {
      const imp = await impostorApi.getCurrent(groupId);
      if (imp && imp.status !== 'FINALIZADA' && imp.status !== 'CANCELADA') {
        setImpostorState(imp);
      } else {
        setImpostorState(null);
      }
    } catch {
      // ignore — never affect TV music playback
    }
  }, [groupId]);

  useEffect(() => {
    loadImpostorState();
  }, [loadImpostorState]);

  const handleImpostorEvent = useCallback((event: ImpostorRealtimeEvent) => {
    if (event.state) {
      setImpostorState(event.state);
      if (event.type === 'IMPOSTOR_GAME_CREATED' || event.type === 'IMPOSTOR_GAME_STARTED') {
        setImpostorDismissedGameId(null);
      }
    }
  }, []);

  useImpostorRealtime({
    groupId: group ? group.id : null,
    onEvent: handleImpostorEvent,
    onReconnected: () => {
      loadImpostorState().catch(() => {});
    },
  });

  // Fallback automático na TV se uma fase cronometrada do Impostor expirar
  useEffect(() => {
    if (!impostorState?.phaseEndsAt) return;
    const msRemaining = new Date(impostorState.phaseEndsAt).getTime() - Date.now();
    const waitMs = Math.max(1200, msRemaining + 1200);
    const timer = window.setTimeout(() => {
      loadImpostorState().catch(() => {});
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [impostorState?.gameId, impostorState?.status, impostorState?.phaseEndsAt, loadImpostorState]);

  const configuredTransitionRef = useRef<number>(10);
  configuredTransitionRef.current = group?.settings.songTransitionSeconds ?? 10;

  const effectiveModeRef = useRef<QueueMode>('KARAOKE');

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
    const secs = effectiveModeRef.current === 'KARAOKE' ? configuredTransitionRef.current : 0;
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
      if (event.type === 'TV_CONTROL_UPDATED') {
        if (event.payload && typeof event.payload === 'object' && 'paused' in event.payload) {
          setTvControl(event.payload as TvControlState);
        }
        return;
      }
      if (event.payload && typeof event.payload === 'object' && 'upcomingSongs' in event.payload) {
        const qs = event.payload as QueueState;
        if (qs.queueType === 'PLAYLIST') {
          setPlaylistQueue(qs);
        } else {
          setKaraokeQueue(qs);
        }
      } else if (event.type !== 'MODE_CHANGED' && event.type !== 'MEMBER_JOINED' && event.type !== 'MEMBER_LEFT') {
        Promise.all([api.queue.get(groupId, 'KARAOKE'), api.queue.get(groupId, 'PLAYLIST')])
          .then(([kq, pq]) => {
            setKaraokeQueue(kq);
            setPlaylistQueue(pq);
          })
          .catch(() => {});
      }
      if (event.type === 'SONG_RESTARTED') {
        triggerRestartFromCountdown();
      }
      if (event.type === 'MODE_CHANGED' || event.type === 'QUEUE_UPDATED') {
        api.groups.get(groupId).then(setGroup).catch(() => {});
      }
      if (event.type === 'MEMBER_JOINED' || event.type === 'MEMBER_LEFT') {
        api.groups.members(groupId).then(setMembers).catch(() => {});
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

  // Determine effective TV mode (with automatic ambient Playlist fallback when Karaoke is empty)
  const configuredMode: QueueMode = group?.settings.activeMode ?? 'KARAOKE';
  const autoFallbackEnabled = group?.settings.autoPlayPlaylistWhenKaraokeEmpty ?? true;
  const karaokeEmpty =
    Boolean(karaokeQueue) && !karaokeQueue?.currentSong && (karaokeQueue?.upcomingSongs.length ?? 0) === 0;
  const isAmbientFallback = configuredMode === 'KARAOKE' && karaokeEmpty && autoFallbackEnabled;
  const effectiveMode: QueueMode = isAmbientFallback ? 'PLAYLIST' : configuredMode;
  effectiveModeRef.current = effectiveMode;

  const activeQueue = effectiveMode === 'PLAYLIST' ? playlistQueue : karaokeQueue;
  const currentSong = activeQueue?.currentSong ?? null;
  currentItemIdRef.current = currentSong?.id ?? null;

  const updateQueueForMode = useCallback((mode: QueueMode, state: QueueState) => {
    if (mode === 'PLAYLIST') {
      setPlaylistQueue(state);
    } else {
      setKaraokeQueue(state);
    }
  }, []);

  const handleSongEnded = useCallback(async () => {
    const itemId = currentItemIdRef.current;
    const mode = effectiveModeRef.current;
    if (!itemId || finishingItemIdRef.current === itemId) return;
    finishingItemIdRef.current = itemId;
    try {
      const nextState = await api.queue.finish(groupId, itemId);
      updateQueueForMode(nextState.queueType ?? mode, nextState);
      setPlayerError(null);
    } catch {
      loadState().catch(() => {});
    } finally {
      finishingItemIdRef.current = null;
    }
  }, [groupId, loadState, updateQueueForMode]);

  const handlePlayerFailure = useCallback(
    async (ytErrorCode: number) => {
      const itemId = currentItemIdRef.current;
      const mode = effectiveModeRef.current;
      const reason =
        ytErrorCode === 101 || ytErrorCode === 150
          ? 'O proprietário deste vídeo desativou a incorporação no YouTube.'
          : ytErrorCode === 100
          ? 'Vídeo removido ou privado no YouTube.'
          : `Erro ao reproduzir vídeo (código ${ytErrorCode}).`;

      if (mode === 'KARAOKE') {
        setPlayerError(reason);
      }
      if (itemId) {
        try {
          const updated = await api.queue.reportError(groupId, itemId, reason);
          updateQueueForMode(updated.queueType ?? mode, updated);
        } catch {
          // ignore
        }
      }
    },
    [groupId, updateQueueForMode]
  );

  // Auto-start first song when stage is unlocked and effective mode has no currentSong
  useEffect(() => {
    if (!stageUnlocked || !activeQueue || playerError) return;
    if (activeQueue.currentSong) return;

    const shouldStartKaraoke = effectiveMode === 'KARAOKE' && activeQueue.upcomingSongs.length > 0;
    const shouldStartPlaylist = effectiveMode === 'PLAYLIST'; // backend auto-seeds Churrasco playlist if empty!

    if ((shouldStartKaraoke || shouldStartPlaylist) && startingModeRef.current !== effectiveMode) {
      startingModeRef.current = effectiveMode;
      api.queue
        .start(groupId, effectiveMode)
        .then((started) => {
          updateQueueForMode(effectiveMode, started);
        })
        .catch(() => {})
        .finally(() => {
          startingModeRef.current = null;
        });
    }
  }, [stageUnlocked, activeQueue, effectiveMode, groupId, playerError, updateQueueForMode]);

  const configuredTransition = group?.settings.songTransitionSeconds ?? 10;

  // Destroy player cleanly when switching between Karaoke <-> Playlist visual containers
  useEffect(() => {
    if (previousEffectiveModeRef.current && previousEffectiveModeRef.current !== effectiveMode) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
        loadedVideoIdRef.current = null;
      }
      previousSongIdRef.current = null;
      setPlayerError(null);
      setCountdownSeconds(null);
    }
    previousEffectiveModeRef.current = effectiveMode;
  }, [effectiveMode]);

  // Trigger preparation countdown on Karaoke songs (never on Playlist)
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

      if (effectiveMode === 'KARAOKE' && configuredTransition > 0) {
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
  }, [stageUnlocked, currentSong, effectiveMode, configuredTransition]);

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

  const isCountingDown = effectiveMode === 'KARAOKE' && countdownSeconds !== null && countdownSeconds > 0;

  // Mount & sync YouTube IFrame Player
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
  }, [stageUnlocked, currentSong, effectiveMode, isCountingDown, restartNonce, handleSongEnded, handlePlayerFailure]);

  // Sync remote Pause / Resume commands from phones to the live YouTube player
  useEffect(() => {
    if (!stageUnlocked || !playerRef.current) return;
    try {
      if (tvControl.paused) {
        playerRef.current.pauseVideo();
      } else {
        playerRef.current.playVideo();
      }
    } catch {
      // ignore if player is still initializing
    }
  }, [stageUnlocked, tvControl.paused]);

  const handleUnlockStage = async () => {
    setStageUnlocked(true);
    setPlayerError(null);
  };

  const handleRestartCurrent = async () => {
    try {
      const updated = await api.queue.restart(groupId, effectiveMode);
      updateQueueForMode(effectiveMode, updated);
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
          ? await api.queue.skip(groupId, effectiveMode)
          : await api.queue.start(groupId, effectiveMode);
      updateQueueForMode(effectiveMode, next);
    } catch {
      await loadState();
    } finally {
      setAdvancing(false);
    }
  };

  const handleToggleTvMode = async () => {
    if (!group || group.myRole !== 'ADMIN') return;
    const target: QueueMode = configuredMode === 'KARAOKE' ? 'PLAYLIST' : 'KARAOKE';
    try {
      await api.groups.switchMode(group.id, target);
      const updatedGroup = await api.groups.get(group.id);
      setGroup(updatedGroup);
    } catch {
      // ignore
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

  if (error || !group || !karaokeQueue || !playlistQueue || !activeQueue) {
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
              Tudo pronto para começar a festa
            </h1>
            <p className="text-base text-zinc-400 max-w-lg mx-auto">
              Clique no botão abaixo para liberar a reprodução automática com áudio (Karaokê + Som Ambiente).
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

          <div className="pt-4 flex flex-wrap items-center justify-center gap-5 text-sm text-zinc-400">
            <span>
              Código: <strong className="font-mono text-white">{group.inviteCode}</strong>
            </span>
            <span>•</span>
            <span>{karaokeQueue.totalPending + (karaokeQueue.currentSong ? 1 : 0)} no Karaokê</span>
            <span>•</span>
            <span>{playlistQueue.totalPending + (playlistQueue.currentSong ? 1 : 0)} na Playlist</span>
            <span>•</span>
            <span>{members.length} participante(s)</span>
          </div>
        </div>
      </div>
    );
  }

  const highResCover = currentSong
    ? `https://i.ytimg.com/vi/${currentSong.videoId}/hqdefault.jpg`
    : null;

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#07070B] text-white flex flex-col">
      {effectiveMode === 'PLAYLIST' ? (
        /* =====================================================================
           MODO PLAYLIST / JUKEBOX (Visual focado em Música / Capa + Lista)
           ===================================================================== */
        <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden">
          <div className="pointer-events-none absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 right-1/3 h-[360px] w-[360px] rounded-full bg-emerald-500/10 blur-3xl" />

          {/* Ambient Fallback or Playlist Header Bar */}
          <div className="relative z-10 px-6 pt-4 pb-2 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-cyan-500/35 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-bold uppercase tracking-widest text-cyan-200">
                <Disc3 className="h-4 w-4 animate-spin" style={{ animationDuration: '8s' }} />
                {isAmbientFallback ? 'Som Ambiente Automático • Playlist' : 'Modo Playlist • Jukebox'}
              </span>
              {isAmbientFallback && (
                <span className="hidden md:inline text-xs text-zinc-300">
                  Fila do Karaokê livre — escaneie o QR Code para cantar a próxima!
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {group.myRole === 'ADMIN' && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleTvMode}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/15 hover:bg-violet-500/25 px-3.5 py-1.5 text-xs font-semibold text-violet-200 cursor-pointer"
                  >
                    <Mic2 className="h-3.5 w-3.5" />
                    {configuredMode === 'PLAYLIST' ? 'Ir para Karaokê' : 'Fixar Playlist'}
                  </button>
                  {currentSong && (
                    <button
                      type="button"
                      onClick={handleAdvanceAfterError}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      Próxima
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-2 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white cursor-pointer"
                title="Tela cheia"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Main Jukebox Grid: Album Cover + Track Info Left, Up Next Playlist Right */}
          <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-6 px-6 py-4">
            {/* LEFT: Cover Art Showcase + Discreet Mini Player */}
            <div className="lg:col-span-7 flex flex-col justify-center items-center lg:items-start gap-6 min-h-0">
              {currentSong ? (
                <div className="w-full max-w-2xl space-y-6">
                  <div className="flex flex-col sm:flex-row items-center gap-6">
                    {/* Big Cover Art */}
                    <div className="relative w-56 h-56 sm:w-64 sm:h-64 rounded-3xl overflow-hidden shadow-2xl shadow-cyan-950/60 ring-1 ring-white/15 shrink-0 bg-[#10131C]">
                      <img
                        src={highResCover ?? currentSong.thumbnailUrl}
                        alt={currentSong.title}
                        className="w-full h-full object-cover scale-125"
                      />
                      <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/80 backdrop-blur px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                        <EqualizerBars />
                        Tocando
                      </div>
                    </div>

                    {/* Track Typography */}
                    <div className="min-w-0 flex-1 text-center sm:text-left space-y-3">
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-400">
                        Tocando agora na Playlist
                      </p>
                      <h1 className="font-display text-2xl sm:text-3xl xl:text-4xl font-extrabold text-white leading-tight line-clamp-3">
                        {currentSong.title}
                      </h1>
                      <p className="text-base text-zinc-300 truncate">{currentSong.channelTitle}</p>
                      <div className="pt-1 inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.05] px-3.5 py-1.5 text-xs text-zinc-300">
                        <Music4 className="h-3.5 w-3.5 text-cyan-400" />
                        Pedida por <strong className="text-white">{currentSong.requestedByDisplayName}</strong>
                        {currentSong.durationSeconds ? (
                          <span className="text-zinc-500">• {formatDuration(currentSong.durationSeconds)}</span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Discreet Mini YouTube Video Frame (keeps audio reliable & compliant) */}
                  <div className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#0F131D]/90 p-3">
                    <div className="w-40 aspect-video rounded-xl overflow-hidden bg-black shrink-0 ring-1 ring-white/10">
                      <div ref={playerContainerRef} className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full" />
                    </div>
                    <div className="min-w-0 text-xs text-zinc-400 space-y-1">
                      <p className="font-semibold text-zinc-200">Reprodução contínua ativa</p>
                      <p>
                        {isAmbientFallback
                          ? 'Assim que alguém adicionar uma música no Karaokê, a TV muda automaticamente para o palco.'
                          : 'Envie suas músicas pelo celular na aba Playlist para entrar na sequência.'}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full flex flex-col items-center justify-center text-center space-y-4">
                  <div className="h-16 w-16 rounded-2xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center">
                    <Disc3 className="h-8 w-8 animate-spin" style={{ animationDuration: '6s' }} />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    Carregando Playlist de Churrasco...
                  </h2>
                </div>
              )}
            </div>

            {/* RIGHT: Spacious Playlist Tracklist */}
            <aside className="lg:col-span-5 rounded-3xl border border-cyan-500/20 bg-[#0E131D]/90 p-5 flex flex-col min-h-0">
              <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
                    Sequência musical
                  </p>
                  <h2 className="font-display text-lg font-extrabold text-white">Próximas na Playlist</h2>
                </div>
                <span className="rounded-full bg-cyan-500/20 px-3 py-1 text-xs font-bold text-cyan-200">
                  {activeQueue.totalPending}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto pt-3.5 space-y-2.5 pr-1">
                {activeQueue.upcomingSongs.length === 0 ? (
                  <p className="text-sm text-zinc-500 text-center py-10">
                    Adicione músicas na aba Playlist pelo celular!
                  </p>
                ) : (
                  activeQueue.upcomingSongs.map((item, idx) => (
                    <div
                      key={item.id}
                      className={`flex items-center gap-3 rounded-2xl border p-2.5 transition-all ${
                        idx === 0
                          ? 'border-cyan-500/40 bg-cyan-500/[0.1]'
                          : 'border-white/[0.06] bg-[#151B28]'
                      }`}
                    >
                      <span
                        className={`w-6 text-center font-display text-base font-extrabold shrink-0 ${
                          idx === 0 ? 'text-cyan-300' : 'text-zinc-500'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="h-12 w-20 rounded-xl object-cover bg-black shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-white line-clamp-1">{item.title}</p>
                        <p className="text-xs text-zinc-400 truncate mt-0.5">
                          {item.requestedByDisplayName}
                          {item.durationSeconds ? ` • ${formatDuration(item.durationSeconds)}` : ''}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </aside>
          </div>
        </div>
      ) : (
        /* =====================================================================
           MODO KARAOKÊ (Player 16:9 máximo + Contador + Faixa horizontal inferior)
           ===================================================================== */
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
                            width: `${Math.max(
                              0,
                              Math.min(100, ((countdownSeconds ?? 0) / Math.max(1, countdownTotal)) * 100)
                            )}%`,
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
              {group.myRole === 'ADMIN' && (
                <button
                  type="button"
                  onClick={handleToggleTvMode}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 hover:bg-cyan-500/25 px-3 py-1.5 text-xs font-semibold text-cyan-200 cursor-pointer"
                  title="Alternar TV para Modo Playlist"
                >
                  <Disc3 className="h-3.5 w-3.5" />
                  Playlist
                </button>
              )}
              {group.myRole === 'ADMIN' && currentSong && (
                <>
                  <button
                    type="button"
                    onClick={handleRestartCurrent}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    title="Reiniciar música a partir do contador"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reiniciar
                  </button>
                  <button
                    type="button"
                    onClick={handleAdvanceAfterError}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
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
                {activeQueue.totalPending} na fila
              </span>
            </div>

            <div className="flex-1 flex items-center gap-3 overflow-x-auto pb-0.5">
              {activeQueue.upcomingSongs.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Fila vazia — escaneie o QR Code ao lado para adicionar a próxima música.
                </p>
              ) : (
                activeQueue.upcomingSongs.map((item, idx) => (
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
      )}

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

      {/* Native KANTO Gartic TV Overlay — YouTube player stays mounted underneath without interrupting music! */}
      {tvControl.showGamesOnTv && garticState && garticState.status !== 'IDLE' && (
        <TvGarticStage
          group={group}
          gartic={garticState}
          currentSong={currentSong}
          shareUrl={shareUrl}
        />
      )}

      {/* Native KANTO Password TV Overlay (public state only, zero secret words leaked, music keeps playing!) */}
      {tvControl.showGamesOnTv &&
        (!garticState || garticState.status === 'IDLE') &&
        passwordState &&
        passwordOverlayDismissedMatchId !== passwordState.matchId && (
          <TvPasswordStage
            group={group}
            password={passwordState}
            currentSong={currentSong}
            shareUrl={shareUrl}
            onDismiss={() => setPasswordOverlayDismissedMatchId(passwordState.matchId)}
          />
        )}

      {/* Native KANTO Impostor TV Overlay (public announcements/timers/equipments only, zero secret words/roles leaked!) */}
      {tvControl.showGamesOnTv &&
        (!garticState || garticState.status === 'IDLE') &&
        (!passwordState || passwordOverlayDismissedMatchId === passwordState.matchId) &&
        impostorState &&
        impostorState.status !== 'CANCELADA' &&
        impostorDismissedGameId !== impostorState.gameId && (
          <TvImpostorStage
            group={group}
            game={impostorState}
            currentSong={currentSong}
            shareUrl={shareUrl}
            onDismiss={() => setImpostorDismissedGameId(impostorState.gameId)}
            onDuckMusic={duckMusicForSound}
            gameSoundEnabled={tvControl.gameSoundEnabled !== false}
            onToggleGameSound={() => {
              const next = !(tvControl.gameSoundEnabled !== false);
              setTvControl((prev) => ({ ...prev, gameSoundEnabled: next }));
              api.tvControl.setGameSoundEnabled(group.id, next).catch(() => {});
            }}
          />
        )}
    </div>
  );
}
