export type GroupRole = 'ADMIN' | 'PARTICIPANT';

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
  | 'MEMBER_REMOVED'
  | 'MEMBER_ROLE_CHANGED';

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
    | 'MEMBER_JOINED'
    | 'MEMBER_LEFT';
  groupId: number;
  queueVersion: number;
  actorDisplayName: string;
  message: string;
  timestamp: string;
  payload: unknown;
}
