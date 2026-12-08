import { useState } from 'react';
import { Check, Copy, Crown, QrCode, Share2, User } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useGroupContext } from '../components/GroupLayout';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utils/format';

export function ParticipantsPage() {
  const { group, members } = useGroupContext();
  const { notify } = useToast();
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}/?invite=${group.inviteCode}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      notify('Link de convite copiado!', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify(`Código de convite: ${group.inviteCode}`, 'info');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-extrabold text-white">Participantes</h2>
        <p className="text-sm text-zinc-400 mt-0.5">
          {members.length} pessoa(s) participando de {group.name}.
        </p>
      </div>

      {/* Invite Share Card */}
      <section className="rounded-3xl border border-violet-500/25 bg-[#171626] p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
            <Share2 className="h-3.5 w-3.5" />
            Convidar amigos
          </div>
          <h3 className="font-display text-xl font-bold text-white">
            Código do grupo:{' '}
            <span className="font-mono tracking-widest text-fuchsia-300">{group.inviteCode}</span>
          </h3>
          <p className="text-xs text-zinc-400 max-w-md">
            Compartilhe o código ou peça para escanearem o QR Code ao lado. Não precisa instalar nenhum aplicativo.
          </p>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] px-4 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Link copiado!' : 'Copiar link de convite'}
          </button>
        </div>

        <div className="rounded-2xl bg-white p-3 shadow-xl shrink-0">
          <QRCodeSVG value={shareUrl} size={116} level="M" />
        </div>
      </section>

      {/* Members List */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#151520] divide-y divide-white/[0.06] overflow-hidden">
        {members.map((member) => (
          <div key={member.userId} className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`h-10 w-10 rounded-full flex items-center justify-center font-display text-sm font-bold shrink-0 ${
                  member.role === 'ADMIN'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    : 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                }`}
              >
                {member.displayName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{member.displayName}</p>
                <p className="text-xs text-zinc-500 truncate">
                  @{member.username} • Entrou em {formatDateTime(member.joinedAt)}
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shrink-0 ${
                member.role === 'ADMIN'
                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                  : 'bg-white/[0.06] text-zinc-300'
              }`}
            >
              {member.role === 'ADMIN' ? (
                <>
                  <Crown className="h-3.5 w-3.5" />
                  Administrador
                </>
              ) : (
                <>
                  <User className="h-3.5 w-3.5" />
                  Participante
                </>
              )}
            </span>
          </div>
        ))}
      </section>
    </div>
  );
}
