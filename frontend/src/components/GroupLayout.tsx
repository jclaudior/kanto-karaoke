import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronLeft,
  History,
  LayoutDashboard,
  ListMusic,
  LogOut,
  Search,
  Settings,
  Tv,
  Users,
  Wifi,
  WifiOff,
  Copy,
  Check,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useGroupRealtime, type ConnectionState } from '../hooks/useGroupRealtime';
import type { GroupDetail, GroupMember, QueueState, RealtimeEvent } from '../types/api';
import { BrandLogo } from './BrandLogo';
import { EqualizerBars } from './EqualizerBars';

interface GroupContextValue {
  group: GroupDetail;
  queue: QueueState;
  members: GroupMember[];
  connectionState: ConnectionState;
  lastEvent: RealtimeEvent | null;
  setQueue: React.Dispatch<React.SetStateAction<QueueState | null>>;
  refreshGroup: () => Promise<void>;
  refreshQueue: () => Promise<void>;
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
  const { user, logout } = useAuth();
  const { notify } = useToast();

  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const refreshGroup = useCallback(async () => {
    const g = await api.groups.get(groupId);
    setGroup(g);
  }, [groupId]);

  const refreshQueue = useCallback(async () => {
    const q = await api.queue.get(groupId);
    setQueue(q);
  }, [groupId]);

  const refreshMembers = useCallback(async () => {
    const m = await api.groups.members(groupId);
    setMembers(m);
  }, [groupId]);

  const loadAll = useCallback(async () => {
    if (!groupId || Number.isNaN(groupId)) {
      setError('Grupo inválido.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [g, q, m] = await Promise.all([
        api.groups.get(groupId),
        api.queue.get(groupId),
        api.groups.members(groupId),
      ]);
      setGroup(g);
      setQueue(q);
      setMembers(m);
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
          setQueue(event.payload as QueueState);
        } else {
          refreshQueue().catch(() => {});
        }
        refreshGroup().catch(() => {});
      } else if (event.type === 'MEMBER_JOINED' || event.type === 'MEMBER_LEFT') {
        refreshMembers().catch(() => {});
        refreshGroup().catch(() => {});
      } else if (event.type === 'QUEUE_UPDATED') {
        refreshQueue().catch(() => {});
        refreshGroup().catch(() => {});
      }
    },
    [refreshGroup, refreshMembers, refreshQueue]
  );

  const connectionState = useGroupRealtime({
    groupId: group ? group.id : null,
    onEvent: handleRealtimeEvent,
    onReconnected: () => {
      loadAll().catch(() => {});
    },
  });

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

  if (error || !group || !queue) {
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

  const navItems = [
    { to: `/groups/${group.id}`, end: true, label: 'Visão Geral', shortLabel: 'Início', icon: LayoutDashboard },
    { to: `/groups/${group.id}/search`, end: false, label: 'Pesquisar', shortLabel: 'Buscar', icon: Search },
    { to: `/groups/${group.id}/queue`, end: false, label: 'Fila', shortLabel: 'Fila', icon: ListMusic, badge: queue.totalPending },
    { to: `/groups/${group.id}/history`, end: false, label: 'Histórico', shortLabel: 'Histórico', icon: History },
    { to: `/groups/${group.id}/participants`, end: false, label: 'Participantes', shortLabel: 'Pessoas', icon: Users },
    ...(isAdmin
      ? [{ to: `/groups/${group.id}/admin`, end: false, label: 'Administração', shortLabel: 'Admin', icon: Settings }]
      : []),
  ];

  return (
    <GroupContext.Provider
      value={{
        group,
        queue,
        members,
        connectionState,
        lastEvent,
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

          <div className="px-4 pt-4 pb-3 border-b border-white/[0.06]">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white transition-colors mb-2"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Meus grupos
            </Link>
            <h1 className="font-display text-lg font-bold text-white truncate">{group.name}</h1>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-1 text-xs font-mono text-zinc-200 transition-colors"
                title="Copiar código de convite"
              >
                <span>{group.inviteCode}</span>
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-zinc-400" />}
              </button>
              <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-300">
                {isAdmin ? 'Admin' : 'Participante'}
              </span>
            </div>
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
                      isActive
                        ? 'bg-[#7C3AED] text-white shadow-lg shadow-violet-600/20'
                        : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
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
          {queue.currentSong && (
            <div className="mx-3 mb-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mb-1">
                <EqualizerBars />
                Tocando agora
              </div>
              <p className="text-xs font-semibold text-white line-clamp-1">{queue.currentSong.title}</p>
              <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                Pedido de {queue.currentSong.requestedByDisplayName}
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
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              title="Sair"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 md:pl-64 lg:pl-72">
          {/* Mobile Header */}
          <header className="md:hidden sticky top-0 z-20 bg-[#0B0B10]/90 backdrop-blur-xl border-b border-white/[0.07] px-4 py-3 flex items-center justify-between gap-3">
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/25 px-3 py-1.5 text-xs font-semibold text-fuchsia-300"
              >
                <Tv className="h-3.5 w-3.5" />
                TV
              </Link>
            </div>
          </header>

          {/* Page Outlet */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-24 md:px-8 md:py-8 md:pb-10">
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
                        isActive ? 'text-violet-400 bg-violet-500/10' : 'text-zinc-400'
                      }`
                    }
                  >
                    <Icon className="h-5 w-5" />
                    <span className="truncate max-w-full">{item.shortLabel}</span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#EC4899] text-[10px] font-bold text-white flex items-center justify-center">
                        {item.badge}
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
