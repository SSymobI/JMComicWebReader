export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      }
      else {
        reject(new Error('EXPORT_FAILED'));
      }
    }, 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  let anchor: HTMLAnchorElement | null = null;
  try {
    anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
  }
  finally {
    anchor?.remove();
    URL.revokeObjectURL(url);
  }
}

export async function downloadCanvasPng(
  canvas: HTMLCanvasElement,
  filename: string,
): Promise<void> {
  const blob = await canvasToPngBlob(canvas);
  downloadBlob(blob, filename);
}

export function canShareFile(
  nav: Pick<Navigator, 'share' | 'canShare'>,
  file: File,
): boolean {
  try {
    if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') {
      return false;
    }
    return nav.canShare({
      files: [file],
    }) === true;
  }
  catch {
    return false;
  }
}

export async function sharePngFile(
  nav: Pick<Navigator, 'share'>,
  canvas: HTMLCanvasElement,
  filename: string,
  title: string,
): Promise<'shared' | 'aborted' | 'failed'> {
  try {
    const blob = await canvasToPngBlob(canvas);
    const file = new File([blob], filename, { type: 'image/png' });
    await nav.share({
      files: [file],
      title,
    });
    return 'shared';
  }
  catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return 'aborted';
    }
    return 'failed';
  }
}
