import React, { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, QrCode, X } from 'lucide-react';
import jsQR from 'jsqr';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onEquipmentCodeDetected: (code: string) => void;
}

/**
 * Extrai o código do equipamento (ex: EQ-AYSKE2) a partir de uma URL de QR Code
 * ou de um código digitado manualmente pelo jogador.
 */
export function extractEquipmentCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Caso seja uma URL contendo /equipamento/<CODE>
  const urlMatch = trimmed.match(/\/equipamento\/([A-Za-z0-9_-]+)/i);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1].toUpperCase();
  }

  // Caso seja o código direto (ex: EQ-AYSKE2 ou apenas AYSKE2)
  const clean = trimmed.toUpperCase().replace(/\s+/g, '');
  if (/^EQ-[A-Z0-9]{4,16}$/.test(clean)) {
    return clean;
  }
  if (/^[A-Z0-9]{4,12}$/.test(clean)) {
    return `EQ-${clean}`;
  }
  return null;
}

export function QrScannerModal({
  open,
  onClose,
  onEquipmentCodeDetected,
}: QrScannerModalProps) {
  const [mode, setMode] = useState<'CAMERA' | 'MANUAL'>('CAMERA');
  const [manualCode, setManualCode] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const detectedRef = useRef(false);
  const onDetectedRef = useRef(onEquipmentCodeDetected);
  onDetectedRef.current = onEquipmentCodeDetected;

  useEffect(() => {
    if (!open) {
      setManualCode('');
      setManualError(null);
      setCameraError(null);
      setCameraReady(false);
      detectedRef.current = false;
      return;
    }

    if (mode !== 'CAMERA') return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let scanTimer: number | null = null;
    detectedRef.current = false;
    setCameraError(null);
    setCameraReady(false);

    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Câmera não disponível neste navegador. Use a opção "Digitar código".');
        return;
      }
      try {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false,
          });
        } catch (firstErr) {
          const name = firstErr instanceof DOMException ? firstErr.name : '';
          if (name === 'NotAllowedError' || name === 'SecurityError') {
            throw firstErr;
          }
          // Fallback genérico para dispositivos Android que rejeitam constraints de facingMode
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setCameraReady(true);

        const tick = () => {
          if (cancelled || detectedRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imageData = ctx.getImageData(0, 0, c.width, c.height);
              const qr = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (qr?.data) {
                const code = extractEquipmentCode(qr.data);
                if (code) {
                  detectedRef.current = true;
                  onDetectedRef.current(code);
                  return;
                }
              }
            }
          }
          scanTimer = window.setTimeout(tick, 180);
        };
        scanTimer = window.setTimeout(tick, 250);
      } catch (err) {
        if (!cancelled) {
          const name = err instanceof DOMException ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setCameraError(
              'Permissão de câmera bloqueada no navegador. Libere o acesso à câmera no cadeado da barra de endereço ou digite o código abaixo.'
            );
          } else {
            setCameraError(
              'Não foi possível abrir a câmera agora. Você pode digitar o código da etiqueta abaixo.'
            );
          }
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (scanTimer !== null) window.clearTimeout(scanTimer);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, mode]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSuffix = manualCode.trim().toUpperCase().replace(/^EQ-/, '').replace(/[^A-Z0-9]/g, '');
    const extracted = extractEquipmentCode(`EQ-${cleanedSuffix}`);
    if (!extracted) {
      setManualError('Código inválido. Digite os caracteres após EQ- (ex: AYSKE2).');
      return;
    }
    setManualError(null);
    onEquipmentCodeDetected(extracted);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ler QR Code ou digitar código do equipamento"
    >
      <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#14141F] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-rose-400" />
            <h3 className="font-display text-base font-extrabold text-white">
              Acessar Equipamento
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#0B0B12] p-1 border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setMode('CAMERA')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
                mode === 'CAMERA' ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Camera className="h-4 w-4" />
              Ler QR Code
            </button>
            <button
              type="button"
              onClick={() => setMode('MANUAL')}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
                mode === 'MANUAL' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Keyboard className="h-4 w-4" />
              Digitar código
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {mode === 'CAMERA' ? (
            <div className="space-y-3">
              <div className="relative aspect-square w-full max-h-[300px] mx-auto rounded-2xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />

                {/* Mira do leitor de QR */}
                {cameraReady && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-48 h-48 rounded-2xl border-2 border-rose-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                  </div>
                )}

                {!cameraReady && !cameraError && (
                  <p className="absolute text-xs text-zinc-300">Abrindo câmera...</p>
                )}

                {cameraError && (
                  <div className="absolute inset-0 bg-[#0B0B12]/95 p-5 flex flex-col items-center justify-center text-center gap-3">
                    <p className="text-xs text-amber-200">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => setMode('MANUAL')}
                      className="rounded-xl bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
                    >
                      Digitar código manualmente
                    </button>
                  </div>
                )}
              </div>

              <p className="text-xs text-center text-zinc-400">
                Aponte a câmera para o QR Code colado no equipamento físico.
              </p>
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <label htmlFor="manualEqCode" className="block text-xs font-semibold text-zinc-300">
                Digite apenas o código após <strong className="font-mono text-rose-300">EQ-</strong> (ex: AYSKE2)
              </label>
              <div className="flex items-stretch rounded-xl border border-white/15 bg-[#0B0B12] overflow-hidden focus-within:border-violet-400">
                <span className="inline-flex items-center px-3.5 bg-white/[0.06] border-r border-white/10 font-mono text-base font-extrabold tracking-widest text-rose-300 select-none">
                  EQ-
                </span>
                <input
                  id="manualEqCode"
                  type="text"
                  value={manualCode}
                  onChange={(e) => {
                    const sanitized = e.target.value
                      .toUpperCase()
                      .replace(/^EQ-?/i, '')
                      .replace(/[^A-Z0-9]/g, '')
                      .slice(0, 12);
                    setManualCode(sanitized);
                    if (manualError) setManualError(null);
                  }}
                  placeholder="AYSKE2"
                  autoFocus
                  autoComplete="off"
                  className="flex-1 bg-transparent px-3.5 py-3 font-mono text-base font-extrabold tracking-widest text-white placeholder:text-zinc-500 focus:outline-none uppercase"
                />
              </div>
              {manualError && <p className="text-xs text-rose-300 font-semibold">{manualError}</p>}
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-45 px-5 py-3 text-sm font-extrabold text-white cursor-pointer"
              >
                <QrCode className="h-4 w-4" />
                Acessar EQ-{manualCode || 'XXXXXX'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
