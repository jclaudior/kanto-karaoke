import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Crown,
  Gamepad2,
  KeyRound,
  Loader2,
  LogOut,
  MessageSquare,
  Palette,
  Pencil,
  Play,
  Printer,
  Send,
  Shield,
  SkipForward,
  Sparkles,
  Trophy,
  Tv,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { GarticCanvas } from '../components/GarticCanvas';
import { useGroupContext } from '../components/GroupLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useGarticRealtime } from '../hooks/useGarticRealtime';
import type { DrawingStroke, GarticRealtimeEvent, GarticState } from '../types/api';

export function GamesPage() {
  const { group, tvControl, activeGame, toggleShowGamesOnTv, toggleGameSoundOnTv } = useGroupContext();
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = group.myRole === 'ADMIN';

  const [gartic, setGartic] = useState<GarticState | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  const [totalRounds, setTotalRounds] = useState(3);
  const [roundDurationSeconds, setRoundDurationSeconds] = useState(80);
  const [guessText, setGuessText] = useState('');
  const [sendingGuess, setSendingGuess] = useState(false);
  const [closeFeedback, setCloseFeedback] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const loadState = useCallback(async () => {
    try {
      const state = await api.gartic.getState(group.id);
      setGartic(state);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao carregar a Sala de Games.', 'error');
    } finally {
      setLoading(false);
    }
  }, [group.id, notify]);

  useEffect(() => {
    setLoading(true);
    loadState();
  }, [loadState]);

  // Independent WebSocket for KANTO Gartic (/topic/groups/{groupId}/gartic)
  const handleGarticEvent = useCallback(
    (event: GarticRealtimeEvent) => {
      if (event.type === 'STATE_UPDATED' && event.state) {
        const next = event.state;
        setGartic((prev) => {
          // Preserve secretWord if I'm still the drawer of the same round, or refetch below
          const sameDrawerTurn =
            prev &&
            prev.status === 'DRAWING' &&
            next.status === 'DRAWING' &&
            prev.roundNumber === next.roundNumber &&
            prev.drawerUserId === next.drawerUserId &&
            prev.drawerUserId === user?.id;
          return {
            ...next,
            secretWord: sameDrawerTurn ? prev.secretWord : next.secretWord,
          };
        });

        // If I just became the drawer on a new turn, fetch my secret word securely via HTTP
        if (next.status === 'DRAWING' && next.drawerUserId === user?.id && !next.secretWord) {
          api.gartic
            .getState(group.id)
            .then((personalState) => setGartic(personalState))
            .catch(() => {});
        }
      } else if (event.type === 'STROKE_ADDED' && event.stroke) {
        const stroke = event.stroke;
        setGartic((prev) => {
          if (!prev) return prev;
          if (prev.strokes.some((s) => s.id === stroke.id)) return prev;
          return { ...prev, strokes: [...prev.strokes, stroke] };
        });
      } else if (event.type === 'GUESS_ADDED' && event.guess) {
        const guess = event.guess;
        setGartic((prev) => {
          if (!prev) return prev;
          if (prev.guesses.some((g) => g.id === guess.id)) return prev;
          return { ...prev, guesses: [...prev.guesses.slice(-44), guess] };
        });
      }
    },
    [group.id, user?.id]
  );

  useGarticRealtime({
    groupId: group.id,
    onEvent: handleGarticEvent,
    onReconnected: () => {
      loadState().catch(() => {});
    },
  });

  // Countdown ticker
  useEffect(() => {
    const update = () => {
      if (!gartic?.roundEndsAtEpochMs) {
        setSecondsLeft(0);
        return;
      }
      setSecondsLeft(Math.max(0, Math.ceil((gartic.roundEndsAtEpochMs - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [gartic?.roundEndsAtEpochMs]);

  const handleJoinOrCreate = async () => {
    setActing(true);
    try {
      const next = await api.gartic.join(group.id);
      setGartic(next);
      notify(
        next.status === 'LOBBY'
          ? 'Partida pronta! A sala já aparece na TV!'
          : 'Você entrou na partida de KANTO Gartic!',
        'success'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao entrar na partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleLeave = async () => {
    setActing(true);
    try {
      const next = await api.gartic.leave(group.id);
      setGartic(next);
      notify('Você saiu da partida.', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao sair da partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleStartMatch = async () => {
    setActing(true);
    try {
      const next = await api.gartic.start(group.id, { totalRounds, roundDurationSeconds });
      setGartic(next);
      notify('Partida iniciada na TV! Bom jogo!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível iniciar a partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleCommitStroke = useCallback(
    (stroke: DrawingStroke) => {
      // Optimistic local append for instant feel on touch devices
      setGartic((prev) => (prev ? { ...prev, strokes: [...prev.strokes, stroke] } : prev));
      api.gartic.addStroke(group.id, stroke).catch(() => {
        loadState().catch(() => {});
      });
    },
    [group.id, loadState]
  );

  const handleUndo = async () => {
    try {
      const next = await api.gartic.undo(group.id);
      setGartic(next);
    } catch {
      // ignore
    }
  };

  const handleClear = async () => {
    try {
      const next = await api.gartic.clear(group.id);
      setGartic(next);
    } catch {
      // ignore
    }
  };

  const handleSkipTurn = async () => {
    setActing(true);
    try {
      const next = await api.gartic.skip(group.id);
      setGartic(next);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao pular rodada.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleEndMatch = async () => {
    setActing(true);
    try {
      const next = await api.gartic.end(group.id);
      setGartic(next);
      notify('Partida encerrada. A TV voltou para a música!', 'info');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao encerrar partida.', 'error');
    } finally {
      setActing(false);
    }
  };

  const handleSubmitGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = guessText.trim();
    if (!cleaned) return;
    setSendingGuess(true);
    setCloseFeedback(null);
    try {
      const res = await api.gartic.guess(group.id, cleaned);
      setGartic(res.state);
      setGuessText('');
      if (res.outcome === 'CORRECT') {
        notify(res.feedback ?? 'Você acertou!', 'success');
      } else if (res.outcome === 'CLOSE') {
        setCloseFeedback(res.feedback ?? 'Quase! Você chegou muito perto!');
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível enviar o palpite.', 'error');
    } finally {
      setSendingGuess(false);
    }
  };

  const myPlayer = gartic?.players.find((p) => p.userId === user?.id) ?? null;
  const isHost = Boolean(gartic && user && gartic.hostUserId === user.id);
  const canManage = isHost || isAdmin;
  const isMyTurnToDraw = Boolean(
    gartic && user && gartic.status === 'DRAWING' && gartic.drawerUserId === user.id
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-2">
            <Gamepad2 className="h-3.5 w-3.5" />
            Jogo ao vivo na TV
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Sala de Games
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Enquanto a música toca, a diversão continua.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={toggleShowGamesOnTv}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tvControl.showGamesOnTv
                ? 'border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                : 'border-zinc-600/40 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300'
            }`}
            title="Alternar se os jogos aparecem na Tela da TV"
          >
            <Tv className="h-4 w-4" />
            {tvControl.showGamesOnTv ? 'Jogos na TV: Ligado' : 'Jogos na TV: Desligado'}
          </button>

          <button
            type="button"
            onClick={toggleGameSoundOnTv}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              tvControl.gameSoundEnabled !== false
                ? 'border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200'
                : 'border-zinc-600/40 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300'
            }`}
            title="Ligar ou desligar os efeitos sonoros dos jogos na TV"
          >
            {tvControl.gameSoundEnabled !== false ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            {tvControl.gameSoundEnabled !== false ? 'Som jogos TV: Ligado' : 'Som jogos TV: Mudo'}
          </button>

          <Link
            to={`/tv/${group.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 px-3.5 py-2 text-xs font-semibold text-fuchsia-200 transition-colors"
          >
            <Tv className="h-4 w-4" />
            Abrir Tela da TV
          </Link>
        </div>
      </div>

      {loading || !gartic ? (
        <div className="rounded-3xl border border-white/[0.08] bg-[#14141F] py-14 flex flex-col items-center justify-center gap-3 text-zinc-400">
          <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
          <p className="text-sm">Conectando à Sala de Games...</p>
        </div>
      ) : gartic.status === 'IDLE' ? (
        <div className="space-y-5">
          {activeGame.hasActiveGame && activeGame.activeGame !== 'GARTIC' && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/15 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  Sala aberta agora: {activeGame.activeGameLabel}
                </p>
                <p className="text-sm text-zinc-100">
                  {activeGame.message} Encerre a sala atual antes de abrir outro jogo.
                </p>
              </div>
              <Link
                to={
                  activeGame.activeGame === 'PASSWORD'
                    ? `/groups/${group.id}/games/password`
                    : `/groups/${group.id}/games/impostor`
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2.5 text-xs font-extrabold text-black shrink-0"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Ir para {activeGame.activeGameLabel}
              </Link>
            </div>
          )}

          {/* ================= IDLE: Card do KANTO Gartic ================= */}
          <section className="rounded-3xl border border-white/[0.09] bg-[#14141F] overflow-hidden shadow-2xl shadow-black/40">
          <div className="relative bg-gradient-to-r from-[#0C4A6E] via-[#1D4ED8] to-[#0284C7] px-6 py-7 overflow-hidden">
            <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-amber-400/20 blur-2xl" />
            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-lg shrink-0">
                  <div className="relative flex items-center justify-center">
                    <Palette className="h-8 w-8 text-amber-300" />
                    <Pencil className="h-4 w-4 text-white absolute -bottom-1 -right-1" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-2xl font-extrabold text-white">Gartic</h3>
                    <span className="rounded-full bg-emerald-400/25 border border-emerald-300/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                      Disponível
                    </span>
                  </div>
                  <p className="text-sm text-sky-100/90 mt-1">
                    Desenhe, adivinhe e divirta-se com o grupo.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={acting || (activeGame.hasActiveGame && activeGame.activeGame !== 'GARTIC')}
                onClick={handleJoinOrCreate}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed px-6 py-3.5 text-sm font-extrabold text-black shadow-xl transition-colors cursor-pointer shrink-0"
                title={
                  activeGame.hasActiveGame && activeGame.activeGame !== 'GARTIC'
                    ? `Encerre a sala de ${activeGame.activeGameLabel} primeiro`
                    : undefined
                }
              >
                {acting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                {activeGame.hasActiveGame && activeGame.activeGame !== 'GARTIC'
                  ? 'Outro jogo aberto'
                  : 'Criar partida na TV'}
              </button>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-zinc-300">
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">1. Aparece na TV</p>
              <p className="text-zinc-400">
                Ao criar a partida, o quadro de desenho e o placar aparecem automaticamente na TV enquanto a música continua tocando!
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">2. Desenhe no celular</p>
              <p className="text-zinc-400">
                Na sua vez, você recebe a palavra secreta e desenha com o dedo na tela — o traço sai ao vivo na TV.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">3. Adivinhe e pontue</p>
              <p className="text-zinc-400">
                Os outros participantes escrevem o que acham que é o desenho. Quem acerta mais rápido ganha mais pontos!
              </p>
            </div>
          </div>
        </section>

        {/* ================= PASSWORD CARD ================= */}
        <section className="rounded-3xl border border-violet-500/25 bg-[#14141F] overflow-hidden shadow-2xl shadow-black/40">
          <div className="relative bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#9333EA] px-6 py-7 overflow-hidden">
            <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-fuchsia-400/25 blur-2xl" />
            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-lg shrink-0">
                  <KeyRound className="h-8 w-8 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-2xl font-extrabold text-white">Password</h3>
                    <span className="rounded-full bg-emerald-400/25 border border-emerald-300/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                      Disponível
                    </span>
                  </div>
                  <p className="text-sm text-violet-100/90 mt-1">
                    Duas duplas, cartas de 4 palavras e dicas verbais com placar ao vivo.
                  </p>
                </div>
              </div>

              {activeGame.hasActiveGame && activeGame.activeGame !== 'PASSWORD' ? (
                <span className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/15 border border-white/20 px-5 py-3 text-xs font-extrabold text-white/80 shrink-0">
                  Outro jogo aberto ({activeGame.activeGameLabel})
                </span>
              ) : (
                <Link
                  to={`/groups/${group.id}/games/password`}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white hover:bg-violet-50 px-6 py-3.5 text-sm font-extrabold text-[#4C1D95] shadow-xl transition-colors shrink-0"
                >
                  <Play className="h-4 w-4 fill-current" />
                  {activeGame.activeGame === 'PASSWORD' ? 'Entrar no Password' : 'Jogar Password'}
                </Link>
              )}
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-zinc-300">
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">1. Forme duas duplas</p>
              <p className="text-zinc-400">
                Escolha 4 participantes do grupo e defina quantas cartas cada dupla vai jogar.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">2. Cartas secretas (4 palavras)</p>
              <p className="text-zinc-400">
                Apenas quem dá as dicas vê as palavras no celular e marca cada acerto (+1 ponto).
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">3. Placar transparente</p>
              <p className="text-zinc-400">
                Qualquer participante do grupo pode reverter uma marcação incorreta em tempo real.
              </p>
            </div>
          </div>
        </section>

        {/* ================= IMPOSTOR CARD ================= */}
        <section className="rounded-3xl border border-rose-500/25 bg-[#14141F] overflow-hidden shadow-2xl shadow-black/40">
          <div className="relative bg-gradient-to-r from-[#881337] via-[#BE123C] to-[#E11D48] px-6 py-7 overflow-hidden">
            <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-amber-300/20 blur-2xl" />
            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shadow-lg shrink-0">
                  <Shield className="h-8 w-8 text-amber-300" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-2xl font-extrabold text-white">Impostor</h3>
                    <span className="rounded-full bg-emerald-400/25 border border-emerald-300/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                      Disponível
                    </span>
                  </div>
                  <p className="text-sm text-rose-100/90 mt-1">
                    Dedução social presencial com palavras secretas, sabotagens e QR Codes físicos.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isAdmin && (
                  <Link
                    to={`/groups/${group.id}/games/impostor/print`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/30 bg-black/25 hover:bg-black/40 px-4 py-3 text-xs font-extrabold text-white transition-colors"
                  >
                    <Printer className="h-4 w-4" />
                    Etiquetas NIIMBOT
                  </Link>
                )}
                {activeGame.hasActiveGame && activeGame.activeGame !== 'IMPOSTOR' ? (
                  <span className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/15 border border-white/20 px-5 py-3 text-xs font-extrabold text-white/80">
                    Outro jogo aberto ({activeGame.activeGameLabel})
                  </span>
                ) : (
                  <Link
                    to={`/groups/${group.id}/games/impostor`}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white hover:bg-rose-50 px-6 py-3.5 text-sm font-extrabold text-[#9F1239] shadow-xl transition-colors"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {activeGame.activeGame === 'IMPOSTOR' ? 'Entrar no Impostor' : 'Jogar Impostor'}
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-zinc-300">
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">1. Papéis e palavras secretas</p>
              <p className="text-zinc-400">
                Tripulantes e Impostores recebem palavras individuais; impostores podem infectar palavras inocentes.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">2. Equipamentos físicos via QR</p>
              <p className="text-zinc-400">
                Escaneie etiquetas 50×30mm impressas na NIIMBOT B1 para reparar falhas ou programar sabotagens.
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#10101A] p-4 space-y-1">
              <p className="font-bold text-white">3. Reuniões e votação secreta</p>
              <p className="text-zinc-400">
                Anúncios ao vivo na TV sem revelar o dono da palavra, mantendo a música tocando o tempo todo.
              </p>
            </div>
          </div>
        </section>
        </div>
      ) : gartic.status === 'LOBBY' ? (
        /* ================= LOBBY ================= */
        <section className="rounded-3xl border border-sky-500/30 bg-[#141624] p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-[11px] font-bold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Sala aberta na TV!
              </span>
              <h3 className="font-display text-2xl font-extrabold text-white mt-2">
                KANTO Gartic — Aguardando jogadores
              </h3>
              <p className="text-sm text-zinc-400 mt-0.5">
                Todos do grupo podem entrar pelo celular na aba Sala de Games.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!myPlayer ? (
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleJoinOrCreate}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-3 text-sm font-extrabold text-black cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Entrar na partida
                </button>
              ) : (
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleLeave}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2.5 text-xs font-semibold text-zinc-200 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair da sala
                </button>
              )}
            </div>
          </div>

          {/* Players List */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0D101B] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-bold text-zinc-200">
                <Users className="h-4 w-4 text-sky-400" />
                Jogadores prontos ({gartic.players.length})
              </span>
              <span className="text-zinc-500">Mínimo recomendado: 2 jogadores</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {gartic.players.map((p) => (
                <span
                  key={p.userId}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-white"
                >
                  {p.isHost && <Crown className="h-3.5 w-3.5 text-amber-300" />}
                  {p.displayName}
                </span>
              ))}
            </div>
          </div>

          {/* Host / Admin Start Controls */}
          {canManage && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#0F1322] p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="garticRounds" className="block text-xs font-semibold text-zinc-400 mb-1.5">
                    Número de rodadas
                  </label>
                  <select
                    id="garticRounds"
                    value={totalRounds}
                    onChange={(e) => setTotalRounds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#090B12] px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value={2}>2 rodadas</option>
                    <option value={3}>3 rodadas (Padrão)</option>
                    <option value={5}>5 rodadas</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="garticDuration" className="block text-xs font-semibold text-zinc-400 mb-1.5">
                    Tempo por desenho
                  </label>
                  <select
                    id="garticDuration"
                    value={roundDurationSeconds}
                    onChange={(e) => setRoundDurationSeconds(Number(e.target.value))}
                    className="w-full rounded-xl border border-white/[0.12] bg-[#090B12] px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value={60}>60 segundos</option>
                    <option value={80}>80 segundos (Padrão)</option>
                    <option value={100}>100 segundos</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleEndMatch}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2.5 text-xs font-semibold text-rose-300 cursor-pointer"
                >
                  <XCircle className="h-4 w-4" />
                  Cancelar partida
                </button>
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleStartMatch}
                  className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-6 py-3 text-sm font-extrabold text-black cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Começar jogo na TV
                </button>
              </div>
            </div>
          )}
        </section>
      ) : gartic.status === 'DRAWING' || gartic.status === 'ROUND_END' ? (
        /* ================= ACTIVE GAME (DRAWING / ROUND_END) ================= */
        <div className="space-y-4">
          {/* Status / Word / Timer Bar */}
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isMyTurnToDraw
                ? 'border-amber-400/45 bg-amber-500/10'
                : 'border-sky-500/30 bg-[#141726]'
            }`}
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-sky-300">
                  Rodada {gartic.roundNumber}/{gartic.totalRounds}
                </span>
                {gartic.category && (
                  <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                    {gartic.category}
                  </span>
                )}
              </div>

              {gartic.status === 'ROUND_END' ? (
                <p className="font-display text-lg font-extrabold text-emerald-300">
                  A palavra era: {gartic.revealedWord}
                </p>
              ) : isMyTurnToDraw ? (
                <div>
                  <p className="text-xs font-semibold text-amber-200">Sua vez de desenhar! Desenhe:</p>
                  <p className="font-display text-2xl font-extrabold text-white tracking-wide">
                    {gartic.secretWord ?? 'Carregando palavra...'}
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs text-zinc-400">
                    <strong className="text-amber-300">{gartic.drawerDisplayName}</strong> está desenhando
                  </p>
                  <p className="font-mono text-lg sm:text-xl font-extrabold tracking-[0.18em] text-white mt-0.5">
                    {gartic.wordHint}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-display text-base font-extrabold ${
                  secondsLeft <= 15 && gartic.status === 'DRAWING'
                    ? 'border-rose-500/50 bg-rose-500/20 text-rose-200'
                    : 'border-sky-500/35 bg-sky-500/15 text-sky-200'
                }`}
              >
                <Clock className="h-4 w-4" />
                {secondsLeft}s
              </div>

              {(isMyTurnToDraw || canManage) && (
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleSkipTurn}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-xs font-semibold text-zinc-200 cursor-pointer"
                  title="Pular para a próxima vez"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Pular
                </button>
              )}

              {canManage && (
                <button
                  type="button"
                  disabled={acting}
                  onClick={handleEndMatch}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-300 cursor-pointer"
                  title="Encerrar partida e voltar TV para Playlist"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Encerrar
                </button>
              )}
            </div>
          </div>

          {/* Drawing Board (Interactive for drawer, live view for guessers) */}
          <GarticCanvas
            strokes={gartic.strokes}
            interactive={isMyTurnToDraw && gartic.status === 'DRAWING'}
            onCommitStroke={handleCommitStroke}
            onUndo={handleUndo}
            onClear={handleClear}
          />

          {/* Guess Input (for non-drawers during DRAWING) */}
          {!isMyTurnToDraw && gartic.status === 'DRAWING' && (
            <div className="space-y-2">
              {myPlayer?.guessedThisRound ? (
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-3.5 flex items-center gap-2.5 text-sm font-bold text-emerald-200">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  Você acertou! Aguarde os outros jogadores terminarem a rodada.
                </div>
              ) : (
                <form onSubmit={handleSubmitGuess} className="flex gap-2">
                  <input
                    type="text"
                    value={guessText}
                    onChange={(e) => {
                      setGuessText(e.target.value);
                      if (closeFeedback) setCloseFeedback(null);
                    }}
                    placeholder="O que é o desenho? Digite seu palpite..."
                    autoComplete="off"
                    className="flex-1 rounded-2xl border border-white/[0.14] bg-[#121420] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingGuess || !guessText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-5 py-3 text-sm font-extrabold text-black cursor-pointer shrink-0"
                  >
                    <Send className="h-4 w-4" />
                    Enviar
                  </button>
                </form>
              )}

              {closeFeedback && (
                <p className="text-xs font-bold text-amber-300 px-1">{closeFeedback}</p>
              )}
            </div>
          )}

          {/* Live Guesses + Compact Scoreboard */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/[0.08] bg-[#141420] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                <MessageSquare className="h-4 w-4" />
                Palpites ao vivo
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 flex flex-col-reverse">
                {gartic.guesses.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4 text-center">Nenhum palpite enviado ainda.</p>
                ) : (
                  [...gartic.guesses].reverse().map((g) => (
                    <div
                      key={g.id}
                      className={`rounded-xl px-3 py-1.5 text-xs ${
                        g.kind === 'CORRECT'
                          ? 'bg-emerald-500/20 border border-emerald-500/30 text-emerald-200 font-bold'
                          : g.kind === 'SYSTEM'
                            ? 'bg-sky-500/10 text-sky-200 font-medium'
                            : 'bg-white/[0.04] text-zinc-200'
                      }`}
                    >
                      {g.kind === 'GUESS' ? (
                        <>
                          <strong className="text-white">{g.displayName}:</strong> {g.text}
                        </>
                      ) : (
                        g.text
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#141420] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Trophy className="h-4 w-4" />
                Placar ({gartic.players.length})
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {gartic.players.map((p, idx) => (
                  <div
                    key={p.userId}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs border ${
                      p.isDrawer
                        ? 'border-amber-400/35 bg-amber-400/10'
                        : p.guessedThisRound
                          ? 'border-emerald-500/35 bg-emerald-500/15'
                          : 'border-white/[0.05] bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-zinc-400">{idx + 1}º</span>
                      <span className="font-semibold text-white truncate">{p.displayName}</span>
                      {p.isDrawer && <span className="text-[10px] text-amber-300 font-bold">🎨</span>}
                      {p.guessedThisRound && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>
                    <span className="font-display font-extrabold text-sky-300">{p.score} pts</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ================= FINISHED PODIUM ================= */
        <section className="rounded-3xl border border-amber-400/35 bg-[#141624] p-6 sm:p-8 text-center space-y-6">
          <div className="h-16 w-16 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center mx-auto">
            <Trophy className="h-8 w-8 text-amber-300" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Fim de jogo!</p>
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {gartic.winnerDisplayName
                ? `Vitória de ${gartic.winnerDisplayName}!`
                : 'Partida finalizada!'}
            </h3>
          </div>

          <div className="max-w-md mx-auto space-y-2">
            {gartic.players.map((p, idx) => (
              <div
                key={p.userId}
                className={`flex items-center justify-between rounded-2xl px-4 py-3 border ${
                  idx === 0
                    ? 'border-amber-400/45 bg-amber-400/15'
                    : 'border-white/[0.07] bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="font-bold text-amber-300">
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`}
                  </span>
                  <span className="font-bold text-white">{p.displayName}</span>
                </div>
                <span className="font-display font-extrabold text-sky-300">{p.score} pts</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={acting}
              onClick={handleJoinOrCreate}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-5 py-3 text-sm font-extrabold text-black cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Nova partida
            </button>
            {canManage && (
              <button
                type="button"
                disabled={acting}
                onClick={handleEndMatch}
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] px-5 py-3 text-sm font-semibold text-zinc-200 cursor-pointer"
              >
                Voltar TV para Playlist
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
