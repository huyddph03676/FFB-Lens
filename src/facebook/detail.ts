export interface ReelMetricsSnapshot {
  reelId: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
}

// Injected with chrome.scripting.executeScript. Keep this function self-contained.
export function readReelMetricsFromOpenTab(): ReelMetricsSnapshot | null {
  const page = new URL(location.href);
  if (!['facebook.com', 'www.facebook.com', 'web.facebook.com', 'm.facebook.com'].includes(page.hostname)) return null;
  const reelId = page.pathname.match(/\/(?:reel|reels|videos)\/(\d+)\/?$/i)?.[1];
  if (!reelId) return null;
  const canonical = document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content;
  if (canonical) {
    try {
      const canonicalId = new URL(canonical, location.href).pathname.match(/\/(?:reel|reels|videos)\/(\d+)\/?$/i)?.[1];
      if (canonicalId && canonicalId !== reelId) return null;
    } catch { return null; }
  }

  const metricWords = {
    views: /\bviews?\b|\bplays?\b|lượt xem|lượt phát/i,
    likes: /\blikes?\b|\bunlike\b|\breactions?\b|thích|cảm xúc/i,
    comments: /\bcomments?\b|bình luận/i,
    shares: /\bshares?\b|chia sẻ/i
  };
  const numberText = String.raw`(?:\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:K|M|B|N|nghìn|ngàn|triệu|tỷ)?`;
  const numberOnly = new RegExp(`^\\s*(${numberText})\\s*$`, 'iu');
  const numberToken = new RegExp(numberText, 'giu');
  const parse = (value: string): number | null => {
    const match = value.trim().match(/^([\d.,]+)\s*(K|M|B|N|nghìn|ngàn|triệu|tỷ)?$/iu);
    if (!match) return null;
    const suffix = match[2]?.toLocaleLowerCase() || '';
    const multiplier = suffix === 'k' || suffix === 'n' || suffix === 'nghìn' || suffix === 'ngàn' ? 1_000 :
      suffix === 'm' || suffix === 'triệu' ? 1_000_000 : suffix === 'b' || suffix === 'tỷ' ? 1_000_000_000 : 1;
    const raw = match[1];
    const digits = multiplier > 1 ? raw.replace(',', '.') : raw.replace(/[.,]/g, '');
    const result = Math.round(Number(digits) * multiplier);
    return Number.isSafeInteger(result) && result >= 0 ? result : null;
  };
  const labeled = (value: string, label: RegExp): number | null => {
    if (!label.test(value)) return null;
    const numbers = value.match(numberToken) || [];
    return numbers.length === 1 ? parse(numbers[0]) : null;
  };
  const nearby = (element: HTMLElement): number | null => {
    let node: HTMLElement | null = element.closest<HTMLElement>('button, [role="button"]') || element;
    for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
      const rect = node.getBoundingClientRect();
      if (rect.width > 260 || rect.height > 180) break;
      const lines = (node.innerText || '').split(/[\n\r]+/).map(line => line.trim()).filter(Boolean);
      const counts = lines.map(line => line.match(numberOnly)?.[1]).filter((value): value is string => !!value);
      if (counts.length === 1) return parse(counts[0]);
    }
    return null;
  };
  const result: ReelMetricsSnapshot = { reelId, views: null, likes: null, comments: null, shares: null };
  for (const element of Array.from(document.querySelectorAll<HTMLElement>('[aria-label], [title]'))) {
    if (!element.getClientRects().length) continue;
    const label = [element.getAttribute('aria-label'), element.getAttribute('title')].filter(Boolean).join(' ');
    if (Object.values(metricWords).filter(pattern => pattern.test(label)).length !== 1) continue;
    for (const metric of ['views', 'likes', 'comments', 'shares'] as const) {
      if (result[metric] !== null || !metricWords[metric].test(label)) continue;
      result[metric] = labeled(label, metricWords[metric]) ?? nearby(element);
    }
  }
  return result;
}
