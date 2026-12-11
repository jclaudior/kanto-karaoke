import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  CheckCircle2,
  ExternalLink,
  History,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  XCircle,
} from 'lucide-react';
import { ApiError } from '../api/client';
import { impostorApi } from '../api/impostorClient';
import { useGroupContext } from '../components/GroupLayout';
import { useToast } from '../context/ToastContext';
import type { ImpostorEquipment, ImpostorPrintJob, ImpostorPrintStatus } from '../types/impostor';
import {
  connectAndIdentifyNiimbot,
  disconnectNiimbot,
  getDetectedPrinter,
  isSecureContextForBluetooth,
  isWebBluetoothAvailable,
  printLabelDataUrlOnNiimbot,
  renderEquipmentLabelCanvas,
  resolveModelAndSize,
  type NiimbotPrinterInfo,
} from '../utils/niimbotPrinter';

interface QueueItemState {
  equipmentId: number;
  equipmentName: string;
  equipmentCode: string;
  jobId: number | null;
  status: ImpostorPrintStatus;
  progressText?: string;
  errorMessage?: string;
}

const PRINT_STATUS_LABELS: Record<ImpostorPrintStatus, { label: string; className: string }> = {
  PREPARED: { label: 'Preparado', className: 'bg-zinc-500/20 text-zinc-200 border-zinc-400/30' },
  SENT: { label: 'Enviado à impressora', className: 'bg-sky-500/20 text-sky-200 border-sky-400/30' },
  CONFIRMED_BY_PRINTER: {
    label: 'Confirmado pela impressora',
    className: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
  },
  PHYSICALLY_VALIDATED: {
    label: 'Validado fisicamente',
    className: 'bg-violet-500/20 text-violet-200 border-violet-400/30',
  },
  FAILED: { label: 'Falhou', className: 'bg-rose-500/20 text-rose-200 border-rose-400/30' },
};

