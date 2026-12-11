import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Music4,
  Shield,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Vote,
  Wrench,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { GroupDetail, QueueItem } from '../types/api';
import type { ImpostorGameStatus, ImpostorPublicGameState } from '../types/impostor';
import {
  playEliminationSound,
  playEquipmentScanSound,
  playMatchStartSound,
  playMeetingSound,
  playRepairSuccessSound,
  playSabotageAlarmSound,
  playVictorySound,
  playVotingResultSound,
} from '../utils/impostorSounds';
import { BrandLogo } from './BrandLogo';
import { CrewmateAvatar } from './CrewmateAvatar';
import { EqualizerBars } from './EqualizerBars';
import { TvImpostorMap } from './TvImpostorMap';

interface TvImpostorStageProps {
  group: GroupDetail;
  game: ImpostorPublicGameState;
  currentSong: QueueItem | null;
  shareUrl: string;
  onDismiss: () => void;
  onDuckMusic?: (durationMs: number) => void;
  gameSoundEnabled?: boolean;
  onToggleGameSound?: () => void;
}

/**
 * Modo TV do Impostor — exibe anúncios, cronômetros, status dos equipamentos,
 * bonecos estilo Among Us, efeitos sonoros das ações, eliminações (SEM dono da palavra),
 * votações e resultado final, mantendo o player de música tocando normalmente em segundo plano.
 */
