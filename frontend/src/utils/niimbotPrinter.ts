import QRCode from 'qrcode';
// Carrega o driver real niimbot-web-bluetooth (MIT License) que anexa window.Niimbot
import 'niimbot-web-bluetooth';

export interface NiimbotPrinterInfo {
  modelId: number | null;
  protocolVersion: number | null;
  label: string;
  task: 'b1' | 'v4';
  dpi: number;
}

interface NiimbotModelConfig {
  name_prefixes: string[];
  task: 'b1' | 'v4';
  density: number;
  label_type: number;
  speed: number;
}

interface NiimbotSizeConfig {
  w_px: number;
  h_px: number;
  offset_y_px: number;
}

interface NiimbotDriver {
  isSupported: () => boolean;
  identify: (model: NiimbotModelConfig) => Promise<NiimbotPrinterInfo>;
  connect: (model: NiimbotModelConfig) => Promise<void>;
  disconnect: () => void;
  printImage: (
    url: string,
    options: {
      model: NiimbotModelConfig;
      size: NiimbotSizeConfig;
      copies?: number;
      density?: number;
      offsetY?: number;
      onProgress?: (status: string) => void;
    }
  ) => Promise<void>;
  printer: NiimbotPrinterInfo | null;
}

// Configurações oficiais validadas no registry.json de niimbot-web-bluetooth@2.6.0
export const NIIMBOT_B1_MODEL: NiimbotModelConfig = {
  name_prefixes: ['B1'],
  task: 'b1',
  density: 3,
  label_type: 1,
  speed: 1,
};

export const NIIMBOT_B1_PRO_MODEL: NiimbotModelConfig = {
  name_prefixes: ['B1'],
  task: 'v4',
  density: 3,
  label_type: 1,
  speed: 1,
};

// Etiqueta física 50 × 30 mm
export const LABEL_50x30_B1: NiimbotSizeConfig = { w_px: 384, h_px: 240, offset_y_px: 4 };
export const LABEL_50x30_B1_PRO: NiimbotSizeConfig = { w_px: 576, h_px: 354, offset_y_px: 0 };

function getDriver(): NiimbotDriver | null {
  const w = window as unknown as { Niimbot?: NiimbotDriver };
  return w.Niimbot ?? null;
}

export function isWebBluetoothAvailable(): boolean {
  const driver = getDriver();
  return Boolean(driver && driver.isSupported());
}

export function isSecureContextForBluetooth(): boolean {
  return window.isSecureContext || window.location.hostname === 'localhost';
}

export async function connectAndIdentifyNiimbot(): Promise<NiimbotPrinterInfo> {
  const driver = getDriver();
  if (!driver || !driver.isSupported()) {
    throw new Error(
      'Web Bluetooth não está disponível neste navegador. Use Google Chrome no Android ou Desktop via HTTPS.'
    );
  }
  const info = await driver.identify(NIIMBOT_B1_MODEL);
  return info;
}

export function disconnectNiimbot(): void {
  const driver = getDriver();
  driver?.disconnect();
}

export function getDetectedPrinter(): NiimbotPrinterInfo | null {
  return getDriver()?.printer ?? null;
}

export function resolveModelAndSize(printer: NiimbotPrinterInfo | null): {
  model: NiimbotModelConfig;
  size: NiimbotSizeConfig;
} {
  // B1 Pro (modelId 4097, 300 DPI) vs B1 (modelId 4096, 203 DPI)
  if (printer && (printer.task === 'v4' || printer.dpi === 300 || printer.modelId === 4097)) {
    return { model: NIIMBOT_B1_PRO_MODEL, size: LABEL_50x30_B1_PRO };
  }
  return { model: NIIMBOT_B1_MODEL, size: LABEL_50x30_B1 };
}

/**
 * Gera uma etiqueta monocromática de alto contraste (50 × 30 mm) pronta para impressão térmica,
 * priorizando QR Code grande e legível + identificação KANTO + nome e código permanente.
 */
