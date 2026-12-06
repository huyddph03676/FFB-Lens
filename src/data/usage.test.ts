import { describe, expect, it } from 'vitest';
import type { Reel } from '../types';
import { reelIdentity } from './normalize';
import { filterByUsage, usedVideoCount } from './usage';

const base: Reel = {
  page_name: 'Creator', page_url: 'https://facebook.com/creator', reel_id: '123',
  reel_url: 'https://facebook.com/reel/123', caption: '', views: 10, likes: null,
  comments: null, shares: null, published_at: null, collected_at: '2026-12-06T00:00:00Z', source: 'test'
};

describe('video usage status', () => {
  it('survives metric updates and alternate URLs for the same Facebook Reel', () => {
    const refreshed = { ...base, reel_url: 'https://www.facebook.com/reels/123/', views: 20 };
    const used = new Set([reelIdentity(base)]);
    expect(filterByUsage([refreshed], used, 'used')).toEqual([refreshed]);
    expect(usedVideoCount([refreshed], used)).toBe(1);
  });

  it('keeps a TikTok video with the same numeric ID separate', () => {
    const tiktok = { ...base, page_url: 'https://tiktok.com/@creator', reel_url: 'https://tiktok.com/@creator/video/123' };
    const used = new Set([reelIdentity(base)]);
    expect(filterByUsage([base, tiktok], used, 'used')).toEqual([base]);
    expect(filterByUsage([base, tiktok], used, 'unused')).toEqual([tiktok]);
    expect(filterByUsage([base, tiktok], used, '')).toHaveLength(2);
  });
});
