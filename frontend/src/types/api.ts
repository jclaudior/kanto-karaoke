export type GroupRole = 'ADMIN' | 'PARTICIPANT';

export type QueueMode = 'KARAOKE' | 'PLAYLIST';

export type QueueItemStatus = 'WAITING' | 'PLAYING' | 'PLAYED' | 'REMOVED' | 'ERROR';

export type AuditAction =
  | 'SONG_ADDED'
  | 'SONG_REMOVED'
  | 'QUEUE_REORDERED'
  | 'SONG_SKIPPED'
  | 'PLAYBACK_STARTED'
  | 'PLAYBACK_FINISHED'
  | 'PLAYBACK_ERROR'
  | 'QUEUE_CLEARED'
  | 'SETTINGS_UPDATED'
  | 'MODE_CHANGED'
  | 'MEMBER_REMOVED'
  | 'MEMBER_ROLE_CHANGED'
  | 'GAME_ROOM_CONFIGURED'
  | 'GAME_ROOM_UPDATED'
  | 'GAME_ROOM_CLOSED'
  | 'GAME_ROOM_REMOVED'
  | 'PASSWORD_GAME_STARTED'
  | 'PASSWORD_CARD_DEALT'
  | 'PASSWORD_WORD_CORRECT'
  | 'PASSWORD_POINT_REVERSED'
  | 'PASSWORD_WORD_SKIPPED'
  | 'PASSWORD_CARD_COMPLETED'
  | 'PASSWORD_GAME_FINISHED';

export type GameProvider = 'GARTIC';

