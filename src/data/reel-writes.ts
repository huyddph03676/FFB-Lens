import type { Reel } from '../types';

function sameReel(a: Reel, b: Reel): boolean {
  return a.page_name === b.page_name && a.page_url === b.page_url &&
    a.reel_id === b.reel_id && a.reel_url === b.reel_url && a.caption === b.caption &&
    a.views === b.views && a.likes === b.likes && a.comments === b.comments &&
    a.shares === b.shares && a.published_at === b.published_at &&
    a.collected_at === b.collected_at && a.source === b.source;
}

/** Calculate writes for the existing reel_url keyed IndexedDB store. */
export function planReelWrites(current: Reel[], next: Reel[]): { put: Reel[]; remove: string[] } {
  const before = new Map(current.map(reel => [reel.reel_url, reel]));
  const after = new Map(next.map(reel => [reel.reel_url, reel]));
  return {
    put: [...after.values()].filter(reel => !before.has(reel.reel_url) || !sameReel(before.get(reel.reel_url)!, reel)),
    remove: [...before.keys()].filter(url => !after.has(url))
  };
}
