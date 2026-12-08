import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Lock, Mic2, Music4, Sparkles, User as UserIcon } from 'lucide-react';
import { ApiError } from '../api/client';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
}

export function AuthPage({ initialMode = 'login' }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { login, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const inviteCode = searchParams.get('invite');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(displayName, username, password);
        notify('Conta criada com sucesso! Bem-vindo ao KANTO.', 'success');
      } else {
        await login(username, password);
        notify('Bem-vindo de volta!', 'success');
      }
      navigate(inviteCode ? `/?invite=${encodeURIComponent(inviteCode)}` : '/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Não foi possível concluir a operação.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B10] flex flex-col lg:flex-row">
      {/* Left Hero Panel (Desktop) */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden border-r border-white/[0.06] bg-[#11111A] p-12 flex-col justify-between">
        <div
          className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-[#7C3AED]/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-[#EC4899]/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <BrandLogo size="lg" />
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/10 px-3.5 py-1.5 text-xs font-semibold text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            Karaokê colaborativo em tempo real
          </div>
          <h1 className="font-display text-4xl xl:text-5xl font-extrabold text-white leading-[1.12] tracking-tight">
            Todo mundo escolhe a música. A TV dá o show.
          </h1>
          <p className="text-base text-zinc-400 leading-relaxed">
            Crie uma sala, compartilhe o código ou QR Code na TV e deixe seus convidados pesquisarem músicas no
            YouTube, organizarem a fila juntos e acompanharem cada mudança ao vivo pelo celular.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-2xl border border-white/[0.07] bg-[#181824]/80 p-4">
              <Music4 className="h-5 w-5 text-violet-400 mb-2" />
              <p className="text-sm font-semibold text-white">Fila viva e transparente</p>
              <p className="text-xs text-zinc-400 mt-1">Arraste, reorganize e veja quem mexeu na ordem.</p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-[#181824]/80 p-4">
              <Mic2 className="h-5 w-5 text-fuchsia-400 mb-2" />
              <p className="text-sm font-semibold text-white">Sem instalar apps</p>
              <p className="text-xs text-zinc-400 mt-1">Funciona direto no navegador do celular e na TV.</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-zinc-500">
          KANTO • Plataforma web de karaokê para eventos e festas
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden flex justify-center">
            <BrandLogo size="lg" />
          </div>

          {inviteCode && (
            <div className="rounded-2xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-sm text-violet-200 text-center">
              Você foi convidado para um grupo! Entre ou cadastre-se para usar o código{' '}
              <span className="font-mono font-bold text-white">{inviteCode.toUpperCase()}</span>.
            </div>
          )}

          <div className="rounded-3xl border border-white/[0.08] bg-[#151520] p-7 sm:p-8 shadow-2xl">
            <div className="grid grid-cols-2 rounded-xl bg-[#0D0D14] p-1 mb-7 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded-lg py-2.5 text-sm font-semibold transition-all ${
                  mode === 'login' ? 'bg-[#7C3AED] text-white shadow' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded-lg py-2.5 text-sm font-semibold transition-all ${
                  mode === 'register' ? 'bg-[#7C3AED] text-white shadow' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Criar conta
              </button>
            </div>

            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-white">
                {mode === 'login' ? 'Acesse sua conta' : 'Entre para o palco'}
              </h2>
              <p className="text-sm text-zinc-400 mt-1">
                {mode === 'login'
                  ? 'Entre com seu identificador e senha para continuar.'
                  : 'Seu nome de exibição aparecerá na fila e na tela da TV.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="displayName" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                    Nome de exibição
                  </label>
                  <div className="relative">
                    <Sparkles className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="displayName"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ex: João Silva"
                      className="w-full rounded-xl border border-white/[0.1] bg-[#0E0E16] pl-10 pr-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition-all"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="username" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Identificador de usuário
                </label>
                <div className="relative">
                  <UserIcon className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={60}
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Ex: joao.silva"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0E0E16] pl-10 pr-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition-all"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0E0E16] pl-10 pr-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/25 transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition-all cursor-pointer"
              >
                {submitting
                  ? 'Aguarde...'
                  : mode === 'login'
                  ? 'Entrar no KANTO'
                  : 'Criar conta e entrar'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