export async function renderEquipmentLabelCanvas(
  canvas: HTMLCanvasElement,
  params: {
    equipmentName: string;
    equipmentCode: string;
    qrUrl: string;
    widthPx?: number;
    heightPx?: number;
  }
): Promise<string> {
  const width = params.widthPx ?? LABEL_50x30_B1.w_px;
  const height = params.heightPx ?? LABEL_50x30_B1.h_px;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível inicializar o canvas da etiqueta.');
  }

  // Fundo branco puro (impressão térmica monocromática)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Moldura fina discreta
  const pad = Math.round(width * 0.025);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(2, Math.round(width / 192));
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  // QR Code grande à esquerda (máxima legibilidade com respiro para o nome à direita)
  const qrSize = Math.round(height - pad * 4.4);
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, params.qrUrl, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const qrX = Math.round(pad * 1.8);
  const qrY = Math.round((height - qrSize) / 2);
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  // Coluna de texto à direita
  const textX = qrX + qrSize + Math.round(width * 0.028);
  const maxTextWidth = width - textX - Math.round(pad * 1.8);

  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'top';

  // Badge KANTO IMPOSTOR
  const badgeH = Math.round(height * 0.13);
  ctx.fillRect(textX, qrY, maxTextWidth, badgeH);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 ${Math.round(height * 0.07)}px sans-serif`;
  ctx.fillText('KANTO • IMPOSTOR', textX + 5, qrY + Math.round(badgeH * 0.22), maxTextWidth - 10);

  // Posição reservada no rodapé para código + legenda
  const codeFontSize = Math.round(height * 0.082);
  const codeY = height - pad * 2 - Math.round(height * 0.2);

  // Área útil vertical para o nome completo do equipamento (sem cortar nenhuma palavra!)
  const titleTopY = qrY + badgeH + Math.round(height * 0.045);
  const availableTitleH = Math.max(24, codeY - titleTopY - Math.round(height * 0.035));

  const words = params.equipmentName.trim().split(/\s+/).filter(Boolean);
  const wrapWords = (fontSize: number): string[] => {
    ctx.font = `800 ${fontSize}px sans-serif`;
    const wrapped: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxTextWidth && current) {
        wrapped.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) wrapped.push(current);
    return wrapped;
  };

  // Auto-ajusta a fonte para garantir que TODAS as palavras caibam na altura e largura disponíveis
  let chosenFontSize = Math.round(height * 0.105);
  let chosenLines = wrapWords(chosenFontSize);
  const minFontSize = Math.max(11, Math.round(height * 0.056));

  while (chosenFontSize > minFontSize) {
    const lineH = Math.round(chosenFontSize * 1.15);
    const totalH = chosenLines.length * lineH;
    const widestLine = Math.max(...chosenLines.map((l) => ctx.measureText(l).width), 0);
    if (totalH <= availableTitleH && widestLine <= maxTextWidth) {
      break;
    }
    chosenFontSize -= 2;
    chosenLines = wrapWords(chosenFontSize);
  }

  ctx.fillStyle = '#000000';
  ctx.font = `800 ${chosenFontSize}px sans-serif`;
  const finalLineH = Math.round(chosenFontSize * 1.15);
  const blockH = chosenLines.length * finalLineH;
  // Centraliza verticalmente o bloco do título na área útil
  let cursorY = titleTopY + Math.max(0, Math.floor((availableTitleH - blockH) / 2));
  for (const line of chosenLines) {
    ctx.fillText(line, textX, cursorY, maxTextWidth);
    cursorY += finalLineH;
  }

  // Código permanente
  ctx.font = `700 ${codeFontSize}px monospace`;
  ctx.fillText(params.equipmentCode, textX, codeY, maxTextWidth);

  // Texto curto de identificação
  const subFontSize = Math.round(height * 0.056);
  ctx.font = `600 ${subFontSize}px sans-serif`;
  ctx.fillText('Escaneie para interagir', textX, codeY + Math.round(codeFontSize * 1.18), maxTextWidth);

  return canvas.toDataURL('image/png');
}

export async function printLabelDataUrlOnNiimbot(
  dataUrl: string,
  options: {
    printer: NiimbotPrinterInfo | null;
    density?: number;
    onProgress?: (status: string) => void;
  }
): Promise<void> {
  const driver = getDriver();
  if (!driver || !driver.isSupported()) {
    throw new Error('Web Bluetooth indisponível neste navegador.');
  }
  const { model, size } = resolveModelAndSize(options.printer);
  await driver.printImage(dataUrl, {
    model,
    size,
    density: options.density ?? model.density,
    onProgress: options.onProgress,
  });
}
