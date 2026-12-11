import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  Disc3,
  Gamepad2,
  History,
  LayoutDashboard,
  ListMusic,
  LogOut,
  Mic2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  SkipForward,
  Tv,
  Users,
  Wifi,
  WifiOff,
  Copy,
  Check,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { impostorApi, type ActiveGameStatus } from '../api/impostorClient';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useGroupRealtime, type ConnectionState } from '../hooks/useGroupRealtime';
import type {
  GameLobbyAnnouncement,
  GroupDetail,
  GroupMember,
  QueueMode,
  QueueState,
  RealtimeEvent,
  TvControlState,
} from '../types/api';
import { BrandLogo } from './BrandLogo';
import { EqualizerBars } from './EqualizerBars';

interface GroupContextValue {
  group: GroupDetail;
  selectedMode: QueueMode;
  setSelectedMode: (mode: QueueMode) => void;
  switchTvMode: (mode: QueueMode) => Promise<void>;
  queue: QueueState;
  karaokeQueue: QueueState;
  playlistQueue: QueueState;
  members: GroupMember[];
  connectionState: ConnectionState;
  lastEvent: RealtimeEvent | null;
  tvControl: TvControlState;
  activeGame: ActiveGameStatus;
  refreshActiveGame: () => Promise<void>;
  toggleTvPause: () => Promise<void>;
  toggleShowGamesOnTv: () => Promise<void>;
  toggleGameSoundOnTv: () => Promise<void>;
  setQueue: (next: QueueState) => void;
  refreshGroup: () => Promise<void>;
  refreshQueue: (mode?: QueueMode) => Promise<void>;
  refreshMembers: () => Promise<void>;
}

const GroupContext = createContext<GroupContextValue | null>(null);

export function useGroupContext() {
  const ctx = useContext(GroupContext);
  if (!ctx) throw new Error('useGroupContext must be used inside GroupLayout');
  return ctx;
}

