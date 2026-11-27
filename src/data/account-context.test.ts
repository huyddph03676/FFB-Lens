import { describe, expect, it } from 'vitest';
import { pageContextFromTab } from './account-context';

describe('account URL context', () => {
  it('recognizes account tabs and rejects unrelated URLs', () => {
    expect(pageContextFromTab('https://www.facebook.com/fearlessmotivationofficial/reels/')).toBe('https://facebook.com/fearlessmotivationofficial');
    expect(pageContextFromTab('https://www.tiktok.com/@creator.name')).toBe('https://tiktok.com/@creator.name');
    expect(pageContextFromTab('https://facebook.com/reel/123456789')).toBeNull();
    expect(pageContextFromTab('https://facebook.com/groups/example')).toBeNull();
    expect(pageContextFromTab('https://example.com/fearlessmotivationofficial/reels')).toBeNull();
  });
});
