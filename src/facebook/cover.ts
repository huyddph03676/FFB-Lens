export type CoverSource = 'poster' | 'overlay' | 'metadata';
export interface ReelCover { url: string; source: CoverSource; reelId: string }

// This function is injected with chrome.scripting.executeScript. Keep it self-contained.
export function readCoverFromOpenReel(): ReelCover | null {
  const page = new URL(location.href);
  if (!['facebook.com', 'www.facebook.com', 'web.facebook.com', 'm.facebook.com'].includes(page.hostname)) return null;
  const reelId = page.pathname.match(/\/(?:reel|reels|videos)\/(\d+)\/?$/i)?.[1];
  if (!reelId) return null;

  const imageUrl = (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    try {
      const parsed = new URL(raw, location.href);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
    } catch { return null; }
  };
  const visibleArea = (rect: DOMRect): number => {
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    return width * height;
  };
  const videos = Array.from(document.querySelectorAll<HTMLVideoElement>('video'))
    .map(video => ({ video, rect: video.getBoundingClientRect() }))
    .filter(({ rect }) => rect.width >= 150 && rect.height >= 150 && visibleArea(rect) >= 20_000)
    .sort((a, b) => visibleArea(b.rect) - visibleArea(a.rect));

  for (const { video, rect } of videos) {
    const poster = imageUrl(video.getAttribute('poster') || video.poster);
    if (poster) return { url: poster, source: 'poster', reelId };

    const nearby = video.parentElement?.parentElement;
    if (!nearby) continue;
    const overlays = Array.from(nearby.querySelectorAll<HTMLImageElement>('img'))
      .map(img => ({ img, rect: img.getBoundingClientRect() }))
      .filter(({ rect: imageRect }) => {
        const overlapWidth = Math.max(0, Math.min(rect.right, imageRect.right) - Math.max(rect.left, imageRect.left));
        const overlapHeight = Math.max(0, Math.min(rect.bottom, imageRect.bottom) - Math.max(rect.top, imageRect.top));
        return overlapWidth * overlapHeight >= rect.width * rect.height * 0.55;
      })
      .sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height);
    for (const { img } of overlays) {
      const overlay = imageUrl(img.currentSrc || img.getAttribute('src'));
      if (overlay) return { url: overlay, source: 'overlay', reelId };
    }
  }

  const metaUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content;
  if (metaUrl) {
    try {
      const metaId = new URL(metaUrl, location.href).pathname.match(/\/(?:reel|reels|videos)\/(\d+)\/?$/i)?.[1];
      if (metaId !== reelId) return null;
    } catch { return null; }
  }
  const preview = imageUrl(
    document.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.content ||
    document.querySelector<HTMLMetaElement>('meta[name="twitter:image"]')?.content
  );
  return preview ? { url: preview, source: 'metadata', reelId } : null;
}
