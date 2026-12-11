import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, Trash2, Undo2 } from 'lucide-react';
import type { DrawingStroke, StrokePoint } from '../types/api';

const COLORS = [
  '#111827', // Preto
  '#EF4444', // Vermelho
  '#F97316', // Laranja
  '#EAB308', // Amarelo
  '#22C55E', // Verde
  '#06B6D4', // Ciano
  '#2563EB', // Azul
  '#8B5CF6', // Roxo
  '#EC4899', // Rosa
  '#92400E', // Marrom
];

const BRUSH_SIZES = [
  { label: 'P', width: 4 },
  { label: 'M', width: 9 },
  { label: 'G', width: 18 },
];

interface GarticCanvasProps {
  strokes: DrawingStroke[];
  interactive?: boolean;
  onCommitStroke?: (stroke: DrawingStroke) => void;
  onUndo?: () => void;
  onClear?: () => void;
  className?: string;
}

export function GarticCanvas({
  strokes,
  interactive = false,
  onCommitStroke,
  onUndo,
  onClear,
  className = '',
}: GarticCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activePointsRef = useRef<StrokePoint[]>([]);
  const isDrawingRef = useRef(false);

  const [color, setColor] = useState('#111827');
  const [brushWidth, setBrushWidth] = useState(9);
  const [eraser, setEraser] = useState(false);
  const [localPreviewStroke, setLocalPreviewStroke] = useState<DrawingStroke | null>(null);

  const drawSingleStroke = useCallback(
    (ctx: CanvasRenderingContext2D, stroke: DrawingStroke, width: number, height: number) => {
      if (!stroke.points || stroke.points.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = stroke.eraser ? '#FFFFFF' : stroke.color;
      // Scale stroke width proportionally to canvas width (reference 800px)
      const scale = Math.max(0.5, width / 800);
      ctx.lineWidth = Math.max(2, stroke.width * scale);

      ctx.beginPath();
      const first = stroke.points[0];
      const fx = first.x * width;
      const fy = first.y * height;

      if (stroke.points.length === 1) {
        ctx.fillStyle = stroke.eraser ? '#FFFFFF' : stroke.color;
        ctx.arc(fx, fy, ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.moveTo(fx, fy);
        for (let i = 1; i < stroke.points.length; i++) {
          const prev = stroke.points[i - 1];
          const curr = stroke.points[i];
          const midX = ((prev.x + curr.x) / 2) * width;
          const midY = ((prev.y + curr.y) / 2) * height;
          ctx.quadraticCurveTo(prev.x * width, prev.y * height, midX, midY);
        }
        const last = stroke.points[stroke.points.length - 1];
        ctx.lineTo(last.x * width, last.y * height);
        ctx.stroke();
      }
      ctx.restore();
    },
    []
  );

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const displayWidth = canvas.clientWidth;
    const displayHeight = canvas.clientHeight;
    if (displayWidth === 0 || displayHeight === 0) return;

    const targetW = Math.round(displayWidth * dpr);
    const targetH = Math.round(displayHeight * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, displayWidth, displayHeight);

    for (const stroke of strokes) {
      drawSingleStroke(ctx, stroke, displayWidth, displayHeight);
    }
    if (localPreviewStroke) {
      drawSingleStroke(ctx, localPreviewStroke, displayWidth, displayHeight);
    }
    ctx.restore();
  }, [strokes, localPreviewStroke, drawSingleStroke]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => redraw());
    obs.observe(container);
    return () => obs.disconnect();
  }, [redraw]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const makeStrokeObj = (points: StrokePoint[]): DrawingStroke => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    color,
    width: eraser ? brushWidth * 2 : brushWidth,
    eraser,
    points,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    isDrawingRef.current = true;
    activePointsRef.current = [pt];
    setLocalPreviewStroke(makeStrokeObj([pt]));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !isDrawingRef.current) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    const pts = activePointsRef.current;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) {
      return;
    }
    pts.push(pt);
    setLocalPreviewStroke(makeStrokeObj([...pts]));

    // Stream chunk every 28 points so TV sees the drawing appearing live while drawing!
    if (pts.length >= 28 && onCommitStroke) {
      const chunk = makeStrokeObj([...pts]);
      onCommitStroke(chunk);
      activePointsRef.current = [pt];
      setLocalPreviewStroke(makeStrokeObj([pt]));
    }
  };

  const finishStroke = () => {
    if (!interactive || !isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = activePointsRef.current;
    activePointsRef.current = [];
    setLocalPreviewStroke(null);
    if (pts.length > 0 && onCommitStroke) {
      onCommitStroke(makeStrokeObj(pts));
    }
  };

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div
        ref={containerRef}
        className="relative w-full aspect-[16/10] rounded-2xl overflow-hidden bg-white shadow-xl ring-2 ring-white/15"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`w-full h-full block ${interactive ? 'touch-none cursor-crosshair' : 'pointer-events-none'}`}
        />
      </div>

      {interactive && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141420] p-3 flex flex-wrap items-center justify-between gap-3">
          {/* Color swatches */}
          <div className="flex flex-wrap items-center gap-1.5">
            {COLORS.map((swatch) => {
              const selected = !eraser && color === swatch;
              return (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => {
                    setEraser(false);
                    setColor(swatch);
                  }}
                  aria-label={`Cor ${swatch}`}
                  className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                    selected ? 'border-white scale-110 ring-2 ring-sky-400' : 'border-white/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              );
            })}
          </div>

          {/* Brush sizes + Tools */}
          <div className="flex items-center gap-1.5">
            {BRUSH_SIZES.map((b) => {
              const active = brushWidth === b.width;
              return (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => setBrushWidth(b.width)}
                  className={`h-8 w-8 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500 text-black border-sky-400'
                      : 'bg-white/[0.05] text-zinc-300 border-white/[0.1] hover:bg-white/[0.1]'
                  }`}
                  title={`Espessura ${b.label}`}
                >
                  {b.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setEraser((prev) => !prev)}
              className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                eraser
                  ? 'bg-amber-400 text-black border-amber-300'
                  : 'bg-white/[0.05] text-zinc-300 border-white/[0.1] hover:bg-white/[0.1]'
              }`}
              title="Borracha"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Borracha</span>
            </button>

            {onUndo && (
              <button
                type="button"
                onClick={onUndo}
                disabled={strokes.length === 0}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-40 text-zinc-200 transition-colors cursor-pointer"
                title="Desfazer último traço"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
            )}

            {onClear && (
              <button
                type="button"
                onClick={onClear}
                disabled={strokes.length === 0}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 text-rose-300 transition-colors cursor-pointer"
                title="Limpar quadro"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
