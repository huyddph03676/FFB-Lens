import { afterEach, describe, expect, it, vi } from 'vitest';
import { readSavedReelSnapshot, type ReelSnapshotBrowser } from './reel-snapshot';
import type { ReelMetricsSnapshot } from '../facebook/detail';

afterEach(() => vi.useRealTimers());

function browser(read: () => Promise<ReelMetricsSnapshot | null>): { api: ReelSnapshotBrowser; removed: number[] } {
  const removed: number[] = [];
  const api: ReelSnapshotBrowser = {
    tabs: {
      query: async () => [{ id: 1, url: 'https://facebook.com/page/reels' }],
      create: async () => ({ id: 2 }),
      remove: async id => { removed.push(id); },
      reload: async () => {}, update: async () => {},
      onUpdated: { addListener: () => {}, removeListener: () => {} }
    },
    scripting: { executeScript: async () => [{ result: await read() }] },
    permissions: { request: async () => true }
  };
  return { api, removed };
}

describe('single Reel snapshot', () => {
  it('reads a Reel from a background tab and closes the tab', async () => {
    const result = { reelId: '123', views: 500, likes: 20, comments: 3, shares: 2 };
    const { api, removed } = browser(async () => result);
    const create = vi.spyOn(api.tabs, 'create');
    expect(await readSavedReelSnapshot(api, '123')).toEqual(result);
    expect(create).toHaveBeenCalledWith({ active: false, url: 'https://www.facebook.com/reel/123' });
    expect(removed).toEqual([2]);
  });

  it('retries a transient page replacement and keeps metrics returned later', async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const { api, removed } = browser(async () => {
      if (++attempts === 1) throw new Error('Document changed');
      if (attempts === 2) return { reelId: '123', views: 500, likes: null, comments: null, shares: null };
      return { reelId: '123', views: 500, likes: 20, comments: 3, shares: 2 };
    });
    const pending = readSavedReelSnapshot(api, '123');
    await vi.advanceTimersByTimeAsync(600);
    expect(await pending).toMatchObject({ views: 500, likes: 20, comments: 3, shares: 2 });
    expect(removed).toEqual([2]);
  });
});
