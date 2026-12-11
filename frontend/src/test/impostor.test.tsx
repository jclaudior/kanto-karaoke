import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  connectAndIdentifyNiimbot,
  LABEL_50x30_B1,
  LABEL_50x30_B1_PRO,
  printLabelDataUrlOnNiimbot,
  resolveModelAndSize,
} from '../utils/niimbotPrinter';

describe('NIIMBOT B1 Web Bluetooth wrapper', () => {
  const identifyMock = vi.fn();
  const printImageMock = vi.fn();
  const disconnectMock = vi.fn();

  beforeEach(() => {
    identifyMock.mockReset();
    printImageMock.mockReset();
    disconnectMock.mockReset();
    (window as unknown as { Niimbot?: unknown }).Niimbot = {
      isSupported: () => true,
      identify: identifyMock,
      connect: vi.fn(),
      disconnect: disconnectMock,
      printImage: printImageMock,
      printer: null,
    };
  });

  it('detects B1 (203 DPI -> 384x240) and B1 Pro (300 DPI -> 576x354) label dimensions correctly', () => {
    const b1 = resolveModelAndSize({
      modelId: 4096,
      protocolVersion: 3,
      label: 'NIIMBOT B1',
      task: 'b1',
      dpi: 203,
    });
    expect(b1.size).toEqual(LABEL_50x30_B1);
    expect(b1.size.w_px).toBe(384);
    expect(b1.size.h_px).toBe(240);

    const b1Pro = resolveModelAndSize({
      modelId: 4097,
      protocolVersion: 4,
      label: 'NIIMBOT B1 Pro',
      task: 'v4',
      dpi: 300,
    });
    expect(b1Pro.size).toEqual(LABEL_50x30_B1_PRO);
    expect(b1Pro.size.w_px).toBe(576);
    expect(b1Pro.size.h_px).toBe(354);
  });

  it('connects and identifies NIIMBOT B1 via window.Niimbot.identify', async () => {
    identifyMock.mockResolvedValueOnce({
      modelId: 4096,
      protocolVersion: 3,
      label: 'NIIMBOT B1',
      task: 'b1',
      dpi: 203,
    });

    const info = await connectAndIdentifyNiimbot();
    expect(info.label).toBe('NIIMBOT B1');
    expect(info.dpi).toBe(203);
    expect(identifyMock).toHaveBeenCalledTimes(1);
  });

  it('prints label image using exact 50x30mm size and propagates printer errors', async () => {
    printImageMock.mockResolvedValueOnce(undefined);
    await printLabelDataUrlOnNiimbot('data:image/png;base64,AAA', {
      printer: {
        modelId: 4096,
        protocolVersion: 3,
        label: 'NIIMBOT B1',
        task: 'b1',
        dpi: 203,
      },
      density: 4,
    });

    expect(printImageMock).toHaveBeenCalledWith(
      'data:image/png;base64,AAA',
      expect.objectContaining({
        size: LABEL_50x30_B1,
        density: 4,
      })
    );

    printImageMock.mockRejectedValueOnce(new Error('Bluetooth GATT disconnected'));
    await expect(
      printLabelDataUrlOnNiimbot('data:image/png;base64,AAA', { printer: null })
    ).rejects.toThrow('Bluetooth GATT disconnected');
  });
});
