import { describe, expect, it } from 'vitest';
import { batchAccounts } from './batch-accounts';
import type { Reel } from '../types';

const base: Reel = {
  page_name: '', page_url: '', reel_id: '', reel_url: 'https://facebook.com/reel/1',
  caption: '', views: null, likes: null, comments: null, shares: null,
  published_at: null, collected_at: '2026-11-23T00:00:00Z', source: 'test'
};

describe('batch scan account selection', () => {
  it('opens only distinct saved Facebook accounts at their correct Reels routes', () => {
    const reels = [
      { ...base, page_name: 'Fearless Motivation', page_url: 'https://www.facebook.com/fearlessmotivationofficial/reels/' },
      { ...base, page_name: 'Fearless Motivation', page_url: 'https://facebook.com/fearlessmotivationofficial' },
      { ...base, page_name: 'Profile owner', page_url: 'https://facebook.com/profile.php?id=61589211347006' },
      { ...base, page_name: 'TikTok owner', page_url: 'https://tiktok.com/@minhtrong230901' },
      { ...base, page_name: 'Imported without URL', page_url: '' }
    ];
    expect(batchAccounts(reels, 'facebook')).toEqual([
      { key: 'url:https://facebook.com/fearlessmotivationofficial', pageUrl: 'https://facebook.com/fearlessmotivationofficial', scanUrl: 'https://www.facebook.com/fearlessmotivationofficial/reels/', label: 'Fearless Motivation' },
      { key: 'url:https://facebook.com/profile.php?id=61589211347006', pageUrl: 'https://facebook.com/profile.php?id=61589211347006', scanUrl: 'https://www.facebook.com/profile.php?id=61589211347006&sk=reels_tab', label: 'Profile owner' }
    ]);
  });

  it('opens only distinct saved TikTok profiles', () => {
    const reels = [
      { ...base, page_name: '@minhtrong230901', page_url: 'https://www.tiktok.com/@minhtrong230901' },
      { ...base, page_name: '@minhtrong230901', page_url: 'https://tiktok.com/@minhtrong230901' },
      { ...base, page_name: 'Facebook owner', page_url: 'https://facebook.com/page' }
    ];
    expect(batchAccounts(reels, 'tiktok')).toEqual([
      { key: 'url:https://tiktok.com/@minhtrong230901', pageUrl: 'https://tiktok.com/@minhtrong230901', scanUrl: 'https://www.tiktok.com/@minhtrong230901', label: '@minhtrong230901' }
    ]);
  });

  it('scans only accounts in the selected group and platform', () => {
    const reels = [
      { ...base, page_name: 'Facebook A', page_url: 'https://facebook.com/page-a' },
      { ...base, page_name: 'Facebook B', page_url: 'https://facebook.com/page-b' },
      { ...base, page_name: 'TikTok A', page_url: 'https://tiktok.com/@creator' }
    ];
    const group = new Set(['url:https://facebook.com/page-b', 'url:https://tiktok.com/@creator']);
    expect(batchAccounts(reels, 'facebook', group).map(account => account.label)).toEqual(['Facebook B']);
    expect(batchAccounts(reels, 'tiktok', group).map(account => account.label)).toEqual(['TikTok A']);
    expect(batchAccounts(reels, 'facebook', new Set())).toEqual([]);
    const order = ['url:https://facebook.com/page-b', 'url:https://facebook.com/page-a'];
    expect(batchAccounts(reels, 'facebook', new Set(order), order).map(account => account.label)).toEqual(['Facebook B', 'Facebook A']);
  });
});
