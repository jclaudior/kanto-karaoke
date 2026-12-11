/**
 * Síntese avançada de efeitos sonoros inspirados em Among Us via Web Audio API.
 * Usa camadas de osciladores, filtros passa-baixa/banda, ruído filtrado e sub-bass
 * para entregar sons encorpados e reconhecíveis na TV sem arquivos externos e sem
 * interromper o player de música do YouTube.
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
    const compressor = sharedCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, sharedCtx.currentTime);
    compressor.knee.setValueAtTime(12, sharedCtx.currentTime);
    compressor.ratio.setValueAtTime(8, sharedCtx.currentTime);
    compressor.attack.setValueAtTime(0.002, sharedCtx.currentTime);
    compressor.release.setValueAtTime(0.18, sharedCtx.currentTime);

    const gain = sharedCtx.createGain();
    gain.gain.setValueAtTime(2.4, sharedCtx.currentTime);

    gain.connect(compressor);
    compressor.connect(sharedCtx.destination);
    masterBus = gain;
  }
  return sharedCtx;
}

function playSynth(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    startOffset: number;
    duration: number;
    type?: OscillatorType;
    volume?: number;
    attack?: number;
    filterFreq?: number;
    filterEndFreq?: number;
    filterType?: BiquadFilterType;
    detune?: number;
  }
) {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type ?? 'sawtooth';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.detune) {
    osc.detune.setValueAtTime(opts.detune, now);
  }
  if (opts.endFreq && opts.endFreq !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + opts.duration);
  }

  const attack = opts.attack ?? 0.015;
  const vol = Math.min(1, opts.volume ?? 0.35);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(vol, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  if (opts.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'lowpass';
    filter.Q.setValueAtTime(2.5, now);
    filter.frequency.setValueAtTime(opts.filterFreq, now);
    if (opts.filterEndFreq) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.filterEndFreq),
        now + opts.duration
      );
    }
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(masterBus ?? ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.04);
}

function playNoiseBurst(
  ctx: AudioContext,
  opts: {
    startOffset: number;
    duration: number;
    volume?: number;
    filterType?: BiquadFilterType;
    freqStart: number;
    freqEnd: number;
  }
) {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * opts.duration));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const now = ctx.currentTime + opts.startOffset;
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.Q.setValueAtTime(1.8, now);
  filter.frequency.setValueAtTime(opts.freqStart, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.freqEnd), now + opts.duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(opts.volume ?? 0.35, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(masterBus ?? ctx.destination);
  source.start(now);
  source.stop(now + opts.duration + 0.03);
}

/**
 * Início da partida — impacto cinematográfico "SHHH / Role Reveal"
 * (whoosh suave + sub-bass profundo + acorde espacial misterioso em Dó menor).
 */
export function playMatchStartSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  // "Shhh" inicial curto de ar/espaço
  playNoiseBurst(ctx, {
    startOffset: 0,
    duration: 0.32,
    volume: 0.25,
    filterType: 'bandpass',
    freqStart: 2800,
    freqEnd: 900,
  });
  // Sub-bass cinematográfico (BWAAAM)
  playSynth(ctx, {
    freq: 65.41,
    endFreq: 55,
    startOffset: 0.12,
    duration: 1.5,
    type: 'sawtooth',
    volume: 0.45,
    attack: 0.04,
    filterFreq: 260,
    filterEndFreq: 95,
  });
  // Acorde espacial tenso (C3 + G3 + Eb4 + B4)
  const chord = [130.81, 196.0, 311.13, 493.88];
  chord.forEach((f, idx) => {
    playSynth(ctx, {
      freq: f,
      startOffset: 0.14 + idx * 0.03,
      duration: 1.4,
      type: 'triangle',
      volume: 0.24,
      attack: 0.08,
      filterFreq: 1200,
      filterEndFreq: 450,
    });
  });
}

/**
 * Alarme de Sabotagem — sirene clássica do Reator/O2 do Among Us
 * (pulsos graves-agudos com timbre eletrônico de emergência).
 */
