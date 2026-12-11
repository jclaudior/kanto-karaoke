import { AlertTriangle, CheckCircle2, Radio, Wrench } from 'lucide-react';
import type { ImpostorPublicEquipment, ImpostorPublicPlayer } from '../types/impostor';
import { CrewmateAvatar } from './CrewmateAvatar';

interface TvImpostorMapProps {
  equipments: ImpostorPublicEquipment[];
  players: ImpostorPublicPlayer[];
}

interface RoomSlot {
  /** Posição percentual X (0..100) do centro da sala no mapa */
  x: number;
  /** Posição percentual Y (0..100) do centro da sala no mapa */
  y: number;
  wing: string;
}

// Layouts sem sobreposição ao redor da Cafeteria central (50, 51)
const SLOTS_UP_TO_8: RoomSlot[] = [
  { x: 16, y: 20, wing: 'Motor Superior' },
  { x: 50, y: 14, wing: 'Armas' },
  { x: 84, y: 20, wing: 'Navegação' },
  { x: 14, y: 51, wing: 'Reator' },
  { x: 86, y: 51, wing: 'Oxigênio' },
  { x: 16, y: 83, wing: 'Elétrica' },
  { x: 50, y: 87, wing: 'Armazém' },
  { x: 84, y: 83, wing: 'Comunicações' },
];

// Layout 3 topo + 2 esquerda + 2 direita + 3 embaixo (perfeito para 9–10 equipamentos, ZERO sobreposição!)
const SLOTS_9_TO_10: RoomSlot[] = [
  { x: 22, y: 13, wing: 'Motor Superior' },
  { x: 50, y: 13, wing: 'Armas' },
  { x: 78, y: 13, wing: 'Navegação' },
  { x: 12, y: 38, wing: 'Reator' },
  { x: 88, y: 38, wing: 'Oxigênio' },
  { x: 12, y: 64, wing: 'Segurança' },
  { x: 88, y: 64, wing: 'Escudos' },
  { x: 22, y: 88, wing: 'Elétrica' },
  { x: 50, y: 88, wing: 'Armazém' },
  { x: 78, y: 88, wing: 'Comunicações' },
];

// Layout 4 topo + 2 esquerda + 2 direita + 4 embaixo (para 11–12 equipamentos)
const SLOTS_11_TO_12: RoomSlot[] = [
  { x: 14, y: 13, wing: 'Motor Sup.' },
  { x: 38, y: 13, wing: 'Enfermaria' },
  { x: 62, y: 13, wing: 'Armas' },
  { x: 86, y: 13, wing: 'Navegação' },
  { x: 11, y: 39, wing: 'Reator' },
  { x: 89, y: 39, wing: 'Oxigênio' },
  { x: 11, y: 63, wing: 'Segurança' },
  { x: 89, y: 63, wing: 'Escudos' },
  { x: 14, y: 88, wing: 'Motor Inf.' },
  { x: 38, y: 88, wing: 'Elétrica' },
  { x: 62, y: 88, wing: 'Armazém' },
  { x: 86, y: 88, wing: 'Comunicações' },
];

function getSlotForIndex(index: number, total: number): RoomSlot {
  const pool =
    total <= 8 ? SLOTS_UP_TO_8 : total <= 10 ? SLOTS_9_TO_10 : SLOTS_11_TO_12;
  if (index < pool.length) {
    return pool[index];
  }
  const angle = (index / Math.max(1, total)) * Math.PI * 2;
  return {
    x: 50 + Math.cos(angle) * 39,
    y: 51 + Math.sin(angle) * 37,
    wing: `Setor ${index + 1}`,
  };
}

/**
 * Mapa tático da nave estilo Among Us (The Skeld) para a TV:
 * - Cafeteria central com botão de emergência e tripulantes em espera.
 * - Salas dos equipamentos ligadas por corredores com status OPERACIONAL / SABOTADO.
 * - Quando um jogador escaneia o QR Code de um equipamento no celular, o boneco dele
 *   aparece ao vivo naquela sala do mapa com pulso de radar!
 */
