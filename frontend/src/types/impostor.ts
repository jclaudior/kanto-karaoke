export type ImpostorGameStatus =
  | 'LOBBY'
  | 'DISTRIBUINDO_PAPEIS'
  | 'EM_ANDAMENTO'
  | 'ELIMINACAO'
  | 'REUNIAO'
  | 'VOTACAO'
  | 'RESULTADO_VOTACAO'
  | 'FINALIZADA'
  | 'CANCELADA';

export type ImpostorRole = 'TRIPULANTE' | 'IMPOSTOR';
export type ImpostorEquipmentStatus = 'OPERACIONAL' | 'SABOTAGEM_PROGRAMADA' | 'SABOTADO' | 'EM_REPARO';
export type ImpostorEliminationCause = 'PALAVRA_IMPOSTOR' | 'PALAVRA_INFECTADA' | 'VOTACAO';
export type ImpostorMeetingStatus = 'DISCUSSAO' | 'VOTACAO' | 'CONCLUIDA';
export type ImpostorTieRule = 'NO_EJECTION' | 'RANDOM_FROM_TIED';
export type ImpostorWinnerTeam = 'TRIPULANTES' | 'IMPOSTORES';
export type ImpostorPrintStatus =
  | 'PREPARED'
  | 'SENT'
  | 'CONFIRMED_BY_PRINTER'
  | 'PHYSICALLY_VALIDATED'
  | 'FAILED';

export interface ImpostorEquipment {
  id: number;
  groupId: number;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  qrPath: string;
  createdAt: string;
}

export interface ImpostorPrintJob {
  id: number;
  equipmentId: number;
  equipmentCode: string;
  equipmentName: string;
  userId: number;
  userDisplayName: string;
  printerModel: string | null;
  status: ImpostorPrintStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImpostorPublicPlayer {
  userId: number;
  displayName: string;
  alive: boolean;
  eliminationCause: ImpostorEliminationCause | null;
  revealedRole: ImpostorRole | null;
}

export interface ImpostorPublicEquipment {
  gameEquipmentId: number;
  equipmentId: number;
  code: string;
  name: string;
  description: string | null;
  status: ImpostorEquipmentStatus;
  sabotagedAt: string | null;
  repairingByUserId: number | null;
  repairingByDisplayName: string | null;
  repairStartedAt: string | null;
}

export interface ImpostorPublicElimination {
  id: number;
  eliminatedUserId: number;
  eliminatedDisplayName: string;
  equipmentName: string | null;
  usedWordText: string;
  wordRound: number;
  createdAt: string;
}

export interface ImpostorPublicMeeting {
  id: number;
  meetingNumber: number;
  status: ImpostorMeetingStatus;
  discussionEndsAt: string | null;
  votingEndsAt: string | null;
  votesCastCount: number;
  eligibleVotersCount: number;
  ejectedUserId: number | null;
  ejectedDisplayName: string | null;
  ejectedRole: ImpostorRole | null;
  wasTie: boolean;
}

export interface ImpostorPublicEvent {
  id: number;
  eventType: string;
  summary: string;
  createdAt: string;
}

export interface ImpostorPublicGameState {
  gameId: number;
  groupId: number;
  name: string;
  status: ImpostorGameStatus;
  impostorCount: number;
  maxInfectedWords: number;
  discussionSeconds: number;
  votingSeconds: number;
  eliminationAnnounceSeconds: number;
  sabotageMinDelaySeconds: number;
  sabotageMaxDelaySeconds: number;
  allowSelfVote: boolean;
  tieBreakerRule: ImpostorTieRule;
  wordRound: number;
  phaseEndsAt: string | null;
  emergencyMeetingAvailableAt: string | null;
  winnerTeam: ImpostorWinnerTeam | null;
  winnerReason: string | null;
  createdByUserId: number;
  startedAt: string | null;
  finishedAt: string | null;
  players: ImpostorPublicPlayer[];
  equipments: ImpostorPublicEquipment[];
  latestElimination: ImpostorPublicElimination | null;
  eliminations: ImpostorPublicElimination[];
  currentMeeting: ImpostorPublicMeeting | null;
  recentEvents: ImpostorPublicEvent[];
}

export interface ImpostorMySecret {
  gameId: number;
  participating: boolean;
  alive: boolean;
  role: ImpostorRole | null;
  secretWord: string | null;
  wordRound: number;
  canInfectNow: boolean;
  infectedCountThisRound: number;
  maxInfectedWords: number;
  hasPendingSabotage: boolean;
  hasVotedInCurrentMeeting: boolean;
  fellowImpostors: { userId: number; displayName: string; alive: boolean }[];
}

export interface ImpostorRepairOption {
  wordId: number;
  ownerDisplayName: string;
  wordText: string;
}

export interface EquipmentScanResponse {
  groupId: number;
  groupName: string;
  equipment: ImpostorEquipment;
  activeGameId: number | null;
  activeGameName: string | null;
  gameStatus: ImpostorGameStatus | null;
  participating: boolean;
  alive: boolean;
  visibleEquipmentStatus: ImpostorEquipmentStatus;
  canRepair: boolean;
  canSabotage: boolean;
  message: string;
  repairOptions: ImpostorRepairOption[];
}

export interface RepairResultResponse {
  outcome: 'REPAIRED' | 'ELIMINATED_IMPOSTOR_WORD' | 'ELIMINATED_INFECTED_WORD';
  message: string;
  usedWordText: string;
  gameState: ImpostorPublicGameState;
}

export interface ImpostorRealtimeEvent {
  type: string;
  groupId: number;
  gameId: number;
  message: string;
  timestamp: string;
  state: ImpostorPublicGameState;
}

export interface CreateImpostorGamePayload {
  name: string;
  impostorCount?: number;
  maxInfectedWords?: number;
  discussionSeconds?: number;
  votingSeconds?: number;
  eliminationAnnounceSeconds?: number;
  sabotageMinDelaySeconds?: number;
  sabotageMaxDelaySeconds?: number;
  allowSelfVote?: boolean;
  tieBreakerRule?: ImpostorTieRule;
  equipmentIds?: number[];
}
