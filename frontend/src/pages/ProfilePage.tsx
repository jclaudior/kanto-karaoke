import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, LogOut, Save } from 'lucide-react';
import { ApiError } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function ProfilePage() {
  const { user, updateProfile, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(displayName);
      notify('Nome de exibição atualizado!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao atualizar perfil.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B10] text-white">
      <header className="border-b border-white/[0.07] px-6 h-16 flex items-center justify-between">
        <BrandLogo size="sm" />
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white">
          <ChevronLeft className="h-4 w-4" />
          Voltar
        </Link>
      </header>

      <main className="max-w-lg mx-auto px-4 py-10">
        <div className="rounded-3xl border border-white/[0.08] bg-[#161622] p-7 space-y-6">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-[#7C3AED] flex items-center justify-center font-display text-xl font-bold">
              {user?.displayName.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h1 className="font-display text-xl font-bold">{user?.displayName}</h1>
              <p className="text-sm text-zinc-400">@{user?.username}</p>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="profileDisplayName" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Nome de exibição
              </label>
              <input
                id="profileDisplayName"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-[#0E0E16] px-4 py-3 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
              <p className="text-xs text-zinc-500 mt-1.5">
                Este é o nome exibido na fila, no histórico de alterações e na tela da TV.
              </p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white transition-colors"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </form>

          <div className="pt-4 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2.5 text-sm font-semibold text-rose-300 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sair da conta
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
