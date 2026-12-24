import type { ShareCardCover } from '@/lib/share/drawShareCard';
import { describe, expect, it, vi } from 'vitest';
import { FONT_STACK } from '@/lib/share/cardLayout';
import { drawShareCard } from '@/lib/share/drawShareCard';

interface RecordedText {
  text: string;
  x: number;
  y: number;
  font: string;
  fillStyle: string;
  textAlign: string;
  textBaseline: string;
}

interface RecordedRect {
  x: number;
  y: number;
  width: number;
  height: number;
  fillStyle: string;
}

interface RecordedDrawImage {
  source: CanvasImageSource;
  args: number[];
}

function createMockContext(options: { throwOnDrawImage?: boolean } = {}) {
  const state = {
    fillStyle: '',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
  };
  const rects: RecordedRect[] = [];
  const texts: RecordedText[] = [];
  const images: RecordedDrawImage[] = [];
  const ops: string[] = [];
  const ctx = {
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(value: string) {
      state.fillStyle = value;
    },
    get font() {
      return state.font;
    },
    set font(value: string) {
      state.font = value;
    },
    get textAlign() {
      return state.textAlign;
    },
    set textAlign(value: string) {
      state.textAlign = value;
    },
    get textBaseline() {
      return state.textBaseline;
    },
    set textBaseline(value: string) {
      state.textBaseline = value;
    },
    fillRect: vi.fn((x: number, y: number, width: number, height: number) => {
      rects.push({
        x,
        y,
        width,
        height,
        fillStyle: state.fillStyle,
      });
      ops.push('fillRect');
    }),
    measureText: vi.fn((text: string) => ({
      width: text.length * (state.font.includes('56px')
        ? 56
        : 40),
    })),
    save: vi.fn(() => {
      ops.push('save');
    }),
    restore: vi.fn(() => {
      ops.push('restore');
    }),
    beginPath: vi.fn(() => {
      ops.push('beginPath');
    }),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arcTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(() => {
      ops.push('clip');
    }),
    drawImage: vi.fn((source: CanvasImageSource, ...args: number[]) => {
      if (options.throwOnDrawImage) {
        throw new Error('draw failed');
      }
      images.push({ source, args });
      ops.push('drawImage');
    }),
    fillText: vi.fn((text: string, x: number, y: number) => {
      texts.push({
        text,
        x,
        y,
        font: state.font,
        fillStyle: state.fillStyle,
        textAlign: state.textAlign,
        textBaseline: state.textBaseline,
      });
      ops.push(`fillText:${text}`);
    }),
  };
  return { ctx, rects, texts, images, ops };
}

function createCanvas(ctx: ReturnType<typeof createMockContext>['ctx']) {
  return {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
  } as unknown as HTMLCanvasElement;
}

