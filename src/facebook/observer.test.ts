import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('Facebook Reel response observer', () => {
  it('requests the next list page with the observed cursor and returns parsed Reels', async () => {
    const origin = 'https://www.facebook.com';
    const messages: Array<Record<string, unknown>> = [];
    const listeners: Array<(event: { source: unknown; origin: string; data: Record<string, unknown> }) => void> = [];
    const noCursor = JSON.stringify({ data: { page: { aggregated_fb_shorts: {
      edges: [{ node: { id: '1000', play_count_reduced: '500' } }],
      page_info: { end_cursor: null, has_next_page: true }
    } } } });
    const first = JSON.stringify({ data: { page: { aggregated_fb_shorts: {
      edges: [{ node: { id: '1001', play_count_reduced: '1K' } }],
      page_info: { end_cursor: 'page-two', has_next_page: true }
    } } } });
    const second = JSON.stringify({ data: { page: { aggregated_fb_shorts: {
      edges: [{ node: { id: '1002', play_count_reduced: '2K' } }],
      page_info: { end_cursor: 'page-three', has_next_page: true }
    } } } });
    const nativeAfterFailure = JSON.stringify({ data: { page: { aggregated_fb_shorts: {
      edges: [{ node: { id: '1003', play_count_reduced: '3K' } }],
      page_info: { end_cursor: 'page-four', has_next_page: true }
    } } } });
    const final = JSON.stringify({ data: { page: { aggregated_fb_shorts: {
      edges: [{ node: { id: '1004', play_count_reduced: '4K' } }],
      page_info: { end_cursor: null, has_next_page: false }
    } } } });
    let requestCount = 0;
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      const bodies = [noCursor, first, second, '', nativeAfterFailure, final];
      const index = requestCount++;
      return new Response(bodies[index], { status: index === 3 ? 429 : 200 });
    });
    const page = {
      fetch: fetchImpl,
      addEventListener: (_: string, listener: typeof listeners[number]) => listeners.push(listener),
      postMessage(data: Record<string, unknown>, targetOrigin: string) {
        messages.push(data);
        for (const listener of listeners) listener({ source: page, origin: targetOrigin, data });
      }
    };
    class FakeXHR { open() {} send() {} setRequestHeader() {} }
    vi.stubGlobal('window', page);
    vi.stubGlobal('location', { href: `${origin}/fearlessmotivationofficial/reels/`, origin });
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    await import('./observer');

    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: 'scan-1', requestId: 'before-load' }, origin);
    expect(messages.find(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'before-load')).toMatchObject({ status: 'missing', reason: 'no_graphql' });

    const initialBody = new URLSearchParams({ doc_id: 'test-doc',
      variables: JSON.stringify({ pageID: '42', cursor: null }) }).toString();
    await page.fetch(`${origin}/api/graphql/`, { method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: initialBody });
    await vi.waitFor(() => expect(messages.some(message => message.type === 'REELS')).toBe(true));
    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: 'scan-1', requestId: 'without-cursor' }, origin);
    expect(messages.find(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'without-cursor'))
      .toMatchObject({ status: 'missing', reason: 'no_cursor' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    await page.fetch(`${origin}/api/graphql/`, { method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: initialBody });
    await vi.waitFor(() => expect(messages.filter(message => message.type === 'REELS').length).toBe(2));
    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: 'scan-1', requestId: 'next-1' }, origin);
    await vi.waitFor(() => expect(messages.some(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'next-1')).toBe(true), { timeout: 2000 });

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const requestedBody = new URLSearchParams((fetchImpl.mock.calls[2][1] as RequestInit).body as string);
    expect(JSON.parse(requestedBody.get('variables')!)).toMatchObject({ cursor: 'page-two', pageID: '42' });
    expect(messages.filter(message => message.type === 'REELS').flatMap(message => message.reels as Array<{ reel_id: string }>).map(reel => reel.reel_id)).toEqual(['1000', '1001', '1002']);
    expect(messages.find(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'next-1')).toMatchObject({ status: 'loaded', reason: 'active', added: 1, hasNext: true });

    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: 'scan-1', requestId: 'next-2' }, origin);
    await vi.waitFor(() => expect(messages.some(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'next-2')).toBe(true), { timeout: 3000 });
    expect(messages.find(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'next-2')).toMatchObject({ status: 'failed', reason: 'http_error', httpStatus: 429 });

    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: 'scan-1', requestId: 'blocked' }, origin);
    expect(messages.find(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'blocked')).toMatchObject({ status: 'failed', reason: 'http_error', httpStatus: 429 });
    expect(fetchImpl).toHaveBeenCalledTimes(4);

    // A normal page request after scrolling supplies a fresh cursor, so automatic loading can resume.
    await page.fetch(`${origin}/api/graphql/`, { method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: initialBody });
    await vi.waitFor(() => expect(messages.filter(message => message.type === 'REELS').length).toBe(4));
    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: 'scan-1', requestId: 'next-3' }, origin);
    await vi.waitFor(() => expect(messages.some(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'next-3')).toBe(true), { timeout: 3000 });
    expect(fetchImpl).toHaveBeenCalledTimes(6);
    const resumedBody = new URLSearchParams((fetchImpl.mock.calls[5][1] as RequestInit).body as string);
    expect(JSON.parse(resumedBody.get('variables')!)).toMatchObject({ cursor: 'page-four', pageID: '42' });
    expect(messages.find(message => message.source === 'FFB_LENS_OBSERVER' && message.requestId === 'next-3')).toMatchObject({ status: 'loaded', added: 1, hasNext: false });
    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_CANCEL', scanId: 'scan-1' }, origin);
  }, 10_000);

  it('does not let an auxiliary Reel response end the main list', async () => {
    const origin = 'https://www.facebook.com';
    const messages: Array<Record<string, unknown>> = [];
    const listeners: Array<(event: { source: unknown; origin: string; data: Record<string, unknown> }) => void> = [];
    const response = (id: string, cursor: string | null, hasNext: boolean) => JSON.stringify({ data: { page: {
      aggregated_fb_shorts: { edges: [{ node: { id } }], page_info: { end_cursor: cursor, has_next_page: hasNext } }
    } } });
    const bodies = [response('1001', 'page-two', true), response('9999', null, false), response('1002', null, false)];
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(bodies.shift() || '', { status: 200 }));
    const page = {
      fetch: fetchImpl,
      addEventListener: (_: string, listener: typeof listeners[number]) => listeners.push(listener),
      postMessage(data: Record<string, unknown>, targetOrigin: string) {
        messages.push(data);
        for (const listener of listeners) listener({ source: page, origin: targetOrigin, data });
      }
    };
    class FakeXHR { open() {} send() {} setRequestHeader() {} }
    vi.stubGlobal('window', page);
    vi.stubGlobal('location', { href: `${origin}/testpage/reels/`, origin });
    vi.stubGlobal('XMLHttpRequest', FakeXHR);
    await import('./observer');
    const mainBody = new URLSearchParams({ doc_id: 'main-list', variables: JSON.stringify({ pageID: '42', cursor: null }) }).toString();
    await page.fetch(`${origin}/api/graphql/`, { method: 'POST', body: mainBody });
    await vi.waitFor(() => expect(messages.filter(message => message.type === 'REELS').length).toBe(1));
    const auxiliaryBody = new URLSearchParams({ doc_id: 'auxiliary', variables: JSON.stringify({ pageID: '42' }) }).toString();
    await page.fetch(`${origin}/api/graphql/`, { method: 'POST', body: auxiliaryBody });
    await vi.waitFor(() => expect(messages.filter(message => message.type === 'REELS').length).toBe(2));
    page.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: 'scan-1', requestId: 'next' }, origin);
    await vi.waitFor(() => expect(messages.some(message => message.requestId === 'next' && message.type === 'PAGINATION_RESULT')).toBe(true), { timeout: 2000 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const requested = new URLSearchParams((fetchImpl.mock.calls[2][1] as RequestInit).body as string);
    expect(JSON.parse(requested.get('variables')!)).toMatchObject({ cursor: 'page-two', pageID: '42' });
    expect(messages.find(message => message.requestId === 'next' && message.type === 'PAGINATION_RESULT')).toMatchObject({ status: 'loaded', added: 1 });
  }, 4_000);
});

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
