import { describe, expect, it } from 'vitest';
import type { Reel } from '../types';
import { mergeSavedReelMetrics } from './reel-refresh';

const base: Reel = {
  page_name: 'Page A', page_url: 'https://facebook.com/page-a', reel_id: '123', reel_url: 'https://facebook.com/reel/123',
  caption: 'Caption', views: 100, likes: null, comments: 4, shares: null,
  published_at: '2026-11-01', collected_at: '2026-11-02T00:00:00.000Z', source: 'Facebook · tab Reels'
};

describe('refresh one saved Reel', () => {
  it('fills available counters and leaves missing fields and other accounts untouched', () => {
    const other = { ...base, page_name: 'Page B', page_url: 'https://facebook.com/page-b' };
    const result = mergeSavedReelMetrics([base, other], base,
      { reelId: '123', views: null, likes: 734, comments: null, shares: 118 }, '2026-12-14T00:00:00.000Z');
    expect(result[0]).toMatchObject({ views: 100, likes: 734, comments: 4, shares: 118, collected_at: '2026-12-14T00:00:00.000Z' });
    expect(result[1]).toBe(other);
  });

  it('rejects a response for a different Reel', () => {
    expect(() => mergeSavedReelMetrics([base], base,
      { reelId: '456', views: null, likes: 1, comments: 1, shares: 1 }, '2026-12-14T00:00:00.000Z')).toThrow('không khớp');
  });
});
