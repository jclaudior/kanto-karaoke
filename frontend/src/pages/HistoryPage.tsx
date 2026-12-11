import { useCallback, useEffect, useState } from 'react';
import { Filter, History as HistoryIcon, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { useGroupContext } from '../components/GroupLayout';
import type { AuditAction, AuditLogEntry } from '../types/api';
import { AUDIT_ACTION_LABELS, formatDateTime } from '../utils/format';

const ACTION_OPTIONS: AuditAction[] = [
  'SONG_ADDED',
  'SONG_REMOVED',
  'QUEUE_REORDERED',
  'SONG_SKIPPED',
  'PLAYBACK_STARTED',
  'PLAYBACK_FINISHED',
  'PLAYBACK_ERROR',
  'QUEUE_CLEARED',
  'SETTINGS_UPDATED',
  'MEMBER_REMOVED',
  'MEMBER_ROLE_CHANGED',
  'GAME_ROOM_CONFIGURED',
  'GAME_ROOM_UPDATED',
  'GAME_ROOM_CLOSED',
  'GAME_ROOM_REMOVED',
  'PASSWORD_GAME_STARTED',
  'PASSWORD_CARD_DEALT',
  'PASSWORD_WORD_CORRECT',
  'PASSWORD_POINT_REVERSED',
  'PASSWORD_WORD_SKIPPED',
  'PASSWORD_CARD_COMPLETED',
  'PASSWORD_GAME_FINISHED',
];

export function HistoryPage() {
  const { group, members, lastEvent } = useGroupContext();

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterUserId, setFilterUserId] = useState<string>('');
  const [filterAction, setFilterAction] = useState<AuditAction | ''>('');
  const [filterPeriod, setFilterPeriod] = useState<'all' | '1h' | 'today' | '7d'>('all');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      let from: string | undefined;
      const now = Date.now();
      if (filterPeriod === '1h') {
        from = new Date(now - 60 * 60 * 1000).toISOString();
      } else if (filterPeriod === 'today') {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        from = d.toISOString();
      } else if (filterPeriod === '7d') {
        from = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
      }

      const data = await api.audit.list(group.id, {
        userId: filterUserId ? Number(filterUserId) : undefined,
        action: filterAction || undefined,
        from,
        limit: 150,
      });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  }, [group.id, filterUserId, filterAction, filterPeriod]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs, lastEvent]);

  const badgeTone = (action: AuditAction) => {
    switch (action) {
      case 'QUEUE_REORDERED':
        return 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/25';
      case 'SONG_ADDED':
        return 'bg-violet-500/15 text-violet-300 border-violet-500/25';
      case 'PLAYBACK_STARTED':
      case 'PLAYBACK_FINISHED':
      case 'PASSWORD_WORD_CORRECT':
      case 'PASSWORD_CARD_COMPLETED':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25';
      case 'PASSWORD_POINT_REVERSED':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'PASSWORD_GAME_STARTED':
      case 'PASSWORD_CARD_DEALT':
      case 'PASSWORD_GAME_FINISHED':
        return 'bg-violet-500/15 text-violet-300 border-violet-500/25';
      case 'GAME_ROOM_CONFIGURED':
      case 'GAME_ROOM_UPDATED':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/25';
      case 'GAME_ROOM_CLOSED':
      case 'GAME_ROOM_REMOVED':
        return 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25';
      case 'SONG_REMOVED':
      case 'SONG_SKIPPED':
      case 'QUEUE_CLEARED':
      case 'MEMBER_REMOVED':
      case 'PLAYBACK_ERROR':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/25';
      default:
        return 'bg-zinc-500/15 text-zinc-300 border-zinc-500/25';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-white">Histórico de atividades</h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Registro permanente e transparente de todas as alterações na fila do grupo.
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#161622] hover:bg-[#1E1E2E] px-4 py-2 text-xs font-semibold text-zinc-200 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Atualizar
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#151520] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="filterUser" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
            Participante
          </label>
          <select
            id="filterUser"
            value={filterUserId}
            onChange={(e) => setFilterUserId(e.target.value)}
            className="w-full rounded-xl border border-white/[0.1] bg-[#0E0E16] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="">Todos os participantes</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.displayName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filterAction" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
            Tipo de evento
          </label>
          <select
            id="filterAction"
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value as AuditAction | '')}
            className="w-full rounded-xl border border-white/[0.1] bg-[#0E0E16] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="">Todos os eventos</option>
            {ACTION_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {AUDIT_ACTION_LABELS[a]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filterPeriod" className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
            Período
          </label>
          <select
            id="filterPeriod"
            value={filterPeriod}
            onChange={(e) => setFilterPeriod(e.target.value as 'all' | '1h' | 'today' | '7d')}
            className="w-full rounded-xl border border-white/[0.1] bg-[#0E0E16] px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none"
          >
            <option value="all">Todo o histórico</option>
            <option value="1h">Última hora</option>
            <option value="today">Hoje</option>
            <option value="7d">Últimos 7 dias</option>
          </select>
        </div>
      </div>

      {/* Audit Log Timeline */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 rounded-2xl bg-[#161622] animate-pulse border border-white/[0.06]" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-3xl border border-white/[0.08] bg-[#14141E] p-12 text-center space-y-2">
          <Filter className="h-7 w-7 text-zinc-600 mx-auto" />
          <p className="font-display text-base font-bold text-white">Nenhum registro encontrado</p>
          <p className="text-sm text-zinc-400">
            Ajuste os filtros acima ou realize alguma ação na fila para ver o histórico.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-2xl border border-white/[0.07] bg-[#161622] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badgeTone(
                      entry.action
                    )}`}
                  >
                    {AUDIT_ACTION_LABELS[entry.action]}
                  </span>
                  <span className="text-xs font-semibold text-violet-300">{entry.userDisplayName}</span>
                </div>
                <p className="text-sm font-medium text-white">{entry.summary}</p>
                {entry.details && <p className="text-xs text-zinc-400 leading-relaxed">{entry.details}</p>}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-zinc-500 shrink-0">
                <HistoryIcon className="h-3.5 w-3.5" />
                {formatDateTime(entry.createdAt)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
