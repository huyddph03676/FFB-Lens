import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('Facebook Reel scan completion', () => {
  it('keeps a late first tile and the last observer response when pagination ends', async () => {
    const origin = 'https://www.facebook.com';
    const updates: Array<{ phase: string; reels: Array<{ reel_id: string }> }> = [];
    type PageEvent = { source: unknown; origin: string; data: Record<string, unknown> };
    const listeners = new Set<(event: PageEvent) => void>();
    let startScan!: (message: Record<string, unknown>, sender: unknown, respond: (value: unknown) => void) => void;
    let showFirstTile = false;
    const reel = (id: string) => ({ reel_id: id, reel_url: `https://facebook.com/reel/${id}`,
      caption: '', views: 1000, likes: null, comments: null, shares: null, published_at: null });
    const body = {};
    const card = {
      parentElement: body, innerText: '1K views',
      getBoundingClientRect: () => ({ width: 200, height: 300 }),
      querySelectorAll: (selector: string) => selector === 'a[href]' ? [link] : [],
      querySelector: () => null
    };
    const link = { href: `${origin}/reel/100`, parentElement: card, closest: () => null };
    const scroller = { scrollTop: 0, clientHeight: 800, scrollHeight: 800, scrollBy: () => {} };
    const doc = {
      body, scrollingElement: scroller, title: 'Test Page',
      querySelector: () => null,
      querySelectorAll: (selector: string) => selector === 'h1' ? [] : showFirstTile ? [link] : []
    };
    const page = {
      addEventListener: (_: string, listener: (event: PageEvent) => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: (event: PageEvent) => void) => listeners.delete(listener),
      postMessage(data: Record<string, unknown>, targetOrigin: string) {
        for (const listener of [...listeners]) listener({ source: page, origin: targetOrigin, data });
      }
    };
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', doc);
    vi.stubGlobal('location', { href: `${origin}/testpage/reels/`, origin });
    vi.stubGlobal('getComputedStyle', () => ({ display: 'block', visibility: 'visible', overflowY: 'visible' }));
    vi.stubGlobal('chrome', { runtime: {
      onMessage: { addListener: (listener: typeof startScan) => { startScan = listener; } },
      sendMessage: async (message: typeof updates[number]) => { updates.push(message); }
    } });
    await import('./content');
    page.addEventListener('message', event => {
      if (event.data.source !== 'FFB_LENS_CONTENT') return;
      if (event.data.type === 'SNAPSHOT_REQUEST') {
        page.postMessage({ source: 'FFB_LENS_OBSERVER', type: 'REELS', reels: [reel('200')] }, origin);
      } else if (event.data.type === 'PAGINATION_NEXT') {
        page.postMessage({ source: 'FFB_LENS_OBSERVER', type: 'PAGINATION_RESULT',
          scanId: event.data.scanId, requestId: event.data.requestId, status: 'missing', reason: 'end' }, origin);
        setTimeout(() => page.postMessage({ source: 'FFB_LENS_OBSERVER', type: 'REELS', reels: [reel('300')] }, origin), 200);
      }
    });
    setTimeout(() => { showFirstTile = true; }, 350);
    startScan({ type: 'FFB_START', scanId: 'scan-1', maxSteps: 10 }, {}, () => {});
    await vi.waitFor(() => expect(updates.some(update => update.phase === 'done')).toBe(true), { timeout: 3000 });
    expect(updates.find(update => update.phase === 'done')?.reels.map(item => item.reel_id).sort()).toEqual(['100', '200', '300']);
  }, 4000);
});
