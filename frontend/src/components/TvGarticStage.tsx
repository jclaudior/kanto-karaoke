import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Gamepad2,
  MessageSquare,
  Palette,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { GarticState, GroupDetail, QueueItem } from '../types/api';
import { EqualizerBars } from './EqualizerBars';
import { GarticCanvas } from './GarticCanvas';

interface TvGarticStageProps {
  group: GroupDetail;
  gartic: GarticState;
  currentSong: QueueItem | null;
  shareUrl: string;
}

export function TvGarticStage({ group, gartic, currentSong, shareUrl }: TvGarticStageProps) {
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    const update = () => {
      if (!gartic.roundEndsAtEpochMs) {
        setSecondsLeft(0);
        return;
      }
      const diff = Math.max(0, Math.ceil((gartic.roundEndsAtEpochMs - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [gartic.roundEndsAtEpochMs]);

  return (
    <div className="fixed inset-0 z-40 bg-[#070A14] text-white flex flex-col overflow-hidden">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-sky-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />

      {/* Top TV Header */}
      <header className="relative z-10 flex items-center justify-between gap-4 px-6 py-3.5 border-b border-white/[0.08] bg-[#0B1020]/90 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shadow-lg shrink-0">
            <Palette className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-extrabold tracking-tight text-white">
                KANTO GARTIC
              </span>
              <span className="rounded-full bg-sky-500/20 border border-sky-400/30 px-2.5 py-0.5 text-xs font-bold text-sky-200">
                {group.name}
              </span>
            </div>
            {gartic.status === 'DRAWING' && gartic.drawerDisplayName && (
              <p className="text-xs text-zinc-300">
                Rodada {gartic.roundNumber}/{gartic.totalRounds} •{' '}
                <strong className="text-amber-300">{gartic.drawerDisplayName}</strong> está desenhando
              </p>
            )}
          </div>
        </div>

        {/* Center Word Hint (during DRAWING / ROUND_END) */}
        {(gartic.status === 'DRAWING' || gartic.status === 'ROUND_END') && (
          <div className="flex flex-col items-center">
            {gartic.category && (
              <span className="text-[11px] font-bold uppercase tracking-widest text-sky-300 mb-0.5">
                Dica: {gartic.category} ({gartic.wordLength} letras)
              </span>
            )}
            <div className="font-mono text-2xl xl:text-3xl font-extrabold tracking-[0.22em] text-white bg-white/[0.06] border border-white/[0.12] rounded-2xl px-6 py-1.5">
              {gartic.status === 'ROUND_END' ? gartic.revealedWord : gartic.wordHint}
            </div>
          </div>
        )}

        {/* Right: Timer + Persistent Music Pill */}
        <div className="flex items-center gap-3 shrink-0">
          {(gartic.status === 'DRAWING' || gartic.status === 'ROUND_END') && (
            <div
              className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2 font-display text-xl font-extrabold ${
                secondsLeft <= 15 && gartic.status === 'DRAWING'
                  ? 'border-rose-500/50 bg-rose-500/20 text-rose-200 animate-pulse'
                  : 'border-sky-500/40 bg-sky-500/15 text-sky-200'
              }`}
            >
              <Clock className="h-5 w-5" />
              <span>{secondsLeft}s</span>
            </div>
          )}

          {currentSong && (
            <div className="hidden xl:flex items-center gap-2.5 rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.08] px-3.5 py-2 max-w-[280px]">
              <EqualizerBars />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  Tocando no fundo
                </p>
                <p className="text-xs font-semibold text-white truncate">{currentSong.title}</p>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main TV Body */}
      <div className="relative z-10 flex-1 min-h-0 p-5 xl:p-6">
        {gartic.status === 'LOBBY' && (
          <div className="h-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-amber-300">
                <Gamepad2 className="h-4 w-4" />
                Sala aberta — Entrem pelo celular!
              </div>
              <h1 className="font-display text-4xl xl:text-5xl font-extrabold text-white leading-tight">
                Desenhe no celular.
                <br />
                <span className="text-sky-400">Todo mundo adivinha na TV!</span>
              </h1>
              <p className="text-base text-zinc-300 max-w-xl">
                Abra a aba <strong className="text-white">Sala de Games</strong> no seu celular e toque em{' '}
                <strong className="text-sky-300">Entrar na partida</strong>. A música da Playlist continua tocando normalmente!
              </p>

              {/* Joined Players */}
              <div className="rounded-3xl border border-white/[0.09] bg-[#101628]/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-zinc-200">
                    <Users className="h-4 w-4 text-sky-400" />
                    Jogadores na sala ({gartic.players.length})
                  </span>
                  <span className="text-xs text-zinc-400">Aguardando iniciar...</span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {gartic.players.map((p) => (
                    <span
                      key={p.userId}
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/15 px-3.5 py-2 text-sm font-bold text-white"
                    >
                      {p.isHost && <Crown className="h-4 w-4 text-amber-300" />}
                      {p.displayName}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* QR Code */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-3xl border border-white/[0.1] bg-[#101628]/90 p-8 text-center space-y-4">
              <div className="rounded-2xl bg-white p-4 shadow-2xl">
                <QRCodeSVG value={shareUrl} size={190} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
                  Código do grupo
                </p>
                <p className="font-mono text-3xl font-extrabold text-sky-300 tracking-widest mt-1">
                  {group.inviteCode}
                </p>
              </div>
            </div>
          </div>
        )}

        {(gartic.status === 'DRAWING' || gartic.status === 'ROUND_END') && (
          <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-0">
            {/* LEFT: Big Live Drawing Canvas */}
            <div className="lg:col-span-8 flex flex-col justify-center min-h-0 relative">
              <GarticCanvas strokes={gartic.strokes} interactive={false} />

              {gartic.status === 'ROUND_END' && (
                <div className="absolute inset-0 rounded-2xl bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-6 space-y-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-1 text-xs font-bold uppercase tracking-widest text-emerald-300">
                    <Sparkles className="h-4 w-4" />
                    Fim da rodada!
                  </span>
                  <p className="text-zinc-300 text-lg">A palavra era:</p>
                  <h2 className="font-display text-4xl xl:text-6xl font-extrabold text-amber-300 tracking-wide">
                    {gartic.revealedWord}
                  </h2>
                  <p className="text-sm text-zinc-300 pt-2">
                    Próxima rodada em <strong>{secondsLeft}s</strong>...
                  </p>
                </div>
              )}
            </div>

            {/* RIGHT: Live Scoreboard + Live Guesses */}
            <aside className="lg:col-span-4 flex flex-col gap-4 min-h-0">
              {/* Scoreboard */}
              <div className="rounded-3xl border border-white/[0.09] bg-[#0F1526]/90 p-4 flex flex-col max-h-[45%] min-h-0">
                <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.07]">
                  <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                    <Trophy className="h-4 w-4" />
                    Placar ao vivo
                  </span>
                  <span className="text-xs text-zinc-400">{gartic.players.length} jogadores</span>
                </div>
                <div className="flex-1 overflow-y-auto pt-2.5 space-y-2 pr-1">
                  {gartic.players.map((p, idx) => (
                    <div
                      key={p.userId}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                        p.isDrawer
                          ? 'border-amber-400/40 bg-amber-400/10'
                          : p.guessedThisRound
                            ? 'border-emerald-500/40 bg-emerald-500/15'
                            : 'border-white/[0.06] bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-display text-sm font-extrabold text-zinc-400 w-5 text-center">
                          {idx + 1}º
                        </span>
                        <span className="text-sm font-bold text-white truncate">{p.displayName}</span>
                        {p.isDrawer && (
                          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 shrink-0">
                            Desenhando
                          </span>
                        )}
                        {p.guessedThisRound && (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <span className="font-display text-base font-extrabold text-sky-300 shrink-0">
                        {p.score} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Guesses Feed */}
              <div className="flex-1 rounded-3xl border border-white/[0.09] bg-[#0F1526]/90 p-4 flex flex-col min-h-0">
                <div className="flex items-center gap-2 pb-2.5 border-b border-white/[0.07]">
                  <MessageSquare className="h-4 w-4 text-sky-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    Palpites ao vivo
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto pt-2.5 space-y-2 pr-1 flex flex-col-reverse">
                  {[...gartic.guesses].reverse().map((g) => (
                    <div
                      key={g.id}
                      className={`rounded-xl px-3 py-2 text-sm ${
                        g.kind === 'CORRECT'
                          ? 'bg-emerald-500/20 border border-emerald-500/35 text-emerald-200 font-bold'
                          : g.kind === 'SYSTEM'
                            ? 'bg-sky-500/10 border border-sky-500/20 text-sky-200 text-xs font-semibold'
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
                  ))}
                </div>
              </div>
            </aside>
          </div>
        )}

        {gartic.status === 'FINISHED' && (
          <div className="h-full max-w-3xl mx-auto flex flex-col items-center justify-center text-center space-y-6">
            <div className="h-20 w-20 rounded-3xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center">
              <Trophy className="h-10 w-10 text-amber-300" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                Fim de jogo!
              </p>
              <h1 className="font-display text-4xl xl:text-5xl font-extrabold text-white">
                {gartic.winnerDisplayName
                  ? `Vitória de ${gartic.winnerDisplayName}!`
                  : 'Partida encerrada!'}
              </h1>
            </div>

            <div className="w-full rounded-3xl border border-white/[0.1] bg-[#101628]/90 p-5 space-y-2.5">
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
                    <span className="font-display text-xl font-extrabold text-amber-300 w-8 text-left">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}º`}
                    </span>
                    <span className="font-display text-lg font-bold text-white">{p.displayName}</span>
                  </div>
                  <span className="font-display text-xl font-extrabold text-sky-300">
                    {p.score} pts
                  </span>
                </div>
              ))}
            </div>

            <p className="text-sm text-zinc-400">
              Pelo celular, inicie uma nova partida ou encerre para voltar à tela da Playlist.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
