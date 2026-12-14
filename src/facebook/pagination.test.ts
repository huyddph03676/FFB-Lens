import { describe, expect, it } from 'vitest';
import { hasReelsCursorVariable, nextReelsRequestBody, reelsPageInfo } from './pagination';

describe('Facebook Reel request pagination', () => {
  it('reads the cursor from the Reel connection in a GraphQL response', () => {
    const body = ['for (;;);' + JSON.stringify({ data: {
      unrelated: { page_info: { end_cursor: 'wrong', has_next_page: true } },
      page: { aggregated_fb_shorts: { edges: [{ node: { id: '123' } }],
        page_info: { end_cursor: 'next-page', has_next_page: true } } }
    } }), JSON.stringify({ path: ['data', 'page', 'aggregated_fb_shorts', 'edges', 0], data: { node: { id: '123' } } })].join('\n');
    expect(reelsPageInfo(body)).toEqual({ cursor: 'next-page', hasNext: true });
  });

  it('stops when the Reel connection has no next page', () => {
    expect(reelsPageInfo(JSON.stringify({ data: { aggregated_fb_shorts: {
      edges: [], page_info: { end_cursor: null, has_next_page: false }
    } } }))).toEqual({ cursor: null, hasNext: false });
    expect(reelsPageInfo(JSON.stringify({ data: { viewer: { id: '123' } } }))).toBeNull();
  });

  it('keeps scrolling available when Facebook says there is another page but omits its cursor', () => {
    expect(reelsPageInfo(JSON.stringify({ data: { aggregated_fb_shorts: {
      edges: [{ node: { id: '123' } }], page_info: { end_cursor: null, has_next_page: true }
    } } }))).toEqual({ cursor: null, hasNext: true });
  });

  it('reads page_info delivered as a deferred GraphQL patch', () => {
    const body = [JSON.stringify({ data: { page: { aggregated_fb_shorts: { edges: [{ node: { id: '123' } }] } } } }),
      JSON.stringify({ path: ['data', 'page', 'aggregated_fb_shorts', 'page_info'],
        data: { end_cursor: 'deferred-cursor', has_next_page: true } })].join('\n');
    expect(reelsPageInfo(body)).toEqual({ cursor: 'deferred-cursor', hasNext: true });
  });

  it('changes only an existing cursor variable and retains the other request fields', () => {
    const original = new URLSearchParams({ doc_id: '4242', fb_dtsg: 'example-token',
      variables: JSON.stringify({ pageID: '42', cursor: null, count: 12 }) }).toString();
    const next = new URLSearchParams(nextReelsRequestBody(original, 'opaque-cursor')!);
    expect(next.get('doc_id')).toBe('4242');
    expect(next.get('fb_dtsg')).toBe('example-token');
    expect(JSON.parse(next.get('variables')!)).toEqual({ pageID: '42', cursor: 'opaque-cursor', count: 12 });
    expect(JSON.parse(new URLSearchParams(original).get('variables')!)).toEqual({ pageID: '42', cursor: null, count: 12 });
  });

  it('does not guess a pagination variable when the request has none', () => {
    const body = new URLSearchParams({ doc_id: '4242', variables: JSON.stringify({ pageID: '42' }) }).toString();
    expect(nextReelsRequestBody(body, 'opaque-cursor')).toBeNull();
    expect(nextReelsRequestBody('variables=%7Binvalid', 'opaque-cursor')).toBeNull();
    expect(hasReelsCursorVariable(body)).toBe(false);
    expect(hasReelsCursorVariable('variables=%7Binvalid')).toBe(false);
    expect(hasReelsCursorVariable(new URLSearchParams({ variables: JSON.stringify({ pageID: '42', after: null }) }).toString())).toBe(true);
  });
});
