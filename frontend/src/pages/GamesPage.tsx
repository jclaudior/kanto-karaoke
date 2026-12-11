import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Gamepad2,
  Link2,
  Loader2,
  Palette,
  Pencil,
  PowerOff,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useGroupContext } from '../components/GroupLayout';
import { useToast } from '../context/ToastContext';
import { useGameRoomRealtime } from '../hooks/useGameRoomRealtime';
import type { GameRoom, GameRoomRealtimeEvent } from '../types/api';
import { formatDateTime } from '../utils/format';

const GARTIC_OFFICIAL_URL = 'https://gartic.io';

export function GamesPage() {
  const { group } = useGroupContext();
  const { notify } = useToast();
  const isAdmin = group.myRole === 'ADMIN';

  const [garticRoom, setGarticRoom] = useState<GameRoom | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomUrl, setRoomUrl] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadRooms = useCallback(async () => {
    setError(null);
    try {
      const rooms = await api.games.list(group.id);
      const found = rooms.find((r) => r.gameProvider === 'GARTIC') ?? null;
      setGarticRoom(found);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível carregar a Sala de Games.');
    } finally {
      setLoading(false);
    }
  }, [group.id]);

  useEffect(() => {
    setLoading(true);
    loadRooms();
  }, [loadRooms]);

  // Canal WebSocket independente (/topic/groups/{groupId}/games) — nunca toca no player musical
  const handleGameEvent = useCallback(
    (event: GameRoomRealtimeEvent) => {
      if (event.gameProvider !== 'GARTIC') return;
      if (event.type === 'GAME_ROOM_REMOVED') {
        setGarticRoom(null);
        setEditing(false);
      } else if (event.room) {
        setGarticRoom(event.room);
      } else {
        loadRooms().catch(() => {});
      }
    },
    [loadRooms]
  );

  useGameRoomRealtime({
    groupId: group.id,
    onEvent: handleGameEvent,
    onReconnected: () => {
      loadRooms().catch(() => {});
    },
  });

  const openEditForm = () => {
    setRoomName(garticRoom?.roomName ?? `Sala Gartic — ${group.name}`);
    setRoomUrl(garticRoom?.roomUrl ?? '');
    setRoomCode(garticRoom?.roomCode ?? '');
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = roomUrl.trim();
    if (!cleanedUrl) {
      notify('Informe o link oficial da sala do Gartic.', 'error');
      return;
    }

    setSaving(true);
    try {
      const saved = await api.games.upsert(group.id, 'GARTIC', {
        roomName: roomName.trim() || undefined,
        roomUrl: cleanedUrl,
        roomCode: roomCode.trim() || undefined,
      });
      setGarticRoom(saved);
      setEditing(false);
      notify(
        garticRoom ? 'Sala Gartic atualizada para todo o grupo!' : 'Sala Gartic configurada com sucesso!',
        'success'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível salvar a sala do Gartic.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCloseRoom = async () => {
    setClosing(true);
    try {
      const closed = await api.games.close(group.id, 'GARTIC');
      setGarticRoom(closed);
      setEditing(false);
      notify('Sala Gartic encerrada. A música do grupo segue tocando normalmente.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao encerrar a sala.', 'error');
    } finally {
      setClosing(false);
    }
  };

  const handleRemoveRoom = async () => {
    setRemoving(true);
    try {
      await api.games.remove(group.id, 'GARTIC');
      setGarticRoom(null);
      setEditing(false);
      setConfirmRemoveOpen(false);
      notify('Configuração da sala Gartic removida.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao remover configuração.', 'error');
    } finally {
      setRemoving(false);
    }
  };

  const copyText = async (text: string, kind: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'link') {
        setCopiedLink(true);
        notify('Link da sala Gartic copiado!', 'success');
        window.setTimeout(() => setCopiedLink(false), 2000);
      } else {
        setCopiedCode(true);
        notify('Código da sala copiado!', 'success');
        window.setTimeout(() => setCopiedCode(false), 2000);
      }
    } catch {
      notify(kind === 'link' ? `Link: ${text}` : `Código: ${text}`, 'info');
    }
  };

  const isRoomActive = Boolean(garticRoom && garticRoom.active);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
            <Gamepad2 className="h-3.5 w-3.5" />
            Entretenimento do grupo
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Sala de Games
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            Enquanto a música toca, a diversão continua.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3.5 py-2 text-xs text-emerald-200 self-start sm:self-auto">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>O jogo abre em nova aba sem pausar a música do KANTO</span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Gartic Game Card (only game available in V1) */}
      <section className="rounded-3xl border border-white/[0.09] bg-[#14141F] overflow-hidden shadow-2xl shadow-black/40">
        {/* Gartic Visual Identity Banner */}
        <div className="relative bg-gradient-to-r from-[#0C4A6E] via-[#1D4ED8] to-[#0284C7] px-5 py-6 sm:px-7 sm:py-7 overflow-hidden">
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-amber-400/20 blur-2xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-12 h-36 w-36 rounded-full bg-cyan-300/20 blur-2xl" />

          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-lg shrink-0">
                <div className="relative flex items-center justify-center">
                  <Palette className="h-8 w-8 text-amber-300" />
                  <Pencil className="h-4 w-4 text-white absolute -bottom-1 -right-1" />
                </div>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-2xl font-extrabold text-white tracking-tight">
                    Gartic
                  </h3>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    Disponível
                  </span>
                </div>
                <p className="text-sm text-sky-100/90 mt-1">
                  Desenhe, adivinhe e divirta-se com o grupo.
                </p>
              </div>
            </div>

            {/* Room status pill */}
            <div className="shrink-0">
              {loading ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1.5 text-xs font-semibold text-white/80">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Verificando sala...
                </span>
              ) : isRoomActive ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-300/40 bg-emerald-500/25 px-3.5 py-1.5 text-xs font-bold text-emerald-100">
                  <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
                  Sala configurada e ativa
                </span>
              ) : garticRoom ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/40 bg-amber-500/25 px-3.5 py-1.5 text-xs font-bold text-amber-100">
                  <span className="h-2 w-2 rounded-full bg-amber-300" />
                  Sala encerrada
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3.5 py-1.5 text-xs font-semibold text-sky-100">
                  <span className="h-2 w-2 rounded-full bg-zinc-300" />
                  Sala não configurada
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-5 sm:p-7 space-y-6">
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-zinc-400">
              <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
              <p className="text-sm">Carregando configuração da sala...</p>
            </div>
          ) : isRoomActive && garticRoom ? (
            <div className="space-y-5">
              {/* Active Room Details */}
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      Sala compartilhada do grupo
                    </p>
                    <h4 className="font-display text-lg sm:text-xl font-bold text-white break-words">
                      {garticRoom.roomName}
                    </h4>
                    <p className="text-xs text-zinc-400">
                      Configurada por{' '}
                      <span className="text-zinc-200 font-medium">{garticRoom.createdByDisplayName}</span>{' '}
                      • Atualizada em {formatDateTime(garticRoom.updatedAt)}
                    </p>
                  </div>

                  <a
                    href={garticRoom.roomUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 text-sm font-extrabold text-black shadow-lg shadow-emerald-600/20 transition-colors shrink-0"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Entrar no jogo
                  </a>
                </div>

                {/* Link & Code copy bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.07]">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0D0D15] px-3 py-2.5 min-w-0">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                        Link da sala
                      </p>
                      <p className="text-xs text-sky-300 font-mono truncate">{garticRoom.roomUrl}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(garticRoom.roomUrl, 'link')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 shrink-0 cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copiar link
                        </>
                      )}
                    </button>
                  </div>

                  {garticRoom.roomCode ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0D0D15] px-3 py-2.5 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                          Código da sala
                        </p>
                        <p className="text-sm text-white font-mono font-bold truncate">
                          {garticRoom.roomCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(garticRoom.roomCode!, 'code')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-2.5 py-1.5 text-xs font-semibold text-zinc-200 shrink-0 cursor-pointer"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copiar código
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center rounded-xl border border-white/[0.06] bg-[#0D0D15]/60 px-3 py-2.5 text-xs text-zinc-400">
                      Clique em <strong className="text-zinc-200 mx-1">Entrar no jogo</strong> e escolha seu apelido no Gartic.
                    </div>
                  )}
                </div>
              </div>

              {/* Admin actions for active room */}
              {isAdmin && !editing && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={openEditForm}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 px-4 py-2 text-xs font-semibold text-sky-200 transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Atualizar sala
                  </button>
                  <button
                    type="button"
                    disabled={closing}
                    onClick={handleCloseRoom}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-amber-200 transition-colors cursor-pointer"
                  >
                    <PowerOff className="h-3.5 w-3.5" />
                    {closing ? 'Encerrando...' : 'Encerrar sala'}
                  </button>
                  <button
                    type="button"
                    disabled={removing}
                    onClick={() => setConfirmRemoveOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-rose-300 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remover configuração
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* Not Configured or Closed state */
            <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#10101A] p-6 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center mx-auto">
                <Gamepad2 className="h-6 w-6 text-sky-400" />
              </div>
              <h4 className="font-display text-lg font-bold text-white">
                {garticRoom ? 'A sala de Gartic foi encerrada' : 'Nenhuma sala de Gartic ativa ainda'}
              </h4>
              <p className="text-sm text-zinc-400 max-w-lg mx-auto">
                {isAdmin
                  ? 'Crie uma sala no Gartic.io, copie o link de convite e cole abaixo para liberar o acesso para todo o grupo.'
                  : 'Peça ao administrador do grupo para criar uma sala no Gartic.io e configurar o link aqui.'}
              </p>

              {isAdmin && !editing && (
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <a
                    href={GARTIC_OFFICIAL_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2.5 text-xs font-semibold text-white transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-sky-400" />
                    Criar sala no Gartic.io
                  </a>
                  <button
                    type="button"
                    onClick={openEditForm}
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-2.5 text-xs font-bold text-black transition-colors cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {garticRoom ? 'Reativar / Configurar nova sala' : 'Configurar sala Gartic'}
                  </button>
                  {garticRoom && (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2.5 text-xs font-semibold text-rose-300 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover configuração
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Admin Configuration Form */}
          {isAdmin && editing && (
            <form
              onSubmit={handleSave}
              className="rounded-2xl border border-sky-500/30 bg-[#101320] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-base font-bold text-white">
                    {garticRoom ? 'Atualizar sala do Gartic' : 'Configurar sala do Gartic'}
                  </h4>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    1) Crie a sala em{' '}
                    <a
                      href={GARTIC_OFFICIAL_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-400 hover:underline font-medium"
                    >
                      gartic.io ↗
                    </a>{' '}
                    • 2) Copie o link de convite • 3) Cole abaixo para o grupo entrar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                  aria-label="Fechar formulário"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label htmlFor="garticRoomUrl" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Link da sala Gartic *
                  </label>
                  <input
                    id="garticRoomUrl"
                    type="url"
                    required
                    value={roomUrl}
                    onChange={(e) => setRoomUrl(e.target.value)}
                    placeholder="https://gartic.io/0123abcd"
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0A0C14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
                  />
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    Aceita apenas links HTTPS oficiais (gartic.io, garticphone.com, gartic.com.br ou gartic.com).
                  </p>
                </div>

                <div>
                  <label htmlFor="garticRoomName" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Nome ou identificação da sala
                  </label>
                  <input
                    id="garticRoomName"
                    type="text"
                    maxLength={120}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder={`Sala Gartic — ${group.name}`}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0A0C14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="garticRoomCode" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                    Código da sala (opcional)
                  </label>
                  <input
                    id="garticRoomCode"
                    type="text"
                    maxLength={64}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="Ex.: 0123abcd (extraído do link se vazio)"
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0A0C14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditing(false)}
                  className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-xs font-semibold text-zinc-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-black cursor-pointer"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {saving ? 'Salvando...' : 'Salvar sala para o grupo'}
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Confirm Remove Modal */}
      {confirmRemoveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-game-room-title"
          onClick={() => {
            if (!removing) setConfirmRemoveOpen(false);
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
                <h3 id="remove-game-room-title" className="font-display text-lg font-extrabold text-white">
                  Remover configuração do Gartic?
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  O link compartilhado deixará de aparecer para os participantes na Sala de Games. A música e a playlist não serão afetadas.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={removing}
                onClick={() => setConfirmRemoveOpen(false)}
                className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-sm font-semibold text-zinc-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={handleRemoveRoom}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                {removing ? 'Removendo...' : 'Sim, remover'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