export function GroupLayout() {
  const { groupId: groupIdParam } = useParams();
  const groupId = Number(groupIdParam);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { notify } = useToast();

  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [selectedMode, setSelectedMode] = useState<QueueMode>('KARAOKE');
  const [karaokeQueue, setKaraokeQueue] = useState<QueueState | null>(null);
  const [playlistQueue, setPlaylistQueue] = useState<QueueState | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [switchingTv, setSwitchingTv] = useState(false);
  const [actingPlayback, setActingPlayback] = useState(false);
  const [tvControl, setTvControl] = useState<TvControlState>({
    paused: false,
    showGamesOnTv: true,
    gameSoundEnabled: true,
  });
  const [activeGame, setActiveGame] = useState<ActiveGameStatus>({
    hasActiveGame: false,
    activeGame: null,
    activeGameLabel: null,
    message: null,
  });
  const [gameAnnouncement, setGameAnnouncement] = useState<GameLobbyAnnouncement | null>(null);
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false);

  const refreshGroup = useCallback(async () => {
    const g = await api.groups.get(groupId);
    setGroup(g);
  }, [groupId]);

  const refreshQueue = useCallback(
    async (mode?: QueueMode) => {
      const target = mode ?? selectedMode;
      const q = await api.queue.get(groupId, target);
      if (target === 'PLAYLIST') {
        setPlaylistQueue(q);
      } else {
        setKaraokeQueue(q);
      }
    },
    [groupId, selectedMode]
  );

  const refreshBothQueues = useCallback(async () => {
    const [kq, pq] = await Promise.all([
      api.queue.get(groupId, 'KARAOKE'),
      api.queue.get(groupId, 'PLAYLIST'),
    ]);
    setKaraokeQueue(kq);
    setPlaylistQueue(pq);
  }, [groupId]);

  const refreshMembers = useCallback(async () => {
    const m = await api.groups.members(groupId);
    setMembers(m);
  }, [groupId]);

  const refreshActiveGame = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) return;
    try {
      const ag = await impostorApi.getActiveGame(groupId);
      setActiveGame(ag);
    } catch {
      // ignore
    }
  }, [groupId]);

  const loadAll = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) {
      setError('Grupo inválido.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [g, kq, pq, m, tvc, ag] = await Promise.all([
        api.groups.get(groupId),
        api.queue.get(groupId, 'KARAOKE'),
        api.queue.get(groupId, 'PLAYLIST'),
        api.groups.members(groupId),
        api.tvControl.get(groupId).catch(() => ({ paused: false, showGamesOnTv: true })),
        impostorApi.getActiveGame(groupId).catch(() => ({
          hasActiveGame: false,
          activeGame: null,
          activeGameLabel: null,
          message: null,
        })),
      ]);
      setGroup(g);
      setSelectedMode(g.settings.activeMode ?? 'KARAOKE');
      setKaraokeQueue(kq);
      setPlaylistQueue(pq);
      setMembers(m);
      setActiveGame(ag);
      if (tvc && typeof tvc.paused === 'boolean' && typeof tvc.showGamesOnTv === 'boolean') {
        setTvControl(tvc);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Não foi possível carregar os dados do grupo.');
      }
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    setLoading(true);
    loadAll();
  }, [loadAll]);

  const handleRealtimeEvent = useCallback(
    (event: RealtimeEvent) => {
      setLastEvent(event);
      if (
        event.type === 'SONG_ADDED' ||
        event.type === 'SONG_REMOVED' ||
        event.type === 'QUEUE_REORDERED' ||
        event.type === 'SONG_STARTED' ||
        event.type === 'SONG_RESTARTED' ||
        event.type === 'SONG_FINISHED' ||
        event.type === 'SONG_SKIPPED'
      ) {
        if (event.payload && typeof event.payload === 'object' && 'upcomingSongs' in event.payload) {
          const qs = event.payload as QueueState;
          if (qs.queueType === 'PLAYLIST') {
            setPlaylistQueue(qs);
          } else {
            setKaraokeQueue(qs);
          }
        } else {
          refreshBothQueues().catch(() => {});
        }
        refreshGroup().catch(() => {});
      } else if (event.type === 'MODE_CHANGED') {
        refreshGroup().catch(() => {});
      } else if (event.type === 'MEMBER_JOINED' || event.type === 'MEMBER_LEFT') {
        refreshMembers().catch(() => {});
        refreshGroup().catch(() => {});
      } else if (event.type === 'QUEUE_UPDATED') {
        refreshBothQueues().catch(() => {});
        refreshGroup().catch(() => {});
      } else if (event.type === 'TV_CONTROL_UPDATED') {
        if (event.payload && typeof event.payload === 'object' && 'paused' in event.payload) {
          setTvControl(event.payload as TvControlState);
        }
      } else if (event.type === 'GAME_LOBBY_ANNOUNCEMENT') {
        if (event.payload && typeof event.payload === 'object' && 'game' in event.payload) {
          const ann = event.payload as GameLobbyAnnouncement;
          setGameAnnouncement(ann.active ? ann : null);
          if (ann.active) {
            setDismissedAnnouncement(false);
          }
          refreshActiveGame().catch(() => {});
        }
      }
    },
    [refreshActiveGame, refreshBothQueues, refreshGroup, refreshMembers]
  );

  const connectionState = useGroupRealtime({
    groupId: group ? group.id : null,
    onEvent: handleRealtimeEvent,
    onReconnected: () => {
      loadAll().catch(() => {});
    },
  });

  const switchTvMode = useCallback(
    async (mode: QueueMode) => {
      if (!group) return;
      setSwitchingTv(true);
      try {
        await api.groups.switchMode(group.id, mode);
        await refreshGroup();
        setSelectedMode(mode);
        notify(
          mode === 'KARAOKE' ? 'TV alternada para Modo Karaokê!' : 'TV alternada para Modo Playlist!',
          'success'
        );
      } catch (err) {
        notify(err instanceof ApiError ? err.message : 'Não foi possível alterar o modo da TV.', 'error');
      } finally {
        setSwitchingTv(false);
      }
    },
    [group, notify, refreshGroup]
  );

  // Mantém o indicador de jogo ativo atualizado ao navegar
  useEffect(() => {
    refreshActiveGame().catch(() => {});
  }, [location.pathname, refreshActiveGame]);
  const handleCopyInvite = async () => {
    if (!group) return;
    try {
      await navigator.clipboard.writeText(group.inviteCode);
      setCopiedCode(true);
      notify(`Código ${group.inviteCode} copiado!`, 'success');
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      notify(`Código do grupo: ${group.inviteCode}`, 'info');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0B10] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <BrandLogo size="md" />
          <div className="h-1 w-32 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-[#8B5CF6]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !group || !karaokeQueue || !playlistQueue) {
    return (
      <div className="min-h-screen bg-[#0B0B10] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#171722] p-8 text-center">
          <h2 className="font-display text-xl font-bold text-white mb-2">Acesso indisponível</h2>
          <p className="text-sm text-zinc-400 mb-6">{error ?? 'Grupo não encontrado.'}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9] transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
            Voltar aos meus grupos
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = group.myRole === 'ADMIN';
  const isPlaylist = selectedMode === 'PLAYLIST';
  const activeQueue = isPlaylist ? playlistQueue : karaokeQueue;
  const tvMode = group.settings.activeMode ?? 'KARAOKE';

  const setQueue = (next: QueueState) => {
    const target = next.queueType ?? selectedMode;
    if (target === 'PLAYLIST') {
      setPlaylistQueue(next);
    } else {
      setKaraokeQueue(next);
    }
  };

  const toggleTvPause = async () => {
    if (!group) return;
    setActingPlayback(true);
    try {
      const next = await api.tvControl.setPaused(group.id, !tvControl.paused);
      setTvControl(next);
      notify(next.paused ? 'Música pausada na TV.' : 'Música retomada na TV!', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao pausar/retomar música.', 'error');
    } finally {
      setActingPlayback(false);
    }
  };

  const toggleShowGamesOnTv = async () => {
    if (!group) return;
    try {
      const next = await api.tvControl.setShowGamesOnTv(group.id, !tvControl.showGamesOnTv);
      setTvControl(next);
      notify(
        next.showGamesOnTv
          ? 'Jogos voltarão a aparecer na Tela da TV.'
          : 'Jogos ocultados na TV (apenas música sendo exibida).',
        'info'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao alterar exibição dos jogos na TV.', 'error');
    }
  };

  const toggleGameSoundOnTv = async () => {
    if (!group) return;
    const currentEnabled = tvControl.gameSoundEnabled ?? true;
    try {
      const next = await api.tvControl.setGameSoundEnabled(group.id, !currentEnabled);
      setTvControl(next);
      notify(
        next.gameSoundEnabled !== false
          ? 'Sons dos jogos na TV ativados.'
          : 'Sons dos jogos na TV desligados (apenas música tocando).',
        'info'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao alterar som dos jogos na TV.', 'error');
    }
  };

  const handleCompactRestart = async () => {
    if (!group) return;
    setActingPlayback(true);
    try {
      const updated = await api.queue.restart(group.id, selectedMode);
      setQueue(updated);
      notify(isPlaylist ? 'Música reiniciada!' : 'Música reiniciada a partir do contador!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao reiniciar música.', 'error');
    } finally {
      setActingPlayback(false);
    }
  };

  const handleCompactSkip = async () => {
    if (!group) return;
    setActingPlayback(true);
    try {
      const updated = await api.queue.skip(group.id, selectedMode);
      setQueue(updated);
      notify(
        updated.currentSong ? `Tocando agora: "${updated.currentSong.title}".` : 'Música pulada.',
        'info'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao pular música.', 'error');
    } finally {
      setActingPlayback(false);
    }
  };

  const navItems = [
    { to: `/groups/${group.id}`, end: true, label: 'Visão Geral', shortLabel: 'Início', icon: LayoutDashboard },
    {
      to: `/groups/${group.id}/search`,
      end: false,
      label: isPlaylist ? 'Buscar Músicas' : 'Buscar Karaokê',
      shortLabel: 'Buscar',
      icon: Search,
    },
    {
      to: `/groups/${group.id}/queue`,
      end: false,
      label: isPlaylist ? 'Playlist' : 'Fila Karaokê',
      shortLabel: isPlaylist ? 'Playlist' : 'Fila',
      icon: ListMusic,
      badge: activeQueue.totalPending,
    },
    {
      to: `/groups/${group.id}/games`,
      end: false,
      label: 'Sala de Games',
      shortLabel: 'Games',
      icon: Gamepad2,
      notifyDot: activeGame.hasActiveGame,
    },
    { to: `/groups/${group.id}/participants`, end: false, label: 'Participantes', shortLabel: 'Pessoas', icon: Users },
    { to: `/groups/${group.id}/history`, end: false, label: 'Histórico', shortLabel: 'Histórico', icon: History },
    ...(isAdmin
      ? [{ to: `/groups/${group.id}/admin`, end: false, label: 'Administração', shortLabel: 'Admin', icon: Settings }]
      : []),
  ];

  const activeNavClass = isPlaylist
    ? 'bg-[#0891B2] text-white shadow-lg shadow-cyan-600/20'
    : 'bg-[#7C3AED] text-white shadow-lg shadow-violet-600/20';

  return (
    <GroupContext.Provider
      value={{
        group,
        selectedMode,
        setSelectedMode,
        switchTvMode,
        queue: activeQueue,
        karaokeQueue,
        playlistQueue,
        members,
        connectionState,
        lastEvent,
        tvControl,
        activeGame,
        refreshActiveGame,
        toggleTvPause,
        toggleShowGamesOnTv,
        toggleGameSoundOnTv,
        setQueue,
        refreshGroup,
        refreshQueue,
        refreshMembers,
      }}
    >
      <div className="min-h-screen bg-[#0B0B10] text-[#F4F4F8] flex">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex md:w-64 lg:w-72 flex-col border-r border-white/[0.07] bg-[#101018] fixed inset-y-0 left-0 z-30">
          <div className="p-5 flex items-center justify-between border-b border-white/[0.07]">
            <Link to="/" className="hover:opacity-90 transition-opacity">
              <BrandLogo size="sm" />
            </Link>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                connectionState === 'connected'
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-amber-500/10 text-amber-300'
              }`}
            >
              {connectionState === 'connected' ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {connectionState === 'connected' ? 'Ao vivo' : 'Reconectando'}
            </span>
          </div>

          <div className="px-4 pt-4 pb-3 border-b border-white/[0.06] space-y-3">
            <div>
              <Link
                to="/"
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white transition-colors mb-1.5"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Meus grupos
              </Link>
              <h1 className="font-display text-lg font-bold text-white truncate">{group.name}</h1>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-1 text-xs font-mono text-zinc-200 transition-colors cursor-pointer"
                  title="Copiar código de convite"
                >
                  <span>{group.inviteCode}</span>
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-zinc-400" />
                  )}
                </button>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/[0.07] text-zinc-300">
                  {isAdmin ? 'Admin' : 'Participante'}
                </span>
              </div>
            </div>

            {/* Distinct Mode Switcher: Karaokê vs Playlist */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#0A0A12] p-1 border border-white/[0.07]">
              <button
                type="button"
                onClick={() => setSelectedMode('KARAOKE')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition-all cursor-pointer ${
                  !isPlaylist
                    ? 'bg-[#7C3AED] text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Mic2 className="h-3.5 w-3.5" />
                <span>Karaokê</span>
                <span className="rounded-full bg-black/25 px-1.5 text-[10px]">
                  {karaokeQueue.totalPending}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode('PLAYLIST')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition-all cursor-pointer ${
                  isPlaylist
                    ? 'bg-[#0891B2] text-white shadow'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Disc3 className="h-3.5 w-3.5" />
                <span>Playlist</span>
                <span className="rounded-full bg-black/25 px-1.5 text-[10px]">
                  {playlistQueue.totalPending}
                </span>
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                disabled={switchingTv}
                onClick={() => switchTvMode(tvMode === 'KARAOKE' ? 'PLAYLIST' : 'KARAOKE')}
                className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-semibold border transition-colors cursor-pointer ${
                  tvMode === 'PLAYLIST'
                    ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
                    : 'border-violet-500/30 bg-violet-500/10 text-violet-200 hover:bg-violet-500/20'
                }`}
              >
                <span>TV agora: {tvMode === 'KARAOKE' ? 'Karaokê' : 'Playlist'}</span>
                <span className="underline">Alternar</span>
              </button>
            )}
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                      isActive ? activeNavClass : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="rounded-full bg-black/25 px-2 py-0.5 text-xs font-semibold">
                      {item.badge}
                    </span>
                  )}
                  {'notifyDot' in item && item.notifyDot && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/50 px-2 py-0.5 text-[10px] font-extrabold text-amber-200"
                      title={activeGame.message ?? 'Sala de jogo aberta'}
                    >
                      <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
                      AO VIVO
                    </span>
                  )}
                </NavLink>
              );
            })}

            <div className="pt-3 mt-3 border-t border-white/[0.07]">
              <Link
                to={`/tv/${group.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-fuchsia-300 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 border border-fuchsia-500/20 transition-colors"
              >
                <Tv className="h-4 w-4" />
                Abrir Tela da TV
              </Link>
            </div>
          </nav>

          {/* Mini Now Playing indicator in sidebar */}
          {activeQueue.currentSong && (
            <div
              className={`mx-3 mb-3 rounded-xl border p-3 ${
                isPlaylist
                  ? 'border-cyan-500/30 bg-cyan-500/[0.08]'
                  : 'border-emerald-500/25 bg-emerald-500/[0.07]'
              }`}
            >
              <div
                className={`flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider mb-1 ${
                  isPlaylist ? 'text-cyan-300' : 'text-emerald-400'
                }`}
              >
                <EqualizerBars />
                {isPlaylist ? 'Tocando na Playlist' : 'Tocando no Karaokê'}
              </div>
              <p className="text-xs font-semibold text-white line-clamp-1">
                {activeQueue.currentSong.title}
              </p>
              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                Pedido de {activeQueue.currentSong.requestedByDisplayName}
              </p>
            </div>
          )}

          {/* User footer */}
          <div className="p-3 border-t border-white/[0.07] flex items-center justify-between gap-2">
            <Link
              to="/profile"
              className="flex items-center gap-2.5 min-w-0 hover:opacity-90 transition-opacity"
            >
              <div className="h-8 w-8 rounded-full bg-violet-600/30 border border-violet-400/30 flex items-center justify-center text-xs font-bold text-violet-200 shrink-0">
                {user?.displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{user?.displayName}</p>
                <p className="text-[11px] text-zinc-500 truncate">@{user?.username}</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              title="Sair"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 md:pl-64 lg:pl-72">
          {/* Mobile Header + Mode Switcher */}
          <header className="md:hidden sticky top-0 z-20 bg-[#0B0B10]/95 backdrop-blur-xl border-b border-white/[0.07] px-4 py-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Link
                  to="/"
                  className="p-1.5 -ml-1.5 rounded-lg text-zinc-400 hover:text-white"
                  aria-label="Voltar aos grupos"
                >
                  <ChevronLeft className="h-5 w-5" />
                </Link>
                <div className="min-w-0">
                  <h1 className="font-display text-base font-bold text-white truncate">{group.name}</h1>
                  <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                    <button type="button" onClick={handleCopyInvite} className="font-mono text-violet-300">
                      #{group.inviteCode}
                    </button>
                    <span>•</span>
                    <span className={connectionState === 'connected' ? 'text-emerald-400' : 'text-amber-300'}>
                      {connectionState === 'connected' ? 'Ao vivo' : 'Reconectando'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to={`/groups/${group.id}/history`}
                  className="inline-flex items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] p-2 text-zinc-300"
                  aria-label="Histórico"
                  title="Histórico"
                >
                  <History className="h-4 w-4" />
                </Link>
                {isAdmin && (
                  <Link
                    to={`/groups/${group.id}/admin`}
                    className="inline-flex items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] p-2 text-zinc-300"
                    aria-label="Administração"
                    title="Administração"
                  >
                    <Settings className="h-4 w-4" />
                  </Link>
                )}
                <Link
                  to={`/tv/${group.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/25 px-3 py-1.5 text-xs font-semibold text-fuchsia-300"
                >
                  <Tv className="h-3.5 w-3.5" />
                  TV
                </Link>
              </div>
            </div>

            {/* Mobile Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#12121D] p-1 border border-white/[0.07]">
              <button
                type="button"
                onClick={() => setSelectedMode('KARAOKE')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-all ${
                  !isPlaylist ? 'bg-[#7C3AED] text-white' : 'text-zinc-400'
                }`}
              >
                <Mic2 className="h-3.5 w-3.5" />
                Karaokê ({karaokeQueue.totalPending})
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode('PLAYLIST')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition-all ${
                  isPlaylist ? 'bg-[#0891B2] text-white' : 'text-zinc-400'
                }`}
              >
                <Disc3 className="h-3.5 w-3.5" />
                Playlist ({playlistQueue.totalPending})
              </button>
            </div>
          </header>

          {/* Subtle Mode Banner so user ALWAYS knows which environment they're in */}
          <div
            className={`px-4 md:px-8 py-2 border-b text-xs font-medium flex items-center justify-between gap-3 ${
              isPlaylist
                ? 'bg-cyan-500/[0.07] border-cyan-500/20 text-cyan-200'
                : 'bg-violet-500/[0.06] border-violet-500/15 text-violet-200'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {isPlaylist ? <Disc3 className="h-3.5 w-3.5 text-cyan-400" /> : <Mic2 className="h-3.5 w-3.5 text-violet-400" />}
              {isPlaylist
                ? 'Ambiente Playlist — músicas originais e som ambiente da festa'
                : 'Ambiente Karaokê — versões karaokê para cantar na TV'}
            </span>
            <span className="hidden sm:inline text-[11px] opacity-80">
              TV em: <strong>{tvMode === 'KARAOKE' ? 'Karaokê' : 'Playlist'}</strong>
            </span>
          </div>

          {/* Persistent Compact Now Playing Bar (stays mounted across Playlist, Search & Sala de Games) */}
          {activeQueue.currentSong && (
            <div
              data-testid="persistent-now-playing-bar"
              className={`px-4 md:px-8 py-2.5 border-b flex items-center justify-between gap-3 ${
                isPlaylist
                  ? 'bg-[#0E1822]/90 border-cyan-500/20'
                  : 'bg-[#141122]/90 border-emerald-500/20'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <img
                  src={activeQueue.currentSong.thumbnailUrl}
                  alt={activeQueue.currentSong.title}
                  className="h-9 w-14 rounded-lg object-cover bg-black shrink-0 hidden sm:block"
                />
                <div className="min-w-0 flex-1">
                  <div
                    className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider ${
                      tvControl.paused
                        ? 'text-amber-300'
                        : isPlaylist
                          ? 'text-cyan-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {tvControl.paused ? <Pause className="h-3 w-3" /> : <EqualizerBars />}
                    <span>
                      {tvControl.paused
                        ? 'Pausado na TV'
                        : isPlaylist
                          ? 'Tocando na Playlist'
                          : 'Tocando no Karaokê'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">
                    {activeQueue.currentSong.title}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">
                    Pedido por {activeQueue.currentSong.requestedByDisplayName}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={actingPlayback}
                  onClick={toggleTvPause}
                  className={`inline-flex items-center gap-1 rounded-lg border disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    tvControl.paused
                      ? 'border-emerald-400/45 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200'
                      : 'border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200'
                  }`}
                  title={tvControl.paused ? 'Retomar música na TV' : 'Pausar música na TV'}
                  aria-label={tvControl.paused ? 'Retomar música' : 'Pausar música'}
                >
                  {tvControl.paused ? (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Retomar</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pausar</span>
                    </>
                  )}
                </button>

                {isAdmin && (
                  <>
                    <button
                      type="button"
                      disabled={actingPlayback}
                      onClick={handleCompactRestart}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                      title="Reiniciar música atual"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Reiniciar</span>
                    </button>
                    <button
                      type="button"
                      disabled={actingPlayback}
                      onClick={handleCompactSkip}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors cursor-pointer"
                      title="Pular para a próxima"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Pular</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Subtle, non-intrusive live game invite strip (not a popup!) */}
          {gameAnnouncement?.active &&
            !dismissedAnnouncement &&
            !(
              (gameAnnouncement.game === 'PASSWORD' && location.pathname.endsWith('/games/password')) ||
              (gameAnnouncement.game === 'IMPOSTOR' && location.pathname.includes('/games/impostor')) ||
              (gameAnnouncement.game === 'GARTIC' && location.pathname.endsWith('/games'))
            ) && (
              <div
                role="status"
                className="px-4 md:px-8 py-2 border-b border-amber-400/25 bg-gradient-to-r from-amber-500/[0.1] via-violet-500/[0.08] to-sky-500/[0.1] flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Gamepad2 className="h-4 w-4 text-amber-300 shrink-0" />
                  <span className="text-zinc-100 font-medium truncate">
                    {gameAnnouncement.message ||
                      `Partida de ${
                        gameAnnouncement.game === 'PASSWORD'
                          ? 'Password'
                          : gameAnnouncement.game === 'IMPOSTOR'
                            ? 'Impostor'
                            : 'Gartic'
                      } aberta!`}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={
                      gameAnnouncement.game === 'PASSWORD'
                        ? `/groups/${group.id}/games/password`
                        : gameAnnouncement.game === 'IMPOSTOR'
                          ? `/groups/${group.id}/games/impostor`
                          : `/groups/${group.id}/games`
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1 text-[11px] font-extrabold text-black transition-colors"
                  >
                    Participar
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDismissedAnnouncement(true)}
                    className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                    aria-label="Dispensar aviso"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

          {/* Page Outlet */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-24 md:px-8 md:py-7 md:pb-10">
            <Outlet />
          </main>

          {/* Mobile Bottom Navigation */}
          <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#12121B]/95 backdrop-blur-xl border-t border-white/[0.08] px-2 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
            <div className="grid grid-cols-5 gap-1">
              {navItems.slice(0, 5).map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                        isActive
                          ? isPlaylist
                            ? 'text-cyan-400 bg-cyan-500/10'
                            : 'text-violet-400 bg-violet-500/10'
                          : 'text-zinc-400'
                      }`
                    }
                  >
                    <Icon className="h-5 w-5" />
                    <span className="truncate max-w-full">{item.shortLabel}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center ${
                          isPlaylist ? 'bg-cyan-500' : 'bg-[#EC4899]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {'notifyDot' in item && item.notifyDot && (
                      <span
                        className="absolute top-1.5 right-3.5 flex h-2.5 w-2.5"
                        aria-label="Jogo ao vivo"
                      >
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </nav>
        </div>
      </div>
    </GroupContext.Provider>
  );
}
