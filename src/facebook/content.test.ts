import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('Facebook scroll scan', () => {
  it('returns to the top and saves the first grid before scrolling it away', async () => {
    const origin = 'https://www.facebook.com';
    type PageEvent = { source: unknown; origin: string; data: Record<string, unknown> };
    const listeners = new Set<(event: PageEvent) => void>();
    const updates: Array<{ phase: string; reels: Array<{ reel_id: string }> }> = [];
    let startScan!: (message: Record<string, unknown>, sender: unknown, respond: (value: unknown) => void) => void;
    let showTop = false;
    const body = {};
    function tile(id: string) {
      const link = { href: `${origin}/reel/${id}`, closest: () => null, parentElement: null as unknown };
      const card = {
        parentElement: body, innerText: '1K views',
        getBoundingClientRect: () => ({ width: 200, height: 300 }),
        querySelectorAll: (selector: string) => selector === 'a[href]' ? [link] : [],
        querySelector: () => null
      };
      link.parentElement = card;
      return link;
    }
    const first = Array.from({ length: 10 }, (_, index) => tile(String(1000 + index)));
    const later = tile('2000');
    const scroller = {
      scrollTop: 1200, clientHeight: 800, scrollHeight: 5000,
      scrollBy: () => { scroller.scrollTop = 850; }
    };
    const doc = {
      body, scrollingElement: scroller, title: 'Test Page', querySelector: () => null,
      querySelectorAll: (selector: string) => selector === 'h1' ? [] :
        scroller.scrollTop > 0 ? [later] : showTop ? first : []
    };
    const page = {
      addEventListener: (_: string, listener: (event: PageEvent) => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: (event: PageEvent) => void) => { listeners.delete(listener); },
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
    scroller.scrollTop = 0;
    showTop = true;
    let snapshot: { reels: Array<{ reel_id: string }> } | undefined;
    startScan({ type: 'FFB_SNAPSHOT' }, {}, value => { snapshot = value as typeof snapshot; });
    expect(snapshot?.reels.map(reel => reel.reel_id)).toEqual(first.map(link => link.href.split('/').at(-1)));
    showTop = false;
    scroller.scrollTop = 1200;
    page.addEventListener('message', event => {
      if (event.data.source === 'FFB_LENS_CONTENT' && event.data.type === 'SNAPSHOT_REQUEST') {
        page.postMessage({ source: 'FFB_LENS_OBSERVER', type: 'REELS', reels: [{
          reel_id: '1000', reel_url: 'https://facebook.com/reel/1000', caption: '',
          views: 1000, likes: null, comments: null, shares: null, published_at: null
        }] }, origin);
      } else if (event.data.source === 'FFB_LENS_CONTENT' && event.data.type === 'PAGINATION_NEXT') {
        page.postMessage({ source: 'FFB_LENS_OBSERVER', type: 'PAGINATION_RESULT',
          scanId: event.data.scanId, requestId: event.data.requestId,
          status: 'missing', reason: 'no_graphql' }, origin);
      }
    });
    setTimeout(() => { if (scroller.scrollTop === 0) showTop = true; }, 350);
    startScan({ type: 'FFB_START', scanId: 'scan-1', maxSteps: 1 }, {}, () => {});
    await vi.waitFor(() => expect(updates.some(update => update.phase === 'done')).toBe(true), { timeout: 6000 });
    const ids = updates.find(update => update.phase === 'done')!.reels.map(reel => reel.reel_id);
    expect(ids).toEqual([...first.map(link => link.href.split('/').at(-1)!), '2000']);
  }, 7000);
});
