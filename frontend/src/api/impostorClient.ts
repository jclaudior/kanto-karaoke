import { ApiError } from './client';
import type {
  CreateImpostorGamePayload,
  EquipmentScanResponse,
  ImpostorEquipment,
  ImpostorMySecret,
  ImpostorPrintJob,
  ImpostorPrintStatus,
  ImpostorPublicGameState,
  RepairResultResponse,
} from '../types/impostor';

async function impostorRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, { ...init, headers, credentials: 'include' });
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!res.ok) {
    const body = (data ?? {}) as { code?: string; message?: string; metadata?: Record<string, unknown> };
    throw new ApiError(res.status, body.code ?? 'HTTP_ERROR', body.message ?? `Erro (${res.status})`, body.metadata);
  }
  return data as T;
}

export interface ActiveGameStatus {
  hasActiveGame: boolean;
  activeGame: 'GARTIC' | 'PASSWORD' | 'IMPOSTOR' | null;
  activeGameLabel: string | null;
  message: string | null;
}

export const impostorApi = {
  getActiveGame: (groupId: number) =>
    impostorRequest<ActiveGameStatus>(`/api/groups/${groupId}/games/active`),
  // Equipments & Print Jobs
  listEquipments: (groupId: number) =>
    impostorRequest<ImpostorEquipment[]>(`/api/groups/${groupId}/impostor/equipments`),
  createEquipment: (groupId: number, payload: { name: string; description?: string }) =>
    impostorRequest<ImpostorEquipment>(`/api/groups/${groupId}/impostor/equipments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  seedDefaultEquipments: (groupId: number) =>
    impostorRequest<ImpostorEquipment[]>(`/api/groups/${groupId}/impostor/equipments/seed-defaults`, {
      method: 'POST',
    }),
  updateEquipment: (
    groupId: number,
    equipmentId: number,
    payload: { name: string; description?: string; active?: boolean }
  ) =>
    impostorRequest<ImpostorEquipment>(`/api/groups/${groupId}/impostor/equipments/${equipmentId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  listPrintJobs: (groupId: number) =>
    impostorRequest<ImpostorPrintJob[]>(`/api/groups/${groupId}/impostor/print-jobs`),
  recordPrintJob: (
    groupId: number,
    payload: {
      equipmentId: number;
      printerModel?: string;
      status: ImpostorPrintStatus;
      errorMessage?: string;
    }
  ) =>
    impostorRequest<ImpostorPrintJob>(`/api/groups/${groupId}/impostor/print-jobs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePrintJobStatus: (
    groupId: number,
    jobId: number,
    payload: { status: ImpostorPrintStatus; errorMessage?: string }
  ) =>
    impostorRequest<ImpostorPrintJob>(`/api/groups/${groupId}/impostor/print-jobs/${jobId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Permanent QR Scan
  scanEquipment: (code: string) =>
    impostorRequest<EquipmentScanResponse>(`/api/impostor/equipamento/${encodeURIComponent(code)}`),

  // Game Lifecycle
  getCurrent: (groupId: number) =>
    impostorRequest<ImpostorPublicGameState | undefined>(`/api/groups/${groupId}/impostor/current`).then(
      (res) => res ?? null
    ),
  getGame: (groupId: number, gameId: number) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games/${gameId}`),
  getMySecret: (groupId: number, gameId: number) =>
    impostorRequest<ImpostorMySecret>(`/api/groups/${groupId}/impostor/games/${gameId}/me`),
  createGame: (groupId: number, payload: CreateImpostorGamePayload) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  joinLobby: (groupId: number, gameId: number) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games/${gameId}/join`, {
      method: 'POST',
    }),
  leaveLobby: (groupId: number, gameId: number) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games/${gameId}/leave`, {
      method: 'POST',
    }),
  addTestPlayers: (
    groupId: number,
    gameId: number,
    payload?: { count?: number; displayName?: string }
  ) =>
    impostorRequest<ImpostorPublicGameState>(
      `/api/groups/${groupId}/impostor/games/${gameId}/test-players`,
      {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }
    ),
  removeLobbyPlayer: (groupId: number, gameId: number, targetUserId: number) =>
    impostorRequest<ImpostorPublicGameState>(
      `/api/groups/${groupId}/impostor/games/${gameId}/players/${targetUserId}`,
      {
        method: 'DELETE',
      }
    ),
  startGame: (
    groupId: number,
    gameId: number,
    options?: { forceImpostorUserId?: number | null }
  ) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games/${gameId}/start`, {
      method: 'POST',
      body: JSON.stringify(options ?? {}),
    }),
  cancelGame: (groupId: number, gameId: number) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games/${gameId}/cancel`, {
      method: 'POST',
    }),
  infectWord: (groupId: number, gameId: number, targetUserId: number) =>
    impostorRequest<ImpostorMySecret>(`/api/groups/${groupId}/impostor/games/${gameId}/infect`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  scheduleSabotage: (groupId: number, gameId: number, equipmentCode: string, secretWord: string) =>
    impostorRequest<ImpostorPublicGameState>(
      `/api/groups/${groupId}/impostor/games/${gameId}/equipments/${encodeURIComponent(equipmentCode)}/sabotage`,
      {
        method: 'POST',
        body: JSON.stringify({ secretWord }),
      }
    ),
  submitRepair: (
    groupId: number,
    gameId: number,
    equipmentCode: string,
    wordId: number,
    operationId: string
  ) =>
    impostorRequest<RepairResultResponse>(
      `/api/groups/${groupId}/impostor/games/${gameId}/equipments/${encodeURIComponent(equipmentCode)}/repair`,
      {
        method: 'POST',
        body: JSON.stringify({ wordId, operationId }),
      }
    ),
  callEmergencyMeeting: (groupId: number, gameId: number) =>
    impostorRequest<ImpostorPublicGameState>(
      `/api/groups/${groupId}/impostor/games/${gameId}/emergency-meeting`,
      { method: 'POST' }
    ),
  castVote: (groupId: number, gameId: number, targetUserId: number | null) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games/${gameId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  advancePhase: (groupId: number, gameId: number) =>
    impostorRequest<ImpostorPublicGameState>(`/api/groups/${groupId}/impostor/games/${gameId}/advance`, {
      method: 'POST',
    }),
};
