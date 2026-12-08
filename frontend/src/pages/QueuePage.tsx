import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronDown,
  Disc3,
  Flame,
  GripVertical,
  ListMusic,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { EqualizerBars } from '../components/EqualizerBars';
import { useGroupContext } from '../components/GroupLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { QueueItem } from '../types/api';
import { formatDuration } from '../utils/format';

interface SortableRowProps {
  item: QueueItem;
  index: number;
}

function SortableQueueItemRow({ item, index }: SortableRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 rounded-2xl border p-3 select-none transition-colors ${
        isDragging
          ? 'z-20 border-violet-500 bg-[#231E38] shadow-2xl shadow-violet-900/40'
          : 'border-white/[0.1] bg-[#181826]'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.08] touch-none cursor-grab active:cursor-grabbing"
        aria-label={`Arrastar ${item.title}`}
      >
        <GripVertical className="h-5 w-5" />
      </button>

      <span className="w-6 text-center font-display text-sm font-bold text-violet-300">
        {index + 1}
      </span>

      <img
        src={item.thumbnailUrl}
        alt={item.title}
        className="h-12 w-20 rounded-xl object-cover bg-black shrink-0"
      />

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white truncate">{item.title}</p>
        <p className="text-xs text-zinc-400 truncate mt-0.5">
          {item.requestedByDisplayName}
          {item.durationSeconds ? ` • ${formatDuration(item.durationSeconds)}` : ''}
        </p>
      </div>
    </div>
  );
}