describe('drawShareCard', () => {
  it('sets 1080x1800 canvas and draws white background plus placeholder', () => {
    const mock = createMockContext();
    const canvas = createCanvas(mock.ctx);

    drawShareCard(canvas, { albumId: '404884' });

    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1800);
    expect(canvas.getContext).toHaveBeenCalledWith('2d');
    expect(mock.rects[0]).toEqual({
      x: 0,
      y: 0,
      width: 1080,
      height: 1800,
      fillStyle: '#FFFFFF',
    });
    const placeholder = mock.texts.find(call => call.text === '暂无封面');
    expect(placeholder).toEqual({
      text: '暂无封面',
      x: 540,
      y: 590,
      font: `400 40px ${FONT_STACK}`,
      fillStyle: '#9CA3AF',
      textAlign: 'center',
      textBaseline: 'middle',
    });
    expect(mock.ctx.clip).toHaveBeenCalled();
    expect(mock.ctx.quadraticCurveTo.mock.calls.length + mock.ctx.arcTo.mock.calls.length).toBeGreaterThan(0);
    expect(mock.ctx.restore).toHaveBeenCalled();
    expect(mock.ops.indexOf('fillRect')).toBeLessThan(mock.ops.indexOf('clip'));
    expect(mock.ops.indexOf('clip')).toBeLessThan(mock.ops.indexOf('fillText:暂无封面'));
  });

  it('draws cover using centered crop with nine drawImage arguments', () => {
    const mock = createMockContext();
    const canvas = createCanvas(mock.ctx);
    const source = {} as CanvasImageSource;
    const cover: ShareCardCover = { source, width: 1200, height: 900 };

    drawShareCard(canvas, {
      albumId: '404884',
      title: '作品',
      author: '作者',
      cover,
    });

    expect(mock.images).toEqual([
      {
        source,
        args: [300, 0, 600, 900, 240, 140, 600, 900],
      },
    ]);
    const saveIndex = mock.ops.indexOf('save');
    const clipIndex = mock.ops.indexOf('clip');
    const drawIndex = mock.ops.indexOf('drawImage');
    const restoreIndex = mock.ops.indexOf('restore');
    expect(saveIndex).toBeGreaterThanOrEqual(0);
    expect(saveIndex).toBeLessThan(clipIndex);
    expect(clipIndex).toBeLessThan(drawIndex);
    expect(drawIndex).toBeLessThan(restoreIndex);
    expect(mock.texts.some(call => call.text === '暂无封面')).toBe(false);
  });

  it('falls back to placeholder when cover drawing throws', () => {
    const mock = createMockContext({ throwOnDrawImage: true });
    const canvas = createCanvas(mock.ctx);

    expect(() => drawShareCard(canvas, {
      albumId: '404884',
      title: '作品',
      author: '作者',
      cover: { source: {} as CanvasImageSource, width: 600, height: 900 },
    })).not.toThrow();

    expect(mock.texts.some(call => call.text === '暂无封面')).toBe(true);
    expect(mock.texts.some(call => call.text === '作品')).toBe(true);
    expect(mock.ctx.restore).toHaveBeenCalled();
  });

  it('uses placeholder for invalid cover dimensions', () => {
    const mock = createMockContext();
    const canvas = createCanvas(mock.ctx);

    drawShareCard(canvas, {
      albumId: '404884',
      cover: { source: {} as CanvasImageSource, width: 0, height: 900 },
    });

    expect(mock.texts.some(call => call.text === '暂无封面')).toBe(true);
    expect(mock.ctx.drawImage).not.toHaveBeenCalled();
  });

  it('draws default title and author and only allowed texts', () => {
    const mock = createMockContext();
    const canvas = createCanvas(mock.ctx);

    drawShareCard(canvas, { albumId: '404884', title: '   ', author: '' });

    const visible = mock.texts
      .filter(call => call.text !== '暂无封面')
      .map(call => call.text);
    expect(visible).toEqual(['未命名作品', '未知作者', 'JM404884']);
    expect(visible.join(' ')).not.toMatch(/二维码|QR|JMComic|品牌|扫描/);
  });

  it('wraps long title to two lines with ellipsis and styles all text roles', () => {
    const mock = createMockContext();
    const canvas = createCanvas(mock.ctx);

    drawShareCard(canvas, {
      albumId: '404884',
      title: 'a'.repeat(40),
      author: '测试作者',
    });

    const titleCalls = mock.texts.filter(call => call.font === `700 56px ${FONT_STACK}`);
    expect(titleCalls).toHaveLength(2);
    expect(titleCalls[1]!.text.endsWith('…')).toBe(true);
    expect(titleCalls.map(call => [call.x, call.y])).toEqual([
      [540, 1120],
      [540, 1196],
    ]);
    for (const call of titleCalls) {
      expect(call.fillStyle).toBe('#111827');
      expect(call.textAlign).toBe('center');
      expect(call.textBaseline).toBe('top');
    }

    const author = mock.texts.find(call => call.text === '测试作者');
    expect(author).toEqual({
      text: '测试作者',
      x: 540,
      y: 1308,
      font: `500 40px ${FONT_STACK}`,
      fillStyle: '#374151',
      textAlign: 'center',
      textBaseline: 'top',
    });
    const jm = mock.texts.find(call => call.text === 'JM404884');
    expect(jm).toEqual({
      text: 'JM404884',
      x: 540,
      y: 1388,
      font: `600 40px ${FONT_STACK}`,
      fillStyle: '#4B5563',
      textAlign: 'center',
      textBaseline: 'top',
    });
  });

  it('draws no QR code or brand text', () => {
    const mock = createMockContext();
    const canvas = createCanvas(mock.ctx);

    drawShareCard(canvas, { albumId: '123', title: '作品', author: '作者' });

    const texts = mock.texts.map(call => call.text);
    expect(texts.filter(text => text !== '暂无封面')).toEqual(['作品', '作者', 'JM123']);
    expect(texts.join(' ')).not.toMatch(/二维码|扫码|JMComic|Reader|品牌|https?:\/\//i);
  });

  it('throws when the 2d context is unavailable', () => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => null),
    } as unknown as HTMLCanvasElement;

    expect(() => drawShareCard(canvas, { albumId: '1' })).toThrow();
  });
});
