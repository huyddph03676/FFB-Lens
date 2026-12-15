import { afterEach, describe, expect, it, vi } from 'vitest';
import { readReelMetricsFromOpenTab } from './detail';

afterEach(() => vi.unstubAllGlobals());

function metric(label: string, count: string) {
  const button = { innerText: count, parentElement: null, getBoundingClientRect: () => ({ width: 60, height: 70 }) };
  return {
    getClientRects: () => [{}], getAttribute: (name: string) => name === 'aria-label' ? label : null,
    closest: () => button
  };
}

describe('Facebook Reel detail metrics', () => {
  it('reads counters associated with visible Reel controls', () => {
    vi.stubGlobal('location', { href: 'https://www.facebook.com/reel/123', origin: 'https://www.facebook.com' });
    vi.stubGlobal('document', { querySelector: () => null, querySelectorAll: () => [
      metric('Like', '734'), metric('9 comments', ''), metric('Share', '118'), metric('Views', '1.2K')
    ] });
    expect(readReelMetricsFromOpenTab()).toEqual({ reelId: '123', views: 1200, likes: 734, comments: 9, shares: 118 });
  });

  it('rejects stale metadata from another Reel', () => {
    vi.stubGlobal('location', { href: 'https://www.facebook.com/reel/123', origin: 'https://www.facebook.com' });
    vi.stubGlobal('document', { querySelector: () => ({ content: 'https://www.facebook.com/reel/456' }), querySelectorAll: () => [metric('Like', '734')] });
    expect(readReelMetricsFromOpenTab()).toBeNull();
  });

  it('reads Vietnamese labels and abbreviated counts', () => {
    vi.stubGlobal('location', { href: 'https://www.facebook.com/reel/123', origin: 'https://www.facebook.com' });
    vi.stubGlobal('document', { querySelector: () => null, querySelectorAll: () => [
      metric('Thích', '2,5 N'), metric('Bình luận', '36'), metric('Chia sẻ', '1.2K')
    ] });
    expect(readReelMetricsFromOpenTab()).toMatchObject({ likes: 2500, comments: 36, shares: 1200 });
  });
});
