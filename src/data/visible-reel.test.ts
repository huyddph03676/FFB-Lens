import { describe, expect, it } from 'vitest';
import type { VisibleReel } from '../facebook/extract';
import { mergeVisibleReel, sameVisibleReel } from './visible-reel';

const reel: VisibleReel = {
  reel_id: '123', reel_url: 'https://facebook.com/reel/123', account_name: 'Page',
  caption: 'First caption', views: 100, likes: 20, comments: null, shares: null,
  published_at: '2026-12-01T00:00:00.000Z'
};

describe('partial video observations', () => {
  it('keeps old fields when a later response contains only views', () => {
    const merged = mergeVisibleReel(reel, {
      ...reel, account_name: '', caption: '', views: 120, likes: null,
      comments: null, shares: null, published_at: null
    });
    expect(merged).toMatchObject({ account_name: 'Page', caption: 'First caption', views: 120,
      likes: 20, comments: null, shares: null, published_at: reel.published_at });
    expect(reel.views).toBe(100);
  });

  it('accepts late engagement counters and treats zero as a measured value', () => {
    const merged = mergeVisibleReel(reel, { ...reel, views: 0, likes: 0, comments: 5, shares: 2 });
    expect(merged).toMatchObject({ views: 0, likes: 0, comments: 5, shares: 2 });
    expect(sameVisibleReel(reel, merged)).toBe(false);
    expect(sameVisibleReel(merged, { ...merged })).toBe(true);
  });
});