export function TvImpostorMap({ equipments, players }: TvImpostorMapProps) {
  const placedRooms = equipments.map((eq, idx) => ({
    equipment: eq,
    slot: getSlotForIndex(idx, equipments.length),
  }));

  // Jogadores atualmente presentes em algum equipamento (escaneando / reparando)
  const busyUserIds = new Set<number>();
  for (const eq of equipments) {
    if (eq.repairingByUserId) {
      busyUserIds.add(eq.repairingByUserId);
    }
  }

  const cafeteriaPlayers = players.filter((p) => p.alive && !busyUserIds.has(p.userId));

  return (
    <div className="relative flex-1 min-h-0 rounded-2xl border border-cyan-500/25 bg-[#060914] overflow-hidden select-none">
      {/* Fundo estrelado espacial */}
      <div
        className="pointer-events-none absolute inset-0 opacity-50"
        style={{
          backgroundImage:
            'radial-gradient(1.5px 1.5px at 12% 18%, #fff 90%, transparent), radial-gradient(1px 1px at 28% 72%, #93c5fd 90%, transparent), radial-gradient(1.5px 1.5px at 74% 14%, #fff 90%, transparent), radial-gradient(1px 1px at 88% 64%, #fde68a 90%, transparent), radial-gradient(1.5px 1.5px at 46% 90%, #fff 90%, transparent), radial-gradient(1px 1px at 63% 35%, #c4b5fd 90%, transparent), radial-gradient(1.5px 1.5px at 8% 88%, #fff 90%, transparent), radial-gradient(1px 1px at 93% 24%, #7dd3fc 90%, transparent)',
        }}
      />

      {/* SVG: Casco estilizado da nave + corredores ligando cada sala à Cafeteria (50, 50) */}
      <svg
        className="pointer-events-none absolute inset-0 w-full h-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {/* Silhueta do casco da nave */}
        <path
          d="M 10 26 L 26 10 L 74 10 L 92 32 L 92 68 L 74 90 L 26 90 L 10 74 Z"
          fill="#0F172A"
          fillOpacity="0.65"
          stroke="#334155"
          strokeWidth="0.6"
        />

        {/* Corredores da Cafeteria até cada sala de equipamento */}
        {placedRooms.map(({ equipment, slot }) => {
          const sabotaged = equipment.status === 'SABOTADO';
          const occupied = Boolean(equipment.repairingByUserId);
          return (
            <g key={`corridor-${equipment.gameEquipmentId}`}>
              {/* Parede externa do corredor */}
              <line
                x1={50}
                y1={50}
                x2={slot.x}
                y2={slot.y}
                stroke="#1E293B"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              {/* Piso interno do corredor */}
              <line
                x1={50}
                y1={50}
                x2={slot.x}
                y2={slot.y}
                stroke={sabotaged ? '#991B1B' : occupied ? '#0E7490' : '#334155'}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray={sabotaged ? '2 1.2' : undefined}
              />
            </g>
          );
        })}
      </svg>

      {/* ================= CAFETERIA CENTRAL ================= */}
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2 z-10 w-[25%] min-w-[165px] max-w-[240px]"
        style={{ left: '50%', top: '51%' }}
      >
        <div className="rounded-3xl border-2 border-cyan-400/45 bg-[#111B30]/95 shadow-2xl shadow-cyan-950/70 p-3 text-center space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">
            <Radio className="h-3.5 w-3.5" />
            Cafeteria • Central
          </div>

          {/* Mesa com botão de emergência */}
          <div className="mx-auto w-12 h-12 rounded-full border-2 border-slate-500 bg-slate-800/90 flex items-center justify-center shadow-inner">
            <div className="w-6 h-6 rounded-full bg-rose-600 border-2 border-rose-300/70 shadow-md shadow-rose-600/60" />
          </div>

          {/* Tripulantes atualmente na Cafeteria */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 min-h-[34px]">
            {cafeteriaPlayers.length === 0 ? (
              <span className="text-[10px] text-zinc-400 italic">Todos espalhados na nave</span>
            ) : (
              cafeteriaPlayers.map((p) => (
                <div
                  key={p.userId}
                  className="inline-flex items-center gap-1 rounded-full bg-black/45 border border-white/10 px-2 py-0.5"
                  title={p.displayName}
                >
                  <CrewmateAvatar userId={p.userId} alive={true} size="xs" />
                  <span className="text-[10px] font-bold text-white max-w-[64px] truncate">
                    {p.displayName}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ================= SALAS DOS EQUIPAMENTOS ================= */}
      {placedRooms.map(({ equipment, slot }) => {
        const sabotaged = equipment.status === 'SABOTADO';
        const hasPlayerHere = Boolean(equipment.repairingByUserId && equipment.repairingByDisplayName);

        const dense = equipments.length > 8;
        return (
          <div
            key={equipment.gameEquipmentId}
            className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 ${
              dense
                ? 'w-[20%] min-w-[138px] max-w-[205px]'
                : 'w-[23%] min-w-[155px] max-w-[225px]'
            }`}
            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
          >
            <div
              className={`relative rounded-2xl border-2 p-2.5 shadow-xl transition-all duration-300 ${
                sabotaged
                  ? 'border-rose-500 bg-rose-950/90 shadow-rose-900/50'
                  : hasPlayerHere
                    ? 'border-cyan-400 bg-[#102438]/95 shadow-cyan-900/50'
                    : 'border-slate-600/80 bg-[#131A2C]/95'
              }`}
            >
              {/* Cabeçalho da sala */}
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-400 truncate">
                    {slot.wing} • {equipment.code}
                  </p>
                  <p className="font-display text-xs sm:text-sm font-extrabold text-white truncate">
                    {equipment.name}
                  </p>
                </div>
                {sabotaged ? (
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 animate-bounce" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                )}
              </div>

              {/* Status pill */}
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                    sabotaged
                      ? 'bg-rose-500 text-white animate-pulse'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {sabotaged ? 'SABOTADO' : 'OPERACIONAL'}
                </span>
              </div>

              {/* Boneco ao vivo do jogador que escaneou o QR Code deste equipamento! */}
              {hasPlayerHere && equipment.repairingByUserId && (
                <div className="mt-2 rounded-xl border border-amber-300/60 bg-black/65 px-2 py-1.5 flex items-center gap-2 animate-pulse">
                  <div className="relative">
                    <CrewmateAvatar userId={equipment.repairingByUserId} alive={true} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold text-amber-300 truncate leading-tight">
                      {equipment.repairingByDisplayName}
                    </p>
                    <p className="text-[9px] font-bold text-cyan-200 flex items-center gap-1">
                      <Wrench className="h-2.5 w-2.5" />
                      {sabotaged ? 'Reparando agora...' : 'No equipamento'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
