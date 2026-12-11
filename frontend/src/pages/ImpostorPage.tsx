import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Biohazard,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FastForward,
  Loader2,
  LogOut,
  Megaphone,
  Play,
  Printer,
  QrCode,
  Shield,
  Sparkles,
  Trophy,
  Tv,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Vote,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { ApiError } from '../api/client';
import { impostorApi } from '../api/impostorClient';
import { CrewmateAvatar } from '../components/CrewmateAvatar';
import { QrScannerModal } from '../components/QrScannerModal';
import { useGroupContext } from '../components/GroupLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useImpostorRealtime } from '../hooks/useImpostorRealtime';
import type {
  ImpostorEquipment,
  ImpostorMySecret,
  ImpostorPublicGameState,
  ImpostorRealtimeEvent,
  ImpostorTieRule,
} from '../types/impostor';

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  LOBBY: { label: 'Lobby', className: 'bg-sky-500/20 text-sky-200 border-sky-400/35' },
  DISTRIBUINDO_PAPEIS: {
    label: 'Distribuindo papéis',
    className: 'bg-violet-500/20 text-violet-200 border-violet-400/35',
  },
  EM_ANDAMENTO: {
    label: 'Em andamento',
    className: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
  },
  ELIMINACAO: {
    label: 'Eliminação!',
    className: 'bg-rose-500/25 text-rose-200 border-rose-400/50 animate-pulse',
  },
  REUNIAO: {
    label: 'Reunião',
    className: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
  VOTACAO: {
    label: 'Votação secreta',
    className: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40',
  },
  RESULTADO_VOTACAO: {
    label: 'Resultado da votação',
    className: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
  },
  FINALIZADA: {
    label: 'Finalizada',
    className: 'bg-amber-400/20 text-amber-200 border-amber-300/40',
  },
  CANCELADA: {
    label: 'Cancelada',
    className: 'bg-zinc-600/25 text-zinc-300 border-zinc-500/35',
  },
};

