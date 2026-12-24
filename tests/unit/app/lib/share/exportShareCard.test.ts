import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canShareFile,
  canvasToPngBlob,
  downloadBlob,
  downloadCanvasPng,
  sharePngFile,
} from '@/lib/share/exportShareCard';

function createCanvas(
  behavior: 'success' | 'null' = 'success',
  blob: Blob = new Blob(['png'], { type: 'image/png' }),
) {
  const toBlob = vi.fn((callback: BlobCallback, _type?: string) => {
    if (behavior === 'null') {
      callback(null);
      return;
    }
    callback(blob);
  });
  const canvas = { toBlob } as unknown as HTMLCanvasElement;
  return { canvas, toBlob, blob };
}

function setupAnchor(clickImpl: () => void = () => {}) {
  const anchor = document.createElement('a');
  const click = vi.fn(clickImpl);
  anchor.click = click;
  const createElementSpy = vi.spyOn(document, 'createElement').mockReturnValue(anchor);
  const appendSpy = vi.spyOn(document.body, 'appendChild');
  return {
    anchor,
    click,
    createElementSpy,
    appendSpy,
  };
}

let createObjectURL: ReturnType<typeof vi.fn<(blob: Blob) => string>>;
let revokeObjectURL: ReturnType<typeof vi.fn<(url: string) => void>>;

