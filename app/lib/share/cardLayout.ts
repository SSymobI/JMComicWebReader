export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1800;
export const FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

export interface CoverBox {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export interface CoverCrop {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface ShareCardLayout {
  width: 1080;
  height: 1800;
  cover: CoverBox;
  title: {
    lines: string[];
    x: number;
    y: number;
    lineHeight: number;
    fontSize: number;
    fontWeight: 700;
    color: string;
  };
  author: {
    text: string;
    x: number;
    y: number;
    lineHeight: number;
    fontSize: number;
    fontWeight: 500;
    color: string;
  };
  jm: {
    text: string;
    x: number;
    y: number;
    lineHeight: number;
    fontSize: number;
    fontWeight: 600;
    color: string;
  };
}

export type CardTextRole = 'title' | 'author' | 'jm';
export type MeasureCardText = (text: string, role: CardTextRole) => number;

function fitWithEllipsis(
  input: string,
  maxWidth: number,
  measure: (text: string) => number,
): string {
  if (maxWidth <= 0) {
    return '';
  }
  const ellipsis = '…';
  if (measure(ellipsis) > maxWidth) {
    return ellipsis;
  }
  let result = '';
  for (const char of Array.from(input)) {
    const candidate = `${result}${char}`;
    if (measure(`${candidate}${ellipsis}`) > maxWidth) {
      break;
    }
    result = candidate;
  }
  return `${result}${ellipsis}`;
}

export function truncateOneLine(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
): string {
  if (!text || maxWidth <= 0) {
    return '';
  }
  if (measure(text) <= maxWidth) {
    return text;
  }
  return fitWithEllipsis(text, maxWidth, measure);
}

export function wrapTitleLines(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
  maxLines = 2,
): string[] {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (!collapsed || maxWidth <= 0 || maxLines <= 0) {
    return [];
  }
  const lines: string[] = [];
  let current = '';
  for (const char of Array.from(collapsed)) {
    if (!current) {
      if (measure(char) <= maxWidth) {
        current = char;
      }
      continue;
    }
    const candidate = `${current}${char}`;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
    }
    else {
      lines.push(current);
      current = measure(char) <= maxWidth
        ? char
        : '';
    }
  }
  if (current) {
    lines.push(current);
  }
  if (lines.length <= maxLines) {
    return lines;
  }
  return [
    ...lines.slice(0, maxLines - 1),
    fitWithEllipsis(lines[maxLines - 1] ?? '', maxWidth, measure),
  ];
}

export function layoutShareCard(
  input: { title?: string; author?: string; albumId: string },
  measure: MeasureCardText,
): ShareCardLayout {
  const titleText = input.title?.trim() || '未命名作品';
  const authorText = input.author?.trim() || '未知作者';
  const titleLines = wrapTitleLines(titleText, 840, text => measure(text, 'title'), 2);
  const titleY = 1120;
  const authorY = titleY + titleLines.length * 76 + 36;
  return {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    cover: {
      x: 240,
      y: 140,
      width: 600,
      height: 900,
      radius: 12,
    },
    title: {
      lines: titleLines,
      x: 540,
      y: titleY,
      lineHeight: 76,
      fontSize: 56,
      fontWeight: 700,
      color: '#111827',
    },
    author: {
      text: truncateOneLine(authorText, 840, text => measure(text, 'author')),
      x: 540,
      y: authorY,
      lineHeight: 56,
      fontSize: 40,
      fontWeight: 500,
      color: '#374151',
    },
    jm: {
      text: `JM${input.albumId}`,
      x: 540,
      y: authorY + 56 + 24,
      lineHeight: 56,
      fontSize: 40,
      fontWeight: 600,
      color: '#4B5563',
    },
  };
}

export function computeCoverCrop(
  imageWidth: number,
  imageHeight: number,
  box: Pick<CoverBox, 'width' | 'height'>,
): CoverCrop | null {
  if (
    !Number.isFinite(imageWidth)
    || !Number.isFinite(imageHeight)
    || !Number.isFinite(box.width)
    || !Number.isFinite(box.height)
    || imageWidth <= 0
    || imageHeight <= 0
    || box.width <= 0
    || box.height <= 0
  ) {
    return null;
  }
  const scale = Math.max(box.width / imageWidth, box.height / imageHeight);
  const sw = box.width / scale;
  const sh = box.height / scale;
  return {
    sx: (imageWidth - sw) / 2,
    sy: (imageHeight - sh) / 2,
    sw,
    sh,
  };
}
