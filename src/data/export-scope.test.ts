import { describe, expect, it } from 'vitest';
import { selectExportReels } from './export-scope';
import { pageKey } from './engine';
import type { AccountGroup } from './groups';
import type { Filters, Reel } from '../types';

const base: Reel = {
  page_name: 'Shared name', page_url: 'https://facebook.com/one', reel_id: '',
  reel_url: 'https://facebook.com/reel/1', caption: '', views: 10, likes: null,
  comments: null, shares: null, published_at: '2026-01-01',
  collected_at: '2026-01-02T00:00:00Z', source: 'test'
};
const facebook = [base, { ...base, reel_url: 'https://facebook.com/reel/2', views: 20, published_at: null }];
const tiktok = { ...base, page_url: 'https://tiktok.com/@one', reel_url: 'https://tiktok.com/@one/video/3', views: 30 };
const reels = [...facebook, tiktok];
const groups: AccountGroup[] = [{ id: 'favorites', name: 'Favorites', accountKeys: [pageKey(base)!] }];
const filters: Filters = {
  query: 'missing', pageKey: pageKey(tiktok)!, groupAccountKeys: new Set([pageKey(tiktok)!]),
  source: 'missing', minViews: 999, sort: 'views', sortWithinTop: 'newest',
  range: '7', from: '', to: '', top: 1, now: new Date('2026-12-05')
};

describe('export scopes', () => {
  it('preserves the current displayed Top for visible exports', () => {
    expect(selectExportReels(reels, [tiktok], filters, groups, 'visible', '')).toEqual([tiktok]);
  });
  it('exports every saved record in a group despite active filters and Top', () => {
    expect(selectExportReels(reels, [], filters, groups, 'group', 'favorites').map(reel => reel.reel_url))
      .toEqual([facebook[1].reel_url, facebook[0].reel_url]);
  });
  it('keeps accounts with the same display name separate across platforms', () => {
    expect(selectExportReels(reels, [], filters, groups, 'account', pageKey(tiktok)!).map(reel => reel.reel_url))
      .toEqual([tiktok.reel_url]);
  });
  it('requires a valid group or account selection', () => {
    expect(selectExportReels(reels, [], filters, groups, 'group', '')).toEqual([]);
    expect(selectExportReels(reels, [], filters, groups, 'account', 'missing')).toEqual([]);
    expect(selectExportReels(reels, [], filters, groups, 'all', '')).toHaveLength(3);
  });
});
