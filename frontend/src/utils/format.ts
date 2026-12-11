import type { AuditAction } from '../types/api';

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '--:--';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatTimeOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  SONG_ADDED: 'Música adicionada',
  SONG_REMOVED: 'Música removida',
  QUEUE_REORDERED: 'Fila reorganizada',
  SONG_SKIPPED: 'Música pulada',
  PLAYBACK_STARTED: 'Reprodução iniciada',
  PLAYBACK_FINISHED: 'Reprodução finalizada',
  PLAYBACK_ERROR: 'Erro de reprodução',
  QUEUE_CLEARED: 'Fila limpa',
  SETTINGS_UPDATED: 'Configurações alteradas',
  MODE_CHANGED: 'Modo da TV alterado',
  MEMBER_REMOVED: 'Participante removido',
  MEMBER_ROLE_CHANGED: 'Permissão alterada',
  GAME_ROOM_CONFIGURED: 'Sala de game configurada',
  GAME_ROOM_UPDATED: 'Sala de game atualizada',
  GAME_ROOM_CLOSED: 'Sala de game encerrada',
  GAME_ROOM_REMOVED: 'Sala de game removida',
  PASSWORD_GAME_STARTED: 'Password iniciado',
  PASSWORD_CARD_DEALT: 'Carta distribuída',
  PASSWORD_WORD_CORRECT: 'Palavra acertada',
  PASSWORD_POINT_REVERSED: 'Ponto revertido',
  PASSWORD_WORD_SKIPPED: 'Palavra pulada',
  PASSWORD_CARD_COMPLETED: 'Carta concluída',
  PASSWORD_GAME_FINISHED: 'Password finalizado',
};