export function QueuePage() {
  const { group, queue, selectedMode, setQueue, refreshQueue } = useGroupContext();
  const isPlaylist = selectedMode === 'PLAYLIST';
  const { user } = useAuth();
  const { notify } = useToast();

  const [isReordering, setIsReordering] = useState(false);
  const [draftItems, setDraftItems] = useState<QueueItem[]>([]);
  const [draftBaseVersion, setDraftBaseVersion] = useState<number>(queue.queueVersion);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [playingNowId, setPlayingNowId] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [seedingChurrasco, setSeedingChurrasco] = useState(false);
  const [clearingPlaylist, setClearingPlaylist] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [expandedItemId, setExpandedItemId] = useState<number | null>(null);

  const isAdmin = group.myRole === 'ADMIN';
  const canReorder = (isAdmin || group.settings.allowParticipantReorder) && queue.upcomingSongs.length > 1;
  const totalActiveSongs = queue.upcomingSongs.length + (queue.currentSong ? 1 : 0);

  useEffect(() => {
    setExpandedItemId(null);
  }, [selectedMode]);

  // Detect live queue changes from others while user is in reorder mode
  useEffect(() => {
    if (isReordering && queue.queueVersion !== draftBaseVersion) {
      setConflictMessage(
        'Outro participante alterou a fila enquanto você organizava. Atualize a fila antes de salvar.'
      );
    }
  }, [isReordering, queue.queueVersion, draftBaseVersion]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const enterReorderMode = () => {
    setExpandedItemId(null);
    setDraftItems([...queue.upcomingSongs]);
    setDraftBaseVersion(queue.queueVersion);
    setConflictMessage(null);
    setIsReordering(true);
  };

  const cancelReorderMode = () => {
    setIsReordering(false);
    setConflictMessage(null);
  };

  const reloadDraftFromLatest = async () => {
    try {
      const latest = await api.queue.get(group.id, selectedMode);
      setQueue(latest);
      setDraftItems([...latest.upcomingSongs]);
      setDraftBaseVersion(latest.queueVersion);
      setConflictMessage(null);
      notify('Fila atualizada com a versão mais recente.', 'info');
    } catch {
      notify('Erro ao recarregar fila.', 'error');
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setDraftItems((items) => {
      const oldIndex = items.findIndex((i) => i.id === active.id);
      const newIndex = items.findIndex((i) => i.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return items;
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const handleSaveOrder = async () => {
    setSavingOrder(true);
    setConflictMessage(null);
    try {
      const updated = await api.queue.reorder(
        group.id,
        draftBaseVersion,
        draftItems.map((i) => i.id),
        selectedMode
      );
      setQueue(updated);
      setIsReordering(false);
      notify('Nova ordem da fila salva e registrada no histórico!', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'QUEUE_VERSION_CONFLICT') {
        setConflictMessage(err.message);
      } else {
        notify(err instanceof ApiError ? err.message : 'Não foi possível salvar a nova ordem.', 'error');
      }
    } finally {
      setSavingOrder(false);
    }
  };

  const handleRemove = async (item: QueueItem) => {
    setRemovingId(item.id);
    try {
      const updated = await api.queue.remove(group.id, item.id);
      setQueue(updated);
      notify(`"${item.title}" removida da fila.`, 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao remover música.', 'error');
    } finally {
      setRemovingId(null);
    }
  };

  const handleStartPlayback = async () => {
    setStarting(true);
    try {
      const updated = await api.queue.start(group.id, selectedMode);
      setQueue(updated);
      notify('Reprodução iniciada!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao iniciar reprodução.', 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleSkipCurrent = async () => {
    setSkipping(true);
    try {
      const updated = await api.queue.skip(group.id, selectedMode);
      setQueue(updated);
      notify(
        updated.currentSong
          ? `Pulada! Tocando agora: "${updated.currentSong.title}".`
          : 'Música atual pulada.',
        'info'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao pular música.', 'error');
    } finally {
      setSkipping(false);
    }
  };

  const handleRestartCurrent = async () => {
    setRestarting(true);
    try {
      const updated = await api.queue.restart(group.id, selectedMode);
      setQueue(updated);
      notify(
        isPlaylist ? 'Música reiniciada!' : 'Música reiniciada a partir do contador!',
        'success'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao reiniciar música.', 'error');
    } finally {
      setRestarting(false);
    }
  };

  const handleSeedChurrasco = async () => {
    setSeedingChurrasco(true);
    try {
      const updated = await api.queue.seedChurrasco(group.id);
      setQueue(updated);
      notify('Playlist padrão de Churrasco carregada!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao carregar playlist de churrasco.', 'error');
    } finally {
      setSeedingChurrasco(false);
    }
  };

  const handlePlayNow = async (item: QueueItem) => {
    setPlayingNowId(item.id);
    try {
      const updated = await api.queue.playNow(group.id, item.id);
      setQueue(updated);
      notify(`Tocando agora: "${item.title}"!`, 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao iniciar música.', 'error');
    } finally {
      setPlayingNowId(null);
    }
  };

  const handleConfirmClearPlaylist = async () => {
    setClearingPlaylist(true);
    try {
      const updated = await api.queue.clear(group.id, 'PLAYLIST', true);
      setQueue(updated);
      setConfirmClearOpen(false);
      notify('Playlist esvaziada com sucesso!', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao esvaziar playlist.', 'error');
    } finally {
      setClearingPlaylist(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-white">
            {isPlaylist ? 'Playlist da festa' : 'Fila do Karaokê'}
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            {isReordering
              ? 'Arraste as músicas pelas alças e confirme para salvar a nova ordem.'
              : `${queue.totalPending} música(s) aguardando • Sincronizada em tempo real`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isReordering ? (
            <>
              {isPlaylist && (
                <button
                  type="button"
                  disabled={seedingChurrasco}
                  onClick={handleSeedChurrasco}
                  className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-amber-200 transition-colors cursor-pointer"
                >
                  <Flame className="h-4 w-4" />
                  {seedingChurrasco ? 'Carregando...' : 'Playlist Churrasco'}
                </button>
              )}
              {isPlaylist && totalActiveSongs > 0 && (
                <button
                  type="button"
                  disabled={clearingPlaylist}
                  onClick={() => setConfirmClearOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-rose-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  Esvaziar playlist
                </button>
              )}
              {canReorder && (
                <button
                  type="button"
                  onClick={enterReorderMode}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                    isPlaylist
                      ? 'border-cyan-500/35 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200'
                      : 'border-violet-500/35 bg-violet-500/15 hover:bg-violet-500/25 text-violet-200'
                  }`}
                >
                  <ArrowUpDown className="h-4 w-4" />
                  Organizar fila
                </button>
              )}
              <Link
                to={`/groups/${group.id}/search`}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-colors ${
                  isPlaylist ? 'bg-[#0891B2] hover:bg-[#0E7490]' : 'bg-[#7C3AED] hover:bg-[#6D28D9]'
                }`}
              >
                <Search className="h-4 w-4" />
                Adicionar música
              </Link>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={cancelReorderMode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-sm font-semibold text-zinc-300 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingOrder || Boolean(conflictMessage)}
                onClick={handleSaveOrder}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 px-5 py-2.5 text-sm font-bold text-black transition-colors cursor-pointer"
              >
                <Check className="h-4 w-4" />
                {savingOrder ? 'Salvando...' : 'Salvar nova ordem'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Conflict Alert */}
      {conflictMessage && isReordering && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-sm text-amber-200">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <span>{conflictMessage}</span>
          </div>
          <button
            type="button"
            onClick={reloadDraftFromLatest}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-bold text-black shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar fila
          </button>
        </div>
      )}

      {/* Now Playing (Locked - Cannot be moved) */}
      {queue.currentSong ? (
        <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <div className="relative w-24 sm:w-32 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
              <img
                src={queue.currentSong.thumbnailUrl}
                alt={queue.currentSong.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1">
                <EqualizerBars />
                Tocando agora (fixa)
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                {queue.currentSong.title}
              </h3>
              <p className="text-xs text-zinc-300 mt-0.5">
                Solicitada por <span className="font-semibold text-white">{queue.currentSong.requestedByDisplayName}</span>
              </p>
            </div>
          </div>

          {isAdmin && !isReordering && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={restarting}
                onClick={handleRestartCurrent}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                title="Reiniciar música a partir do contador"
              >
                <RotateCcw className="h-4 w-4" />
                {restarting ? 'Reiniciando...' : 'Reiniciar'}
              </button>
              <button
                type="button"
                disabled={skipping}
                onClick={handleSkipCurrent}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.08] hover:bg-[#7C3AED] hover:border-violet-500 disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <SkipForward className="h-4 w-4" />
                {skipping ? 'Pulando...' : 'Pular para próxima'}
              </button>
            </div>
          )}
        </section>
      ) : (
        queue.upcomingSongs.length > 0 &&
        !isReordering && (
          <div className="rounded-2xl border border-white/[0.08] bg-[#151520] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-zinc-300">
              Nenhuma música em reprodução agora. Deseja iniciar a primeira da fila?
            </p>
            <button
              type="button"
              disabled={starting}
              onClick={handleStartPlayback}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-4 py-2 text-xs font-bold text-black shrink-0 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Iniciar primeira música
            </button>
          </div>
        )
      )}

      {/* Upcoming List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-zinc-200">Próximas músicas</h3>
          {!isReordering && (
            <button
              type="button"
              onClick={() => refreshQueue().catch(() => {})}
              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sincronizar
            </button>
          )}
        </div>

        {queue.upcomingSongs.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-white/[0.1] bg-[#14141E] p-12 text-center space-y-3">
            {isPlaylist ? (
              <Disc3 className="h-8 w-8 text-cyan-500/70 mx-auto" />
            ) : (
              <ListMusic className="h-8 w-8 text-zinc-600 mx-auto" />
            )}
            <p className="font-display text-base font-bold text-white">
              {isPlaylist ? 'Playlist vazia no momento' : 'Nenhuma música aguardando no Karaokê'}
            </p>
            <p className="text-sm text-zinc-400">
              {isPlaylist
                ? 'Adicione suas músicas favoritas ou carregue a Playlist padrão de Churrasco (Pagode, Sertanejo e Samba).'
                : 'Pesquise uma música no YouTube para começar a montar a programação.'}
            </p>
            {isPlaylist && (
              <button
                type="button"
                disabled={seedingChurrasco}
                onClick={handleSeedChurrasco}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 px-4 py-2 text-xs font-semibold text-amber-200 cursor-pointer"
              >
                <Flame className="h-4 w-4" />
                {seedingChurrasco ? 'Carregando...' : 'Carregar Playlist de Churrasco'}
              </button>
            )}
          </div>
        ) : isReordering ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={draftItems.map((i) => i.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2.5">
                {draftItems.map((item, idx) => (
                  <SortableQueueItemRow key={item.id} item={item} index={idx} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        ) : (
          <div className="space-y-2.5">
            {queue.upcomingSongs.map((item, idx) => {
              const canPlayNow = isAdmin || isPlaylist;
              const canRemove = isAdmin || item.requestedByUserId === user?.id;
              const hasActions = canPlayNow || canRemove;
              const isExpanded = expandedItemId === item.id;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border transition-colors overflow-hidden ${
                    isExpanded
                      ? isPlaylist
                        ? 'border-cyan-500/40 bg-[#18212C]'
                        : 'border-violet-500/40 bg-[#1E192D]'
                      : idx === 0
                        ? isPlaylist
                          ? 'border-cyan-500/25 bg-[#191F28]'
                          : 'border-fuchsia-500/25 bg-[#1C1829]'
                        : 'border-white/[0.06] bg-[#1C1C2A]/70'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!hasActions}
                    onClick={() => {
                      if (!hasActions) return;
                      setExpandedItemId((prev) => (prev === item.id ? null : item.id));
                    }}
                    aria-expanded={hasActions ? isExpanded : undefined}
                    className={`w-full flex items-center gap-3 p-2.5 sm:p-3 text-left transition-colors ${
                      hasActions ? 'hover:bg-white/[0.03] cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <span
                      className={`w-6 text-center font-display text-sm font-bold shrink-0 ${
                        idx === 0
                          ? isPlaylist
                            ? 'text-cyan-400'
                            : 'text-fuchsia-400'
                          : 'text-zinc-500'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      className="h-11 w-16 sm:h-12 sm:w-20 rounded-lg object-cover bg-black shrink-0"
                    />

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold text-white ${
                          isExpanded ? 'leading-snug' : 'truncate'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {idx === 0 && (
                          <span
                            className={`font-semibold ${
                              isPlaylist ? 'text-cyan-300' : 'text-fuchsia-300'
                            }`}
                          >
                            Próxima •{' '}
                          </span>
                        )}
                        {item.requestedByDisplayName}
                        {item.channelTitle ? ` • ${item.channelTitle}` : ''}
                        {item.durationSeconds ? ` • ${formatDuration(item.durationSeconds)}` : ''}
                      </p>
                    </div>

                    {hasActions && (
                      <ChevronDown
                        className={`h-4 w-4 text-zinc-500 shrink-0 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180 text-zinc-200' : ''
                        }`}
                      />
                    )}
                  </button>

                  {isExpanded && hasActions && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.07] bg-black/20 px-3 py-2.5">
                      {canPlayNow && (
                        <button
                          type="button"
                          disabled={playingNowId === item.id}
                          onClick={() => {
                            setExpandedItemId(null);
                            handlePlayNow(item);
                          }}
                          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border disabled:opacity-50 px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            isPlaylist
                              ? 'bg-cyan-500/15 hover:bg-cyan-500 text-cyan-200 hover:text-black border-cyan-500/35'
                              : 'bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-black border-emerald-500/30'
                          }`}
                          title="Tocar agora na TV"
                          aria-label={`Tocar agora ${item.title}`}
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>
                            {playingNowId === item.id ? 'Iniciando...' : 'Tocar agora'}
                          </span>
                        </button>
                      )}

                      {canRemove && (
                        <button
                          type="button"
                          disabled={removingId === item.id}
                          onClick={() => {
                            setExpandedItemId(null);
                            handleRemove(item);
                          }}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-rose-300 transition-colors cursor-pointer"
                          title="Remover da fila"
                          aria-label={`Remover ${item.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{removingId === item.id ? 'Removendo...' : 'Remover'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Confirm Clear Playlist Modal */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-playlist-title"
          onClick={() => {
            if (!clearingPlaylist) setConfirmClearOpen(false);
          }}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-rose-500/30 bg-[#161622] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h3 id="clear-playlist-title" className="font-display text-lg font-extrabold text-white">
                  Esvaziar toda a playlist?
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Isso vai remover{' '}
                  <span className="font-semibold text-white">
                    {totalActiveSongs} música{totalActiveSongs === 1 ? '' : 's'}
                  </span>{' '}
                  da Playlist para todos no grupo
                  {queue.currentSong ? ' (incluindo a que está tocando agora)' : ''}.
                </p>
                <p className="text-xs text-zinc-400">
                  Tem certeza que deseja realizar esta ação?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={clearingPlaylist}
                onClick={() => setConfirmClearOpen(false)}
                className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={clearingPlaylist}
                onClick={handleConfirmClearPlaylist}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-white transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                {clearingPlaylist ? 'Esvaziando...' : 'Sim, esvaziar playlist'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