export function ImpostorPage() {
  const { group, tvControl, toggleShowGamesOnTv, toggleGameSoundOnTv } = useGroupContext();
  const { user } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const isAdmin = group.myRole === 'ADMIN';

  const [game, setGame] = useState<ImpostorPublicGameState | null>(null);
  const [mySecret, setMySecret] = useState<ImpostorMySecret | null>(null);
  const [equipments, setEquipments] = useState<ImpostorEquipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  // Privacy shield for secret role/word
  const [showSecret, setShowSecret] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [emergencyCooldownLeft, setEmergencyCooldownLeft] = useState(0);

  // Vote selection
  const [selectedVoteTarget, setSelectedVoteTarget] = useState<number | 'SKIP' | null>(null);
  const [testPlayerName, setTestPlayerName] = useState('');
  const [forceImpostorUserId, setForceImpostorUserId] = useState<number | ''>('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Create Game Form (Admin)
  const [creatingMode, setCreatingMode] = useState(false);
  const [matchName, setMatchName] = useState(`Impostor • ${group.name}`);
  const [impostorCount, setImpostorCount] = useState(1);
  const [maxInfectedWords, setMaxInfectedWords] = useState(1);
  const [discussionSeconds, setDiscussionSeconds] = useState(90);
  const [votingSeconds, setVotingSeconds] = useState(45);
  const [eliminationAnnounceSeconds, setEliminationAnnounceSeconds] = useState(10);
  const [sabotageMinDelaySeconds, setSabotageMinDelaySeconds] = useState(120);
  const [sabotageMaxDelaySeconds, setSabotageMaxDelaySeconds] = useState(300);
  const [allowSelfVote, setAllowSelfVote] = useState(false);
  const [tieBreakerRule, setTieBreakerRule] = useState<ImpostorTieRule>('NO_EJECTION');
  const [selectedEquipmentIds, setSelectedEquipmentIds] = useState<number[]>([]);

  const loadSecret = useCallback(
    async (gameId: number) => {
      try {
        const secret = await impostorApi.getMySecret(group.id, gameId);
        setMySecret(secret);
      } catch {
        setMySecret(null);
      }
    },
    [group.id]
  );

  const loadAll = useCallback(async () => {
    try {
      const [current, eqs] = await Promise.all([
        impostorApi.getCurrent(group.id),
        impostorApi.listEquipments(group.id).catch(() => []),
      ]);
      setGame(current);
      setEquipments(eqs);
      setSelectedEquipmentIds((prev) =>
        prev.length > 0 ? prev : eqs.filter((e) => e.active).map((e) => e.id)
      );
      if (current && current.status !== 'LOBBY') {
        await loadSecret(current.gameId);
      } else {
        setMySecret(null);
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao carregar o jogo Impostor.', 'error');
    } finally {
      setLoading(false);
    }
  }, [group.id, loadSecret, notify]);

  useEffect(() => {
    setLoading(true);
    loadAll();
  }, [loadAll]);

  // Independent WebSocket for Impostor (/topic/groups/{groupId}/impostor)
  const handleImpostorEvent = useCallback(
    (event: ImpostorRealtimeEvent) => {
      if (!event.state) return;
      setGame(event.state);
      if (event.state.status !== 'LOBBY') {
        loadSecret(event.state.gameId).catch(() => {});
      } else {
        setMySecret(null);
      }
      if (
        event.type === 'IMPOSTOR_GAME_STARTED' ||
        event.type === 'IMPOSTOR_EMERGENCY_MEETING' ||
        event.type === 'IMPOSTOR_SABOTAGE_ACTIVATED' ||
        event.type === 'IMPOSTOR_PLAYER_ELIMINATED' ||
        event.type === 'IMPOSTOR_ELIMINATION' ||
        event.type === 'IMPOSTOR_VOTING_RESULT' ||
        event.type === 'IMPOSTOR_GAME_FINISHED'
      ) {
        notify(
          event.message,
          event.type === 'IMPOSTOR_SABOTAGE_ACTIVATED' ||
            event.type === 'IMPOSTOR_GAME_STARTED' ||
            event.type === 'IMPOSTOR_EMERGENCY_MEETING'
            ? 'error'
            : 'info'
        );
      }
      if (event.type === 'IMPOSTOR_VOTING_STARTED') {
        setSelectedVoteTarget(null);
      }
    },
    [loadSecret, notify]
  );

  useImpostorRealtime({
    groupId: group.id,
    onEvent: handleImpostorEvent,
    onReconnected: () => {
      loadAll().catch(() => {});
    },
  });

  // Countdown ticker for timed phases + emergency meeting cooldown
  useEffect(() => {
    const update = () => {
      const now = Date.now();
      if (!game?.phaseEndsAt) {
        setSecondsLeft(0);
      } else {
        setSecondsLeft(Math.max(0, Math.ceil((new Date(game.phaseEndsAt).getTime() - now) / 1000)));
      }
      if (!game?.emergencyMeetingAvailableAt) {
        setEmergencyCooldownLeft(0);
      } else {
        setEmergencyCooldownLeft(
          Math.max(0, Math.ceil((new Date(game.emergencyMeetingAvailableAt).getTime() - now) / 1000))
        );
      }
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [game?.phaseEndsAt, game?.emergencyMeetingAvailableAt]);

  // Fallback de sincronização automática se o timer da fase zerar e o evento WebSocket atrasar
  useEffect(() => {
    if (!game?.phaseEndsAt) return;
    if (
      game.status !== 'ELIMINACAO' &&
      game.status !== 'REUNIAO' &&
      game.status !== 'VOTACAO' &&
      game.status !== 'RESULTADO_VOTACAO'
    ) {
      return;
    }
    const msRemaining = new Date(game.phaseEndsAt).getTime() - Date.now();
    const waitMs = Math.max(1200, msRemaining + 1200);
    const timer = window.setTimeout(() => {
      loadAll().catch(() => {});
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [game?.gameId, game?.status, game?.phaseEndsAt, loadAll]);

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setActing(true);
    try {
      const created = await impostorApi.createGame(group.id, {
        name: matchName.trim() || `Impostor • ${group.name}`,
        impostorCount,
        maxInfectedWords,
        discussionSeconds,
        votingSeconds,
        eliminationAnnounceSeconds,
        sabotageMinDelaySeconds,
        sabotageMaxDelaySeconds,
        allowSelfVote,
        tieBreakerRule,
        equipmentIds: selectedEquipmentIds.length > 0 ? selectedEquipmentIds : undefined,
      });
      setGame(created);
      setCreatingMode(false);
      setMySecret(null);
      notify('Lobby de Impostor criado! Os participantes já podem entrar.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao criar partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleJoinLobby = async () => {
    if (!game) return;
    setActing(true);
    try {
      const next = await impostorApi.joinLobby(group.id, game.gameId);
      setGame(next);
      notify('Você entrou no lobby do Impostor!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao entrar no lobby.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleLeaveLobby = async () => {
    if (!game) return;
    setActing(true);
    try {
      const next = await impostorApi.leaveLobby(group.id, game.gameId);
      setGame(next);
      notify('Você saiu do lobby.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao sair do lobby.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleAddTestPlayers = async (opts?: { count?: number; displayName?: string }) => {
    if (!game) return;
    setActing(true);
    try {
      const next = await impostorApi.addTestPlayers(group.id, game.gameId, opts);
      setGame(next);
      setTestPlayerName('');
      notify('Participante(s) de teste adicionado(s) ao lobby!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao adicionar jogador de teste.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleRemoveLobbyPlayer = async (targetUserId: number) => {
    if (!game) return;
    setActing(true);
    try {
      const next = await impostorApi.removeLobbyPlayer(group.id, game.gameId, targetUserId);
      setGame(next);
      notify('Participante removido do lobby.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao remover jogador do lobby.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleStartGame = async () => {
    if (!game) return;
    setActing(true);
    try {
      const next = await impostorApi.startGame(group.id, game.gameId, {
        forceImpostorUserId: forceImpostorUserId === '' ? null : forceImpostorUserId,
      });
      setGame(next);
      setForceImpostorUserId('');
      setShowSecret(false);
      await loadSecret(next.gameId);
      notify('Partida iniciada! Verifique seu papel secreto com privacidade.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao iniciar partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleCancelGame = async () => {
    if (!game) return;
    setActing(true);
    try {
      const next = await impostorApi.cancelGame(group.id, game.gameId);
      setGame(next);
      setMySecret(null);
      // Recarrega equipamentos ativos para que já venham selecionados na nova partida
      const eqs = await impostorApi.listEquipments(group.id).catch(() => equipments);
      setEquipments(eqs);
      setSelectedEquipmentIds(eqs.filter((e) => e.active).map((e) => e.id));
      notify('Partida cancelada. Você já pode configurar uma nova partida!', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao cancelar partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleAdvancePhase = async () => {
    if (!game) return;
    setActing(true);
    try {
      const next = await impostorApi.advancePhase(group.id, game.gameId);
      setGame(next);
      await loadSecret(next.gameId);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível avançar fase.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleInfect = async (targetUserId: number, targetName: string) => {
    if (!game) return;
    setActing(true);
    try {
      const updatedSecret = await impostorApi.infectWord(group.id, game.gameId, targetUserId);
      setMySecret(updatedSecret);
      notify(`Palavra de ${targetName} infectada silenciosamente!`, 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao infectar palavra.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleCallEmergencyMeeting = async () => {
    if (!game) return;
    if (!window.confirm('Deseja acionar o Botão de Reunião de Emergência agora?')) return;
    setActing(true);
    try {
      const next = await impostorApi.callEmergencyMeeting(group.id, game.gameId);
      setGame(next);
      notify('🚨 Reunião de Emergência iniciada!', 'info');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível pedir reunião de emergência.',
        'error'
      );
    } finally {
      setActing(false);
    }
  };

  const handleCastVote = async () => {
    if (!game || selectedVoteTarget === null) return;
    setActing(true);
    try {
      const next = await impostorApi.castVote(
        group.id,
        game.gameId,
        selectedVoteTarget === 'SKIP' ? null : selectedVoteTarget
      );
      setGame(next);
      await loadSecret(next.gameId);
      notify('Voto secreto registrado!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao registrar voto.', 'error');
    } finally {
      setActing(false);
    }
  };

  const isInLobby = Boolean(game?.players.some((p) => p.userId === user?.id));
  const isActiveGame = Boolean(
    game && game.status !== 'FINALIZADA' && game.status !== 'CANCELADA'
  );
  const badge = game ? STATUS_BADGE[game.status] : null;
  const sabotagedCount = game?.equipments.filter((e) => e.status === 'SABOTADO').length ?? 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Link
            to={`/groups/${group.id}/games`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar à Sala de Games
          </Link>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              Impostor
            </h2>
            {badge && (
              <span className={`rounded-full border px-3 py-0.5 text-[11px] font-bold ${badge.className}`}>
                {badge.label}
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-400 mt-0.5">
            Dedução social presencial com palavras secretas e equipamentos físicos via QR Code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {isAdmin && (
            <Link
              to={`/groups/${group.id}/games/impostor/print`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/15 hover:bg-rose-500/25 px-3.5 py-2 text-xs font-bold text-rose-200 transition-colors"
            >
              <Printer className="h-4 w-4" />
              Impressão de etiquetas
            </Link>
          )}
          <button
            type="button"
            onClick={toggleGameSoundOnTv}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              tvControl.gameSoundEnabled !== false
                ? 'border-sky-500/35 bg-sky-500/15 text-sky-200'
                : 'border-zinc-600/40 bg-white/[0.05] text-zinc-300'
            }`}
            title="Ligar ou desligar os efeitos sonoros do jogo na TV"
          >
            {tvControl.gameSoundEnabled !== false ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            {tvControl.gameSoundEnabled !== false ? 'Som TV: Ligado' : 'Som TV: Mudo'}
          </button>
          <button
            type="button"
            onClick={toggleShowGamesOnTv}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              tvControl.showGamesOnTv
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                : 'border-zinc-600/40 bg-white/[0.05] text-zinc-300'
            }`}
          >
            <Tv className="h-4 w-4" />
            {tvControl.showGamesOnTv ? 'TV: Ligado' : 'TV: Oculto'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-white/[0.08] bg-[#14141F] py-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-rose-400" />
          <p className="text-sm">Carregando partida de Impostor...</p>
        </div>
      ) : !game || (!isActiveGame && creatingMode) ? (
        /* ================= SETUP / CREATE MATCH ================= */
        <section className="rounded-3xl border border-rose-500/25 bg-[#14141F] p-5 sm:p-7 space-y-5">
          {!isAdmin ? (
            <div className="py-8 text-center space-y-3">
              <Shield className="h-10 w-10 text-rose-400 mx-auto" />
              <h3 className="font-display text-xl font-bold text-white">
                Nenhuma partida de Impostor aberta
              </h3>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                Aguarde o administrador do grupo criar a partida. Quando o lobby abrir, você poderá entrar por aqui!
              </p>
            </div>
          ) : (
            <form onSubmit={handleCreateGame} className="space-y-5">
              <div>
                <h3 className="font-display text-xl font-extrabold text-white">
                  Configurar nova partida de Impostor
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Mínimo 5 jogadores • Sugestão: 5–7 jogadores (1 impostor) • 8–12 jogadores (2 impostores).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 lg:col-span-3">
                  <label htmlFor="impName" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Nome da partida
                  </label>
                  <input
                    id="impName"
                    type="text"
                    value={matchName}
                    onChange={(e) => setMatchName(e.target.value)}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="impCount" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Impostores
                  </label>
                  <input
                    id="impCount"
                    type="number"
                    min={1}
                    max={5}
                    value={impostorCount}
                    onChange={(e) => setImpostorCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="impInfect" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Palavras infectadas / rodada
                  </label>
                  <input
                    id="impInfect"
                    type="number"
                    min={0}
                    max={3}
                    value={maxInfectedWords}
                    onChange={(e) => setMaxInfectedWords(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="impTie" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Regra em caso de empate
                  </label>
                  <select
                    id="impTie"
                    value={tieBreakerRule}
                    onChange={(e) => setTieBreakerRule(e.target.value as ImpostorTieRule)}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  >
                    <option value="NO_EJECTION">Ninguém é expulso</option>
                    <option value="RANDOM_FROM_TIED">Sorteio entre empatados</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="impDisc" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Discussão (segundos)
                  </label>
                  <input
                    id="impDisc"
                    type="number"
                    min={15}
                    max={600}
                    value={discussionSeconds}
                    onChange={(e) => setDiscussionSeconds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="impVote" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Votação (segundos)
                  </label>
                  <input
                    id="impVote"
                    type="number"
                    min={15}
                    max={300}
                    value={votingSeconds}
                    onChange={(e) => setVotingSeconds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="impAnnounce" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Anúncio eliminação (seg)
                  </label>
                  <input
                    id="impAnnounce"
                    type="number"
                    min={5}
                    max={60}
                    value={eliminationAnnounceSeconds}
                    onChange={(e) => setEliminationAnnounceSeconds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="impSabMin" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Sabotagem atraso mín (seg)
                  </label>
                  <input
                    id="impSabMin"
                    type="number"
                    min={5}
                    max={600}
                    value={sabotageMinDelaySeconds}
                    onChange={(e) => setSabotageMinDelaySeconds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <div>
                  <label htmlFor="impSabMax" className="block text-xs font-semibold text-zinc-300 mb-1">
                    Sabotagem atraso máx (seg)
                  </label>
                  <input
                    id="impSabMax"
                    type="number"
                    min={5}
                    max={900}
                    value={sabotageMaxDelaySeconds}
                    onChange={(e) => setSabotageMaxDelaySeconds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>

                <label className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B0B12] px-3.5 py-2.5 text-xs font-semibold text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowSelfVote}
                    onChange={(e) => setAllowSelfVote(e.target.checked)}
                    className="h-4 w-4 accent-rose-500"
                  />
                  Permitir votar em si mesmo
                </label>
              </div>

              {/* Equipment selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-300">
                    Equipamentos físicos na partida ({selectedEquipmentIds.length})
                  </span>
                  <Link
                    to={`/groups/${group.id}/games/impostor/print`}
                    className="text-xs font-semibold text-rose-300 hover:text-rose-200"
                  >
                    Gerenciar / Imprimir QR Codes →
                  </Link>
                </div>
                {equipments.length === 0 ? (
                  <p className="text-xs text-zinc-400">
                    Nenhum equipamento cadastrado ainda — os 6 equipamentos padrão serão criados automaticamente ao abrir o lobby.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {equipments
                      .filter((e) => e.active)
                      .map((eq) => {
                        const checked = selectedEquipmentIds.includes(eq.id);
                        return (
                          <button
                            key={eq.id}
                            type="button"
                            onClick={() =>
                              setSelectedEquipmentIds((prev) =>
                                prev.includes(eq.id)
                                  ? prev.filter((id) => id !== eq.id)
                                  : [...prev, eq.id]
                              )
                            }
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                              checked
                                ? 'border-rose-400/50 bg-rose-500/20 text-rose-100'
                                : 'border-white/[0.1] bg-[#0B0B12] text-zinc-400'
                            }`}
                          >
                            {eq.name} ({eq.code})
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                {game && (
                  <button
                    type="button"
                    onClick={() => setCreatingMode(false)}
                    className="rounded-xl border border-white/[0.12] px-4 py-2.5 text-xs font-semibold text-zinc-300 cursor-pointer"
                  >
                    Voltar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={acting}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-6 py-3 text-sm font-extrabold text-white cursor-pointer"
                >
                  {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                  Abrir Lobby do Impostor
                </button>
              </div>
            </form>
          )}
        </section>
      ) : game.status === 'LOBBY' ? (
        /* ================= LOBBY ================= */
        <section className="rounded-3xl border border-rose-500/30 bg-[#14141F] p-5 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-[11px] font-bold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Lobby aberto
              </span>
              <h3 className="font-display text-2xl font-extrabold text-white mt-2">{game.name}</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                {game.impostorCount} impostor(es) • {game.equipments.length} equipamento(s) • Mínimo 5 jogadores
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isInLobby ? (
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleJoinLobby}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 text-sm font-extrabold text-black cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Entrar na partida
                </button>
              ) : (
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleLeaveLobby}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2.5 text-xs font-semibold text-zinc-200 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair do lobby
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0D0D15] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-bold text-zinc-200">
                  <Users className="h-4 w-4 text-rose-400" />
                  Jogadores no lobby ({game.players.length})
                </span>
                <span className="text-zinc-500">Mínimo: {Math.max(5, game.impostorCount * 2 + 1)}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {game.players.map((p) => (
                  <span
                    key={p.userId}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    <CrewmateAvatar userId={p.userId} alive={true} size="xs" />
                    {p.displayName}
                    {isAdmin && p.userId !== user?.id && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => handleRemoveLobbyPlayer(p.userId)}
                        className="text-rose-200/70 hover:text-white cursor-pointer"
                        title={`Remover ${p.displayName} do lobby`}
                        aria-label={`Remover ${p.displayName}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {isAdmin && (
                <div className="pt-2 border-t border-white/[0.07] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Modo Teste (Admin)
                    </span>
                    {game.players.length < Math.max(5, game.impostorCount * 2 + 1) && (
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() =>
                          handleAddTestPlayers({
                            count: Math.max(5, game.impostorCount * 2 + 1) - game.players.length,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-3 py-1.5 text-[11px] font-extrabold text-black cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Completar {Math.max(5, game.impostorCount * 2 + 1)} jogadores
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={testPlayerName}
                      onChange={(e) => setTestPlayerName(e.target.value)}
                      placeholder="Nome do jogador de teste (opcional)"
                      maxLength={80}
                      className="flex-1 rounded-xl border border-white/[0.1] bg-[#14141F] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500"
                    />
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() =>
                        handleAddTestPlayers(
                          testPlayerName.trim()
                            ? { displayName: testPlayerName.trim() }
                            : { count: 1 }
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-amber-200 cursor-pointer shrink-0"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      + Pessoa teste
                    </button>
                  </div>
                  <div>
                    <label
                      htmlFor="forceImpostorSelect"
                      className="block text-[11px] font-semibold text-zinc-400 mb-1"
                    >
                      Escolher Impostor (opcional — para testes)
                    </label>
                    <select
                      id="forceImpostorSelect"
                      value={forceImpostorUserId}
                      onChange={(e) =>
                        setForceImpostorUserId(e.target.value ? Number(e.target.value) : '')
                      }
                      className="w-full rounded-xl border border-white/[0.1] bg-[#14141F] px-3 py-1.5 text-xs text-white"
                    >
                      <option value="">Aleatório (Padrão)</option>
                      {game.players.map((p) => (
                        <option key={p.userId} value={p.userId}>
                          {p.displayName} {p.userId === user?.id ? '(Você)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#0D0D15] p-4 space-y-3">
              <span className="inline-flex items-center gap-2 text-xs font-bold text-zinc-200">
                <QrCode className="h-4 w-4 text-violet-400" />
                Equipamentos ativos ({game.equipments.length})
              </span>
              <div className="flex flex-wrap gap-2">
                {game.equipments.map((eq) => (
                  <span
                    key={eq.gameEquipmentId}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-xs text-zinc-200"
                  >
                    {eq.name} <span className="font-mono text-zinc-400">({eq.code})</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
              <button
                type="button"
                disabled={acting}
                onClick={handleCancelGame}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2.5 text-xs font-semibold text-rose-300 cursor-pointer"
              >
                <XCircle className="h-4 w-4" />
                Cancelar partida
              </button>
              <button
                type="button"
                disabled={acting || game.players.length < Math.max(5, game.impostorCount * 2 + 1)}
                onClick={handleStartGame}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-45 px-6 py-3 text-sm font-extrabold text-white cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                Iniciar partida e distribuir papéis
              </button>
            </div>
          )}
        </section>
      ) : (
        /* ================= ACTIVE OR FINISHED GAME ================= */
        <div className="space-y-4">
          {/* Private Role & Secret Word Card (only for participating players in non-cancelled games) */}
          {mySecret?.participating && game.status !== 'CANCELADA' && (
            <section
              className={`rounded-3xl border p-5 space-y-3 ${
                !mySecret.alive
                  ? 'border-zinc-700 bg-[#12121B]'
                  : showSecret && mySecret.role === 'IMPOSTOR'
                    ? 'border-rose-500/50 bg-gradient-to-r from-rose-950/60 to-[#18121E]'
                    : 'border-violet-500/35 bg-[#151424]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-violet-300" />
                  <h3 className="font-display text-base font-bold text-white">
                    Seu cartão secreto (Rodada de palavras #{mySecret.wordRound})
                  </h3>
                  {!mySecret.alive && (
                    <span className="rounded-full bg-rose-500/20 border border-rose-500/40 px-2.5 py-0.5 text-[11px] font-bold text-rose-200">
                      ELIMINADO
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  {showSecret ? 'Ocultar segredo' : 'Revelar meu papel e palavra'}
                </button>
              </div>

              {showSecret ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Seu papel
                    </p>
                    <p
                      className={`font-display text-2xl font-extrabold mt-1 ${
                        mySecret.role === 'IMPOSTOR' ? 'text-rose-400' : 'text-emerald-300'
                      }`}
                    >
                      {mySecret.role === 'IMPOSTOR' ? 'IMPOSTOR' : 'TRIPULANTE'}
                    </p>
                    <p className="text-xs text-zinc-400 mt-1">
                      {mySecret.role === 'IMPOSTOR'
                        ? 'Sabote equipamentos via QR Code usando sua palavra e infecte tripulantes sem ser descoberto.'
                        : 'Repare equipamentos sabotados e descubra quem são os impostores nas reuniões.'}
                    </p>
                    {mySecret.fellowImpostors.length > 0 && (
                      <p className="text-xs text-rose-300 mt-2">
                        Comparsas:{' '}
                        <strong>
                          {mySecret.fellowImpostors.map((f) => f.displayName).join(', ')}
                        </strong>
                      </p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-4 flex flex-col justify-center">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Sua palavra secreta atual
                    </p>
                    <p className="font-mono text-3xl font-extrabold tracking-widest text-amber-300 mt-1">
                      {mySecret.secretWord ?? '—'}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1.5">
                      {mySecret.alive
                        ? 'Memorize sua palavra. Mantenha a tela oculta perto de outros jogadores.'
                        : 'Jogadores eliminados não recebem novas palavras.'}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-400">
                  Toque em "Revelar meu papel e palavra" apenas quando ninguém estiver olhando sua tela.
                </p>
              )}
            </section>
          )}

          {/* BOTÃO DE REUNIÃO DE EMERGÊNCIA (para jogadores vivos em EM_ANDAMENTO) */}
          {game.status === 'EM_ANDAMENTO' && mySecret?.participating && mySecret.alive && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-950/45 to-[#161322] px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Megaphone className="h-5 w-5 text-amber-400 shrink-0" />
                <p className="text-xs sm:text-sm text-amber-100 font-medium">
                  Suspeita de alguém? Acione o botão para reunir a tripulação e votar!
                </p>
              </div>
              <button
                type="button"
                disabled={acting || emergencyCooldownLeft > 0}
                onClick={handleCallEmergencyMeeting}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-black shadow-lg cursor-pointer shrink-0"
              >
                <Megaphone className="h-4 w-4" />
                {emergencyCooldownLeft > 0
                  ? `Aguarde ${Math.floor(emergencyCooldownLeft / 60)}m ${String(emergencyCooldownLeft % 60).padStart(2, '0')}s`
                  : 'Pedir Reunião de Emergência'}
              </button>
            </div>
          )}

          {/* ALERTA DESTACADO DE EQUIPAMENTOS PREJUDICADOS / SABOTADOS */}
          {game.status === 'EM_ANDAMENTO' && sabotagedCount > 0 && (
            <section className="rounded-3xl border-2 border-rose-500/70 bg-gradient-to-r from-rose-950/75 via-rose-900/40 to-[#18121E] p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-6 w-6 text-rose-400 shrink-0 mt-0.5 animate-pulse" />
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                      Alerta de Emergência • {sabotagedCount} equipamento(s) precisam de reparo!
                    </p>
                    <p className="text-sm text-zinc-100">
                      Vá até o equipamento físico e leia o QR Code ou digite o código da etiqueta:
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-rose-500 hover:bg-rose-400 px-5 py-3 text-xs font-extrabold text-white shadow-lg cursor-pointer shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  Ler QR Code / Digitar
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {game.equipments
                  .filter((e) => e.status === 'SABOTADO')
                  .map((eq) => (
                    <span
                      key={eq.gameEquipmentId}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-extrabold text-rose-100"
                    >
                      <Wrench className="h-3.5 w-3.5 text-rose-300" />
                      {eq.name}
                    </span>
                  ))}
              </div>
            </section>
          )}

          {/* PHASE SPECIFIC BANNER */}
          {game.status === 'ELIMINACAO' && game.latestElimination && (
            <section className="rounded-3xl border-2 border-rose-500 bg-gradient-to-b from-rose-950/80 to-[#14141F] p-6 text-center space-y-3">
              <div className="flex justify-center">
                <CrewmateAvatar
                  userId={game.latestElimination.eliminatedUserId}
                  alive={false}
                  size="lg"
                  className="animate-bounce"
                />
              </div>
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-rose-300">
                Alerta de Eliminação
              </p>
              <h3 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
                {game.latestElimination.eliminatedDisplayName.toUpperCase()} FOI ELIMINADO!
              </h3>
              <p className="text-base text-zinc-200">
                Palavra utilizada:{' '}
                <strong className="font-mono text-amber-300 text-lg">
                  {game.latestElimination.usedWordText}
                </strong>
              </p>
              <p className="text-xs text-zinc-400">
                A reunião começa em <strong>{secondsLeft}s</strong>. Novas palavras serão distribuídas após este anúncio.
              </p>
            </section>
          )}

          {game.status === 'REUNIAO' && game.currentMeeting && (
            <section className="rounded-3xl border border-amber-400/40 bg-[#181523] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Reunião #{game.currentMeeting.meetingNumber} • Discussão
                  </p>
                  <h3 className="font-display text-2xl font-extrabold text-white">
                    Hora de debater quem é o Impostor!
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    As palavras dos jogadores vivos foram renovadas para a próxima rodada.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 font-display text-xl font-extrabold text-amber-200">
                  <Clock className="h-5 w-5" />
                  {secondsLeft}s
                </div>
              </div>
            </section>
          )}

          {game.status === 'VOTACAO' && game.currentMeeting && (
            <section className="rounded-3xl border border-fuchsia-400/45 bg-[#181326] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
                    Votação Secreta • {game.currentMeeting.votesCastCount}/
                    {game.currentMeeting.eligibleVotersCount} votos confirmados
                  </p>
                  <h3 className="font-display text-2xl font-extrabold text-white">
                    Quem deve ser expulso?
                  </h3>
                </div>
                <div className="inline-flex items-center gap-2 rounded-2xl border border-fuchsia-400/40 bg-fuchsia-500/15 px-4 py-2.5 font-display text-xl font-extrabold text-fuchsia-200">
                  <Clock className="h-5 w-5" />
                  {secondsLeft}s
                </div>
              </div>

              {!mySecret?.participating || !mySecret.alive ? (
                <p className="text-sm text-zinc-400">
                  Apenas jogadores vivos podem votar. Aguardando encerramento da votação...
                </p>
              ) : mySecret.hasVotedInCurrentMeeting ? (
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/15 p-4 flex items-center gap-2.5 text-sm font-bold text-emerald-200">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  Seu voto secreto foi registrado! Aguardando os demais jogadores...
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {game.players
                      .filter((p) => p.alive && (game.allowSelfVote || p.userId !== user?.id))
                      .map((p) => (
                        <button
                          key={p.userId}
                          type="button"
                          onClick={() => setSelectedVoteTarget(p.userId)}
                          className={`rounded-2xl border px-4 py-3 text-left font-bold text-sm transition-all cursor-pointer flex items-center gap-2.5 ${
                            selectedVoteTarget === p.userId
                              ? 'border-fuchsia-400 bg-fuchsia-500/25 text-white'
                              : 'border-white/[0.1] bg-[#0D0D15] text-zinc-200 hover:border-white/[0.25]'
                          }`}
                        >
                          <CrewmateAvatar userId={p.userId} alive={true} size="sm" />
                          {p.displayName}
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => setSelectedVoteTarget('SKIP')}
                      className={`rounded-2xl border px-4 py-3 text-left font-bold text-sm transition-all cursor-pointer ${
                        selectedVoteTarget === 'SKIP'
                          ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                          : 'border-white/[0.1] bg-[#0D0D15] text-zinc-300 hover:border-white/[0.25]'
                      }`}
                    >
                      Pular votação (ninguém)
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={acting || selectedVoteTarget === null}
                    onClick={handleCastVote}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-45 px-5 py-3.5 text-sm font-extrabold text-white cursor-pointer"
                  >
                    <Vote className="h-4 w-4" />
                    Confirmar voto secreto
                  </button>
                </div>
              )}
            </section>
          )}

          {game.status === 'RESULTADO_VOTACAO' && game.currentMeeting && (
            <section className="rounded-3xl border border-indigo-400/45 bg-[#151428] p-6 text-center space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-300">
                Resultado da Votação
              </p>
              {game.currentMeeting.ejectedDisplayName ? (
                <>
                  <h3 className="font-display text-3xl font-extrabold text-white">
                    {game.currentMeeting.ejectedDisplayName.toUpperCase()} FOI EXPULSO!
                  </h3>
                  <p className="text-base font-bold text-zinc-200">
                    Papel revelado:{' '}
                    <span
                      className={
                        game.currentMeeting.ejectedRole === 'IMPOSTOR'
                          ? 'text-rose-400'
                          : 'text-emerald-300'
                      }
                    >
                      {game.currentMeeting.ejectedRole}
                    </span>
                  </p>
                </>
              ) : (
                <h3 className="font-display text-2xl font-extrabold text-white">
                  {game.currentMeeting.wasTie
                    ? 'Empate! Ninguém foi expulso.'
                    : 'Votação pulada — ninguém foi expulso.'}
                </h3>
              )}
              <p className="text-xs text-zinc-400">
                Retornando à partida em <strong>{secondsLeft}s</strong>...
              </p>
            </section>
          )}

          {game.status === 'CANCELADA' && (
            <section className="rounded-3xl border border-white/[0.12] bg-[#14141F] p-6 sm:p-8 text-center space-y-4">
              <XCircle className="h-12 w-12 text-zinc-400 mx-auto" />
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-zinc-400">
                Partida Cancelada
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                Esta partida foi encerrada
              </h3>
              <p className="text-sm text-zinc-400">
                {isAdmin
                  ? 'Clique abaixo para abrir um novo lobby de Impostor com os equipamentos do grupo.'
                  : 'Aguarde o administrador abrir uma nova partida de Impostor.'}
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setCreatingMode(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-6 py-3 text-sm font-extrabold text-white cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Criar nova partida
                </button>
              )}
            </section>
          )}

          {game.status === 'FINALIZADA' && (
            <section className="rounded-3xl border border-amber-400/45 bg-gradient-to-b from-amber-950/35 to-[#14141F] p-6 sm:p-8 text-center space-y-4">
              <Trophy className="h-12 w-12 text-amber-300 mx-auto" />
              <p className="text-xs font-bold uppercase tracking-[0.25em] text-amber-300">
                Fim de Partida
              </p>
              <h3 className="font-display text-3xl font-extrabold text-white">
                {game.winnerTeam === 'TRIPULANTES'
                  ? 'VITÓRIA DOS TRIPULANTES!'
                  : 'VITÓRIA DOS IMPOSTORES!'}
              </h3>
              {game.winnerReason && <p className="text-sm text-zinc-300">{game.winnerReason}</p>}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setCreatingMode(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-6 py-3 text-sm font-extrabold text-white cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Nova partida
                </button>
              )}
            </section>
          )}

          {/* Admin Phase Controls */}
          {isAdmin && isActiveGame && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#12121D] px-4 py-3">
              <span className="text-xs text-zinc-400">
                Controles do Administrador{' '}
                {secondsLeft > 0 ? `• Fase atual: ${secondsLeft}s restantes` : ''}
              </span>
              <div className="flex items-center gap-2">
                {game.status !== 'EM_ANDAMENTO' && (
                  <button
                    type="button"
                    disabled={acting}
                    onClick={handleAdvancePhase}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    Avançar fase agora
                  </button>
                )}
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleCancelGame}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3.5 py-2 text-xs font-semibold text-rose-300 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancelar partida
                </button>
              </div>
            </div>
          )}

          {/* Equipments + Players + Public Events */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Equipments Status */}
            <section className="lg:col-span-7 rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-rose-400" />
                  Equipamentos ({game.equipments.length})
                </h3>
                <div className="flex items-center gap-2">
                  {sabotagedCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/40 px-2.5 py-0.5 text-[11px] font-bold text-rose-200 animate-pulse">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {sabotagedCount} sabotado(s)
                    </span>
                  )}
                  {game.status === 'EM_ANDAMENTO' && (
                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Ler QR / Código
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {game.equipments.map((eq) => {
                  const sabotaged = eq.status === 'SABOTADO';
                  return (
                    <div
                      key={eq.gameEquipmentId}
                      className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2 ${
                        sabotaged
                          ? 'border-rose-500/55 bg-rose-500/15'
                          : 'border-white/[0.07] bg-[#0D0D15]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{eq.name}</p>
                        <p className="text-[11px] text-zinc-400">
                          {sabotaged ? 'Escaneie a etiqueta física' : 'Sistema normal'}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shrink-0 ${
                          sabotaged
                            ? 'bg-rose-500 text-white'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {sabotaged ? 'SABOTADO' : 'OPERACIONAL'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Players + Public Events */}
            <section className="lg:col-span-5 space-y-4">
              <div className="rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                    <Users className="h-4 w-4 text-violet-400" />
                    Participantes ({game.players.filter((p) => p.alive).length}/{game.players.length} vivos)
                  </h3>
                  {mySecret?.role === 'IMPOSTOR' &&
                    mySecret.canInfectNow &&
                    (game.status === 'DISTRIBUINDO_PAPEIS' || game.status === 'EM_ANDAMENTO') && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-400/40 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-200">
                        <Biohazard className="h-3 w-3" />
                        Infectar ({mySecret.infectedCountThisRound}/{mySecret.maxInfectedWords})
                      </span>
                    )}
                </div>
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {game.players.map((p) => {
                    const canInfectThisPlayer = Boolean(
                      mySecret?.role === 'IMPOSTOR' &&
                        mySecret.canInfectNow &&
                        (game.status === 'DISTRIBUINDO_PAPEIS' || game.status === 'EM_ANDAMENTO') &&
                        p.alive &&
                        p.userId !== user?.id &&
                        !mySecret.fellowImpostors.some((f) => f.userId === p.userId)
                    );
                    return (
                      <div
                        key={p.userId}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          p.alive
                            ? 'border-white/[0.06] bg-[#0D0D15]'
                            : 'border-rose-500/20 bg-rose-950/20 opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CrewmateAvatar userId={p.userId} alive={p.alive} size="xs" />
                          <span className={`font-bold truncate ${p.alive ? 'text-white' : 'text-zinc-400 line-through'}`}>
                            {p.displayName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canInfectThisPlayer && (
                            <button
                              type="button"
                              disabled={acting}
                              onClick={() => handleInfect(p.userId, p.displayName)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-500/25 hover:bg-rose-500/40 disabled:opacity-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-100 cursor-pointer"
                            >
                              <Biohazard className="h-3 w-3" />
                              Infectar
                            </button>
                          )}
                          {p.revealedRole && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                                p.revealedRole === 'IMPOSTOR'
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : 'bg-emerald-500/20 text-emerald-200'
                              }`}
                            >
                              {p.revealedRole}
                            </span>
                          )}
                          <span className={p.alive ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                            {p.alive ? 'Vivo' : 'Eliminado'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-2.5">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-400">
                  Eventos públicos recentes
                </h3>
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {game.recentEvents.length === 0 ? (
                    <p className="text-xs text-zinc-500">Nenhum evento ainda.</p>
                  ) : (
                    game.recentEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-xl bg-[#0D0D15] border border-white/[0.05] px-3 py-2 text-xs text-zinc-300"
                      >
                        {ev.summary}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onEquipmentCodeDetected={(code) => {
          setScannerOpen(false);
          navigate(`/equipamento/${encodeURIComponent(code)}`);
        }}
      />
    </div>
  );
}
