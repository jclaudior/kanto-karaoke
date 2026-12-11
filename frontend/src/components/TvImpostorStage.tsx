import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Music4,
  Shield,
  Skull,
  Trophy,
  Users,
  Vote,
  Wrench,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { GroupDetail, QueueItem } from '../types/api';
import type { ImpostorPublicGameState } from '../types/impostor';
import { BrandLogo } from './BrandLogo';
import { EqualizerBars } from './EqualizerBars';

interface TvImpostorStageProps {
  group: GroupDetail;
  game: ImpostorPublicGameState;
  currentSong: QueueItem | null;
  shareUrl: string;
  onDismiss: () => void;
}

/**
 * Modo TV do Impostor — exibe anúncios, cronômetros, status dos equipamentos,
 * eliminações (SEM dono da palavra), votações e resultado final, mantendo o
 * player de música montado e tocando normalmente em segundo plano.
 */
export function TvImpostorStage({
  group,
  game,
  currentSong,
  shareUrl,
  onDismiss,
}: TvImpostorStageProps) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const update = () => {
      if (!game.phaseEndsAt) {
        setSecondsLeft(0);
        return;
      }
      const ms = new Date(game.phaseEndsAt).getTime() - Date.now();
      setSecondsLeft(Math.max(0, Math.ceil(ms / 1000)));
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [game.phaseEndsAt]);

  const alivePlayers = game.players.filter((p) => p.alive);
  const sabotagedEquipments = game.equipments.filter((e) => e.status === 'SABOTADO');

  return (
    <div className="fixed inset-0 z-40 bg-[#07070D]/95 backdrop-blur-md text-white flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="px-6 py-4 border-b border-white/[0.08] bg-[#0D0D18]/90 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <BrandLogo size="sm" />
          <div className="h-6 w-px bg-white/10" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-rose-500/20 border border-rose-400/40 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-rose-200">
                KANTO IMPOSTOR
              </span>
              <span className="text-xs font-semibold text-zinc-400 truncate">{group.name}</span>
            </div>
            <h1 className="font-display text-lg font-extrabold text-white truncate">{game.name}</h1>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {secondsLeft > 0 && (
            <div className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/45 bg-amber-500/20 px-4 py-2 font-display text-xl font-extrabold text-amber-200">
              <Clock className="h-5 w-5" />
              {secondsLeft}s
            </div>
          )}

          {currentSong && (
            <div className="hidden lg:flex items-center gap-2.5 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 max-w-xs">
              <EqualizerBars />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1">
                  <Music4 className="h-3 w-3" />
                  Música tocando
                </p>
                <p className="text-xs font-semibold text-white truncate">{currentSong.title}</p>
              </div>
            </div>
          )}

          {(game.status === 'FINALIZADA' || game.status === 'CANCELADA') && (
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
              Fechar
            </button>
          )}
        </div>
      </header>

      {/* Main TV Stage */}
      <main className="flex-1 min-h-0 p-6 flex flex-col justify-center overflow-hidden">
        {game.status === 'ELIMINACAO' && game.latestElimination ? (
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <Skull className="h-24 w-24 text-rose-500 mx-auto animate-bounce" />
            <p className="text-sm font-extrabold uppercase tracking-[0.35em] text-rose-300">
              Eliminação Detectada
            </p>
            <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white tracking-tight">
              {game.latestElimination.eliminatedDisplayName.toUpperCase()} FOI ELIMINADO!
            </h2>
            <div className="inline-flex items-center gap-3 rounded-3xl border border-amber-400/45 bg-amber-500/15 px-8 py-4">
              <span className="text-lg text-zinc-300">Palavra utilizada:</span>
              <span className="font-mono text-3xl sm:text-4xl font-extrabold tracking-widest text-amber-300">
                {game.latestElimination.usedWordText}
              </span>
            </div>
            <p className="text-lg text-zinc-400">
              Reunião de emergência iniciando em <strong className="text-white">{secondsLeft}s</strong>...
            </p>
          </div>
        ) : game.status === 'RESULTADO_VOTACAO' && game.currentMeeting ? (
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <Vote className="h-20 w-20 text-indigo-400 mx-auto" />
            <p className="text-sm font-extrabold uppercase tracking-[0.3em] text-indigo-300">
              Resultado da Votação
            </p>
            {game.currentMeeting.ejectedDisplayName ? (
              <>
                <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white">
                  {game.currentMeeting.ejectedDisplayName.toUpperCase()} FOI EXPULSO!
                </h2>
                <p className="text-2xl font-bold text-zinc-200">
                  Papel revelado:{' '}
                  <span
                    className={
                      game.currentMeeting.ejectedRole === 'IMPOSTOR'
                        ? 'text-rose-400 font-extrabold'
                        : 'text-emerald-300 font-extrabold'
                    }
                  >
                    {game.currentMeeting.ejectedRole}
                  </span>
                </p>
              </>
            ) : (
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold text-white">
                {game.currentMeeting.wasTie
                  ? 'EMPATE! NINGUÉM FOI EXPULSO.'
                  : 'VOTAÇÃO PULADA — NINGUÉM FOI EXPULSO.'}
              </h2>
            )}
          </div>
        ) : game.status === 'FINALIZADA' ? (
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <Trophy className="h-24 w-24 text-amber-300 mx-auto" />
            <p className="text-sm font-extrabold uppercase tracking-[0.35em] text-amber-300">
              Partida Finalizada
            </p>
            <h2
              className={`font-display text-5xl sm:text-6xl font-extrabold ${
                game.winnerTeam === 'TRIPULANTES' ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {game.winnerTeam === 'TRIPULANTES'
                ? 'VITÓRIA DOS TRIPULANTES!'
                : 'VITÓRIA DOS IMPOSTORES!'}
            </h2>
            {game.winnerReason && <p className="text-xl text-zinc-300">{game.winnerReason}</p>}
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {game.players.map((p) => (
                <span
                  key={p.userId}
                  className={`rounded-2xl border px-4 py-2 text-sm font-bold ${
                    p.revealedRole === 'IMPOSTOR'
                      ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                      : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                  }`}
                >
                  {p.displayName} • {p.revealedRole ?? (p.alive ? 'Vivo' : 'Eliminado')}
                </span>
              ))}
            </div>
          </div>
        ) : game.status === 'REUNIAO' || game.status === 'VOTACAO' ? (
          <div className="max-w-5xl w-full mx-auto space-y-6 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/45 bg-fuchsia-500/20 px-5 py-2 text-sm font-extrabold uppercase tracking-widest text-fuchsia-200">
              {game.status === 'REUNIAO' ? 'Reunião de Emergência' : 'Votação Secreta no Celular'}
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold text-white">
              {game.status === 'REUNIAO'
                ? 'Debatam quem é o Impostor!'
                : `Votem agora pelo celular (${game.currentMeeting?.votesCastCount ?? 0}/${game.currentMeeting?.eligibleVotersCount ?? 0})`}
            </h2>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {alivePlayers.map((p) => (
                <div
                  key={p.userId}
                  className="rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-3 text-lg font-bold text-white"
                >
                  {p.displayName}
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* LOBBY / DISTRIBUINDO_PAPEIS / EM_ANDAMENTO */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-0">
            {/* Equipments Panel */}
            <div className="lg:col-span-8 rounded-3xl border border-white/[0.09] bg-[#10101D] p-6 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-2xl font-extrabold text-white flex items-center gap-2.5">
                  <Wrench className="h-6 w-6 text-rose-400" />
                  Status dos Equipamentos
                </h2>
                {sabotagedEquipments.length > 0 ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-rose-500/25 border border-rose-400/50 px-4 py-1.5 text-sm font-extrabold text-rose-200 animate-pulse">
                    <AlertTriangle className="h-4 w-4" />
                    ALERTA: {sabotagedEquipments.length} SABOTADO(S)!
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-4 py-1 text-xs font-bold text-emerald-300">
                    Todos os sistemas operacionais
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 overflow-y-auto">
                {game.equipments.map((eq) => {
                  const sabotaged = eq.status === 'SABOTADO';
                  return (
                    <div
                      key={eq.gameEquipmentId}
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-2 ${
                        sabotaged
                          ? 'border-rose-500 bg-rose-600/25 animate-pulse'
                          : 'border-white/[0.08] bg-[#161626]'
                      }`}
                    >
                      <div>
                        <p className="font-mono text-xs text-zinc-400">{eq.code}</p>
                        <p className="font-display text-lg font-extrabold text-white mt-0.5">
                          {eq.name}
                        </p>
                      </div>
                      <span
                        className={`self-start rounded-full px-3 py-1 text-xs font-extrabold ${
                          sabotaged
                            ? 'bg-rose-500 text-white'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {sabotaged ? 'SABOTADO — ESCANEIE O QR!' : 'OPERACIONAL'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Players + Events + QR */}
            <div className="lg:col-span-4 flex flex-col gap-4 min-h-0">
              <div className="rounded-3xl border border-white/[0.09] bg-[#10101D] p-5 flex-1 min-h-0 flex flex-col">
                <h3 className="font-display text-lg font-bold text-white flex items-center gap-2 mb-3">
                  <Users className="h-5 w-5 text-violet-400" />
                  Jogadores ({alivePlayers.length}/{game.players.length} vivos)
                </h3>
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {game.players.map((p) => (
                    <div
                      key={p.userId}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2 text-sm border ${
                        p.alive
                          ? 'border-white/[0.07] bg-white/[0.04]'
                          : 'border-rose-500/25 bg-rose-950/25 opacity-70'
                      }`}
                    >
                      <span className={`font-bold ${p.alive ? 'text-white' : 'text-zinc-400 line-through'}`}>
                        {p.displayName}
                      </span>
                      <span className={p.alive ? 'text-emerald-400 text-xs font-bold' : 'text-rose-400 text-xs font-bold'}>
                        {p.alive ? 'Vivo' : 'Eliminado'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-white/[0.09] bg-[#10101D] p-4 flex items-center justify-between gap-3 shrink-0">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                    <Shield className="h-4 w-4" />
                    {game.status === 'LOBBY' ? 'Entre pelo celular!' : 'Sala de Games'}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Acesse a aba Games no celular para ver seu papel secreto.
                  </p>
                </div>
                <div className="rounded-xl bg-white p-1.5 shrink-0">
                  <QRCodeSVG value={shareUrl} size={60} level="M" />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