export function TvImpostorStage({
  group,
  game,
  currentSong,
  shareUrl,
  onDismiss,
  onDuckMusic,
  gameSoundEnabled = true,
  onToggleGameSound,
}: TvImpostorStageProps) {
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [localSoundEnabled, setLocalSoundEnabled] = useState(gameSoundEnabled);

  useEffect(() => {
    setLocalSoundEnabled(gameSoundEnabled);
  }, [gameSoundEnabled]);

  const soundEnabled = onToggleGameSound ? gameSoundEnabled : localSoundEnabled;
  const handleToggleSound = () => {
    if (onToggleGameSound) {
      onToggleGameSound();
    } else {
      setLocalSoundEnabled((v) => !v);
    }
  };

  const prevStatusRef = useRef<ImpostorGameStatus | null>(null);
  const prevSabotagedCountRef = useRef<number | null>(null);
  const prevPresenceSigRef = useRef<string>('');

  const alivePlayers = game.players.filter((p) => p.alive);
  const sabotagedEquipments = game.equipments.filter((e) => e.status === 'SABOTADO');
  const sabotagedCount = sabotagedEquipments.length;
  const presenceSignature = game.equipments
    .map((e) => `${e.gameEquipmentId}:${e.repairingByUserId ?? ''}`)
    .join('|');

  // Dispara efeitos sonoros na TV para cada ação/transição do jogo
  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    const prevSabotaged = prevSabotagedCountRef.current;
    const prevPresence = prevPresenceSigRef.current;

    if (soundEnabled && prevStatus !== null) {
      if (prevStatus !== game.status) {
        if (game.status === 'EM_ANDAMENTO' && (prevStatus === 'LOBBY' || prevStatus === 'DISTRIBUINDO_PAPEIS')) {
          onDuckMusic?.(sabotagedCount > 0 ? 2800 : 1800);
          playMatchStartSound();
          if (sabotagedCount > 0) {
            window.setTimeout(() => playSabotageAlarmSound(), 950);
          }
        } else if (game.status === 'ELIMINACAO') {
          onDuckMusic?.(2200);
          playEliminationSound();
        } else if (game.status === 'REUNIAO') {
          onDuckMusic?.(2000);
          playMeetingSound();
        } else if (game.status === 'RESULTADO_VOTACAO') {
          onDuckMusic?.(2000);
          playVotingResultSound();
        } else if (game.status === 'FINALIZADA') {
          onDuckMusic?.(2400);
          playVictorySound(game.winnerTeam);
        }
      } else if (game.status === 'EM_ANDAMENTO' && prevSabotaged !== null) {
        if (sabotagedCount > prevSabotaged) {
          onDuckMusic?.(2000);
          playSabotageAlarmSound();
        } else if (sabotagedCount < prevSabotaged) {
          onDuckMusic?.(1400);
          playRepairSuccessSound();
        } else if (
          prevPresence &&
          prevPresence !== presenceSignature &&
          game.equipments.some((e) => Boolean(e.repairingByUserId))
        ) {
          onDuckMusic?.(1000);
          playEquipmentScanSound();
        }
      }
    }

    prevStatusRef.current = game.status;
    prevSabotagedCountRef.current = sabotagedCount;
    prevPresenceSigRef.current = presenceSignature;
  }, [game.status, game.winnerTeam, game.equipments, sabotagedCount, presenceSignature, soundEnabled, onDuckMusic]);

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

          <button
            type="button"
            onClick={handleToggleSound}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors ${
              soundEnabled
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                : 'border-white/15 bg-white/5 text-zinc-400 hover:text-white'
            }`}
            title={soundEnabled ? 'Mutar efeitos sonoros do jogo na TV' : 'Ativar efeitos sonoros do jogo na TV'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            <span className="hidden sm:inline">{soundEnabled ? 'Sons: Ligado' : 'Sons: Mudo'}</span>
          </button>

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
            <div className="flex justify-center">
              <CrewmateAvatar
                userId={game.latestElimination.eliminatedUserId}
                alive={false}
                size="xl"
                className="animate-bounce"
              />
            </div>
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
            {game.currentMeeting.ejectedUserId ? (
              <div className="flex justify-center">
                <CrewmateAvatar userId={game.currentMeeting.ejectedUserId} alive={false} size="xl" />
              </div>
            ) : (
              <Vote className="h-20 w-20 text-indigo-400 mx-auto" />
            )}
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
                  className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2 text-sm font-bold ${
                    p.revealedRole === 'IMPOSTOR'
                      ? 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                      : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                  }`}
                >
                  <CrewmateAvatar userId={p.userId} alive={p.alive} size="sm" />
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
                ? game.recentEvents[0]?.eventType === 'EMERGENCY_MEETING'
                  ? game.recentEvents[0].summary
                  : 'Debatam quem é o Impostor!'
                : `Votem agora pelo celular (${game.currentMeeting?.votesCastCount ?? 0}/${game.currentMeeting?.eligibleVotersCount ?? 0})`}
            </h2>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {alivePlayers.map((p) => (
                <div
                  key={p.userId}
                  className="inline-flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-3 text-lg font-bold text-white"
                >
                  <CrewmateAvatar userId={p.userId} alive={true} size="md" />
                  {p.displayName}
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* LOBBY / DISTRIBUINDO_PAPEIS / EM_ANDAMENTO */
          <div className="flex flex-col lg:flex-row gap-4 h-full min-h-0">
            {/* Mapa Tático da Nave (Estilo Among Us) — ocupa a maior parte da TV */}
            <div className="flex-1 min-w-0 rounded-3xl border border-white/[0.09] bg-[#10101D] p-4 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-3 gap-3 shrink-0">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5">
                  <Wrench className="h-5 w-5 text-rose-400" />
                  Mapa da Nave • Ao Vivo
                </h2>
                {sabotagedEquipments.length > 0 ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-rose-500/25 border border-rose-400/50 px-4 py-1.5 text-xs sm:text-sm font-extrabold text-rose-200 animate-pulse">
                    <AlertTriangle className="h-4 w-4" />
                    ALERTA: {sabotagedEquipments.length} COM DEFEITO!
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-4 py-1 text-xs font-bold text-emerald-300">
                    Todos os sistemas operacionais
                  </span>
                )}
              </div>

              {game.status === 'EM_ANDAMENTO' && sabotagedEquipments.length > 0 && (
                <div className="mb-3 rounded-2xl border border-rose-500/60 bg-rose-600/20 px-4 py-2.5 flex items-center gap-3 text-xs sm:text-sm font-bold text-rose-100 shrink-0">
                  <AlertTriangle className="h-5 w-5 text-rose-300 shrink-0 animate-pulse" />
                  <span className="truncate">
                    Escaneiem o QR Code para reparar:{' '}
                    <strong className="text-white">
                      {sabotagedEquipments.map((e) => e.name).join(', ')}
                    </strong>
                  </span>
                </div>
              )}

              <TvImpostorMap equipments={game.equipments} players={game.players} />
            </div>

            {/* Right Column: Players + QR (mais compacta para dar mais espaço ao mapa) */}
            <div className="lg:w-[225px] xl:w-[245px] shrink-0 flex flex-col gap-3 min-h-0">
              <div className="rounded-3xl border border-white/[0.09] bg-[#10101D] p-4 flex-1 min-h-0 flex flex-col">
                <h3 className="font-display text-sm font-bold text-white flex items-center gap-2 mb-2.5">
                  <Users className="h-4 w-4 text-violet-400" />
                  Tripulação ({alivePlayers.length}/{game.players.length})
                </h3>
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                  {game.players.map((p) => (
                    <div
                      key={p.userId}
                      className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs border ${
                        p.alive
                          ? 'border-white/[0.07] bg-white/[0.04]'
                          : 'border-rose-500/25 bg-rose-950/25 opacity-70'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CrewmateAvatar userId={p.userId} alive={p.alive} size="xs" />
                        <span className={`font-bold truncate ${p.alive ? 'text-white' : 'text-zinc-400 line-through'}`}>
                          {p.displayName}
                        </span>
                      </div>
                      <span className={p.alive ? 'text-emerald-400 text-[11px] font-bold shrink-0' : 'text-rose-400 text-[11px] font-bold shrink-0'}>
                        {p.alive ? 'Vivo' : 'Elim.'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-white/[0.09] bg-[#10101D] p-3 flex items-center justify-between gap-2.5 shrink-0">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[11px] font-bold text-rose-300 flex items-center gap-1">
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{game.status === 'LOBBY' ? 'Entre pelo celular!' : 'Sala de Games'}</span>
                  </p>
                  <p className="text-[10px] text-zinc-400 leading-tight">
                    Abra no celular para ver seu papel secreto.
                  </p>
                </div>
                <div className="rounded-lg bg-white p-1 shrink-0">
                  <QRCodeSVG value={shareUrl} size={48} level="M" />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
