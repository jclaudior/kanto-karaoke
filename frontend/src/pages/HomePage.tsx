import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Crown,
  KeyRound,
  ListMusic,
  LogOut,
  Plus,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';
import { EqualizerBars } from '../components/EqualizerBars';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { GroupSummary } from '../types/api';
import { formatDateTime } from '../utils/format';

export function HomePage() {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  const [groupName, setGroupName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadGroups = useCallback(async () => {
    try {
      const data = await api.groups.list();
      setGroups(data);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao carregar grupos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  useEffect(() => {
    const invite = searchParams.get('invite');
    if (invite) {
      setInviteCode(invite.toUpperCase());
      setShowJoinModal(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const created = await api.groups.create(groupName);
      notify(`Grupo "${created.name}" criado!`, 'success');
      setShowCreateModal(false);
      setGroupName('');
      navigate(`/groups/${created.id}`);
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Erro ao criar grupo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const joined = await api.groups.join(inviteCode);
      notify(`Você entrou em "${joined.name}"!`, 'success');
      setShowJoinModal(false);
      setInviteCode('');
      navigate(`/groups/${joined.id}`);
    } catch (err) {
      setModalError(err instanceof ApiError ? err.message : 'Código de convite inválido.');
    } finally {
      setSubmitting(false);
    }
  };

  const recentGroups = groups.slice(0, 3);

  return (
    <div className="min-h-screen bg-[#0B0B10] text-[#F4F4F8]">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0B0B10]/90 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandLogo size="sm" />
          <div className="flex items-center gap-3">
            <Link
              to="/profile"
              className="flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#161622] px-3 py-1.5 hover:bg-[#1E1E2E] transition-colors"
            >
              <span className="h-6 w-6 rounded-full bg-[#7C3AED] text-[11px] font-bold text-white flex items-center justify-center">
                {user?.displayName.slice(0, 2).toUpperCase()}
              </span>
              <span className="text-xs font-semibold text-zinc-200 max-w-[120px] truncate">
                {user?.displayName}
              </span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="p-2 rounded-xl border border-white/[0.08] bg-[#161622] text-zinc-400 hover:text-white transition-colors"
              title="Sair"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {/* Hero Action Strip */}
        <section className="rounded-3xl border border-white/[0.08] bg-[#14141F] p-6 sm:p-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
              Olá, {user?.displayName}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              Pronto para soltar a voz?
            </h1>
            <p className="text-sm text-zinc-400 max-w-xl">
              Crie um novo evento de karaokê ou digite o código de convite para entrar na festa dos seus amigos.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setShowCreateModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-600/20 transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Criar grupo
            </button>
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setShowJoinModal(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-[#1C1C2A] hover:bg-[#242436] px-5 py-3 text-sm font-semibold text-white transition-all cursor-pointer"
            >
              <KeyRound className="h-4 w-4 text-fuchsia-400" />
              Entrar com código
            </button>
          </div>
        </section>

        {/* Recent Accessed Groups */}
        {recentGroups.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">Últimos grupos acessados</h2>
              <span className="text-xs text-zinc-500">{groups.length} grupo(s)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {recentGroups.map((g) => (
                <div
                  key={g.id}
                  className="group rounded-2xl border border-white/[0.08] bg-[#161622] hover:border-violet-500/40 hover:bg-[#1B1B2A] p-5 transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-white/[0.06] text-violet-300">
                        {g.inviteCode}
                      </span>
                      {g.myRole === 'ADMIN' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-md">
                          <Crown className="h-3 w-3" />
                          Admin
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-lg font-bold text-white truncate">{g.name}</h3>
                    {g.currentSongTitle ? (
                      <div className="mt-2 flex items-center gap-2 text-xs text-emerald-400">
                        <EqualizerBars />
                        <span className="truncate">{g.currentSongTitle}</span>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-zinc-500">Nenhuma música tocando no momento</p>
                    )}
                  </div>

                  <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" /> {g.memberCount}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <ListMusic className="h-3.5 w-3.5" /> {g.pendingSongsCount} na fila
                      </span>
                      <span>{formatDateTime(g.lastAccessedAt)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/groups/${g.id}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] hover:bg-[#7C3AED] px-3 py-2 text-xs font-semibold text-white transition-colors"
                      >
                        Abrir grupo
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        to={`/tv/${g.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/10 hover:bg-fuchsia-500/20 p-2 text-fuchsia-300 transition-colors"
                        title="Abrir Tela da TV"
                      >
                        <Tv className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* All My Groups */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-white">Meus grupos</h2>
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div key={n} className="h-28 rounded-2xl bg-[#161622] animate-pulse border border-white/[0.06]" />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-white/[0.12] bg-[#13131D] p-12 text-center space-y-4">
              <div className="h-12 w-12 rounded-2xl bg-violet-500/15 text-violet-400 flex items-center justify-center mx-auto">
                <ListMusic className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">Nenhum grupo ainda</h3>
                <p className="text-sm text-zinc-400 mt-1 max-w-md mx-auto">
                  Crie seu primeiro grupo de karaokê para gerar um código de convite ou entre em um grupo existente.
                </p>
              </div>
              <div className="flex justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                >
                  Criar primeiro grupo
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(true)}
                  className="rounded-xl border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
                >
                  Tenho um código
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#151520] overflow-hidden">
              {groups.map((g) => (
                <Link
                  key={g.id}
                  to={`/groups/${g.id}`}
                  className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-display font-bold text-white truncate">{g.name}</span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white/[0.06] text-zinc-300">
                        {g.inviteCode}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {g.memberCount} participante(s) • {g.pendingSongsCount} na fila
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-zinc-500 shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Create Group Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#171724] p-6 sm:p-7 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-xl font-bold text-white">Criar grupo de karaokê</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {modalError && (
              <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
                {modalError}
              </div>
            )}
            <form onSubmit={handleCreateGroup} className="space-y-5">
              <div>
                <label htmlFor="groupName" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Nome do evento ou grupo
                </label>
                <input
                  id="groupName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  autoFocus
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Ex: Karaokê da Casa do João"
                  className="w-full rounded-xl border border-white/[0.12] bg-[#0E0E16] px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white"
                >
                  {submitting ? 'Criando...' : 'Criar grupo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Group Modal */}
      {showJoinModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#171724] p-6 sm:p-7 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-xl font-bold text-white">Entrar com código</h2>
              <button
                type="button"
                onClick={() => setShowJoinModal(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {modalError && (
              <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-200">
                {modalError}
              </div>
            )}
            <form onSubmit={handleJoinGroup} className="space-y-5">
              <div>
                <label htmlFor="inviteCode" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Código de convite (6 caracteres)
                </label>
                <input
                  id="inviteCode"
                  type="text"
                  required
                  minLength={4}
                  maxLength={16}
                  autoFocus
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="Ex: K7X9P2"
                  className="w-full rounded-xl border border-white/[0.12] bg-[#0E0E16] px-4 py-3 text-center font-mono text-xl tracking-[0.25em] uppercase text-white placeholder:text-zinc-600 focus:border-fuchsia-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white"
                >
                  {submitting ? 'Entrando...' : 'Entrar no grupo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