export function playSabotageAlarmSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  for (let i = 0; i < 3; i++) {
    const t = i * 0.52;
    // Tom agudo de alerta com leve queda (clássico "WEE-OOO")
    playSynth(ctx, {
      freq: 587.33, // D5
      endFreq: 466.16, // Bb4
      startOffset: t,
      duration: 0.36,
      type: 'sawtooth',
      volume: 0.38,
      attack: 0.015,
      filterFreq: 1400,
      filterEndFreq: 700,
    });
    // Sub-pulso grave sincronizado
    playSynth(ctx, {
      freq: 146.83,
      endFreq: 116.54,
      startOffset: t,
      duration: 0.34,
      type: 'triangle',
      volume: 0.32,
      attack: 0.01,
    });
  }
}

/**
 * Equipamento reparado — chime cristalino "Task Complete"
 * (sequência rápida brilhante tipo sino metálico de confirmação).
 */
export function playRepairSuccessSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  const notes = [587.33, 739.99, 880.0, 1174.66]; // D5 -> F#5 -> A5 -> D6
  notes.forEach((f, idx) => {
    playSynth(ctx, {
      freq: f,
      startOffset: idx * 0.075,
      duration: idx === notes.length - 1 ? 0.55 : 0.22,
      type: 'sine',
      volume: 0.38,
      attack: 0.008,
    });
    // Harmônico brilhante de sino
    playSynth(ctx, {
      freq: f * 2,
      startOffset: idx * 0.075,
      duration: idx === notes.length - 1 ? 0.35 : 0.14,
      type: 'triangle',
      volume: 0.14,
      attack: 0.005,
    });
  });
}

/**
 * Eliminação / Corpo reportado — o clássico impacto dramático "DUN-DUN-DUUUN!"
 * com batida percussiva e metais graves de suspense.
 */
export function playEliminationSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  // Batida de impacto inicial (thud + ruído metálico)
  playNoiseBurst(ctx, {
    startOffset: 0,
    duration: 0.16,
    volume: 0.48,
    filterType: 'lowpass',
    freqStart: 1200,
    freqEnd: 160,
  });
  playSynth(ctx, {
    freq: 140,
    endFreq: 42,
    startOffset: 0,
    duration: 0.32,
    type: 'sine',
    volume: 0.65,
    attack: 0.005,
  });

  // 3 golpes dramáticos estilo Among Us ("DUN... DUN... DUUUUN!")
  const hits = [
    { offset: 0.08, freq: 233.08, dur: 0.26 }, // Bb3
    { offset: 0.36, freq: 220.0, dur: 0.26 }, // A3
    { offset: 0.64, freq: 155.56, dur: 1.05 }, // Eb3 (tensão máxima!)
  ];
  hits.forEach((h) => {
    playSynth(ctx, {
      freq: h.freq,
      startOffset: h.offset,
      duration: h.dur,
      type: 'sawtooth',
      volume: 0.42,
      attack: 0.01,
      filterFreq: 950,
      filterEndFreq: 280,
    });
    playSynth(ctx, {
      freq: h.freq / 2,
      startOffset: h.offset,
      duration: h.dur,
      type: 'triangle',
      volume: 0.45,
      attack: 0.01,
    });
    // Harmônico dissonante leve (trítono) no último golpe
    if (h.dur > 0.5) {
      playSynth(ctx, {
        freq: h.freq * 1.414,
        startOffset: h.offset,
        duration: h.dur,
        type: 'sawtooth',
        volume: 0.2,
        attack: 0.02,
        filterFreq: 750,
        filterEndFreq: 240,
      });
    }
  });
}

/**
 * Reunião de Emergência — buzina dupla marcante do botão vermelho da Cafeteria!
 * ("BZZ-HAAAWN! BZZ-HAAAWN!" em acorde dissonante metálico).
 */
