import type { CardTextRole, MeasureCardText, ShareCardLayout } from './cardLayout';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  computeCoverCrop,
  FONT_STACK,
  layoutShareCard,
} from './cardLayout';

export interface ShareCardCover {
  source: CanvasImageSource;
  width: number;
  height: number;
}

export interface ShareCardInput {
  title?: string;
  author?: string;
  albumId: string;
  cover?: ShareCardCover | null;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  box: ShareCardLayout['cover'],
): void {
  const { x, y, width, height, radius } = box;
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverPlaceholder(
  ctx: CanvasRenderingContext2D,
  box: ShareCardLayout['cover'],
): void {
  ctx.save();
  roundedRectPath(ctx, box);
  ctx.clip();
  ctx.fillStyle = '#F3F4F6';
  ctx.fillRect(box.x, box.y, box.width, box.height);
  ctx.fillStyle = '#9CA3AF';
  ctx.font = `400 40px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('暂无封面', box.x + box.width / 2, box.y + box.height / 2);
  ctx.restore();
}

export function drawShareCard(canvas: HTMLCanvasElement, input: ShareCardInput): void {
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_CONTEXT_UNAVAILABLE');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  const measure: MeasureCardText = (text: string, role: CardTextRole) => {
    ctx.font = role === 'title'
      ? `700 56px ${FONT_STACK}`
      : role === 'author'
        ? `500 40px ${FONT_STACK}`
        : `600 40px ${FONT_STACK}`;
    return ctx.measureText(text).width;
  };
  const layout = layoutShareCard({
    title: input.title,
    author: input.author,
    albumId: input.albumId,
  }, measure);

  const cover = input.cover;
  const crop = cover && cover.width > 0 && cover.height > 0
    ? computeCoverCrop(cover.width, cover.height, layout.cover)
    : null;
  let drewCover = false;
  if (cover && crop) {
    ctx.save();
    try {
      roundedRectPath(ctx, layout.cover);
      ctx.clip();
      ctx.drawImage(
        cover.source,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        layout.cover.x,
        layout.cover.y,
        layout.cover.width,
        layout.cover.height,
      );
      drewCover = true;
    }
    catch {
      drewCover = false;
    }
    finally {
      ctx.restore();
    }
  }

  if (!drewCover) {
    drawCoverPlaceholder(ctx, layout.cover);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  ctx.fillStyle = layout.title.color;
  ctx.font = `700 56px ${FONT_STACK}`;
  layout.title.lines.forEach((line, index) => {
    ctx.fillText(line, layout.title.x, layout.title.y + index * layout.title.lineHeight);
  });

  ctx.fillStyle = layout.author.color;
  ctx.font = `500 40px ${FONT_STACK}`;
  ctx.fillText(layout.author.text, layout.author.x, layout.author.y);

  ctx.fillStyle = layout.jm.color;
  ctx.font = `600 40px ${FONT_STACK}`;
  ctx.fillText(layout.jm.text, layout.jm.x, layout.jm.y);
}