beforeEach(() => {
  createObjectURL = vi.fn((_blob: Blob) => 'blob:mock-url');
  revokeObjectURL = vi.fn((_url: string) => {});
  Object.defineProperty(URL, 'createObjectURL', {
    value: createObjectURL,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: revokeObjectURL,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('canvasToPngBlob', () => {
  it('requests a png blob from the canvas', async () => {
    const { canvas, blob, toBlob } = createCanvas();

    await expect(canvasToPngBlob(canvas)).resolves.toBe(blob);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png');
  });

  it('rejects with EXPORT_FAILED when toBlob yields null', async () => {
    const { canvas } = createCanvas('null');

    await expect(canvasToPngBlob(canvas)).rejects.toThrow('EXPORT_FAILED');
  });
});

describe('downloadBlob', () => {
  it('downloads blob using the provided filename and revokes the URL', () => {
    const { anchor, click, createElementSpy, appendSpy } = setupAnchor();
    const blob = new Blob(['png'], { type: 'image/png' });

    downloadBlob(blob, 'JM404884-share.png');

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(createElementSpy).toHaveBeenCalledWith('a');
    expect(anchor.getAttribute('href')).toBe('blob:mock-url');
    expect(anchor.download).toBe('JM404884-share.png');
    expect(appendSpy).toHaveBeenCalledWith(anchor);
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.body.contains(anchor)).toBe(false);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    expect(click.mock.invocationCallOrder[0]).toBeLessThan(
      revokeObjectURL.mock.invocationCallOrder[0]!,
    );
  });

  it('revokes the URL and removes the anchor even when clicking throws', () => {
    const { anchor } = setupAnchor(() => {
      throw new Error('click failed');
    });
    const blob = new Blob(['png']);

    expect(() => downloadBlob(blob, 'fail.png')).toThrow('click failed');

    expect(anchor.download).toBe('fail.png');
    expect(document.body.contains(anchor)).toBe(false);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });
});

describe('downloadCanvasPng', () => {
  it('converts to png then downloads with the given filename', async () => {
    const { canvas, blob } = createCanvas();
    const { anchor, click } = setupAnchor();

    await downloadCanvasPng(canvas, 'JM404884-share.png');

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(anchor.download).toBe('JM404884-share.png');
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });

  it('does not download when blob conversion fails', async () => {
    const { canvas } = createCanvas('null');
    const createElementSpy = vi.spyOn(document, 'createElement');

    await expect(downloadCanvasPng(canvas, 'JM404884-share.png')).rejects.toThrow('EXPORT_FAILED');

    expect(createElementSpy).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});

describe('canShareFile', () => {
  const file = new File(['png'], 'JM404884-share.png', { type: 'image/png' });

  it('returns true when the navigator supports sharing the file', () => {
    const nav = {
      share: vi.fn(),
      canShare: vi.fn(() => true),
    };

    expect(canShareFile(nav as unknown as Pick<Navigator, 'share' | 'canShare'>, file)).toBe(true);
    expect(nav.canShare).toHaveBeenCalledWith({
      files: [file],
    });
  });

  it('returns false when share or canShare is missing', () => {
    expect(canShareFile(
      {} as unknown as Pick<Navigator, 'share' | 'canShare'>,
      file,
    )).toBe(false);
    expect(canShareFile(
      {
        share: vi.fn(),
      } as unknown as Pick<Navigator, 'share' | 'canShare'>,
      file,
    )).toBe(false);
  });

  it('returns false when canShare returns false', () => {
    const nav = {
      share: vi.fn(),
      canShare: vi.fn(() => false),
    };

    expect(canShareFile(nav as unknown as Pick<Navigator, 'share' | 'canShare'>, file)).toBe(false);
  });

  it('returns false when canShare throws', () => {
    const nav = {
      share: vi.fn(),
      canShare: vi.fn(() => {
        throw new Error('denied');
      }),
    };

    expect(canShareFile(nav as unknown as Pick<Navigator, 'share' | 'canShare'>, file)).toBe(false);
  });
});

describe('sharePngFile', () => {
  it('shares a png file with the given title', async () => {
    const { canvas, blob } = createCanvas();
    const payloads: ShareData[] = [];
    const share = vi.fn(async (data: ShareData) => {
      payloads.push(data);
    });
    const nav = { share } as unknown as Pick<Navigator, 'share'>;

    await expect(
      sharePngFile(nav, canvas, 'JM404884-share.png', 'JM404884 分享卡片'),
    ).resolves.toBe('shared');

    expect(share).toHaveBeenCalledTimes(1);
    expect(payloads[0]!.title).toBe('JM404884 分享卡片');
    expect(payloads[0]!.files).toHaveLength(1);
    const sharedFile = payloads[0]!.files![0]!;
    expect(sharedFile.name).toBe('JM404884-share.png');
    expect(sharedFile.type).toBe('image/png');
    expect(sharedFile.size).toBe(blob.size);
  });

  it('returns aborted when the user cancels the share sheet', async () => {
    const { canvas } = createCanvas();
    const share = vi.fn(async () => {
      const error = new Error('cancelled');
      error.name = 'AbortError';
      throw error;
    });
    const nav = { share } as unknown as Pick<Navigator, 'share'>;

    await expect(
      sharePngFile(nav, canvas, 'JM404884-share.png', 'JM404884 分享卡片'),
    ).resolves.toBe('aborted');
  });

  it('returns failed for other share errors', async () => {
    const { canvas } = createCanvas();
    const share = vi.fn(async () => {
      throw new Error('denied');
    });
    const nav = { share } as unknown as Pick<Navigator, 'share'>;

    await expect(
      sharePngFile(nav, canvas, 'JM404884-share.png', 'JM404884 分享卡片'),
    ).resolves.toBe('failed');
  });

  it('returns failed when png conversion fails without sharing', async () => {
    const { canvas } = createCanvas('null');
    const share = vi.fn(async () => {});
    const nav = { share } as unknown as Pick<Navigator, 'share'>;

    await expect(
      sharePngFile(nav, canvas, 'JM404884-share.png', 'JM404884 分享卡片'),
    ).resolves.toBe('failed');
    expect(share).not.toHaveBeenCalled();
  });

  it('returns failed when the File constructor throws', async () => {
    const { canvas } = createCanvas();
    vi.stubGlobal('File', () => {
      throw new Error('File unavailable');
    });
    const share = vi.fn(async () => {});
    const nav = { share } as unknown as Pick<Navigator, 'share'>;

    await expect(
      sharePngFile(nav, canvas, 'JM404884-share.png', 'JM404884 分享卡片'),
    ).resolves.toBe('failed');
    expect(share).not.toHaveBeenCalled();
  });
});