export interface GameRoom {
  id: number;
  groupId: number;
  gameProvider: GameProvider;
  roomName: string;
  roomUrl: string;
  roomCode: string | null;
  active: boolean;
  createdByUserId: number;
  createdByDisplayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertGameRoomPayload {
  roomName?: string;
  roomUrl: string;
  roomCode?: string;
}

export interface GameRoomRealtimeEvent {
  type:
    | 'GAME_ROOM_CONFIGURED'
    | 'GAME_ROOM_UPDATED'
    | 'GAME_ROOM_CLOSED'
    | 'GAME_ROOM_REMOVED';
  groupId: number;
  gameProvider: GameProvider;
  actorDisplayName: string;
  message: string;
  timestamp: string;
  room: GameRoom | null;
}

export type GarticStatus = 'IDLE' | 'LOBBY' | 'DRAWING' | 'ROUND_END' | 'FINISHED';

export interface StrokePoint {
  x: number;
  y: number;
}

export interface DrawingStroke {
  id: string;
  color: string;
  width: number;
  eraser: boolean;
  points: StrokePoint[];
}

export interface GarticPlayer {
  userId: number;
  displayName: string;
  score: number;
  guessedThisRound: boolean;
  isDrawer: boolean;
  isHost: boolean;
}

export interface GarticGuessEntry {
  id: string;
  userId: number | null;
  displayName: string;
  text: string;
  kind: 'GUESS' | 'CORRECT' | 'CLOSE' | 'SYSTEM';
  timestamp: string;
}

export interface GarticState {
  groupId: number;
  status: GarticStatus;
  roundNumber: number;
  totalRounds: number;
  roundDurationSeconds: number;
  roundEndsAtEpochMs: number | null;
  hostUserId: number | null;
  drawerUserId: number | null;
  drawerDisplayName: string | null;
  category: string | null;
  wordHint: string | null;
  wordLength: number;
  revealedWord: string | null;
  secretWord: string | null;
  players: GarticPlayer[];
  guesses: GarticGuessEntry[];
  strokes: DrawingStroke[];
  winnerDisplayName: string | null;
}

export interface SubmitGuessResponse {
  outcome: 'CORRECT' | 'CLOSE' | 'WRONG' | 'ALREADY_GUESSED';
  pointsAwarded: number;
  feedback: string | null;
  state: GarticState;
}

export interface GarticRealtimeEvent {
  type: 'STATE_UPDATED' | 'STROKE_ADDED' | 'GUESS_ADDED';
  groupId: number;
  timestamp: string;
  state: GarticState | null;
  stroke: DrawingStroke | null;
  guess: GarticGuessEntry | null;
}

export type PasswordMatchStatus = 'IN_PROGRESS' | 'FINISHED';
export type PasswordTurnStatus = 'AWAITING_READY' | 'ACTIVE' | 'COMPLETED';
export type PasswordWordStatus = 'PENDING' | 'CORRECT' | 'SKIPPED' | 'REVERSED';
export type PasswordScoreEventType = 'POINT_AWARDED' | 'POINT_REVERSED';

export interface CreatePasswordMatchPayload {
  team1Name: string;
  team1PlayerIds: [number, number];
  team2Name: string;
  team2PlayerIds: [number, number];
  cardsPerTeam: number;
  startingTeamNumber: 1 | 2;
}

export interface PasswordPlayerView {
  userId: number;
  displayName: string;
  playerOrder: number;
}

export interface PasswordTeamView {
  teamId: number;
  teamNumber: number;
  name: string;
  score: number;
  cardsCompleted: number;
  players: PasswordPlayerView[];
}

export interface PasswordPublicWordView {
  wordId: number;
  wordOrder: number;
  wordText: string | null;
  status: PasswordWordStatus;
  activeScoreEventId: number | null;
}

export interface PasswordTurnPublicView {
  turnId: number;
  turnNumber: number;
  teamId: number;
  teamNumber: number;
  teamName: string;
  clueGiverUserId: number;
  clueGiverDisplayName: string;
  guesserUserId: number;
  guesserDisplayName: string;
  clueGiverReady: boolean;
  status: PasswordTurnStatus;
  correctCount: number;
  skippedCount: number;
  pendingCount: number;
  startedAt: string | null;
  completedAt: string | null;
  words: PasswordPublicWordView[];
}

export interface PasswordSecretWordView {
  wordId: number;
  wordOrder: number;
  wordText: string;
  status: PasswordWordStatus;
  activeScoreEventId: number | null;
}

export interface PasswordSecretCard {
  matchId: number;
  turnId: number;
  turnNumber: number;
  teamId: number;
  teamNumber: number;
  teamName: string;
  clueGiverUserId: number;
  clueGiverDisplayName: string;
  guesserUserId: number;
  guesserDisplayName: string;
  status: PasswordTurnStatus;
  words: PasswordSecretWordView[];
}

export interface PasswordScoreEventView {
  eventId: number;
  turnId: number;
  turnNumber: number;
  wordId: number;
  wordText: string;
  teamId: number;
  teamNumber: number;
  teamName: string;
  eventType: PasswordScoreEventType;
  pointsDelta: number;
  actorUserId: number;
  actorDisplayName: string;
  reversesEventId: number | null;
  reversed: boolean;
  reversedByUserId: number | null;
  reversedByDisplayName: string | null;
  reversedAt: string | null;
  canReverse: boolean;
  createdAt: string;
}

export interface PasswordMatchStats {
  totalTurnsCompleted: number;
  totalWordsCorrect: number;
  totalWordsSkipped: number;
  totalReversals: number;
}

export interface PasswordPublicState {
  matchId: number;
  groupId: number;
  status: PasswordMatchStatus;
  cardsPerTeam: number;
  startingTeamNumber: number;
  activeTeamNumber: number;
  currentTurnNumber: number;
  winnerTeamId: number | null;
  winnerTeamName: string | null;
  tie: boolean;
  createdAt: string;
  finishedAt: string | null;
  teams: PasswordTeamView[];
  currentTurn: PasswordTurnPublicView | null;
  scoreEvents: PasswordScoreEventView[];
  stats: PasswordMatchStats;
}

export interface PasswordLobbyPlayer {
  userId: number;
  displayName: string;
  teamNumber: number;
  isHost: boolean;
}

export interface PasswordLobby {
  groupId: number;
  open: boolean;
  full: boolean;
  hostUserId: number | null;
  hostDisplayName: string | null;
  team1Name: string;
  team2Name: string;
  cardsPerTeam: number;
  startingTeamNumber: 1 | 2;
  maxPlayers: number;
  players: PasswordLobbyPlayer[];
}

export interface GameLobbyAnnouncement {
  game: 'GARTIC' | 'PASSWORD' | 'IMPOSTOR';
  active: boolean;
  hostDisplayName: string | null;
  playerCount: number;
  maxPlayers: number | null;
  message: string;
}

export interface TvControlState {
  paused: boolean;
  showGamesOnTv: boolean;
  gameSoundEnabled?: boolean;
}

export interface PasswordRealtimeEvent {
  type:
    | 'PASSWORD_GAME_STARTED'
    | 'PASSWORD_TURN_STARTED'
    | 'PASSWORD_CARD_COMPLETED'
    | 'PASSWORD_WORD_CORRECT'
    | 'PASSWORD_WORD_REVERTED'
    | 'PASSWORD_WORD_SKIPPED'
    | 'PASSWORD_SCORE_UPDATED'
    | 'PASSWORD_GAME_FINISHED'
    | 'PASSWORD_LOBBY_UPDATED';
  groupId: number;
  matchId: number | null;
  actorDisplayName: string;
  message: string;
  timestamp: string;
  state: PasswordPublicState | null;
  lobby?: PasswordLobby | null;
}

export interface User {
  id: number;
  username: string;
  displayName: string;
  createdAt: string;
}

export interface GroupSettings {
  maxPendingSongsPerUser: number;
  allowDuplicateSongs: boolean;
  allowParticipantReorder: boolean;
  songTransitionSeconds: number;
  activeMode: QueueMode;
  autoPlayPlaylistWhenKaraokeEmpty: boolean;
}

export interface GroupSummary {
  id: number;
  name: string;
  slug: string;
  inviteCode: string;
  myRole: GroupRole;
  memberCount: number;
  pendingSongsCount: number;
  currentSongTitle: string | null;
  lastAccessedAt: string;
  createdAt: string;
}

export interface GroupDetail {
  id: number;
  name: string;
  slug: string;
  inviteCode: string;
  adminUserId: number;
  adminDisplayName: string;
  myRole: GroupRole;
  queueVersion: number;
  memberCount: number;
  pendingSongsCount: number;
  settings: GroupSettings;
  shareUrl: string;
  createdAt: string;
}

export interface GroupMember {
  userId: number;
  username: string;
  displayName: string;
  role: GroupRole;
  joinedAt: string;
  lastAccessedAt: string;
}

export interface YouTubeVideoResult {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
  embeddable: boolean;
}

export interface YouTubeSearchResponse {
  query: string;
  cached: boolean;
  items: YouTubeVideoResult[];
}

export interface QueueItem {
  id: number;
  groupId: number;
  queueType?: QueueMode;
  videoId: string;
  title: string;
  thumbnailUrl: string;
  channelTitle: string;
  durationSeconds: number | null;
  requestedByUserId: number;
  requestedByDisplayName: string;
  position: number;
  status: QueueItemStatus;
  errorReason: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface QueueState {
  groupId: number;
  queueType?: QueueMode;
  queueVersion: number;
  currentSong: QueueItem | null;
  upcomingSongs: QueueItem[];
  totalPending: number;
}

export interface AuditLogEntry {
  id: number;
  groupId: number;
  userId: number;
  userDisplayName: string;
  action: AuditAction;
  summary: string;
  details: string | null;
  beforeState: string | null;
  afterState: string | null;
  createdAt: string;
}

export interface RealtimeEvent {
  type:
    | 'QUEUE_UPDATED'
    | 'SONG_ADDED'
    | 'SONG_REMOVED'
    | 'QUEUE_REORDERED'
    | 'SONG_STARTED'
    | 'SONG_RESTARTED'
    | 'SONG_FINISHED'
    | 'SONG_SKIPPED'
    | 'MODE_CHANGED'
    | 'MEMBER_JOINED'
    | 'MEMBER_LEFT'
    | 'TV_CONTROL_UPDATED'
    | 'GAME_LOBBY_ANNOUNCEMENT';
  groupId: number;
  queueVersion: number;
  actorDisplayName: string;
  message: string;
  timestamp: string;
  payload: unknown;
}
