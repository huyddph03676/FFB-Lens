import { reelIdentity } from './normalize';
import type { Reel } from '../types';

export type UsageFilter = '' | 'used' | 'unused';

export function filterByUsage(reels: Reel[], usedIds: Set<string>, filter: UsageFilter): Reel[] {
  if (!filter) return reels;
  return reels.filter(reel => usedIds.has(reelIdentity(reel)) === (filter === 'used'));
}

export function usedVideoCount(reels: Reel[], usedIds: Set<string>): number {
  return reels.reduce((count, reel) => count + Number(usedIds.has(reelIdentity(reel))), 0);
}
