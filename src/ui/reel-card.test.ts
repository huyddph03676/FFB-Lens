import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Reel } from '../types';
import { createReelCard, type ReelCardOptions } from './reel-card';

class ElementStub {
  className = '';
  textContent = '';
  type = '';
  disabled = false;
  href = '';
  target = '';
  rel = '';
  title = '';
  dataset: Record<string, string> = {};
  children: ElementStub[] = [];
  attributes = new Map<string, string>();
  listeners = new Map<string, () => void>();
  constructor(readonly tag: string) {}
  append(...children: ElementStub[]) { this.children.push(...children); }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  addEventListener(name: string, listener: () => void) { this.listeners.set(name, listener); }
  find(className: string): ElementStub | undefined {
    return this.className === className ? this : this.children.map(child => child.find(className)).find(Boolean);
  }
}

afterEach(() => vi.unstubAllGlobals());

const reel: Reel = {
  page_name: 'Page', page_url: 'https://facebook.com/page', reel_id: '123',
  reel_url: 'https://facebook.com/reel/123', caption: 'Caption', views: 100,
  likes: 10, comments: 2, shares: 1, published_at: '2026-12-01',
  collected_at: '2026-12-15', source: 'Facebook · tab Reels'
};

describe('result card actions', () => {
  it('wires delete, used, and Facebook refresh actions to the selected Reel', () => {
    vi.stubGlobal('document', { createElement: (tag: string) => new ElementStub(tag) });
    const onDelete = vi.fn(), onToggleUsed = vi.fn(), onRefresh = vi.fn();
    const options: ReelCardOptions = {
      language: 'en', t: (_, en) => en, numberFormat: new Intl.NumberFormat('en-US'),
      compactFormat: new Intl.NumberFormat('en-US', { notation: 'compact' }),
      sourceLabel: source => source, used: true, usageBusy: false, deletionLocked: false,
      refreshingReelKey: null, onDelete, onToggleUsed, onRefresh
    };
    const card = createReelCard(reel, 1, null, options) as unknown as ElementStub;
    expect(card.find('rank')?.textContent).toBe('01');
    expect(card.find('usage-toggle')?.attributes.get('aria-pressed')).toBe('true');
    card.find('item-delete')?.listeners.get('click')?.();
    card.find('usage-toggle')?.listeners.get('click')?.();
    card.find('reel-refresh')?.listeners.get('click')?.();
    expect(onDelete).toHaveBeenCalledWith(reel.reel_url);
    expect(onToggleUsed).toHaveBeenCalledWith(reel);
    expect(onRefresh).toHaveBeenCalledWith(reel);
  });

  it('does not show the Facebook refresh action on TikTok cards', () => {
    vi.stubGlobal('document', { createElement: (tag: string) => new ElementStub(tag) });
    const options: ReelCardOptions = {
      language: 'vi', t: vi => vi, numberFormat: new Intl.NumberFormat('vi-VN'),
      compactFormat: new Intl.NumberFormat('vi-VN', { notation: 'compact' }),
      sourceLabel: source => source, used: false, usageBusy: false, deletionLocked: false,
      refreshingReelKey: null, onDelete: () => {}, onToggleUsed: () => {}, onRefresh: () => {}
    };
    const card = createReelCard({ ...reel, reel_id: '789', reel_url: 'https://tiktok.com/@page/video/789' }, 1, null, options) as unknown as ElementStub;
    expect(card.find('reel-refresh')).toBeUndefined();
  });
});
