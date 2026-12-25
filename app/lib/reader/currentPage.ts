export interface PageBand {
  pageNumber: number;
  top: number;
  bottom: number;
}

export function pickCurrentPage(pages: PageBand[], referenceY: number): number | null {
  let closest: number | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const page of pages) {
    const top = Math.min(page.top, page.bottom);
    const bottom = Math.max(page.top, page.bottom);
    if (referenceY >= top && referenceY <= bottom) {
      return page.pageNumber;
    }
    const distance = referenceY < top
      ? top - referenceY
      : referenceY - bottom;
    if (distance < closestDistance) {
      closest = page.pageNumber;
      closestDistance = distance;
    }
  }
  return closest;
}
