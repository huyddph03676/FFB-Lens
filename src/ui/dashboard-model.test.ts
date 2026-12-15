import { describe, expect, it } from 'vitest';
import type { Filters, Reel } from '../types';
import { reelIdentity } from '../data/normalize';
import { dashboardModel } from './dashboard-model';

const filters: Filters = {
  query: '', pageKey: '', source: '', minViews: null, sort: 'views', range: 'all',
  from: '', to: '', top: 2
};
const reel = (id: string, views: number, published_at: string | null = null): Reel => ({
  page_name: 'Page', page_url: 'https://facebook.com/page', reel_id: id,
  reel_url: `https://facebook.com/reel/${id}`, caption: '', views, likes: null,
  comments: null, shares: null, published_at, collected_at: '2026-12-15T00:00:00.000Z', source: 'test'
});

describe('dashboard model', () => {
  it('uses one filtered set for summary and Top while preserving saved order', () => {
    const reels = [reel('1', 10), reel('2', 30, '2026-12-01'), reel('3', 20)];
    const model = dashboardModel(reels, new Set([reelIdentity(reels[0])]), '', filters);
    expect(model.allFiltered).toHaveLength(3);
    expect(model.visibleReels.map(item => item.reel_id)).toEqual(['2', '3']);
    expect(model.stats).toMatchObject({ total: 3, totalViews: 60, median: 20 });
    expect(model.maxReel?.reel_id).toBe('2');
    expect(model.dated).toBe(1);
    expect(model.usedCount).toBe(1);
    expect(reels.map(item => item.reel_id)).toEqual(['1', '2', '3']);
  });

  it('applies usage filtering to both displayed rows and summary', () => {
    const reels = [reel('1', 10), reel('2', 30)];
    const model = dashboardModel(reels, new Set([reelIdentity(reels[0])]), 'used', filters);
    expect(model.visibleReels.map(item => item.reel_id)).toEqual(['1']);
    expect(model.stats).toMatchObject({ total: 1, totalViews: 10 });
    expect(model.usedCount).toBe(1);
  });
});