export function playMeetingSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  // Clique do vidro/botão de emergência
  playNoiseBurst(ctx, {
    startOffset: 0,
    duration: 0.09,
    volume: 0.42,
    filterType: 'highpass',
    freqStart: 1800,
    freqEnd: 700,
  });
  // Duas buzinas de emergência potentes (intervalo tenso estilo alarme espacial)
  [0.08, 0.56].forEach((offset, idx) => {
    const dur = idx === 0 ? 0.38 : 0.72;
    playSynth(ctx, {
      freq: 440,
      endFreq: 425,
      startOffset: offset,
      duration: dur,
      type: 'sawtooth',
      volume: 0.42,
      attack: 0.01,
      filterFreq: 1600,
      filterEndFreq: 950,
    });
    playSynth(ctx, {
      freq: 622.25, // Eb5 (trítono com A4 = som clássico de alarme!)
      endFreq: 605,
      startOffset: offset,
      duration: dur,
      type: 'square',
      volume: 0.28,
      attack: 0.01,
      filterFreq: 1500,
      filterEndFreq: 850,
    });
    playSynth(ctx, {
      freq: 110,
      startOffset: offset,
      duration: dur,
      type: 'triangle',
      volume: 0.35,
      attack: 0.01,
    });
  });
}

/**
 * Resultado da votação / Ejeção — som de escotilha espacial abrindo + notas de suspense.
 */
export function playVotingResultSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  // Escotilha / ar saindo no espaço
  playNoiseBurst(ctx, {
    startOffset: 0,
    duration: 0.75,
    volume: 0.36,
    filterType: 'bandpass',
    freqStart: 2200,
    freqEnd: 240,
  });
  // Notas espaciais melancólicas de ejeção
  [392.0, 349.23, 311.13, 261.63].forEach((f, idx) => {
    playSynth(ctx, {
      freq: f,
      startOffset: 0.18 + idx * 0.22,
      duration: idx === 3 ? 0.85 : 0.35,
      type: 'sine',
      volume: 0.32,
      attack: 0.02,
    });
  });
}

/** Som curto futurista ao abrir um terminal/equipamento via QR Code */
export function playEquipmentScanSound(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  playSynth(ctx, { freq: 660, startOffset: 0, duration: 0.08, type: 'sine', volume: 0.3, attack: 0.005 });
  playSynth(ctx, { freq: 990, startOffset: 0.075, duration: 0.14, type: 'triangle', volume: 0.28, attack: 0.005 });
}

/** Fanfarra de vitória (Tripulantes brilhante vs Impostores sombria) */
export function playVictorySound(winnerTeam: 'TRIPULANTES' | 'IMPOSTORES' | null): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  if (winnerTeam === 'TRIPULANTES') {
    const melody = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    melody.forEach((f, idx) => {
      playSynth(ctx, {
        freq: f,
        startOffset: idx * 0.14,
        duration: idx === 3 ? 1.1 : 0.3,
        type: 'triangle',
        volume: 0.38,
        attack: 0.015,
      });
    });
    // Acorde final brilhante
    [523.25, 659.25, 783.99].forEach((f) => {
      playSynth(ctx, {
        freq: f,
        startOffset: 0.42,
        duration: 1.1,
        type: 'sine',
        volume: 0.24,
        attack: 0.03,
      });
    });
  } else {
    // Acorde sombrio dramático de derrota dos tripulantes / vitória dos impostores
    const notes = [233.08, 220.0, 207.65, 130.81]; // Bb3 -> A3 -> Ab3 -> C3
    notes.forEach((f, idx) => {
      playSynth(ctx, {
        freq: f,
        startOffset: idx * 0.24,
        duration: idx === 3 ? 1.35 : 0.32,
        type: 'sawtooth',
        volume: 0.4,
        attack: 0.015,
        filterFreq: 850,
        filterEndFreq: 220,
      });
      playSynth(ctx, {
        freq: f / 2,
        startOffset: idx * 0.24,
        duration: idx === 3 ? 1.35 : 0.32,
        type: 'triangle',
        volume: 0.38,
        attack: 0.015,
      });
    });
  }
}
