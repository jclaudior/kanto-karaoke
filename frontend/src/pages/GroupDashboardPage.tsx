import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  History,
  ListMusic,
  Play,
  RotateCcw,
  Search,
  Tv,
  Users,
  SkipForward,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { EqualizerBars } from '../components/EqualizerBars';
import { useGroupContext } from '../components/GroupLayout';
import { useToast } from '../context/ToastContext';
import type { AuditLogEntry } from '../types/api';
import { formatDateTime, formatDuration } from '../utils/format';

export function GroupDashboardPage() {
  const { group, queue, selectedMode, members, lastEvent, setQueue } = useGroupContext();
  const isPlaylist = selectedMode === 'PLAYLIST';
  const { notify } = useToast();
  const navigate = useNavigate();

  const [quickQuery, setQuickQuery] = useState('');
  const [recentLogs, setRecentLogs] = useState<AuditLogEntry[]>([]);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    api.audit
      .list(group.id, { limit: 6 })
      .then(setRecentLogs)
      .catch(() => {});
  }, [group.id, lastEvent]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) {
      navigate(`/groups/${group.id}/search`);
      return;
    }
    navigate(`/groups/${group.id}/search?q=${encodeURIComponent(q)}`);
  };

  const handleStartPlayback = async () => {
    setActing(true);
    try {
      const state = await api.queue.start(group.id, selectedMode);
      setQueue(state);
      notify('Reprodução iniciada!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao iniciar reprodução.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleSkip = async () => {
    setActing(true);
    try {
      const state = await api.queue.skip(group.id, selectedMode);
      setQueue(state);
      notify('Música pulada.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao pular música.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleRestart = async () => {
    setActing(true);
    try {
      const state = await api.queue.restart(group.id, selectedMode);
      setQueue(state);
      notify(isPlaylist ? 'Música reiniciada!' : 'Música reiniciada a partir do contador!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao reiniciar música.', 'error');
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Quick Search */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
            Sala colaborativa • Código {group.inviteCode}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
            {group.name}
          </h2>
        </div>

        <form onSubmit={handleQuickSearch} className="flex w-full lg:w-96 gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder="Pesquisar música no YouTube..."
              className="w-full rounded-xl border border-white/[0.1] bg-[#161622] pl-10 pr-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-2.5 text-sm font-semibold text-white transition-colors shrink-0"
          >
            Buscar
          </button>
        </form>
      </div>

      {/* Now Playing Hero Card */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#161623] p-5 sm:p-6">
        {queue.currentSong ? (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="relative w-full sm:w-48 aspect-video rounded-2xl overflow-hidden bg-black shrink-0 ring-1 ring-emerald-500/30">
              <img
                src={queue.currentSong.thumbnailUrl}
                alt={queue.currentSong.title}
                className="w-full h-full object-cover"
              />
              <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                <EqualizerBars />
                Tocando
              </span>
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                No palco agora
              </p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug line-clamp-2">
                {queue.currentSong.title}
              </h3>
              <p className="text-sm text-zinc-400">
                Cantor(a):{' '}
                <span className="font-semibold text-white">{queue.currentSong.requestedByDisplayName}</span>
                {queue.currentSong.durationSeconds ? (
                  <span className="text-zinc-500"> • {formatDuration(queue.currentSong.durationSeconds)}</span>
                ) : null}
              </p>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <Link
                  to={`/tv/${group.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-fuchsia-500/15 hover:bg-fuchsia-500/25 border border-fuchsia-500/30 px-4 py-2 text-xs font-semibold text-fuchsia-200 transition-colors"
                >
                  <Tv className="h-4 w-4" />
                  Abrir Tela da TV
                </Link>
                {group.myRole === 'ADMIN' && (
                  <>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={handleRestart}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Reiniciar
                    </button>
                    <button
                      type="button"
                      disabled={acting}
                      onClick={handleSkip}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      <SkipForward className="h-4 w-4" />
                      Pular música
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Palco livre</p>
              <h3 className="font-display text-xl font-bold text-white mt-1">
                {queue.totalPending > 0
                  ? `${queue.totalPending} música(s) aguardando para começar`
                  : 'Adicione a primeira música da festa'}
              </h3>
              <p className="text-sm text-zinc-400 mt-0.5">
                Abra a Tela da TV ou inicie a reprodução para chamar o primeiro cantor.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {queue.totalPending > 0 ? (
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleStartPlayback}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-black transition-colors"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Iniciar reprodução
                </button>
              ) : (
                <Link
                  to={`/groups/${group.id}/search`}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                >
                  <Search className="h-4 w-4" />
                  Pesquisar músicas
                </Link>
              )}
              <Link
                to={`/tv/${group.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                <Tv className="h-4 w-4 text-fuchsia-400" />
                Tela da TV
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Compact Stats Row */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Link
          to={`/groups/${group.id}/queue`}
          className="rounded-2xl border border-white/[0.07] bg-[#151520] hover:border-violet-500/35 p-4 transition-colors"
        >
          <div className="flex items-center gap-2 text-zinc-400 text-xs font-medium">
            <ListMusic className="h-4 w-4 text-violet-400" />
            Na fila
          </div>
          <p className="font-display text-2xl font-extrabold text-white mt-1.5">{queue.totalPending}</p>
        </Link>

        <Link
          to={`/groups/${group.id}/participants`}
          className="rounded-2xl border border-white/[0.07] bg-[#151520] hover:border-violet-500/35 p-4 transition-colors"
        >
          <div className="flex items-center gap-2 text-zinc-400 text-xs font-medium">
            <Users className="h-4 w-4 text-fuchsia-400" />
            Participantes
          </div>
          <p className="font-display text-2xl font-extrabold text-white mt-1.5">{members.length}</p>
        </Link>

        <div className="rounded-2xl border border-white/[0.07] bg-[#151520] p-4">
          <div className="text-zinc-400 text-xs font-medium">Limite por pessoa</div>
          <p className="font-display text-2xl font-extrabold text-white mt-1.5">
            {group.settings.maxPendingSongsPerUser === 0 ? 'Ilimitado' : group.settings.maxPendingSongsPerUser}
          </p>
        </div>
      </div>

      {/* Two-Column Content: Queue Preview + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <section className="lg:col-span-3 rounded-2xl border border-white/[0.08] bg-[#151520] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white">Próximas na fila</h3>
            <Link
              to={`/groups/${group.id}/queue`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-400 hover:text-violet-300"
            >
              Ver fila completa
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {queue.upcomingSongs.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-zinc-400">A fila pendente está vazia.</p>
              <Link
                to={`/groups/${group.id}/search`}
                className="inline-flex items-center gap-1.5 mt-3 text-xs font-semibold text-violet-400 hover:text-violet-300"
              >
                <Search className="h-3.5 w-3.5" />
                Adicionar música agora
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {queue.upcomingSongs.slice(0, 5).map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl bg-[#1C1C2A]/70 border border-white/[0.05] p-2.5"
                >
                  <span
                    className={`w-6 text-center font-display text-sm font-bold ${
                      idx === 0 ? 'text-fuchsia-400' : 'text-zinc-500'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="h-11 w-16 rounded-lg object-cover bg-black shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      {item.requestedByDisplayName} • {item.channelTitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#151520] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-violet-400" />
              Atividade recente
            </h3>
            <Link
              to={`/groups/${group.id}/history`}
              className="text-xs font-semibold text-violet-400 hover:text-violet-300"
            >
              Ver tudo
            </Link>
          </div>

          {recentLogs.length === 0 ? (
            <p className="text-sm text-zinc-500 py-8 text-center">Nenhuma atividade registrada ainda.</p>
          ) : (
            <div className="space-y-3">
              {recentLogs.map((log) => (
                <div key={log.id} className="border-l-2 border-violet-500/40 pl-3 py-0.5">
                  <p className="text-xs font-medium text-zinc-100 leading-snug">{log.summary}</p>
                  {log.details && <p className="text-[11px] text-zinc-400 mt-0.5">{log.details}</p>}
                  <p className="text-[10px] text-zinc-500 mt-1">{formatDateTime(log.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
