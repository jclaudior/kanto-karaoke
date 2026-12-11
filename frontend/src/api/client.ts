import type {
  AuditAction,
  AuditLogEntry,
  CreatePasswordMatchPayload,
  DrawingStroke,
  GameProvider,
  GameRoom,
  GarticState,
  GroupDetail,
  GroupMember,
  GroupRole,
  GroupSettings,
  GroupSummary,
  PasswordLobby,
  PasswordPublicState,
  PasswordSecretCard,
  QueueMode,
  QueueState,
  SubmitGuessResponse,
  TvControlState,
  UpsertGameRoomPayload,
  User,
  YouTubeSearchResponse,
  YouTubeVideoResult,
} from '../types/api';

export class ApiError extends Error {
  status: number;
  code: string;
  metadata?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, metadata?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.metadata = metadata;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.code ?? 'API_ERROR',
      data?.message ?? 'Erro ao comunicar com o servidor.',
      data?.metadata
    );
  }

  return data as T;
}

export const api = {
  auth: {
    register: (displayName: string, username: string, password: string) =>
      request<User>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ displayName, username, password }),
      }),
    login: (username: string, password: string) =>
      request<User>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    logout: () => request<{ status: string }>('/api/auth/logout', { method: 'POST' }),
    me: () => request<User>('/api/auth/me'),
    updateProfile: (displayName: string) =>
      request<User>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ displayName }),
      }),
  },

  groups: {
    list: () => request<GroupSummary[]>('/api/groups'),
    create: (name: string) =>
      request<GroupDetail>('/api/groups', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    join: (inviteCode: string) =>
      request<GroupDetail>('/api/groups/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      }),
    get: (groupId: number) => request<GroupDetail>(`/api/groups/${groupId}`),
    update: (groupId: number, name: string) =>
      request<GroupDetail>(`/api/groups/${groupId}`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
      }),
    members: (groupId: number) => request<GroupMember[]>(`/api/groups/${groupId}/members`),
    updateMemberRole: (groupId: number, memberUserId: number, role: GroupRole) =>
      request<GroupMember>(`/api/groups/${groupId}/members/${memberUserId}/role`, {
        method: 'PUT',
        body: JSON.stringify({ role }),
      }),
    removeMember: (groupId: number, memberUserId: number) =>
      request<void>(`/api/groups/${groupId}/members/${memberUserId}`, {
        method: 'DELETE',
      }),
    updateSettings: (groupId: number, settings: GroupSettings) =>
      request<GroupSettings>(`/api/groups/${groupId}/settings`, {
        method: 'PUT',
        body: JSON.stringify(settings),
      }),
    switchMode: (groupId: number, mode: QueueMode) =>
      request<GroupSettings>(`/api/groups/${groupId}/mode`, {
        method: 'PUT',
        body: JSON.stringify({ mode }),
      }),
  },

  youtube: {
    status: () => request<{ configured: boolean }>('/api/youtube/status'),
    search: (groupId: number, query: string, mode: QueueMode = 'KARAOKE') =>
      request<YouTubeSearchResponse>(
        `/api/groups/${groupId}/youtube/search?q=${encodeURIComponent(query)}&mode=${mode}`
      ),
    resolve: (groupId: number, url: string) =>
      request<YouTubeVideoResult>(
        `/api/groups/${groupId}/youtube/resolve?url=${encodeURIComponent(url)}`
      ),
  },

  queue: {
    get: (groupId: number, mode: QueueMode = 'KARAOKE') =>
      request<QueueState>(`/api/groups/${groupId}/queue?mode=${mode}`),
    add: (
      groupId: number,
      item: {
        videoId: string;
        title: string;
        thumbnailUrl: string;
        channelTitle: string;
        durationSeconds?: number | null;
      },
      mode: QueueMode = 'KARAOKE'
    ) =>
      request<QueueState>(`/api/groups/${groupId}/queue/items?mode=${mode}`, {
        method: 'POST',
        body: JSON.stringify(item),
      }),
    seedChurrasco: (groupId: number) =>
      request<QueueState>(`/api/groups/${groupId}/queue/seed-churrasco`, {
        method: 'POST',
      }),
    importPlaylist: (groupId: number, url: string, mode: QueueMode = 'PLAYLIST') =>
      request<{ addedCount: number; skippedCount: number; queue: QueueState }>(
        `/api/groups/${groupId}/queue/import-playlist?mode=${mode}`,
        {
          method: 'POST',
          body: JSON.stringify({ url }),
        }
      ),
    remove: (groupId: number, itemId: number) =>
      request<QueueState>(`/api/groups/${groupId}/queue/items/${itemId}`, {
        method: 'DELETE',
      }),
    reorder: (
      groupId: number,
      expectedVersion: number,
      orderedItemIds: number[],
      mode: QueueMode = 'KARAOKE'
    ) =>
      request<QueueState>(`/api/groups/${groupId}/queue/reorder?mode=${mode}`, {
        method: 'PUT',
        body: JSON.stringify({ expectedVersion, orderedItemIds }),
      }),
    start: (groupId: number, mode: QueueMode = 'KARAOKE') =>
      request<QueueState>(`/api/groups/${groupId}/queue/start?mode=${mode}`, {
        method: 'POST',
      }),
    finish: (groupId: number, itemId: number) =>
      request<QueueState>(`/api/groups/${groupId}/queue/items/${itemId}/finish`, {
        method: 'POST',
      }),
    skip: (groupId: number, mode: QueueMode = 'KARAOKE') =>
      request<QueueState>(`/api/groups/${groupId}/queue/skip?mode=${mode}`, {
        method: 'POST',
      }),
    restart: (groupId: number, mode: QueueMode = 'KARAOKE') =>
      request<QueueState>(`/api/groups/${groupId}/queue/restart?mode=${mode}`, {
        method: 'POST',
      }),
    playNow: (groupId: number, itemId: number) =>
      request<QueueState>(`/api/groups/${groupId}/queue/items/${itemId}/play-now`, {
        method: 'POST',
      }),
    reportError: (groupId: number, itemId: number, reason: string) =>
      request<QueueState>(`/api/groups/${groupId}/queue/items/${itemId}/error`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    clear: (groupId: number, mode: QueueMode = 'KARAOKE', includeCurrent = false) =>
      request<QueueState>(
        `/api/groups/${groupId}/queue/clear?mode=${mode}&includeCurrent=${includeCurrent}`,
        {
          method: 'DELETE',
        }
      ),
  },

  games: {
    list: (groupId: number) => request<GameRoom[]>(`/api/groups/${groupId}/games`),
    upsert: (groupId: number, provider: GameProvider, payload: UpsertGameRoomPayload) =>
      request<GameRoom>(`/api/groups/${groupId}/games/${provider}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    close: (groupId: number, provider: GameProvider) =>
      request<GameRoom>(`/api/groups/${groupId}/games/${provider}/close`, {
        method: 'POST',
      }),
    remove: (groupId: number, provider: GameProvider) =>
      request<void>(`/api/groups/${groupId}/games/${provider}`, {
        method: 'DELETE',
      }),
  },

  gartic: {
    getState: (groupId: number) => request<GarticState>(`/api/groups/${groupId}/gartic`),
    join: (groupId: number) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/join`, { method: 'POST' }),
    leave: (groupId: number) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/leave`, { method: 'POST' }),
    start: (groupId: number, payload?: { totalRounds?: number; roundDurationSeconds?: number }) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/start`, {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }),
    addStroke: (groupId: number, stroke: DrawingStroke) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/strokes`, {
        method: 'POST',
        body: JSON.stringify(stroke),
      }),
    undo: (groupId: number) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/undo`, { method: 'POST' }),
    clear: (groupId: number) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/clear`, { method: 'POST' }),
    guess: (groupId: number, text: string) =>
      request<SubmitGuessResponse>(`/api/groups/${groupId}/gartic/guess`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),
    skip: (groupId: number) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/skip`, { method: 'POST' }),
    end: (groupId: number) =>
      request<GarticState>(`/api/groups/${groupId}/gartic/end`, { method: 'POST' }),
  },

  password: {
    getCurrent: (groupId: number) =>
      request<PasswordPublicState | undefined>(`/api/groups/${groupId}/password/current`).then(
        (res) => res ?? null
      ),
    getLobby: (groupId: number) => request<PasswordLobby>(`/api/groups/${groupId}/password/lobby`),
    openLobby: (
      groupId: number,
      payload?: { team1Name?: string; team2Name?: string; cardsPerTeam?: number; startingTeamNumber?: 1 | 2 }
    ) =>
      request<PasswordLobby>(`/api/groups/${groupId}/password/lobby/open`, {
        method: 'POST',
        body: JSON.stringify(payload ?? {}),
      }),
    joinLobby: (groupId: number, preferredTeamNumber?: 1 | 2) =>
      request<PasswordLobby>(`/api/groups/${groupId}/password/lobby/join`, {
        method: 'POST',
        body: JSON.stringify(preferredTeamNumber ? { preferredTeamNumber } : {}),
      }),
    leaveLobby: (groupId: number) =>
      request<PasswordLobby>(`/api/groups/${groupId}/password/lobby/leave`, { method: 'POST' }),
    cancelLobby: (groupId: number) =>
      request<PasswordLobby>(`/api/groups/${groupId}/password/lobby/cancel`, { method: 'POST' }),
    startFromLobby: (groupId: number) =>
      request<PasswordPublicState>(`/api/groups/${groupId}/password/lobby/start`, { method: 'POST' }),
    getMatch: (groupId: number, matchId: number) =>
      request<PasswordPublicState>(`/api/groups/${groupId}/password/matches/${matchId}`),
    createMatch: (groupId: number, payload: CreatePasswordMatchPayload) =>
      request<PasswordPublicState>(`/api/groups/${groupId}/password/matches`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    confirmReady: (groupId: number, matchId: number, turnId: number) =>
      request<PasswordSecretCard>(
        `/api/groups/${groupId}/password/matches/${matchId}/turns/${turnId}/ready`,
        { method: 'POST' }
      ),
    getSecretCard: (groupId: number, matchId: number, turnId: number) =>
      request<PasswordSecretCard>(
        `/api/groups/${groupId}/password/matches/${matchId}/turns/${turnId}/secret-card`
      ),
    markWordCorrect: (groupId: number, matchId: number, turnId: number, wordId: number) =>
      request<PasswordPublicState>(
        `/api/groups/${groupId}/password/matches/${matchId}/turns/${turnId}/words/${wordId}/correct`,
        { method: 'POST' }
      ),
    skipWord: (groupId: number, matchId: number, turnId: number, wordId: number) =>
      request<PasswordPublicState>(
        `/api/groups/${groupId}/password/matches/${matchId}/turns/${turnId}/words/${wordId}/skip`,
        { method: 'POST' }
      ),
    completeTurn: (groupId: number, matchId: number, turnId: number) =>
      request<PasswordPublicState>(
        `/api/groups/${groupId}/password/matches/${matchId}/turns/${turnId}/complete`,
        { method: 'POST' }
      ),
    startNextTurn: (groupId: number, matchId: number) =>
      request<PasswordPublicState>(
        `/api/groups/${groupId}/password/matches/${matchId}/next-turn`,
        { method: 'POST' }
      ),
    reverseScoreEvent: (groupId: number, matchId: number, eventId: number) =>
      request<PasswordPublicState>(
        `/api/groups/${groupId}/password/matches/${matchId}/score-events/${eventId}/reverse`,
        { method: 'POST' }
      ),
    finishMatch: (groupId: number, matchId: number) =>
      request<PasswordPublicState>(
        `/api/groups/${groupId}/password/matches/${matchId}/finish`,
        { method: 'POST' }
      ),
  },

  tvControl: {
    get: (groupId: number) => request<TvControlState>(`/api/groups/${groupId}/tv-control`),
    setPaused: (groupId: number, paused: boolean) =>
      request<TvControlState>(`/api/groups/${groupId}/tv-control/pause`, {
        method: 'POST',
        body: JSON.stringify({ paused }),
      }),
    setShowGamesOnTv: (groupId: number, showGamesOnTv: boolean) =>
      request<TvControlState>(`/api/groups/${groupId}/tv-control/games-display`, {
        method: 'POST',
        body: JSON.stringify({ showGamesOnTv }),
      }),
    setGameSoundEnabled: (groupId: number, gameSoundEnabled: boolean) =>
      request<TvControlState>(`/api/groups/${groupId}/tv-control/game-sound`, {
        method: 'POST',
        body: JSON.stringify({ gameSoundEnabled }),
      }),
  },

  audit: {
    list: (
      groupId: number,
      filters?: {
        userId?: number;
        action?: AuditAction | '';
        from?: string;
        to?: string;
        limit?: number;
      }
    ) => {
      const params = new URLSearchParams();
      if (filters?.userId) params.set('userId', String(filters.userId));
      if (filters?.action) params.set('action', filters.action);
      if (filters?.from) params.set('from', filters.from);
      if (filters?.to) params.set('to', filters.to);
      if (filters?.limit) params.set('limit', String(filters.limit));
      const qs = params.toString();
      return request<AuditLogEntry[]>(`/api/groups/${groupId}/audit${qs ? `?${qs}` : ''}`);
    },
  },
};
