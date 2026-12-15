import { describe, expect, it } from 'vitest';
import type { Reel } from '../types';
import { planReelWrites } from './reel-writes';

const make = (id: string): Reel => ({
  page_name: 'Page', page_url: 'https://facebook.com/page', reel_id: id,
  reel_url: `https://facebook.com/reel/${id}`, caption: '', views: 10,
  likes: null, comments: null, shares: null, published_at: null,
  collected_at: '2026-12-01T00:00:00.000Z', source: 'Facebook · tab Reels'
});

describe('IndexedDB Reel write plan', () => {
  it('writes only a newly found Reel and a changed metric', () => {
    const unchanged = make('1');
    const updated = { ...make('2'), likes: 15 };
    const added = make('3');
    expect(planReelWrites([unchanged, make('2')], [{ ...unchanged }, updated, added]))
      .toEqual({ put: [updated, added], remove: [] });
  });

  it('removes only selected records and leaves the others untouched', () => {
    const first = make('1');
    const second = make('2');
    expect(planReelWrites([first, second], [second]))
      .toEqual({ put: [], remove: [first.reel_url] });
  });

  it('writes restored records without rewriting saved records', () => {
    const saved = make('1');
    const restored = make('2');
    expect(planReelWrites([saved], [restored, { ...saved }]))
      .toEqual({ put: [restored], remove: [] });
  });
});
