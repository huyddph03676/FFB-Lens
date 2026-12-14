import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('Facebook initial Reels payload', () => {
  it('delivers the first ten Reels from embedded HTML on snapshot request', async () => {
    const origin = 'https://www.facebook.com';
    const events: Array<{ source: unknown; origin: string; data: { source: string; type: string; reels?: Array<{ reel_id: string }> } }> = [];
    const listeners: Array<(event: typeof events[number]) => void> = [];
    const page = {
      fetch: async () => ({}),
      addEventListener: (_: string, listener: typeof listeners[number]) => { listeners.push(listener); },
      postMessage(data: typeof events[number]['data'], targetOrigin: string) {
        const event = { source: page, origin: targetOrigin, data };
        events.push(event);
        for (const listener of listeners) listener(event);
      }
    };
    const first = Array.from({ length: 10 }, (_, index) => ({ node: { id: String(1000 + index) } }));
    const embedded = JSON.stringify({ require: [['RelayPrefetchedStreamCache', null, [
      JSON.stringify({ data: { page: { aggregated_fb_shorts: { edges: first } } } })
    ]]] });
    vi.stubGlobal('window', page);
    vi.stubGlobal('location', { href: `${origin}/testpage/reels/`, origin });
    vi.stubGlobal('document', { querySelectorAll: () => [{ textContent: embedded }] });
    vi.stubGlobal('XMLHttpRequest', class { open() {} send() {} });
    await import('./observer');
    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'SNAPSHOT_REQUEST' }, origin);
    const delivered = events.filter(event => event.data.source === 'FFB_LENS_OBSERVER' && event.data.type === 'REELS');
    expect(delivered.at(-1)?.data.reels?.map(reel => reel.reel_id)).toEqual(
      Array.from({ length: 10 }, (_, index) => String(1000 + index))
    );
  });
});
