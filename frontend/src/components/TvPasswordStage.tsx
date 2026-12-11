import {
  CheckCircle2,
  EyeOff,
  History,
  KeyRound,
  Lock,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { GroupDetail, PasswordPublicState, QueueItem } from '../types/api';
import { EqualizerBars } from './EqualizerBars';

interface TvPasswordStageProps {
  group: GroupDetail;
  password: PasswordPublicState;
  currentSong: QueueItem | null;
  shareUrl: string;
  onDismiss?: () => void;
}

/**
 * Visão pública do jogo Password na Tela da TV.
 * PRIVACIDADE: recebe exclusivamente PasswordPublicState — nunca exibe palavras
 * secretas pendentes. Mantém o player de música montado por baixo sem interrupção.
 */
export function TvPasswordStage({
  group,
  password,
  currentSong,
  shareUrl,
  onDismiss,
}: TvPasswordStageProps) {
  const team1 = password.teams.find((t) => t.teamNumber === 1) ?? null;
  const team2 = password.teams.find((t) => t.teamNumber === 2) ?? null;
  const turn = password.currentTurn;

  return (
    <div className="fixed inset-0 z-40 bg-[#080812] text-white flex flex-col overflow-hidden">
      {/* Ambient glows */}
      <div className="pointer-events-none absolute -top-24 left-1/4 h-80 w-80 rounded-full bg-violet-600/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl" />

      {/* Top TV Header */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-6 py-3.5 border-b border-white/[0.08] bg-[#0E0D1B]/90 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 flex items-center justify-center shadow-lg shrink-0">
            <KeyRound className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-extrabold tracking-tight text-white">
                KANTO PASSWORD
              </span>
              <span className="rounded-full bg-violet-500/20 border border-violet-400/30 px-2.5 py-0.5 text-xs font-bold text-violet-200">
                {group.name}
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Duas duplas • {password.cardsPerTeam} cartas por dupla • Placar ao vivo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {currentSong && (
            <div className="hidden lg:flex items-center gap-2.5 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.08] px-3.5 py-2 max-w-[300px]">
              <EqualizerBars />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  Tocando no fundo
                </p>
                <p className="text-xs font-semibold text-white truncate">{currentSong.title}</p>
              </div>
            </div>
          )}

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
              title="Minimizar Password e voltar para a tela da música"
            >
              <X className="h-4 w-4" />
              Voltar à música
            </button>
          )}
        </div>
      </header>

      {/* Main TV Body */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col gap-5 p-5 xl:p-6">
        {/* BIG DUAL-TEAM SCOREBOARD */}
        {team1 && team2 && (
          <div className="grid grid-cols-2 gap-5 shrink-0">
            {[team1, team2].map((team) => {
              const isFirst = team.teamNumber === 1;
              const isPlaying =
                password.status === 'IN_PROGRESS' && turn?.teamNumber === team.teamNumber;
              const isWinner =
                password.status === 'FINISHED' && password.winnerTeamId === team.teamId;

              return (
                <div
                  key={team.teamId}
                  className={`rounded-3xl border px-6 py-4 flex items-center justify-between gap-4 transition-all ${
                    isFirst
                      ? isPlaying || isWinner
                        ? 'border-violet-400/70 bg-violet-500/[0.16] shadow-2xl shadow-violet-950/50'
                        : 'border-violet-500/20 bg-[#141324]/90'
                      : isPlaying || isWinner
                        ? 'border-cyan-400/70 bg-cyan-500/[0.16] shadow-2xl shadow-cyan-950/50'
                        : 'border-cyan-500/20 bg-[#111926]/90'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold uppercase tracking-widest ${
                          isFirst ? 'text-violet-300' : 'text-cyan-300'
                        }`}
                      >
                        Dupla {team.teamNumber}
                      </span>
                      {isPlaying && (
                        <span className="rounded-full bg-emerald-500/25 border border-emerald-400/50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emerald-200 animate-pulse">
                          Jogando agora
                        </span>
                      )}
                      {isWinner && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/25 border border-amber-300/50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-200">
                          <Trophy className="h-3.5 w-3.5" />
                          Vencedora
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-2xl xl:text-3xl font-extrabold text-white truncate mt-1">
                      {team.name}
                    </h2>
                    <p className="text-sm text-zinc-300 mt-0.5">
                      {team.players.map((p) => p.displayName).join(' e ')} •{' '}
                      <span className="text-zinc-400">
                        {team.cardsCompleted}/{password.cardsPerTeam} cartas
                      </span>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-display text-5xl xl:text-6xl font-extrabold text-white leading-none">
                      {team.score}
                    </p>
                    <p className="text-xs uppercase tracking-wider text-zinc-400 mt-1">
                      {team.score === 1 ? 'ponto' : 'pontos'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* CENTER CONTENT: ACTIVE TURN OR FINISHED PODIUM */}
        {password.status === 'FINISHED' ? (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center rounded-3xl border border-amber-400/35 bg-[#121222]/90 p-8 space-y-6">
            <div className="h-20 w-20 rounded-3xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center">
              <Trophy className="h-10 w-10 text-amber-300" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                Resultado final
              </p>
              <h1 className="font-display text-4xl xl:text-5xl font-extrabold text-white">
                {password.tie
                  ? 'Empate!'
                  : password.winnerTeamName
                    ? `Vitória de ${password.winnerTeamName}!`
                    : 'Partida encerrada!'}
              </h1>
            </div>
            <div className="grid grid-cols-4 gap-4 w-full max-w-2xl">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
                <p className="text-xs text-zinc-400">Cartas</p>
                <p className="font-display text-3xl font-extrabold text-white mt-1">
                  {password.stats.totalTurnsCompleted}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
                <p className="text-xs text-zinc-400">Acertos</p>
                <p className="font-display text-3xl font-extrabold text-emerald-400 mt-1">
                  {password.stats.totalWordsCorrect}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
                <p className="text-xs text-zinc-400">Pulos</p>
                <p className="font-display text-3xl font-extrabold text-zinc-300 mt-1">
                  {password.stats.totalWordsSkipped}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4">
                <p className="text-xs text-zinc-400">Reversões</p>
                <p className="font-display text-3xl font-extrabold text-amber-300 mt-1">
                  {password.stats.totalReversals}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* LEFT: Public Card Progress (NEVER reveals pending secret words!) */}
            <section className="lg:col-span-8 rounded-3xl border border-white/[0.09] bg-[#11111E]/90 p-6 flex flex-col justify-between gap-5 min-h-0">
              {turn ? (
                <>
                  <div className="flex items-center justify-between gap-4 border-b border-white/[0.07] pb-4">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-widest text-violet-300">
                        Carta #{turn.turnNumber} • {turn.teamName}
                      </span>
                      <h3 className="font-display text-2xl xl:text-3xl font-extrabold text-white mt-1">
                        Dicas: <span className="text-amber-300">{turn.clueGiverDisplayName}</span> →{' '}
                        Adivinha: <span className="text-sky-300">{turn.guesserDisplayName}</span>
                      </h3>
                    </div>

                    <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-2 text-base font-extrabold text-emerald-200 shrink-0">
                      <CheckCircle2 className="h-5 w-5" />
                      {turn.correctCount} / 4
                    </div>
                  </div>

                  {turn.status === 'AWAITING_READY' ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4">
                      <div className="h-16 w-16 rounded-2xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center">
                        <Lock className="h-8 w-8 text-violet-300" />
                      </div>
                      <h4 className="font-display text-3xl font-extrabold text-white">
                        {turn.clueGiverDisplayName}, pegue seu celular!
                      </h4>
                      <p className="text-base text-zinc-300 max-w-xl">
                        As 4 palavras secretas aparecem apenas no celular de{' '}
                        <strong className="text-white">{turn.clueGiverDisplayName}</strong>. Confirme que está pronto para começar a rodada!
                      </p>
                    </div>
                  ) : (
                    <div className="flex-1 grid grid-cols-2 gap-4 content-center">
                      {turn.words.map((w) => {
                        const isCorrect = w.status === 'CORRECT';
                        const isReversed = w.status === 'REVERSED';
                        const isSkipped = w.status === 'SKIPPED';

                        return (
                          <div
                            key={w.wordId}
                            className={`rounded-2xl border p-5 flex flex-col justify-between gap-2 transition-all ${
                              isCorrect
                                ? 'border-emerald-400/60 bg-emerald-500/20 shadow-lg shadow-emerald-950/40'
                                : isReversed
                                  ? 'border-amber-400/50 bg-amber-500/15'
                                  : isSkipped
                                    ? 'border-white/[0.07] bg-white/[0.03] opacity-70'
                                    : 'border-white/[0.09] bg-[#18182B]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                                Palavra {w.wordOrder}
                              </span>
                              {isCorrect ? (
                                <span className="rounded-full bg-emerald-400/25 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                                  Acertou +1
                                </span>
                              ) : isReversed ? (
                                <span className="rounded-full bg-amber-400/25 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                                  Revertida
                                </span>
                              ) : isSkipped ? (
                                <span className="text-xs font-semibold text-zinc-400">Pulada</span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                                  <EyeOff className="h-3.5 w-3.5" />
                                  Secreta
                                </span>
                              )}
                            </div>

                            <p className="font-display text-2xl xl:text-3xl font-extrabold text-white truncate">
                              {w.wordText ?? (isSkipped ? 'Pulada' : '••••••••')}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {turn.status === 'COMPLETED' && (
                    <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/15 px-5 py-3 flex items-center justify-between text-sm text-emerald-200">
                      <span className="inline-flex items-center gap-2 font-bold">
                        <Sparkles className="h-4 w-4 text-emerald-300" />
                        Carta concluída! {turn.teamName} marcou +{turn.correctCount} ponto(s).
                      </span>
                      <span className="text-xs text-emerald-100/80">
                        Toque em "Próxima dupla" no celular para continuar
                      </span>
                    </div>
                  )}
                </>
              ) : null}
            </section>

            {/* RIGHT: Live Score Events + QR Code */}
            <aside className="lg:col-span-4 flex flex-col gap-4 min-h-0">
              <div className="flex-1 rounded-3xl border border-white/[0.09] bg-[#11111E]/90 p-5 flex flex-col min-h-0">
                <div className="flex items-center gap-2 pb-3 border-b border-white/[0.07]">
                  <History className="h-4 w-4 text-violet-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
                    Atividade da partida
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto pt-3 space-y-2 pr-1">
                  {password.scoreEvents.length === 0 ? (
                    <p className="text-sm text-zinc-500 text-center py-8">
                      Aguardando primeiros pontos...
                    </p>
                  ) : (
                    password.scoreEvents.slice(0, 12).map((ev) => {
                      const isAward = ev.eventType === 'POINT_AWARDED';
                      return (
                        <div
                          key={ev.eventId}
                          className={`rounded-xl border px-3 py-2 text-xs ${
                            !isAward
                              ? 'border-amber-400/35 bg-amber-500/15 text-amber-100'
                              : ev.reversed
                                ? 'border-white/[0.06] bg-white/[0.02] text-zinc-400 line-through'
                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold truncate">
                              {isAward ? (
                                <>
                                  {ev.actorDisplayName}: "{ev.wordText}"
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <RotateCcw className="h-3 w-3" />
                                  {ev.actorDisplayName} reverteu "{ev.wordText}"
                                </span>
                              )}
                            </span>
                            <span className="font-extrabold shrink-0">
                              {isAward ? '+1' : '-1'}
                            </span>
                          </div>
                          <p className="text-[11px] opacity-75 mt-0.5">{ev.teamName}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#11111E]/90 px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Acompanhe no celular
                  </p>
                  <p className="text-xs text-zinc-300 truncate">
                    Código <strong className="font-mono text-violet-300">#{group.inviteCode}</strong>
                  </p>
                </div>
                <div className="rounded-lg bg-white p-1 shrink-0">
                  <QRCodeSVG value={shareUrl} size={44} />
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
