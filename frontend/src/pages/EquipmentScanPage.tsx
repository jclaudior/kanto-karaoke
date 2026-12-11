import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flame,
  Loader2,
  QrCode,
  ShieldAlert,
  Skull,
  Wrench,
} from 'lucide-react';
import { ApiError } from '../api/client';
import { impostorApi } from '../api/impostorClient';
import { BrandLogo } from '../components/BrandLogo';
import { useToast } from '../context/ToastContext';
import type { EquipmentScanResponse, RepairResultResponse } from '../types/impostor';

function generateOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function EquipmentScanPage() {
  const { code = '' } = useParams();
  const { notify } = useToast();

  const [scan, setScan] = useState<EquipmentScanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Repair flow
  const [selectedWordId, setSelectedWordId] = useState<number | null>(null);
  const [submittingRepair, setSubmittingRepair] = useState(false);
  const [repairResult, setRepairResult] = useState<RepairResultResponse | null>(null);

  // Impostor sabotage flow
  const [sabotageWord, setSabotageWord] = useState('');
  const [submittingSabotage, setSubmittingSabotage] = useState(false);
  const [sabotageDone, setSabotageDone] = useState(false);

  const loadScan = useCallback(async () => {
    if (!code) {
      setError('Código de equipamento inválido.');
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const data = await impostorApi.scanEquipment(code);
      setScan(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Equipamento não encontrado ou sem acesso.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    setLoading(true);
    loadScan();
  }, [loadScan]);

  const handleConfirmRepair = async () => {
    if (!scan || !scan.activeGameId || selectedWordId === null) return;
    setSubmittingRepair(true);
    try {
      const result = await impostorApi.submitRepair(
        scan.groupId,
        scan.activeGameId,
        scan.equipment.code,
        selectedWordId,
        generateOperationId()
      );
      setRepairResult(result);
      notify(result.message, result.outcome === 'REPAIRED' ? 'success' : 'error');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Não foi possível concluir o reparo.', 'error');
      loadScan().catch(() => {});
    } finally {
      setSubmittingRepair(false);
    }
  };

  const handleScheduleSabotage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scan || !scan.activeGameId || !sabotageWord.trim()) return;
    setSubmittingSabotage(true);
    try {
      await impostorApi.scheduleSabotage(
        scan.groupId,
        scan.activeGameId,
        scan.equipment.code,
        sabotageWord.trim()
      );
      setSabotageDone(true);
      setSabotageWord('');
      notify('Sabotagem programada com sucesso! O equipamento falhará em breve.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível programar a sabotagem.',
        'error'
      );
    } finally {
      setSubmittingSabotage(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0B10] text-white flex flex-col items-center justify-center gap-4 p-6">
        <BrandLogo size="sm" />
        <Loader2 className="h-7 w-7 animate-spin text-rose-400" />
        <p className="text-sm text-zinc-400">Identificando equipamento via QR Code...</p>
      </div>
    );
  }

  if (error || !scan) {
    return (
      <div className="min-h-screen bg-[#0B0B10] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-rose-500/30 bg-[#14141F] p-7 text-center space-y-4">
          <ShieldAlert className="h-10 w-10 text-rose-400 mx-auto" />
          <h1 className="font-display text-xl font-bold">Equipamento indisponível</h1>
          <p className="text-sm text-zinc-400">{error ?? 'Não foi possível validar o QR Code.'}</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-5 py-2.5 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao KANTO
          </Link>
        </div>
      </div>
    );
  }

  const isSabotaged = scan.visibleEquipmentStatus === 'SABOTADO';

  return (
    <div className="min-h-screen bg-[#0B0B10] text-white flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full space-y-4">
        <div className="flex items-center justify-between">
          <BrandLogo size="sm" />
          <Link
            to={`/groups/${scan.groupId}/games/impostor`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-3 py-1.5 text-xs font-semibold text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar à partida
          </Link>
        </div>

        {/* Equipment Identity Card */}
        <section
          className={`rounded-3xl border p-6 space-y-4 ${
            isSabotaged
              ? 'border-rose-500/50 bg-gradient-to-b from-rose-950/50 to-[#14141F]'
              : 'border-white/[0.1] bg-[#14141F]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                {scan.groupName} • {scan.equipment.code}
              </p>
              <h1 className="font-display text-2xl font-extrabold text-white mt-0.5">
                {scan.equipment.name}
              </h1>
              {scan.equipment.description && (
                <p className="text-xs text-zinc-400 mt-1">{scan.equipment.description}</p>
              )}
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider shrink-0 ${
                isSabotaged
                  ? 'border-rose-400/50 bg-rose-500/20 text-rose-200 animate-pulse'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              {isSabotaged ? 'SABOTADO' : 'OPERACIONAL'}
            </span>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-black/25 px-4 py-3 text-xs text-zinc-300 flex items-center gap-2.5">
            <QrCode className="h-4 w-4 text-violet-400 shrink-0" />
            <span>{scan.message}</span>
          </div>

          {/* Repair Outcome */}
          {repairResult ? (
            <div
              className={`rounded-2xl border p-5 text-center space-y-3 ${
                repairResult.outcome === 'REPAIRED'
                  ? 'border-emerald-400/45 bg-emerald-500/15'
                  : 'border-rose-500/55 bg-rose-500/20'
              }`}
            >
              {repairResult.outcome === 'REPAIRED' ? (
                <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
              ) : (
                <Skull className="h-12 w-12 text-rose-400 mx-auto" />
              )}
              <h2 className="font-display text-xl font-extrabold text-white">
                {repairResult.outcome === 'REPAIRED'
                  ? 'Equipamento restaurado!'
                  : 'VOCÊ FOI ELIMINADO!'}
              </h2>
              <p className="text-sm text-zinc-200">{repairResult.message}</p>
              <p className="text-xs font-mono text-zinc-300">
                Palavra utilizada: <strong>{repairResult.usedWordText}</strong>
              </p>
              <Link
                to={`/groups/${scan.groupId}/games/impostor`}
                className="inline-flex items-center gap-2 rounded-xl bg-white text-black hover:bg-zinc-200 px-5 py-2.5 text-xs font-extrabold mt-2"
              >
                Acompanhar partida
              </Link>
            </div>
          ) : sabotageDone ? (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/15 p-5 text-center space-y-3">
              <Flame className="h-10 w-10 text-amber-300 mx-auto" />
              <h2 className="font-display text-lg font-extrabold text-white">
                Sabotagem programada!
              </h2>
              <p className="text-xs text-amber-100/90">
                O equipamento continua aparentemente normal. A falha será disparada automaticamente após o atraso aleatório.
              </p>
              <Link
                to={`/groups/${scan.groupId}/games/impostor`}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 text-black hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold"
              >
                Voltar discretamente
              </Link>
            </div>
          ) : (
            <>
              {/* REPAIR OPTIONS */}
              {scan.canRepair && scan.repairOptions.length > 0 && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-rose-200">
                    <Wrench className="h-4 w-4 text-rose-400" />
                    Qual palavra pode restaurar o equipamento?
                  </div>
                  <p className="text-xs text-zinc-400">
                    Escolha com cuidado: palavras de impostores ou palavras infectadas eliminam quem tentar o reparo.
                  </p>

                  <div className="space-y-2">
                    {scan.repairOptions.map((opt) => {
                      const active = selectedWordId === opt.wordId;
                      return (
                        <button
                          key={opt.wordId}
                          type="button"
                          onClick={() => setSelectedWordId(opt.wordId)}
                          className={`w-full rounded-2xl border px-4 py-3.5 text-left flex items-center justify-between transition-all cursor-pointer ${
                            active
                              ? 'border-violet-400 bg-violet-500/20 ring-2 ring-violet-400/40'
                              : 'border-white/[0.09] bg-[#0D0D15] hover:border-white/[0.2]'
                          }`}
                        >
                          <span className="text-sm font-semibold text-zinc-200">
                            {opt.ownerDisplayName}
                          </span>
                          <span className="font-mono text-base font-extrabold tracking-wider text-white">
                            {opt.wordText}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={selectedWordId === null || submittingRepair}
                    onClick={handleConfirmRepair}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 px-5 py-3.5 text-sm font-extrabold text-black cursor-pointer"
                  >
                    {submittingRepair ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Wrench className="h-4 w-4" />
                    )}
                    Confirmar reparo
                  </button>
                </div>
              )}

              {/* IMPOSTOR SABOTAGE PANEL */}
              {scan.canSabotage && (
                <form
                  onSubmit={handleScheduleSabotage}
                  className="rounded-2xl border border-rose-500/35 bg-rose-950/30 p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-300">
                    <AlertTriangle className="h-4 w-4" />
                    Ação Secreta de Impostor — Sabotar Equipamento
                  </div>
                  <p className="text-xs text-zinc-300">
                    Digite a <strong>sua própria palavra secreta</strong> para programar uma sabotagem com atraso aleatório neste equipamento.
                  </p>
                  <input
                    type="text"
                    value={sabotageWord}
                    onChange={(e) => setSabotageWord(e.target.value.toUpperCase())}
                    placeholder="Digite sua palavra secreta..."
                    autoComplete="off"
                    className="w-full rounded-xl border border-rose-500/35 bg-[#0B0B12] px-4 py-3 font-mono text-sm font-bold tracking-wider text-white placeholder:text-zinc-500 focus:border-rose-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submittingSabotage || !sabotageWord.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-45 px-5 py-3 text-sm font-extrabold text-white cursor-pointer"
                  >
                    {submittingSabotage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Flame className="h-4 w-4" />
                    )}
                    Programar sabotagem
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
