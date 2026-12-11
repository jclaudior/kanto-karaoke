/**
 * Efeitos sonoros sintéticos inspirados em Among Us via Web Audio API.
 * Funciona 100% no navegador da TV sem arquivos externos e sem interferir no YouTube Player!
 */

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

let sharedCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;

function ensureCtx(): AudioContext | null {
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = getAudioContext();
    masterBus = null;
  }
  if (sharedCtx && sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  if (sharedCtx && !masterBus) {
    // Compressor + ganho alto para os efeitos saírem claros e fortes na TV sem distorcer
    const compressor = sharedCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, sharedCtx.currentTime);
    compressor.knee.setValueAtTime(10, sharedCtx.currentTime);
    compressor.ratio.setValueAtTime(6, sharedCtx.currentTime);
    compressor.attack.setValueAtTime(0.003, sharedCtx.currentTime);
    compressor.release.setValueAtTime(0.15, sharedCtx.currentTime);

    const gain = sharedCtx.createGain();
    gain.gain.setValueAtTime(2.6, sharedCtx.currentTime);

    gain.connect(compressor);
    compressor.connect(sharedCtx.destination);
    masterBus = gain;
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    type?: OscillatorType;
    volume?: number;
  }
) {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }
  const vol = Math.min(1, (opts.volume ?? 0.25) * 1.45);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(vol, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(gain);
  gain.connect(masterBus ?? ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.03);
}

/** Som dramático de início de partida (estilo "SHHH / Start" espacial) */
export function playMatchStartSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  playTone(ctx, { freq: 110, endFreq: 82, startOffset: 0, duration: 0.9, type: 'sawtooth', volume: 0.16 });
  playTone(ctx, { freq: 220, endFreq: 207, startOffset: 0.08, duration: 0.85, type: 'triangle', volume: 0.18 });
  playTone(ctx, { freq: 311.13, startOffset: 0.25, duration: 0.7, type: 'sine', volume: 0.16 });
  playTone(ctx, { freq: 440, startOffset: 0.45, duration: 0.7, type: 'sine', volume: 0.15 });
}

/** Alarme de sabotagem de equipamento (sirene de emergência) */
export function playSabotageAlarmSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  for (let i = 0; i < 3; i++) {
    const base = i * 0.42;
    playTone(ctx, { freq: 620, endFreq: 440, startOffset: base, duration: 0.24, type: 'square', volume: 0.12 });
    playTone(ctx, { freq: 440, endFreq: 620, startOffset: base + 0.18, duration: 0.18, type: 'sawtooth', volume: 0.1 });
  }
}

/** Chime satisfatório de equipamento reparado */
export function playRepairSuccessSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  playTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.16, type: 'triangle', volume: 0.2 });
  playTone(ctx, { freq: 659.25, startOffset: 0.12, duration: 0.16, type: 'triangle', volume: 0.2 });
  playTone(ctx, { freq: 783.99, startOffset: 0.24, duration: 0.35, type: 'sine', volume: 0.22 });
}

/** Som dramático de eliminação / corpo reportado */
export function playEliminationSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  playTone(ctx, { freq: 180, endFreq: 55, startOffset: 0, duration: 0.55, type: 'sawtooth', volume: 0.26 });
  playTone(ctx, { freq: 311, endFreq: 293, startOffset: 0.15, duration: 0.6, type: 'square', volume: 0.14 });
  playTone(ctx, { freq: 92, endFreq: 48, startOffset: 0.45, duration: 0.75, type: 'sawtooth', volume: 0.22 });
}

/** Sirene de Reunião de Emergência */
export function playMeetingSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  playTone(ctx, { freq: 740, startOffset: 0, duration: 0.18, type: 'square', volume: 0.14 });
  playTone(ctx, { freq: 554, startOffset: 0.2, duration: 0.18, type: 'square', volume: 0.14 });
  playTone(ctx, { freq: 740, startOffset: 0.4, duration: 0.22, type: 'square', volume: 0.15 });
  playTone(ctx, { freq: 880, startOffset: 0.65, duration: 0.4, type: 'triangle', volume: 0.18 });
}

/** Som de revelação / resultado da votação */
export function playVotingResultSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  playTone(ctx, { freq: 293.66, startOffset: 0, duration: 0.3, type: 'triangle', volume: 0.18 });
  playTone(ctx, { freq: 261.63, startOffset: 0.28, duration: 0.3, type: 'triangle', volume: 0.18 });
  playTone(ctx, { freq: 196.0, endFreq: 146.83, startOffset: 0.55, duration: 0.65, type: 'sawtooth', volume: 0.18 });
}

/** Som curto futurista quando um jogador escaneia o QR e aparece em um equipamento no mapa */
export function playEquipmentScanSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  playTone(ctx, { freq: 440, endFreq: 660, startOffset: 0, duration: 0.12, type: 'sine', volume: 0.14 });
  playTone(ctx, { freq: 660, startOffset: 0.1, duration: 0.14, type: 'triangle', volume: 0.12 });
}

/** Fanfarra de vitória (Tripulantes ou Impostores) */
export function playVictorySound(winnerTeam: 'TRIPULANTES' | 'IMPOSTORES' | null): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  if (winnerTeam === 'TRIPULANTES') {
    playTone(ctx, { freq: 523.25, startOffset: 0, duration: 0.2, type: 'triangle', volume: 0.2 });
    playTone(ctx, { freq: 659.25, startOffset: 0.18, duration: 0.2, type: 'triangle', volume: 0.2 });
    playTone(ctx, { freq: 783.99, startOffset: 0.36, duration: 0.22, type: 'triangle', volume: 0.22 });
    playTone(ctx, { freq: 1046.5, startOffset: 0.58, duration: 0.65, type: 'sine', volume: 0.24 });
  } else {
    playTone(ctx, { freq: 220, startOffset: 0, duration: 0.3, type: 'sawtooth', volume: 0.2 });
    playTone(ctx, { freq: 207.65, startOffset: 0.28, duration: 0.3, type: 'sawtooth', volume: 0.2 });
    playTone(ctx, { freq: 196.0, startOffset: 0.56, duration: 0.3, type: 'sawtooth', volume: 0.2 });
    playTone(ctx, { freq: 146.83, endFreq: 110, startOffset: 0.85, duration: 0.8, type: 'sawtooth', volume: 0.22 });
  }
}