export function ImpostorPrintPage() {
  const { group } = useGroupContext();
  const { notify } = useToast();
  const isAdmin = group.myRole === 'ADMIN';

  const [equipments, setEquipments] = useState<ImpostorEquipment[]>([]);
  const [printJobs, setPrintJobs] = useState<ImpostorPrintJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingEq, setSavingEq] = useState(false);

  // Create equipment form
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');

  // Selected equipment for preview & batch checkboxes
  const [previewEquipmentId, setPreviewEquipmentId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // NIIMBOT B1 Bluetooth state
  const [printer, setPrinter] = useState<NiimbotPrinterInfo | null>(() => getDetectedPrinter());
  const [connecting, setConnecting] = useState(false);
  const [density, setDensity] = useState(3);
  const [printing, setPrinting] = useState(false);
  const [batchQueue, setBatchQueue] = useState<QueueItemState[]>([]);

  const btAvailable = isWebBluetoothAvailable();
  const secureContext = isSecureContextForBluetooth();

  const loadData = useCallback(async () => {
    try {
      const [eqs, jobs] = await Promise.all([
        impostorApi.listEquipments(group.id),
        impostorApi.listPrintJobs(group.id).catch(() => []),
      ]);
      setEquipments(eqs);
      setPrintJobs(jobs);
      if (eqs.length > 0 && previewEquipmentId === null) {
        setPreviewEquipmentId(eqs[0].id);
        setSelectedIds(eqs.filter((e) => e.active).map((e) => e.id));
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao carregar equipamentos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [group.id, notify, previewEquipmentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const previewEquipment = equipments.find((e) => e.id === previewEquipmentId) ?? equipments[0] ?? null;

  // Render live 50x30mm preview whenever selected equipment or printer DPI changes
  useEffect(() => {
    if (!previewEquipment || !previewCanvasRef.current) return;
    const { size } = resolveModelAndSize(printer);
    const fullUrl = `${window.location.origin}${previewEquipment.qrPath}`;
    renderEquipmentLabelCanvas(previewCanvasRef.current, {
      equipmentName: previewEquipment.name,
      equipmentCode: previewEquipment.code,
      qrUrl: fullUrl,
      widthPx: size.w_px,
      heightPx: size.h_px,
    }).catch(() => {});
  }, [previewEquipment, printer]);

  const handleSeedDefaults = async () => {
    setSavingEq(true);
    try {
      const created = await impostorApi.seedDefaultEquipments(group.id);
      setEquipments(created);
      setSelectedIds(created.filter((e) => e.active).map((e) => e.id));
      if (created.length > 0) setPreviewEquipmentId(created[0].id);
      notify('Equipamentos padrão adicionados com QR Codes permanentes!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao criar equipamentos padrão.', 'error');
    } finally {
      setSavingEq(false);
    }
  };

  const handleCreateEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSavingEq(true);
    try {
      const eq = await impostorApi.createEquipment(group.id, {
        name: newName.trim(),
        description: newDescription.trim() || undefined,
      });
      setEquipments((prev) => [...prev, eq]);
      setSelectedIds((prev) => [...prev, eq.id]);
      setPreviewEquipmentId(eq.id);
      setNewName('');
      setNewDescription('');
      notify(`Equipamento "${eq.name}" criado (${eq.code})!`, 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao criar equipamento.', 'error');
    } finally {
      setSavingEq(false);
    }
  };

  const handleToggleActive = async (eq: ImpostorEquipment) => {
    try {
      const updated = await impostorApi.updateEquipment(group.id, eq.id, {
        name: eq.name,
        description: eq.description ?? undefined,
        active: !eq.active,
      });
      setEquipments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      notify(
        updated.active ? `"${updated.name}" ativado.` : `"${updated.name}" desativado.`,
        'info'
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao atualizar equipamento.', 'error');
    }
  };

  const handleConnectPrinter = async () => {
    setConnecting(true);
    try {
      const info = await connectAndIdentifyNiimbot();
      setPrinter(info);
      notify(`Impressora conectada: ${info.label} (${info.dpi} DPI)`, 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Não foi possível conectar à NIIMBOT B1.',
        'error'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectPrinter = () => {
    disconnectNiimbot();
    setPrinter(null);
    notify('Impressora desconectada.', 'info');
  };

  const executePrintList = async (itemsToPrint: ImpostorEquipment[]) => {
    if (itemsToPrint.length === 0) {
      notify('Selecione ao menos um equipamento para imprimir.', 'info');
      return;
    }
    setPrinting(true);
    const initialQueue: QueueItemState[] = itemsToPrint.map((eq) => ({
      equipmentId: eq.id,
      equipmentName: eq.name,
      equipmentCode: eq.code,
      jobId: null,
      status: 'PREPARED',
      progressText: 'Aguardando na fila...',
    }));
    setBatchQueue(initialQueue);

    const { size } = resolveModelAndSize(printer);
    const offscreen = document.createElement('canvas');
    let succeeded = 0;
    let failed = 0;

    for (const eq of itemsToPrint) {
      let createdJobId: number | null = null;
      try {
        const job = await impostorApi.recordPrintJob(group.id, {
          equipmentId: eq.id,
          printerModel: printer?.label ?? 'NIIMBOT B1',
          status: 'PREPARED',
        });
        createdJobId = job.id;

        setBatchQueue((prev) =>
          prev.map((q) =>
            q.equipmentId === eq.id
              ? { ...q, jobId: job.id, status: 'PREPARED', progressText: 'Gerando imagem 50×30mm...' }
              : q
          )
        );

        const fullUrl = `${window.location.origin}${eq.qrPath}`;
        const dataUrl = await renderEquipmentLabelCanvas(offscreen, {
          equipmentName: eq.name,
          equipmentCode: eq.code,
          qrUrl: fullUrl,
          widthPx: size.w_px,
          heightPx: size.h_px,
        });

        await impostorApi.updatePrintJobStatus(group.id, job.id, { status: 'SENT' });
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.equipmentId === eq.id
              ? { ...q, status: 'SENT', progressText: 'Enviando dados Bluetooth...' }
              : q
          )
        );

        await printLabelDataUrlOnNiimbot(dataUrl, {
          printer,
          density,
          onProgress: (status) => {
            setBatchQueue((prev) =>
              prev.map((q) => (q.equipmentId === eq.id ? { ...q, progressText: status } : q))
            );
          },
        });

        await impostorApi.updatePrintJobStatus(group.id, job.id, { status: 'CONFIRMED_BY_PRINTER' });
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.equipmentId === eq.id
              ? {
                  ...q,
                  status: 'CONFIRMED_BY_PRINTER',
                  progressText: 'Confirmado pela impressora',
                  errorMessage: undefined,
                }
              : q
          )
        );
        succeeded += 1;
      } catch (err) {
        failed += 1;
        const message = err instanceof Error ? err.message : 'Falha na comunicação Bluetooth.';
        if (createdJobId !== null) {
          await impostorApi
            .updatePrintJobStatus(group.id, createdJobId, {
              status: 'FAILED',
              errorMessage: message.slice(0, 280),
            })
            .catch(() => {});
        }
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.equipmentId === eq.id
              ? { ...q, status: 'FAILED', progressText: undefined, errorMessage: message }
              : q
          )
        );
      }
    }

    setPrinting(false);
    impostorApi
      .listPrintJobs(group.id)
      .then(setPrintJobs)
      .catch(() => {});

    if (failed === 0) {
      notify(`${succeeded} etiqueta(s) confirmada(s) pela NIIMBOT B1!`, 'success');
    } else {
      notify(
        `Lote finalizado: ${succeeded} confirmada(s), ${failed} com falha. Você pode reimprimir apenas as falhas.`,
        'error'
      );
    }
  };

  const handleRetryFailed = () => {
    const failedIds = new Set(
      batchQueue.filter((item) => item.status === 'FAILED').map((item) => item.equipmentId)
    );
    const failedEquipments = equipments.filter((eq) => failedIds.has(eq.id));
    executePrintList(failedEquipments);
  };

  const handleMarkPhysicallyValidated = async (jobId: number) => {
    try {
      const updated = await impostorApi.updatePrintJobStatus(group.id, jobId, {
        status: 'PHYSICALLY_VALIDATED',
      });
      setPrintJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      notify('Leitura física do QR Code confirmada!', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Erro ao atualizar validação física.', 'error');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  if (!isAdmin) {
    return (
      <div className="rounded-3xl border border-amber-500/30 bg-[#14141F] p-8 text-center space-y-4">
        <ShieldAlert className="h-10 w-10 text-amber-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Área exclusiva do administrador</h2>
        <p className="text-sm text-zinc-400">
          Somente administradores do grupo podem cadastrar equipamentos e imprimir etiquetas NIIMBOT B1.
        </p>
        <Link
          to={`/groups/${group.id}/games/impostor`}
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 px-5 py-2.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Impostor
        </Link>
      </div>
    );
  }

  const failedCount = batchQueue.filter((item) => item.status === 'FAILED').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <Link
            to={`/groups/${group.id}/games/impostor`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar ao Impostor
          </Link>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2.5">
            <Printer className="h-7 w-7 text-rose-400" />
            Impressão de Etiquetas — NIIMBOT B1
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Etiquetas térmicas 50 × 30 mm com QR Code permanente dos equipamentos físicos do grupo.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSeedDefaults}
          disabled={savingEq}
          className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/15 hover:bg-violet-500/25 px-4 py-2.5 text-xs font-bold text-violet-200 cursor-pointer self-start sm:self-auto"
        >
          <Sparkles className="h-4 w-4" />
          Criar 6 equipamentos padrão
        </button>
      </div>

      {/* Compatibility Warnings */}
      {(!btAvailable || !secureContext) && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-start gap-3 text-xs text-amber-100">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Compatibilidade Web Bluetooth (Chrome Android + HTTPS)</p>
            <p className="text-amber-200/90">
              {!secureContext
                ? 'O Web Bluetooth exige conexão segura HTTPS (ou localhost).'
                : 'Este navegador não suporta Web Bluetooth. Para imprimir na NIIMBOT B1, abra esta tela no Google Chrome em um celular Android (ou Chrome Desktop) via HTTPS. iOS Safari não suporta Web Bluetooth.'}
            </p>
          </div>
        </div>
      )}

      {/* Printer Connection + Live 50x30mm Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Bluetooth Control Card */}
        <section className="lg:col-span-6 rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`h-11 w-11 rounded-2xl flex items-center justify-center border ${
                  printer
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                    : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                }`}
              >
                {printer ? (
                  <BluetoothConnected className="h-5 w-5" />
                ) : (
                  <Bluetooth className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Impressora NIIMBOT B1
                </h3>
                <p className="text-xs text-zinc-400">
                  {printer
                    ? `Conectada: ${printer.label} (${printer.dpi} DPI • 50×30mm)`
                    : 'Desconectada — ligue a NIIMBOT B1 e clique para parear'}
                </p>
              </div>
            </div>

            {printer ? (
              <button
                type="button"
                onClick={handleDisconnectPrinter}
                disabled={printing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                <BluetoothOff className="h-3.5 w-3.5" />
                Desconectar
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectPrinter}
                disabled={connecting || !btAvailable}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-black cursor-pointer"
              >
                {connecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Bluetooth className="h-4 w-4" />
                )}
                Conectar NIIMBOT B1
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl border border-white/[0.07] bg-[#0D0D15] p-3">
              <label htmlFor="printDensity" className="block text-[11px] font-semibold text-zinc-400 mb-1">
                Densidade térmica (contraste)
              </label>
              <select
                id="printDensity"
                value={density}
                onChange={(e) => setDensity(Number(e.target.value))}
                className="w-full rounded-lg border border-white/[0.1] bg-[#14141F] px-2.5 py-1.5 text-xs text-white"
              >
                <option value={2}>2 — Leve</option>
                <option value={3}>3 — Padrão (Recomendado)</option>
                <option value={4}>4 — Escuro</option>
                <option value={5}>5 — Máximo</option>
              </select>
            </div>

            <div className="rounded-2xl border border-white/[0.07] bg-[#0D0D15] p-3 text-[11px] text-zinc-400 space-y-1">
              <p className="font-semibold text-zinc-200">Formato da etiqueta</p>
              <p>50 × 30 mm monocromática</p>
              <p>
                Resolução: {printer?.dpi === 300 ? '576 × 354 px (300 DPI)' : '384 × 240 px (203 DPI)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={printing || !previewEquipment || !btAvailable}
              onClick={() => previewEquipment && executePrintList([previewEquipment])}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-white cursor-pointer"
            >
              {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              Imprimir individual
            </button>

            <button
              type="button"
              disabled={printing || equipments.filter((e) => e.active).length === 0 || !btAvailable}
              onClick={() => executePrintList(equipments.filter((e) => e.active))}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-black cursor-pointer"
            >
              {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              Reimprimir todas ({equipments.filter((e) => e.active).length})
            </button>

            {selectedIds.length > 0 && selectedIds.length !== equipments.filter((e) => e.active).length && (
              <button
                type="button"
                disabled={printing || !btAvailable}
                onClick={() =>
                  executePrintList(equipments.filter((e) => selectedIds.includes(e.id)))
                }
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-emerald-200 cursor-pointer"
              >
                <QrCode className="h-4 w-4" />
                Imprimir marcadas ({selectedIds.length})
              </button>
            )}

            {failedCount > 0 && !printing && (
              <button
                type="button"
                onClick={handleRetryFailed}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-2.5 text-xs font-bold text-amber-200 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reimprimir falhas ({failedCount})
              </button>
            )}
          </div>
        </section>

        {/* Live 50x30mm Label Preview */}
        <section className="lg:col-span-6 rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white">Pré-visualização 50 × 30 mm</h3>
              <p className="text-xs text-zinc-400">
                {previewEquipment
                  ? `${previewEquipment.name} (${previewEquipment.code})`
                  : 'Selecione ou crie um equipamento'}
              </p>
            </div>
            {previewEquipment && (
              <Link
                to={previewEquipment.qrPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Testar QR
              </Link>
            )}
          </div>

          <div className="rounded-2xl bg-zinc-900/90 border border-white/[0.08] p-4 flex flex-col items-center justify-center min-h-[190px]">
            {previewEquipment ? (
              <>
                <canvas
                  ref={previewCanvasRef}
                  data-testid="niimbot-label-preview"
                  className="max-w-full h-auto rounded-lg shadow-xl border border-white/20 bg-white"
                  style={{ maxHeight: 180 }}
                />
                <p className="text-[11px] font-mono text-zinc-400 mt-2.5 break-all text-center">
                  {window.location.origin}
                  {previewEquipment.qrPath}
                </p>
              </>
            ) : (
              <p className="text-xs text-zinc-500">Nenhum equipamento cadastrado ainda.</p>
            )}
          </div>
        </section>
      </div>

      {/* Live Batch Queue Feedback */}
      {batchQueue.length > 0 && (
        <section className="rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-300">
              Fila de impressão atual ({batchQueue.length})
            </h3>
            {failedCount > 0 && !printing && (
              <button
                type="button"
                onClick={handleRetryFailed}
                className="text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                Reimprimir apenas {failedCount} falha(s)
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {batchQueue.map((item) => {
              const badge = PRINT_STATUS_LABELS[item.status];
              return (
                <div
                  key={item.equipmentId}
                  className="rounded-2xl border border-white/[0.07] bg-[#0D0D15] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">
                      {item.equipmentName}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-zinc-400">{item.equipmentCode}</p>
                  {item.progressText && (
                    <p className="text-[11px] text-sky-300">{item.progressText}</p>
                  )}
                  {item.errorMessage && (
                    <p className="text-[11px] text-rose-300">{item.errorMessage}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Equipment CRUD & Selection */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Equipamentos físicos ({equipments.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Cada equipamento possui um código permanente e independe das partidas.
            </p>
          </div>
          {equipments.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedIds(equipments.filter((e) => e.active).map((e) => e.id))}
                className="text-violet-300 hover:text-violet-200 font-semibold cursor-pointer"
              >
                Selecionar ativos
              </button>
              <span className="text-zinc-600">•</span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-zinc-400 hover:text-zinc-200 font-semibold cursor-pointer"
              >
                Limpar seleção
              </button>
            </div>
          )}
        </div>

        {/* Add New Equipment Form */}
        <form onSubmit={handleCreateEquipment} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nome do equipamento (ex: Reator Principal)"
            maxLength={120}
            className="sm:col-span-5 rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
          />
          <input
            type="text"
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Local ou descrição (opcional)"
            maxLength={250}
            className="sm:col-span-5 rounded-xl border border-white/[0.12] bg-[#0B0B12] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-rose-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={savingEq || !newName.trim()}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Adicionar
          </button>
        </form>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          </div>
        ) : equipments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.12] p-8 text-center text-sm text-zinc-400">
            Nenhum equipamento cadastrado. Use "Criar 6 equipamentos padrão" ou cadastre acima.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {equipments.map((eq) => {
              const isSelectedForBatch = selectedIds.includes(eq.id);
              const isPreviewing = previewEquipment?.id === eq.id;
              return (
                <div
                  key={eq.id}
                  className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    isPreviewing
                      ? 'border-rose-500/45 bg-rose-500/[0.08]'
                      : 'border-white/[0.07] bg-[#0D0D15]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isSelectedForBatch}
                      onChange={() => toggleSelect(eq.id)}
                      aria-label={`Selecionar ${eq.name}`}
                      className="h-4 w-4 rounded accent-rose-500 cursor-pointer shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => setPreviewEquipmentId(eq.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">{eq.name}</span>
                        {!eq.active && (
                          <span className="rounded bg-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-300">
                            Inativo
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-rose-300">{eq.code}</p>
                      {eq.description && (
                        <p className="text-[11px] text-zinc-400 truncate">{eq.description}</p>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(eq)}
                      className="p-2 rounded-lg text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                      title={eq.active ? 'Desativar equipamento' : 'Ativar equipamento'}
                    >
                      {eq.active ? (
                        <ToggleRight className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <ToggleLeft className="h-5 w-5 text-zinc-500" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={printing || !btAvailable}
                      onClick={() => {
                        setPreviewEquipmentId(eq.id);
                        executePrintList([eq]);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.12] disabled:opacity-40 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Imprimir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Persisted Print History */}
      <section className="rounded-3xl border border-white/[0.08] bg-[#14141F] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-violet-400" />
          <h3 className="font-display text-base font-bold text-white">
            Histórico de impressões ({printJobs.length})
          </h3>
        </div>
        {printJobs.length === 0 ? (
          <p className="text-xs text-zinc-500">Nenhuma impressão registrada ainda.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {printJobs.map((job) => {
              const badge = PRINT_STATUS_LABELS[job.status];
              return (
                <div
                  key={job.id}
                  className="rounded-xl border border-white/[0.06] bg-[#0D0D15] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-white">{job.equipmentName}</span>{' '}
                    <span className="font-mono text-zinc-400">({job.equipmentCode})</span>
                    <p className="text-[11px] text-zinc-400">
                      Por {job.userDisplayName} • {job.printerModel ?? 'NIIMBOT B1'} •{' '}
                      {new Date(job.createdAt).toLocaleString('pt-BR')}
                    </p>
                    {job.errorMessage && (
                      <p className="text-[11px] text-rose-300 mt-0.5 flex items-center gap-1">
                        <XCircle className="h-3 w-3 shrink-0" />
                        {job.errorMessage}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.className}`}>
                      {badge.label}
                    </span>
                    {job.status === 'CONFIRMED_BY_PRINTER' && (
                      <button
                        type="button"
                        onClick={() => handleMarkPhysicallyValidated(job.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/35 px-2.5 py-1 text-[11px] font-bold text-violet-200 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirmar leitura física
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
