import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Crown,
  Disc3,
  History,
  Mic2,
  Play,
  RotateCcw,
  Save,
  Shield,
  SkipForward,
  Trash2,
  UserMinus,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useGroupContext } from '../components/GroupLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { GroupMember, QueueMode } from '../types/api';

export function AdminPage() {
  const { group, queue, selectedMode, switchTvMode, members, setQueue, refreshGroup, refreshMembers } =
    useGroupContext();
  const { user } = useAuth();
  const { notify } = useToast();

  const [groupName, setGroupName] = useState(group.name);
  const [maxPending, setMaxPending] = useState(group.settings.maxPendingSongsPerUser);
  const [allowDuplicates, setAllowDuplicates] = useState(group.settings.allowDuplicateSongs);
  const [allowParticipantReorder, setAllowParticipantReorder] = useState(
    group.settings.allowParticipantReorder
  );
  const [songTransitionSeconds, setSongTransitionSeconds] = useState(
    group.settings.songTransitionSeconds ?? 10
  );
  const [activeMode, setActiveMode] = useState<QueueMode>(group.settings.activeMode ?? 'KARAOKE');
  const [autoPlayPlaylist, setAutoPlayPlaylist] = useState<boolean>(
    group.settings.autoPlayPlaylistWhenKaraokeEmpty ?? true
  );
  const [saving, setSaving] = useState(false);
  const [acting, setActing] = useState(false);

  if (group.myRole !== 'ADMIN') {
    return (
      <div className="rounded-3xl border border-white/[0.08] bg-[#161622] p-10 text-center space-y-2">
        <Shield className="h-8 w-8 text-rose-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Acesso restrito</h2>
        <p className="text-sm text-zinc-400">Apenas administradores do grupo podem acessar este painel.</p>
      </div>
    );
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (groupName.trim() !== group.name) {
        await api.groups.update(group.id, groupName.trim());
      }
      await api.groups.updateSettings(group.id, {
        maxPendingSongsPerUser: maxPending,
        allowDuplicateSongs: allowDuplicates,
        allowParticipantReorder,
        songTransitionSeconds,
        activeMode,
        autoPlayPlaylistWhenKaraokeEmpty: autoPlayPlaylist,
      });
      await refreshGroup();
      notify('Configurações do grupo salvas!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao salvar configurações.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePlaybackAction = async (action: 'start' | 'restart' | 'skip' | 'clear') => {
    if (action === 'clear' && !window.confirm('Remover todas as músicas pendentes da fila?')) {
      return;
    }
    setActing(true);
    try {
      const state =
        action === 'start'
          ? await api.queue.start(group.id, selectedMode)
          : action === 'restart'
          ? await api.queue.restart(group.id, selectedMode)
          : action === 'skip'
          ? await api.queue.skip(group.id, selectedMode)
          : await api.queue.clear(group.id, selectedMode);
      setQueue(state);
      notify(
        action === 'start'
          ? 'Reprodução iniciada!'
          : action === 'restart'
          ? 'Música reiniciada a partir do contador!'
          : action === 'skip'
          ? 'Música atual pulada.'
          : 'Fila pendente limpa.',
        'success'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao executar ação.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleToggleRole = async (member: GroupMember) => {
    const nextRole = member.role === 'ADMIN' ? 'PARTICIPANT' : 'ADMIN';
    try {
      await api.groups.updateMemberRole(group.id, member.userId, nextRole);
      await refreshMembers();
      notify(
        `${member.displayName} agora é ${nextRole === 'ADMIN' ? 'Administrador' : 'Participante'}.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível alterar a permissão.', 'error');
    }
  };

  const handleRemoveMember = async (member: GroupMember) => {
    if (!window.confirm(`Remover ${member.displayName} do grupo?`)) return;
    try {
      await api.groups.removeMember(group.id, member.userId);
      await refreshMembers();
      notify(`${member.displayName} foi removido do grupo.`, 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível remover o participante.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-white">Administração do grupo</h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Controle de reprodução, regras da fila e gestão de participantes.
          </p>
        </div>
        <Link
          to={`/groups/${group.id}/history`}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#161622] hover:bg-[#1F1F30] px-4 py-2 text-xs font-semibold text-zinc-200 self-start"
        >
          <History className="h-4 w-4 text-violet-400" />
          Ver histórico completo
        </Link>
      </div>

      {/* Active TV Mode Switch */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#151520] p-5 space-y-3">
        <h3 className="font-display text-base font-bold text-white">Modo ativo na TV</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveMode('KARAOKE');
              switchTvMode('KARAOKE');
            }}
            className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
              group.settings.activeMode === 'KARAOKE'
                ? 'border-violet-500 bg-violet-500/15 text-white'
                : 'border-white/[0.08] bg-[#11111B] text-zinc-300 hover:border-white/[0.18]'
            }`}
          >
            <div className="h-10 w-10 rounded-xl bg-violet-500/20 text-violet-300 flex items-center justify-center shrink-0">
              <Mic2 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold">Modo Karaokê</p>
              <p className="text-xs text-zinc-400">Vídeo 16:9 em destaque com contador de preparo</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMode('PLAYLIST');
              switchTvMode('PLAYLIST');
            }}
            className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-all cursor-pointer ${
              group.settings.activeMode === 'PLAYLIST'
                ? 'border-cyan-500 bg-cyan-500/15 text-white'
                : 'border-white/[0.08] bg-[#11111B] text-zinc-300 hover:border-white/[0.18]'
            }`}
          >
            <div className="h-10 w-10 rounded-xl bg-cyan-500/20 text-cyan-300 flex items-center justify-center shrink-0">
              <Disc3 className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-bold">Modo Playlist (Jukebox)</p>
              <p className="text-xs text-zinc-400">Capa em destaque + lista contínua sem pausa</p>
            </div>
          </button>
        </div>
      </section>

      {/* Playback Controls */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#151520] p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-white">
          Controle de reprodução ({selectedMode === 'PLAYLIST' ? 'Playlist' : 'Karaokê'})
        </h3>
        <div className="flex flex-wrap gap-3">
          {!queue.currentSong && (
            <button
              type="button"
              disabled={acting || queue.totalPending === 0}
              onClick={() => handlePlaybackAction('start')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-black cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Iniciar reprodução
            </button>
          )}
          {queue.currentSong && (
            <button
              type="button"
              disabled={acting}
              onClick={() => handlePlaybackAction('restart')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Reiniciar música atual
            </button>
          )}
          <button
            type="button"
            disabled={acting || (!queue.currentSong && queue.totalPending === 0)}
            onClick={() => handlePlaybackAction('skip')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
            Pular música atual
          </button>
          <button
            type="button"
            disabled={acting || queue.totalPending === 0}
            onClick={() => handlePlaybackAction('clear')}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-rose-300 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            Limpar fila pendente ({queue.totalPending})
          </button>
        </div>
      </section>

      {/* Group Settings Form */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#151520] p-5 sm:p-6">
        <h3 className="font-display text-base font-bold text-white mb-4">Regras e configurações</h3>
        <form onSubmit={handleSaveSettings} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="adminGroupName" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Nome do grupo
              </label>
              <input
                id="adminGroupName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-[#0E0E16] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="maxPending" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Limite de músicas pendentes por pessoa (0 = ilimitado)
              </label>
              <input
                id="maxPending"
                type="number"
                min={0}
                max={50}
                required
                value={maxPending}
                onChange={(e) => setMaxPending(Number(e.target.value))}
                className="w-full rounded-xl border border-white/[0.12] bg-[#0E0E16] px-4 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.07] bg-[#11111B] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label htmlFor="songTransitionSeconds" className="text-sm font-semibold text-white block">
                  Tempo de preparo na troca de música (segundos)
                </label>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Exibe um contador regressivo na TV para o próximo cantor pegar o microfone. Use 0 para trocar imediatamente.
                </p>
              </div>
              <input
                id="songTransitionSeconds"
                type="number"
                min={0}
                max={60}
                required
                value={songTransitionSeconds}
                onChange={(e) => setSongTransitionSeconds(Math.max(0, Math.min(60, Number(e.target.value))))}
                className="w-28 rounded-xl border border-white/[0.12] bg-[#0E0E16] px-3 py-2 text-center text-sm font-bold text-white focus:border-violet-500 focus:outline-none shrink-0"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {[0, 5, 10, 15, 20, 30].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSongTransitionSeconds(sec)}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    songTransitionSeconds === sec
                      ? 'bg-[#7C3AED] text-white'
                      : 'border border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1]'
                  }`}
                >
                  {sec === 0 ? 'Sem pausa (0s)' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#11111B] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-white">
                  Tocar Playlist automaticamente quando o Karaokê ficar vazio
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Mantém som ambiente (com Playlist padrão de Churrasco caso ninguém tenha adicionado músicas) e volta
                  automaticamente ao Karaokê assim que alguém pedir uma música para cantar.
                </p>
              </div>
              <input
                type="checkbox"
                checked={autoPlayPlaylist}
                onChange={(e) => setAutoPlayPlaylist(e.target.checked)}
                className="h-5 w-5 accent-[#0891B2] rounded"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#11111B] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-white">Permitir músicas duplicadas na fila ativa</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Quando desativado, o mesmo vídeo não pode ser adicionado duas vezes enquanto estiver na fila.
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowDuplicates}
                onChange={(e) => setAllowDuplicates(e.target.checked)}
                className="h-5 w-5 accent-[#7C3AED] rounded"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-[#11111B] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-white">Permitir que participantes reorganizem a fila</p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Todas as reorganizações continuam sendo registradas com autoria no histórico.
                </p>
              </div>
              <input
                type="checkbox"
                checked={allowParticipantReorder}
                onChange={(e) => setAllowParticipantReorder(e.target.checked)}
                className="h-5 w-5 accent-[#7C3AED] rounded"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Salvando...' : 'Salvar configurações'}
          </button>
        </form>
      </section>

      {/* Member Management */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#151520] overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07]">
          <h3 className="font-display text-base font-bold text-white">Gerenciar participantes</h3>
        </div>
        <div className="divide-y divide-white/[0.06]">
          {members.map((member) => {
            const isSelf = member.userId === user?.id;
            return (
              <div key={member.userId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-white">{member.displayName}</p>
                    {member.role === 'ADMIN' && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                        <Crown className="h-3 w-3" />
                        Admin
                      </span>
                    )}
                    {isSelf && <span className="text-xs text-zinc-500">(Você)</span>}
                  </div>
                  <p className="text-xs text-zinc-500">@{member.username}</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleRole(member)}
                    className="rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
                  >
                    {member.role === 'ADMIN' ? 'Tornar Participante' : 'Promover a Admin'}
                  </button>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(member)}
                      className="p-2 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Remover participante"
                      aria-label={`Remover ${member.displayName}`}
                    >
                      <UserMinus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
