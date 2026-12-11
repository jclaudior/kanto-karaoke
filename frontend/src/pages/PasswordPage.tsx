import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Trophy,
  Tv,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useGroupContext } from '../components/GroupLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePasswordRealtime } from '../hooks/usePasswordRealtime';
import type {
  PasswordLobby,
  PasswordPublicState,
  PasswordRealtimeEvent,
  PasswordScoreEventView,
  PasswordSecretCard,
} from '../types/api';
import { formatDateTime } from '../utils/format';

export function PasswordPage() {
  const { group, tvControl, toggleShowGamesOnTv } = useGroupContext();
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = group.myRole === 'ADMIN';

  const [match, setMatch] = useState<PasswordPublicState | null>(null);
  const [lobby, setLobby] = useState<PasswordLobby | null>(null);
  const [secretCard, setSecretCard] = useState<PasswordSecretCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSetup, setShowSetup] = useState(false);

  // Lobby config state (Tela 1)
  const [team1Name, setTeam1Name] = useState('Dupla 1');
  const [team2Name, setTeam2Name] = useState('Dupla 2');
  const [cardsPerTeam, setCardsPerTeam] = useState<number>(3);
  const [startingTeamNumber, setStartingTeamNumber] = useState<1 | 2>(1);

  const [creating, setCreating] = useState(false);
  const [acting, setActing] = useState(false);
  const [actingWordId, setActingWordId] = useState<number | null>(null);
  const [confirmReverseEvent, setConfirmReverseEvent] = useState<PasswordScoreEventView | null>(null);
  const [reversing, setReversing] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);

  const loadSecretCardIfAuthorized = useCallback(
    async (state: PasswordPublicState | null) => {
      if (
        !state ||
        state.status !== 'IN_PROGRESS' ||
        !state.currentTurn ||
        !user ||
        state.currentTurn.clueGiverUserId !== user.id ||
        !state.currentTurn.clueGiverReady ||
        state.currentTurn.status !== 'ACTIVE'
      ) {
        setSecretCard(null);
        return;
      }
      try {
        const card = await api.password.getSecretCard(group.id, state.matchId, state.currentTurn.turnId);
        setSecretCard(card);
      } catch {
        setSecretCard(null);
      }
    },
    [group.id, user]
  );

  const loadMatch = useCallback(async () => {
    try {
      const [current, currentLobby] = await Promise.all([
        api.password.getCurrent(group.id),
        api.password.getLobby(group.id).catch(() => null),
      ]);
      setMatch(current);
      setLobby(currentLobby);
      if (!current || (current.status === 'FINISHED' && currentLobby?.open)) {
        setShowSetup(true);
      }
      await loadSecretCardIfAuthorized(current);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao carregar partida de Password.', 'error');
    } finally {
      setLoading(false);
    }
  }, [group.id, loadSecretCardIfAuthorized, notify]);

  useEffect(() => {
    setLoading(true);
    loadMatch();
  }, [loadMatch]);

  // Independent WebSocket channel (/topic/groups/{groupId}/password)
  const handlePasswordEvent = useCallback(
    (event: PasswordRealtimeEvent) => {
      if (event.type === 'PASSWORD_LOBBY_UPDATED' && event.lobby) {
        setLobby(event.lobby);
        if (event.lobby.open) {
          setShowSetup(true);
        }
        return;
      }
      if (event.state) {
        setMatch(event.state);
        setLobby(null);
        setShowSetup(false);
        loadSecretCardIfAuthorized(event.state).catch(() => {});
      }
    },
    [loadSecretCardIfAuthorized]
  );

  usePasswordRealtime({
    groupId: group.id,
    onEvent: handlePasswordEvent,
    onReconnected: () => {
      loadMatch().catch(() => {});
    },
  });

  const handleOpenLobby = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const opened = await api.password.openLobby(group.id, {
        team1Name: team1Name.trim() || 'Dupla 1',
        team2Name: team2Name.trim() || 'Dupla 2',
        cardsPerTeam,
        startingTeamNumber,
      });
      setLobby(opened);
      setShowSetup(true);
      notify('Sala de Password aberta! Aguardando os 4 participantes entrarem.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível abrir a sala.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinLobby = async (preferredTeam?: 1 | 2) => {
    setActing(true);
    try {
      const updated = await api.password.joinLobby(group.id, preferredTeam);
      setLobby(updated);
      notify(
        updated.full
          ? 'Você entrou! Sala completa (4/4) — prontos para começar!'
          : `Você entrou na sala (${updated.players.length}/4)!`,
        'success'
      );
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível entrar na sala.',
        err instanceof ApiError && err.code === 'PASSWORD_LOBBY_FULL' ? 'info' : 'error'
      );
    } finally {
      setActing(false);
    }
  };

  const handleLeaveLobby = async () => {
    setActing(true);
    try {
      const updated = await api.password.leaveLobby(group.id);
      setLobby(updated);
      notify('Você saiu da sala de espera.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao sair da sala.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleCancelLobby = async () => {
    setActing(true);
    try {
      const updated = await api.password.cancelLobby(group.id);
      setLobby(updated);
      notify('Sala de espera cancelada.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao cancelar sala.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleStartFromLobby = async () => {
    setActing(true);
    try {
      const started = await api.password.startFromLobby(group.id);
      setMatch(started);
      setLobby(null);
      setSecretCard(null);
      setShowSetup(false);
      notify('Partida de Password iniciada! Boa sorte às duplas!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível iniciar a partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleConfirmReady = async () => {
    if (!match || !match.currentTurn) return;
    setActing(true);
    try {
      const card = await api.password.confirmReady(group.id, match.matchId, match.currentTurn.turnId);
      setSecretCard(card);
      const updated = await api.password.getMatch(group.id, match.matchId);
      setMatch(updated);
      notify('Carta revelada! Dê as dicas verbalmente para sua dupla.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível revelar a carta.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleMarkCorrect = async (wordId: number) => {
    if (!match || !match.currentTurn) return;
    setActingWordId(wordId);
    try {
      const updated = await api.password.markWordCorrect(
        group.id,
        match.matchId,
        match.currentTurn.turnId,
        wordId
      );
      setMatch(updated);
      await loadSecretCardIfAuthorized(updated);
      notify('+1 ponto registrado!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao marcar palavra como acertada.', 'error');
    } finally {
      setActingWordId(null);
    }
  };

  const handleSkipWord = async (wordId: number) => {
    if (!match || !match.currentTurn) return;
    setActingWordId(wordId);
    try {
      const updated = await api.password.skipWord(
        group.id,
        match.matchId,
        match.currentTurn.turnId,
        wordId
      );
      setMatch(updated);
      await loadSecretCardIfAuthorized(updated);
      notify('Palavra pulada.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao pular palavra.', 'error');
    } finally {
      setActingWordId(null);
    }
  };

  const handleCompleteTurn = async () => {
    if (!match || !match.currentTurn) return;
    setActing(true);
    try {
      const updated = await api.password.completeTurn(group.id, match.matchId, match.currentTurn.turnId);
      setMatch(updated);
      setSecretCard(null);
      notify('Carta concluída!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao concluir carta.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleStartNextTurn = async () => {
    if (!match) return;
    setActing(true);
    try {
      const updated = await api.password.startNextTurn(group.id, match.matchId);
      setMatch(updated);
      setSecretCard(null);
      notify('Próxima dupla na vez!', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao iniciar próxima dupla.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleConfirmReverse = async () => {
    if (!match || !confirmReverseEvent) return;
    setReversing(true);
    try {
      const updated = await api.password.reverseScoreEvent(
        group.id,
        match.matchId,
        confirmReverseEvent.eventId
      );
      setMatch(updated);
      await loadSecretCardIfAuthorized(updated);
      setConfirmReverseEvent(null);
      notify(
        `Ponto de "${confirmReverseEvent.wordText}" revertido! ${confirmReverseEvent.teamName} perdeu 1 ponto.`,
        'info'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao reverter pontuação.', 'error');
    } finally {
      setReversing(false);
    }
  };

  const handleFinishMatch = async () => {
    if (!match) return;
    setActing(true);
    try {
      const updated = await api.password.finishMatch(group.id, match.matchId);
      setMatch(updated);
      setSecretCard(null);
      setConfirmFinishOpen(false);
      notify('Partida de Password encerrada!', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao encerrar partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const openReverseByEventId = (eventId: number | null) => {
    if (!match || !eventId) return;
    const ev = match.scoreEvents.find((e) => e.eventId === eventId && e.canReverse);
    if (ev) setConfirmReverseEvent(ev);
  };

  const team1 = match?.teams.find((t) => t.teamNumber === 1) ?? null;
  const team2 = match?.teams.find((t) => t.teamNumber === 2) ?? null;
  const turn = match?.currentTurn ?? null;
  const isClueGiver = Boolean(turn && user && turn.clueGiverUserId === user.id);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Link
            to={`/groups/${group.id}/games`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white transition-colors mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Sala de Games
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-violet-600/25">
              <KeyRound className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                Password
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">
                Duas duplas • Cartas de 4 palavras • Dicas verbais e placar ao vivo
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={toggleShowGamesOnTv}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tvControl.showGamesOnTv
                ? 'border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                : 'border-zinc-600/40 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300'
            }`}
            title="Alternar se os jogos aparecem na Tela da TV"
          >
            <Tv className="h-4 w-4" />
            {tvControl.showGamesOnTv ? 'Jogos na TV: Ligado' : 'Jogos na TV: Desligado'}
          </button>

          {match && match.status === 'IN_PROGRESS' && !showSetup && isAdmin && (
            <button
              type="button"
              disabled={acting}
              onClick={() => setConfirmFinishOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-300 cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
              Encerrar partida
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-white/[0.08] bg-[#14141F] py-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          <p className="text-sm">Carregando Password...</p>
        </div>
      ) : !match || showSetup ? (
        lobby && lobby.open ? (
          /* ================= SALA DE ESPERA DO PASSWORD (4 VAGAS / 2 DUPLAS) ================= */
          (() => {
            const myLobbyPlayer = lobby.players.find((p) => p.userId === user?.id) ?? null;
            const isLobbyHost = Boolean(user && lobby.hostUserId === user.id);
            const canManageLobby = isLobbyHost || isAdmin;
            const t1Players = lobby.players.filter((p) => p.teamNumber === 1);
            const t2Players = lobby.players.filter((p) => p.teamNumber === 2);

            return (
              <section className="rounded-3xl border border-violet-500/30 bg-[#141422] p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
                          lobby.full
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5" />
                        {lobby.full
                          ? 'Sala fechada (4/4 participantes)'
                          : `Sala aberta — ${lobby.players.length}/4 participantes`}
                      </span>
                      <span className="text-xs text-zinc-400">
                        {lobby.cardsPerTeam} carta(s) por dupla
                      </span>
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-white mt-2">
                      {lobby.full
                        ? 'Duplas completas! Prontos para começar'
                        : 'Aguardando os 4 participantes entrarem...'}
                    </h3>
                    <p className="text-sm text-zinc-400 mt-0.5">
                      Aberta por <strong className="text-zinc-200">{lobby.hostDisplayName}</strong> •
                      Assim que os 4 jogadores entrarem (2 por dupla), a sala fecha automaticamente.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!myLobbyPlayer ? (
                      lobby.full ? (
                        <button
                          type="button"
                          onClick={() => handleJoinLobby()}
                          className="inline-flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-200 cursor-pointer"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Sala fechada (4/4)
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={acting}
                          onClick={() => handleJoinLobby()}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-5 py-3 text-sm font-extrabold text-black cursor-pointer"
                        >
                          <UserPlus className="h-4 w-4" />
                          Entrar na sala
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleLeaveLobby}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2.5 text-xs font-semibold text-zinc-200 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sair da sala
                      </button>
                    )}
                  </div>
                </div>

                {lobby.full && !myLobbyPlayer && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-3.5 flex items-center gap-3 text-sm text-amber-200"
                  >
                    <Lock className="h-5 w-5 text-amber-400 shrink-0" />
                    <span>
                      <strong>A sala já fechou!</strong> Todos os 4 participantes (2 duplas) já
                      entraram nesta partida. Você ainda poderá acompanhar o placar ao vivo e reverter
                      pontos quando o jogo começar!
                    </span>
                  </div>
                )}

                {/* Two Teams Live Slots */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { num: 1 as const, name: lobby.team1Name, list: t1Players, tone: 'violet' },
                    { num: 2 as const, name: lobby.team2Name, list: t2Players, tone: 'cyan' },
                  ].map((team) => {
                    const isViolet = team.tone === 'violet';
                    const alreadyInThisTeam = myLobbyPlayer?.teamNumber === team.num;
                    return (
                      <div
                        key={team.num}
                        className={`rounded-2xl border p-4 space-y-3 ${
                          isViolet
                            ? 'border-violet-500/35 bg-violet-500/[0.07]'
                            : 'border-cyan-500/35 bg-cyan-500/[0.07]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-bold uppercase tracking-wider ${
                              isViolet ? 'text-violet-300' : 'text-cyan-300'
                            }`}
                          >
                            {team.name}
                          </span>
                          <span className="text-xs font-semibold text-zinc-400">
                            {team.list.length}/2
                          </span>
                        </div>

                        <div className="space-y-2">
                          {[0, 1].map((slotIdx) => {
                            const player = team.list[slotIdx];
                            if (player) {
                              return (
                                <div
                                  key={player.userId}
                                  className="rounded-xl border border-white/[0.1] bg-[#0E0E18] px-3.5 py-2.5 flex items-center justify-between gap-2"
                                >
                                  <span className="inline-flex items-center gap-2 text-sm font-bold text-white">
                                    {player.isHost && <Crown className="h-4 w-4 text-amber-300" />}
                                    {player.displayName}
                                  </span>
                                  {player.userId === user?.id && (
                                    <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                                      Você
                                    </span>
                                  )}
                                </div>
                              );
                            }
                            return (
                              <button
                                key={`empty-${team.num}-${slotIdx}`}
                                type="button"
                                disabled={acting || alreadyInThisTeam || (!myLobbyPlayer && lobby.full)}
                                onClick={() => handleJoinLobby(team.num)}
                                className="w-full rounded-xl border border-dashed border-white/[0.14] bg-white/[0.02] hover:bg-white/[0.06] disabled:opacity-50 px-3.5 py-2.5 text-left text-xs font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
                              >
                                {alreadyInThisTeam
                                  ? 'Aguardando parceiro(a)...'
                                  : myLobbyPlayer
                                    ? `Trocar para ${team.name}`
                                    : `+ Entrar na ${team.name}`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Host / Admin controls */}
                {canManageLobby && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
                    <button
                      type="button"
                      disabled={acting}
                      onClick={handleCancelLobby}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2.5 text-xs font-semibold text-rose-300 cursor-pointer"
                    >
                      <XCircle className="h-4 w-4" />
                      Cancelar sala
                    </button>
                    <button
                      type="button"
                      disabled={!lobby.full || acting}
                      onClick={handleStartFromLobby}
                      className="inline-flex items-center gap-2 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-45 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-violet-600/25 transition-colors cursor-pointer"
                    >
                      {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                      {lobby.full ? 'Iniciar partida (4/4)' : `Aguardando jogadores (${lobby.players.length}/4)`}
                    </button>
                  </div>
                )}
              </section>
            );
          })()
        ) : (
          /* ================= ABRIR NOVA SALA DE PASSWORD ================= */
          <form
            onSubmit={handleOpenLobby}
            className="rounded-3xl border border-white/[0.09] bg-[#14141F] p-5 sm:p-7 space-y-6"
          >
            <div className="space-y-1">
              <h3 className="font-display text-xl font-extrabold text-white">
                Abrir sala de Password (4 vagas)
              </h3>
              <p className="text-sm text-zinc-400">
                Abra a sala e avise o grupo! Os participantes entram pelo próprio celular até completar as 2 duplas (4 jogadores).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="team1Name" className="block text-xs font-semibold text-violet-300 mb-1.5">
                  Nome da Dupla 1
                </label>
                <input
                  id="team1Name"
                  type="text"
                  required
                  maxLength={80}
                  value={team1Name}
                  onChange={(e) => setTeam1Name(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#0D0D16] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="team2Name" className="block text-xs font-semibold text-cyan-300 mb-1.5">
                  Nome da Dupla 2
                </label>
                <input
                  id="team2Name"
                  type="text"
                  required
                  maxLength={80}
                  value={team2Name}
                  onChange={(e) => setTeam2Name(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#0D0D16] px-3.5 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="cardsPerTeam" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Cartas por dupla (4 palavras cada)
                </label>
                <select
                  id="cardsPerTeam"
                  value={cardsPerTeam}
                  onChange={(e) => setCardsPerTeam(Number(e.target.value))}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#0D0D16] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value={2}>2 cartas por dupla (8 palavras)</option>
                  <option value={3}>3 cartas por dupla (12 palavras — Padrão)</option>
                  <option value={4}>4 cartas por dupla (16 palavras)</option>
                  <option value={5}>5 cartas por dupla (20 palavras)</option>
                </select>
              </div>

              <div>
                <label htmlFor="startingTeam" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Qual dupla começa?
                </label>
                <select
                  id="startingTeam"
                  value={startingTeamNumber}
                  onChange={(e) => setStartingTeamNumber(Number(e.target.value) as 1 | 2)}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#0D0D16] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
                >
                  <option value={1}>{team1Name.trim() || 'Dupla 1'}</option>
                  <option value={2}>{team2Name.trim() || 'Dupla 2'}</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              {match && (
                <button
                  type="button"
                  onClick={() => setShowSetup(false)}
                  className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-sm font-semibold text-zinc-300 cursor-pointer"
                >
                  Voltar ao resultado anterior
                </button>
              )}
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-45 px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-violet-600/25 transition-colors cursor-pointer"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                {creating ? 'Abrindo sala...' : 'Abrir sala e aguardar jogadores'}
              </button>
            </div>
          </form>
        )
      ) : (
        /* ================= MATCH ACTIVE / FINISHED ================= */
        <div className="space-y-6">
          {/* TELA 2 — PLACAR COMPARTILHADO EM TEMPO REAL */}
          {team1 && team2 && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[team1, team2].map((team) => {
                const isFirst = team.teamNumber === 1;
                const isPlaying =
                  match.status === 'IN_PROGRESS' && turn?.teamNumber === team.teamNumber;
                const isWinner = match.status === 'FINISHED' && match.winnerTeamId === team.teamId;

                return (
                  <div
                    key={team.teamId}
                    className={`rounded-3xl border p-5 transition-all ${
                      isFirst
                        ? isPlaying || isWinner
                          ? 'border-violet-400/60 bg-violet-500/[0.12] shadow-lg shadow-violet-950/40'
                          : 'border-violet-500/20 bg-[#151422]'
                        : isPlaying || isWinner
                          ? 'border-cyan-400/60 bg-cyan-500/[0.12] shadow-lg shadow-cyan-950/40'
                          : 'border-cyan-500/20 bg-[#121822]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[11px] font-bold uppercase tracking-wider ${
                              isFirst ? 'text-violet-300' : 'text-cyan-300'
                            }`}
                          >
                            Dupla {team.teamNumber}
                          </span>
                          {isPlaying && (
                            <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                              Jogando agora
                            </span>
                          )}
                          {isWinner && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                              <Trophy className="h-3 w-3" />
                              Vencedora
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-extrabold text-white truncate mt-1">
                          {team.name}
                        </h3>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {team.players.map((p) => p.displayName).join(' e ')}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-display text-4xl font-extrabold text-white leading-none">
                          {team.score}
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-1">
                          {team.score === 1 ? 'ponto' : 'pontos'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/[0.07] flex items-center justify-between text-xs text-zinc-400">
                      <span>
                        Cartas concluídas: <strong className="text-zinc-200">{team.cardsCompleted}</strong> /{' '}
                        {match.cardsPerTeam}
                      </span>
                      {match.status === 'IN_PROGRESS' && !isPlaying && (
                        <span className="text-[11px] text-zinc-500">Próxima na fila</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* TELA 6 — RESULTADO FINAL */}
          {match.status === 'FINISHED' && (
            <section className="rounded-3xl border border-amber-400/35 bg-[#161526] p-6 sm:p-8 text-center space-y-5">
              <div className="h-16 w-16 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center mx-auto">
                <Trophy className="h-8 w-8 text-amber-300" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                  Resultado final
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {match.tie
                    ? 'Empate!'
                    : match.winnerTeamName
                      ? `Vitória de ${match.winnerTeamName}!`
                      : 'Partida finalizada!'}
                </h3>
                <p className="text-sm text-zinc-400">
                  {match.tie
                    ? 'As duas duplas terminaram com a mesma pontuação.'
                    : 'Parabéns pela vitória no KANTO Password!'}
                </p>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto pt-2">
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                  <p className="text-xs text-zinc-400">Cartas concluídas</p>
                  <p className="font-display text-2xl font-extrabold text-white mt-1">
                    {match.stats.totalTurnsCompleted}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                  <p className="text-xs text-zinc-400">Palavras acertadas</p>
                  <p className="font-display text-2xl font-extrabold text-emerald-400 mt-1">
                    {match.stats.totalWordsCorrect}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                  <p className="text-xs text-zinc-400">Palavras puladas</p>
                  <p className="font-display text-2xl font-extrabold text-zinc-300 mt-1">
                    {match.stats.totalWordsSkipped}
                  </p>
                </div>
                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3">
                  <p className="text-xs text-zinc-400">Reversões</p>
                  <p className="font-display text-2xl font-extrabold text-amber-300 mt-1">
                    {match.stats.totalReversals}
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowSetup(true)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] px-6 py-3 text-sm font-extrabold text-white cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Nova partida de Password
                </button>
              </div>
            </section>
          )}

          {/* TELA 3 & 4 — CARTA ATUAL / PREPARAÇÃO / RESULTADO DA RODADA */}
          {match.status === 'IN_PROGRESS' && turn && (
            <section className="rounded-3xl border border-white/[0.09] bg-[#141420] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
                    Carta #{turn.turnNumber} • {turn.teamName}
                  </span>
                  <h3 className="font-display text-xl font-extrabold text-white mt-0.5">
                    Dicas: <span className="text-amber-300">{turn.clueGiverDisplayName}</span> →{' '}
                    Adivinha: <span className="text-sky-300">{turn.guesserDisplayName}</span>
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-200 self-start sm:self-auto">
                  <CheckCircle2 className="h-4 w-4" />
                  {turn.correctCount} de 4 palavras acertadas
                </span>
              </div>

              {/* FLUXO DE PREPARAÇÃO / PRIVACIDADE (AWAITING_READY) */}
              {turn.status === 'AWAITING_READY' && (
                <div className="rounded-2xl border border-violet-500/30 bg-violet-500/[0.07] p-6 text-center space-y-4">
                  <div className="h-14 w-14 rounded-2xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center mx-auto">
                    <Lock className="h-7 w-7 text-violet-300" />
                  </div>
                  {isClueGiver ? (
                    <>
                      <h4 className="font-display text-xl font-extrabold text-white">
                        {turn.clueGiverDisplayName}, é sua vez de dar as dicas!
                      </h4>
                      <p className="text-sm text-zinc-300 max-w-md mx-auto">
                        Mantenha a tela em segredo — apenas você poderá ver as 4 palavras secretas para dar dicas verbais para{' '}
                        <strong className="text-white">{turn.guesserDisplayName}</strong>.
                      </p>
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleConfirmReady}
                        className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-6 py-3.5 text-sm font-extrabold text-black shadow-lg shadow-emerald-600/20 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                        {acting ? 'Revelando...' : 'Estou pronto — Revelar minha carta'}
                      </button>
                    </>
                  ) : (
                    <>
                      <h4 className="font-display text-lg font-bold text-white">
                        Aguardando {turn.clueGiverDisplayName} assumir a carta
                      </h4>
                      <p className="text-sm text-zinc-400 max-w-md mx-auto">
                        As 4 palavras secretas ficam ocultas para todos os demais participantes. Assim que{' '}
                        <strong className="text-white">{turn.clueGiverDisplayName}</strong> confirmar que está pronto, a rodada começa!
                      </p>
                    </>
                  )}
                </div>
              )}

              {/* RODADA ATIVA — VISÃO PRIVADA DO RESPONSÁVEL PELAS DICAS */}
              {turn.status === 'ACTIVE' && isClueGiver && secretCard && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-200">
                    <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
                    <span>
                      Tela privada: apenas você vê estas 4 palavras. Dê dicas verbalmente e marque quando{' '}
                      <strong>{turn.guesserDisplayName}</strong> acertar!
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {secretCard.words.map((word) => {
                      const isCorrect = word.status === 'CORRECT';
                      const isSkipped = word.status === 'SKIPPED';
                      const isReversed = word.status === 'REVERSED';
                      const canMark = word.status === 'PENDING' || word.status === 'REVERSED';

                      return (
                        <div
                          key={word.wordId}
                          className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-all ${
                            isCorrect
                              ? 'border-emerald-500/50 bg-emerald-500/15'
                              : isSkipped
                                ? 'border-white/[0.06] bg-white/[0.02] opacity-65'
                                : isReversed
                                  ? 'border-amber-400/50 bg-amber-500/10'
                                  : 'border-violet-500/30 bg-[#1B192C]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                                Palavra {word.wordOrder}
                              </span>
                              <p className="font-display text-2xl font-extrabold text-white mt-0.5">
                                {word.wordText}
                              </p>
                            </div>
                            {isCorrect && (
                              <span className="rounded-full bg-emerald-500/25 border border-emerald-400/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                                +1 pt
                              </span>
                            )}
                            {isReversed && (
                              <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                                Revertida
                              </span>
                            )}
                            {isSkipped && (
                              <span className="rounded-full bg-zinc-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                                Pulada
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {canMark ? (
                              <>
                                <button
                                  type="button"
                                  disabled={actingWordId === word.wordId}
                                  onClick={() => handleMarkCorrect(word.wordId)}
                                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-3.5 py-2.5 text-xs font-extrabold text-black transition-colors cursor-pointer"
                                >
                                  <Check className="h-4 w-4" />
                                  Acertou
                                </button>
                                <button
                                  type="button"
                                  disabled={actingWordId === word.wordId}
                                  onClick={() => handleSkipWord(word.wordId)}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
                                >
                                  <SkipForward className="h-3.5 w-3.5" />
                                  Pular
                                </button>
                              </>
                            ) : isCorrect && word.activeScoreEventId ? (
                              <button
                                type="button"
                                onClick={() => openReverseByEventId(word.activeScoreEventId)}
                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reverter ponto
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      disabled={acting}
                      onClick={handleCompleteTurn}
                      className="inline-flex items-center gap-2 rounded-2xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 px-6 py-3 text-sm font-extrabold text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {acting ? 'Finalizando...' : 'Concluir carta'}
                    </button>
                  </div>
                </div>
              )}

              {/* RODADA ATIVA — VISÃO PÚBLICA DOS DEMAIS PARTICIPANTES (SEM VAZAR PALAVRAS SECRETAS) */}
              {turn.status === 'ACTIVE' && !isClueGiver && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 flex items-center gap-2.5 text-xs text-zinc-300">
                    <EyeOff className="h-4 w-4 text-violet-400 shrink-0" />
                    <span>
                      <strong>{turn.clueGiverDisplayName}</strong> está dando dicas para{' '}
                      <strong>{turn.guesserDisplayName}</strong>. Palavras ainda não acertadas permanecem secretas!
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {turn.words.map((w) => {
                      const isCorrect = w.status === 'CORRECT';
                      const isSkipped = w.status === 'SKIPPED';
                      const isReversed = w.status === 'REVERSED';

                      return (
                        <div
                          key={w.wordId}
                          className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                            isCorrect
                              ? 'border-emerald-500/45 bg-emerald-500/15'
                              : isReversed
                                ? 'border-amber-400/40 bg-amber-500/10'
                                : 'border-white/[0.07] bg-[#10101A]'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                              Palavra {w.wordOrder}
                            </span>
                            <p className="font-display text-lg font-extrabold text-white mt-0.5 truncate">
                              {w.wordText ?? (isSkipped ? 'Pulada (oculta)' : '••••••••')}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {isCorrect && w.activeScoreEventId ? (
                              <button
                                type="button"
                                onClick={() => openReverseByEventId(w.activeScoreEventId)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Reverter ponto
                              </button>
                            ) : isReversed ? (
                              <span className="text-xs font-bold text-amber-300">Revertida</span>
                            ) : isSkipped ? (
                              <span className="text-xs text-zinc-500">Pulada</span>
                            ) : (
                              <span className="text-xs text-zinc-500">Pendente</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TELA 4 — RESULTADO DA RODADA (COMPLETED) */}
              {turn.status === 'COMPLETED' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Sparkles className="h-6 w-6 text-emerald-400 shrink-0" />
                      <div>
                        <p className="font-display text-base font-extrabold text-white">
                          Carta concluída! {turn.teamName} fez +{turn.correctCount} ponto(s)
                        </p>
                        <p className="text-xs text-zinc-300">
                          {turn.correctCount} acertada(s) • {turn.skippedCount} pulada(s)
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={acting}
                      onClick={handleStartNextTurn}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-5 py-2.5 text-sm font-extrabold text-black cursor-pointer shrink-0"
                    >
                      <span>Próxima dupla</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {turn.words.map((w) => (
                      <div
                        key={w.wordId}
                        className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                          w.status === 'CORRECT'
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-white/[0.07] bg-white/[0.02]'
                        }`}
                      >
                        <div>
                          <span className="text-[10px] font-bold uppercase text-zinc-500">
                            Palavra {w.wordOrder}
                          </span>
                          <p className="font-display text-base font-bold text-white">{w.wordText}</p>
                        </div>
                        {w.status === 'CORRECT' && w.activeScoreEventId ? (
                          <button
                            type="button"
                            onClick={() => openReverseByEventId(w.activeScoreEventId)}
                            className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reverter ponto
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-zinc-500">Pulada</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TELA 5 — HISTÓRICO DE PONTUAÇÃO E REVERSÃO (ACESSÍVEL A QUALQUER PARTICIPANTE) */}
          <section className="rounded-3xl border border-white/[0.08] bg-[#141420] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-violet-400" />
                <h3 className="font-display text-lg font-extrabold text-white">
                  Histórico de pontuações
                </h3>
              </div>
              <p className="text-xs text-zinc-400">
                Qualquer participante do grupo pode reverter uma marcação equivocada.
              </p>
            </div>

            {match.scoreEvents.length === 0 ? (
              <p className="text-sm text-zinc-500 py-6 text-center">
                Nenhuma pontuação registrada nesta partida ainda.
              </p>
            ) : (
              <div className="space-y-2.5">
                {match.scoreEvents.map((ev) => {
                  const isAward = ev.eventType === 'POINT_AWARDED';
                  return (
                    <div
                      key={ev.eventId}
                      className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        !isAward
                          ? 'border-amber-500/30 bg-amber-500/[0.07]'
                          : ev.reversed
                            ? 'border-white/[0.06] bg-white/[0.02] opacity-70'
                            : 'border-emerald-500/25 bg-emerald-500/[0.06]'
                      }`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              isAward
                                ? ev.reversed
                                  ? 'bg-zinc-500/20 text-zinc-400 line-through'
                                  : 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {isAward ? '+1 pt' : '-1 pt'}
                          </span>
                          <p className="text-sm font-semibold text-white">
                            {isAward ? (
                              <>
                                <strong>{ev.actorDisplayName}</strong> marcou{' '}
                                <span className="text-emerald-300">"{ev.wordText}"</span> como correta
                              </>
                            ) : (
                              <>
                                <strong>{ev.actorDisplayName}</strong> reverteu{' '}
                                <span className="text-amber-300">"{ev.wordText}"</span>
                              </>
                            )}
                          </p>
                        </div>
                        <p className="text-xs text-zinc-400">
                          {ev.teamName} • Carta #{ev.turnNumber} • {formatDateTime(ev.createdAt)}
                          {ev.reversed && ev.reversedByDisplayName && (
                            <span className="text-amber-300 ml-1.5">
                              (Revertida por {ev.reversedByDisplayName})
                            </span>
                          )}
                        </p>
                      </div>

                      {ev.canReverse && (
                        <button
                          type="button"
                          onClick={() => setConfirmReverseEvent(ev)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-2 text-xs font-bold text-amber-200 transition-colors shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reverter ponto
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* MODAL DE CONFIRMAÇÃO DE REVERSÃO */}
      {confirmReverseEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reverse-point-title"
          onClick={() => {
            if (!reversing) setConfirmReverseEvent(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-amber-400/35 bg-[#161622] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                <RotateCcw className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h3 id="reverse-point-title" className="font-display text-lg font-extrabold text-white">
                  Reverter pontuação?
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  A marcação da palavra{' '}
                  <strong className="text-amber-300">"{confirmReverseEvent.wordText}"</strong> será
                  desfeita e <strong className="text-white">{confirmReverseEvent.teamName}</strong>{' '}
                  perderá <strong className="text-rose-300">1 ponto</strong>.
                </p>
                <p className="text-xs text-zinc-400">
                  A palavra voltará a ficar disponível para tentativa e a reversão ficará registrada no histórico com o seu nome.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={reversing}
                onClick={() => setConfirmReverseEvent(null)}
                className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-sm font-semibold text-zinc-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={reversing}
                onClick={handleConfirmReverse}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-4 py-2.5 text-sm font-extrabold text-black cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                {reversing ? 'Revertendo...' : 'Confirmar reversão'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE ENCERRAR PARTIDA */}
      {confirmFinishOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="finish-password-title"
          onClick={() => {
            if (!acting) setConfirmFinishOpen(false);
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
                <h3 id="finish-password-title" className="font-display text-lg font-extrabold text-white">
                  Encerrar partida de Password?
                </h3>
                <p className="text-sm text-zinc-300">
                  O placar atual será consolidado como resultado final. A música da playlist continua tocando normalmente.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={acting}
                onClick={() => setConfirmFinishOpen(false)}
                className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2.5 text-sm font-semibold text-zinc-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={acting}
                onClick={handleFinishMatch}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                {acting ? 'Encerrando...' : 'Sim, encerrar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
