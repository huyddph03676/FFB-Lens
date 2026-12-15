import { describe, expect, it, vi } from 'vitest';
import { acceptScanUpdate } from './scan-session';
import type { ScanUpdate } from './scan-protocol';

const reel = {
  reel_id: '123', reel_url: 'https://facebook.com/reel/123', caption: '',
  views: 100, likes: null, comments: null, shares: null, published_at: null
};
const update: ScanUpdate = { type: 'FFB_SCAN_UPDATE', scanId: 'one', phase: 'progress', reels: [reel], step: 1, reason: '' };

describe('scan session updates', () => {
  it('ignores messages from another scan or tab', () => {
    const add = vi.fn();
    const scan = { id: 'one', tabId: 7, seen: new Set<string>(), lastUpdate: 0, buffer: { add } };
    expect(acceptScanUpdate(scan, update, 8, 10)).toBe(false);
    expect(acceptScanUpdate(scan, { ...update, scanId: 'old' }, 7, 10)).toBe(false);
    expect(scan.lastUpdate).toBe(0);
    expect(add).not.toHaveBeenCalled();
  });

  it('buffers progress and the final snapshot while heartbeats only update the clock', () => {
    const add = vi.fn();
    const scan = { id: 'one', tabId: 7, seen: new Set<string>(), lastUpdate: 0, buffer: { add } };
    expect(acceptScanUpdate(scan, update, 7, 10)).toBe(true);
    expect(acceptScanUpdate(scan, { ...update, phase: 'heartbeat' }, 7, 20)).toBe(true);
    expect(acceptScanUpdate(scan, { ...update, phase: 'done' }, 7, 30)).toBe(true);
    expect(scan.seen).toEqual(new Set(['123']));
    expect(scan.lastUpdate).toBe(30);
    expect(add).toHaveBeenCalledTimes(2);
  });
});
