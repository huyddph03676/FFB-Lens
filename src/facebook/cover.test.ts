import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCoverFromOpenReel } from './cover';

const videoRect = { left: 0, top: 0, right: 300, bottom: 500, width: 300, height: 500 } as DOMRect;
const avatarRect = { left: 250, top: 420, right: 290, bottom: 460, width: 40, height: 40 } as DOMRect;

function page(options: {
  url?: string;
  poster?: string;
  images?: Array<{ src: string; rect: DOMRect }>;
  metaUrl?: string;
  metaImage?: string;
}) {
  vi.stubGlobal('location', { href: options.url || 'https://www.facebook.com/reel/123' });
  vi.stubGlobal('window', { innerWidth: 400, innerHeight: 700 });
  const images = options.images || [];
  const video = {
    getBoundingClientRect: () => videoRect,
    getAttribute: (name: string) => name === 'poster' ? options.poster || null : null,
    poster: options.poster || '',
    parentElement: { parentElement: { querySelectorAll: () => images.map(image => ({
      currentSrc: image.src,
      getAttribute: () => image.src,
      getBoundingClientRect: () => image.rect
    })) } }
  };
  vi.stubGlobal('document', {
    querySelectorAll: (selector: string) => selector === 'video' ? [video] : [],
    querySelector: (selector: string) => {
      if (selector === 'meta[property="og:url"]' && options.metaUrl) return { content: options.metaUrl };
      if (selector === 'meta[property="og:image"]' && options.metaImage) return { content: options.metaImage };
      return null;
    }
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('open Facebook Reel cover', () => {
  it('uses the visible video poster before page metadata', () => {
    page({ poster: 'https://scontent.fbcdn.net/reel-cover.jpg', metaUrl: 'https://facebook.com/reel/123', metaImage: 'https://example.com/other.jpg' });
    expect(readCoverFromOpenReel()).toEqual({ url: 'https://scontent.fbcdn.net/reel-cover.jpg', source: 'poster', reelId: '123' });
  });

  it('ignores a small avatar and uses a full-size image covering the video', () => {
    page({ images: [
      { src: 'https://facebook.com/avatar.jpg', rect: avatarRect },
      { src: 'https://scontent.fbcdn.net/reel-preview.jpg', rect: videoRect }
    ] });
    expect(readCoverFromOpenReel()).toEqual({ url: 'https://scontent.fbcdn.net/reel-preview.jpg', source: 'overlay', reelId: '123' });
  });

  it('rejects stale metadata from another Reel after navigation', () => {
    page({ metaUrl: 'https://facebook.com/reel/456', metaImage: 'https://scontent.fbcdn.net/old.jpg' });
    expect(readCoverFromOpenReel()).toBeNull();
  });

  it('returns matching page preview when no poster is displayed', () => {
    page({ metaUrl: 'https://facebook.com/reel/123', metaImage: 'https://scontent.fbcdn.net/cover.jpg' });
    expect(readCoverFromOpenReel()).toEqual({ url: 'https://scontent.fbcdn.net/cover.jpg', source: 'metadata', reelId: '123' });
  });
});
