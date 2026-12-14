import { extractVisibleMetrics, isReelsTab, parsePublishedValue, reelIdFromUrl, type VisibleReel } from './extract';
import { accountNameFromDocument, mostCommonAccountName } from './name';
import { MAX_SCAN_DURATION_MS, MAX_SCANNED_VIDEOS, parseScanLimit, scanStepLimit, type ScanLimit } from '../browser/scan-limit';

type ScanMessage = { type: 'FFB_START'; scanId: string; maxSteps: ScanLimit } | { type: 'FFB_STOP'; scanId: string } | { type: 'FFB_SNAPSHOT' };
type ScanState = { scanId: string; stopped: boolean };
type ScanWindow = Window & { __ffbLensScan?: { active: ScanState | null; installed: boolean; metadata: Map<string, VisibleReel> } };
type Diagnostics = { links: number; recognized: number; withViews: number; withLikes: number; withComments: number; withShares: number; withDates: number; fromBrowser: number; scrollTop: number; scrollHeight: number; pagesFetched: number; scrolls: number; paginationReason: string; paginationHttpStatus: number };

declare const chrome: {
  runtime: {
    onMessage: { addListener(listener: (message: ScanMessage, sender: unknown, sendResponse: (response: unknown) => void) => void): void };
    sendMessage(message: unknown): Promise<unknown>;
  };
};

const state = (window as ScanWindow).__ffbLensScan ||= { active: null, installed: false, metadata: new Map() };

function send(scanId: string, phase: string, reels: VisibleReel[], step: number, reason = '', diagnostics?: Diagnostics) {
  void chrome.runtime.sendMessage({ type: 'FFB_SCAN_UPDATE', scanId, phase, reels, step, reason, diagnostics }).catch(() => {});
}

function visibleText(element: HTMLElement): string {
  const text = element.innerText || '';
  const labels = Array.from(element.querySelectorAll<HTMLElement>('[aria-label], [title]'))
    .filter(node => node.getClientRects().length > 0)
    .slice(0, 20)
    .map(node => node.getAttribute('aria-label') || node.getAttribute('title') || '')
    .filter(label => /views?|lượt xem|likes?|lượt thích|comments?|bình luận|shares?|chia sẻ/i.test(label));
  return `${text}\n${labels.join('\n')}`;
}

function cardFor(link: HTMLAnchorElement): HTMLElement {
  let node = link.parentElement || link;
  let best: HTMLElement = node;
  for (let depth = 0; depth < 6 && node; depth++, node = node.parentElement!) {
    const rect = node.getBoundingClientRect();
    if (rect.width > 1000 || rect.height > 1300 || (node.innerText || '').length > 1500) break;
    const ids = new Set(Array.from(node.querySelectorAll<HTMLAnchorElement>('a[href]')).map(a => reelIdFromUrl(a.href)).filter(Boolean));
    if (ids.size > 1) break;
    best = node;
    if (extractVisibleMetrics(visibleText(node)).views !== null) break;
  }
  return best;
}

function publishedAt(card: HTMLElement): string | null {
  const candidates = card.querySelectorAll<HTMLElement>('time[datetime], [data-utime], abbr[title]');
  for (const node of Array.from(candidates)) {
    const value = node.getAttribute('datetime') || node.getAttribute('data-utime') || node.getAttribute('title');
    const parsed = parsePublishedValue(value);
    if (parsed) return parsed;
  }
  return null;
}

function collect(includeMetadata = true): VisibleReel[] {
  const byId = new Map<string, VisibleReel>();
  const accountName = (includeMetadata && mostCommonAccountName([...state.metadata.values()].map(reel => reel.account_name))) || accountNameFromDocument(document);
  const links = document.querySelectorAll<HTMLAnchorElement>('a[href*="/reel/"], a[href*="/reels/"], a[href*="/videos/"]');
  for (const link of Array.from(links).slice(0, 3000)) {
    const style = getComputedStyle(link);
    if (style.display === 'none' || style.visibility === 'hidden' || link.closest('[aria-hidden="true"]')) continue;
    const id = reelIdFromUrl(link.href);
    if (!id) continue;
    const card = cardFor(link);
    const metrics = extractVisibleMetrics(visibleText(card));
    const date = publishedAt(card);
    const caption = card.querySelector<HTMLElement>('[data-ad-comet-preview="message"]')?.innerText?.trim() || '';
    const candidate: VisibleReel = {
      reel_id: id,
      reel_url: `https://facebook.com/reel/${id}`,
      account_name: accountName,
      caption: caption.slice(0, 2000),
      ...metrics,
      published_at: date
    };
    const old = byId.get(id);
    if (!old || [candidate.views, candidate.likes, candidate.comments, candidate.shares, candidate.published_at, candidate.caption].filter(v => v !== null && v !== '').length >
      [old.views, old.likes, old.comments, old.shares, old.published_at, old.caption].filter(v => v !== null && v !== '').length) byId.set(id, candidate);
  }
  for (const [id, metadata] of includeMetadata ? state.metadata : []) {
    const grid = byId.get(id);
    byId.set(id, grid ? {
      ...grid,
      account_name: accountName || metadata.account_name || grid.account_name,
      caption: metadata.caption || grid.caption,
      views: metadata.views ?? grid.views,
      likes: metadata.likes ?? grid.likes,
      comments: metadata.comments ?? grid.comments,
      shares: metadata.shares ?? grid.shares,
      published_at: metadata.published_at || grid.published_at
    } : { ...metadata, account_name: accountName || metadata.account_name });
  }
  return [...byId.values()];
}

function scrollTarget(): HTMLElement {
  const link = document.querySelector<HTMLAnchorElement>('a[href*="/reel/"], a[href*="/reels/"], a[href*="/videos/"]');
  let node = link?.parentElement || null;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 100) return node;
    node = node.parentElement;
  }
  return (document.scrollingElement || document.documentElement) as HTMLElement;
}

function rewindToFirstReels(): boolean {
  const root = (document.scrollingElement || document.documentElement) as HTMLElement;
  const target = scrollTarget();
  let moved = false;
  for (const element of new Set([root, target])) {
    if (element.scrollTop > 0) { element.scrollTop = 0; moved = true; }
  }
  return moved;
}

async function waitForFirstReels(scan: ScanState): Promise<void> {
  const started = Date.now();
  const deadline = started + 15_000;
  let firstMetadataAt = 0;
  let lastGrid = '';
  let gridChangedAt = started;
  while (!scan.stopped && Date.now() < deadline) {
    const moved = rewindToFirstReels();
    const now = Date.now();
    const grid = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/reel/"], a[href*="/reels/"], a[href*="/videos/"]'))
      .map(link => reelIdFromUrl(link.href)).filter(Boolean).join(',');
    if (moved || grid !== lastGrid) { lastGrid = grid; gridChangedAt = now; }
    if (grid && now - started >= 1_000 && now - gridChangedAt >= 500) return;
    if (state.metadata.size) {
      if (!firstMetadataAt) firstMetadataAt = now;
      if (now - firstMetadataAt >= 2_000) return;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

async function waitForScrollResults(scan: ScanState, seen: Map<string, VisibleReel>): Promise<void> {
  const started = Date.now();
  while (!scan.stopped && Date.now() - started < 900) {
    await new Promise(resolve => setTimeout(resolve, 100));
    if (Date.now() - started < 300) continue;
    if ([...state.metadata.keys()].some(id => !seen.has(id))) return;
    for (const link of Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/reel/"], a[href*="/reels/"], a[href*="/videos/"]'))) {
      const id = reelIdFromUrl(link.href);
      if (id && !seen.has(id)) return;
    }
  }
}

function nextPage(scan: ScanState): Promise<{ status: 'loaded' | 'missing' | 'failed'; reason: string; added: number; httpStatus: number }> {
  return new Promise(resolve => {
    const requestId = crypto.randomUUID();
    const timeout = setTimeout(() => finish('failed', 'request_failed'), 14_000);
    function finish(status: 'loaded' | 'missing' | 'failed', reason: string, added = 0, httpStatus = 0) {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      resolve({ status, reason, added, httpStatus });
    }
    function receive(event: MessageEvent) {
      if (event.source !== window || event.origin !== location.origin || event.data?.source !== 'FFB_LENS_OBSERVER' ||
        event.data.type !== 'PAGINATION_RESULT' || event.data.scanId !== scan.scanId || event.data.requestId !== requestId) return;
      const status = event.data.status;
      finish(status === 'loaded' || status === 'missing' ? status : 'failed',
        typeof event.data.reason === 'string' ? event.data.reason : 'request_failed', Number(event.data.added) || 0,
        Number.isInteger(event.data.httpStatus) && event.data.httpStatus >= 100 && event.data.httpStatus <= 599 ? event.data.httpStatus : 0);
    }
    window.addEventListener('message', receive);
    window.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_NEXT', scanId: scan.scanId, requestId }, location.origin);
  });
}

async function run(scan: ScanState, maxSteps: ScanLimit) {
  const stepLimit = scanStepLimit(maxSteps);
  const deadline = maxSteps === 'all' ? Date.now() + MAX_SCAN_DURATION_MS : Number.POSITIVE_INFINITY;
  const seen = new Map<string, VisibleReel>();
  let stale = 0;
  let reason = 'Đã đạt giới hạn số bước quét.';
  let lastStep = 0;
  let pagesFetched = 0;
  let scrolls = 0;
  let stopAutoAfterEmpty = false;
  let paginationReason = 'checking';
  let paginationHttpStatus = 0;
  let emptyPages = 0;
  let lastActionScrolled = false;
  let emptyBottomScrolls = 0;
  let needsFinalSnapshot = true;
  let diagnostics: Diagnostics = { links: 0, recognized: 0, withViews: 0, withLikes: 0, withComments: 0, withShares: 0, withDates: 0, fromBrowser: 0, scrollTop: 0, scrollHeight: 0, pagesFetched, scrolls, paginationReason, paginationHttpStatus };
  const record = (reels: VisibleReel[], step: number): { newReels: number; changed: number } => {
    const changed: VisibleReel[] = [];
    let newReels = 0;
    for (const reel of reels) {
      const previous = seen.get(reel.reel_id);
      if (!previous && seen.size >= MAX_SCANNED_VIDEOS) continue;
      if (!previous) newReels++;
      if (!previous || JSON.stringify(previous) !== JSON.stringify(reel)) {
        seen.set(reel.reel_id, reel);
        changed.push(reel);
      }
    }
    if (changed.length) send(scan.scanId, 'progress', changed, step, '', diagnostics);
    return { newReels, changed: changed.length };
  };
  try {
    if (!isReelsTab(location.href)) throw new Error('Chỉ quét khi tab đang ở mục Reels của một Page.');
    state.metadata.clear();
    rewindToFirstReels();
    window.postMessage({ source: 'FFB_LENS_CONTENT', type: 'SNAPSHOT_REQUEST' }, location.origin);
    await new Promise(resolve => setTimeout(resolve, 150));
    await waitForFirstReels(scan);
    for (let step = 0; step <= stepLimit; step++) {
      lastStep = step;
      if (scan.stopped) { reason = 'Đã dừng theo yêu cầu.'; break; }
      if (Date.now() >= deadline) { reason = 'Đã đạt giới hạn an toàn 30 phút cho một tài khoản.'; break; }
      if (!isReelsTab(location.href)) { reason = 'Đã rời tab Reels.'; break; }
      const current = collect();
      needsFinalSnapshot = false;
      const target = scrollTarget();
      diagnostics = {
        links: document.querySelectorAll('a[href*="/reel/"], a[href*="/reels/"], a[href*="/videos/"]').length,
        recognized: current.length,
        withViews: current.filter(reel => reel.views !== null).length,
        withLikes: current.filter(reel => reel.likes !== null).length,
        withComments: current.filter(reel => reel.comments !== null).length,
        withShares: current.filter(reel => reel.shares !== null).length,
        withDates: current.filter(reel => reel.published_at !== null).length,
        fromBrowser: state.metadata.size,
        scrollTop: target.scrollTop,
        scrollHeight: target.scrollHeight,
        pagesFetched,
        scrolls,
        paginationReason,
        paginationHttpStatus
      };
      const { newReels, changed } = record(current, step);
      if (seen.size >= MAX_SCANNED_VIDEOS) { reason = 'Đã đạt giới hạn 1.500 Reel.'; break; }
      if (lastActionScrolled) {
        const atBottom = target.scrollTop + target.clientHeight >= target.scrollHeight - 120;
        emptyBottomScrolls = atBottom && newReels === 0 ? emptyBottomScrolls + 1 : 0;
        if (emptyBottomScrolls >= 3) { reason = 'Đã tới cuối trang và không còn Reel mới.'; break; }
      }
      if (step === stepLimit) break;
      const page = stopAutoAfterEmpty ? { status: 'missing' as const, reason: 'no_new_reels', added: 0, httpStatus: 0 } : await nextPage(scan);
      needsFinalSnapshot = true;
      if (scan.stopped) { reason = 'Đã dừng theo yêu cầu.'; break; }
      paginationReason = page.reason;
      paginationHttpStatus = page.httpStatus;
      if (page.reason === 'end') {
        diagnostics.paginationReason = 'end';
        reason = 'Facebook báo đã hết danh sách Reel.';
        break;
      }
      if (page.status === 'loaded') {
        lastActionScrolled = false;
        emptyBottomScrolls = 0;
        pagesFetched++;
        emptyPages = page.added === 0 ? emptyPages + 1 : 0;
        if (emptyPages >= 2) { stopAutoAfterEmpty = true; paginationReason = 'no_new_reels'; }
        stale = 0;
      } else {
        lastActionScrolled = true;
        const before = target.scrollTop;
        const height = target.scrollHeight;
        target.scrollBy({ top: Math.max(350, Math.min(target.clientHeight * 0.8, 850)), behavior: 'auto' });
        scrolls++;
        await waitForScrollResults(scan, seen);
        stale = changed === 0 && target.scrollTop === before && target.scrollHeight === height ? stale + 1 : 0;
      }
      diagnostics.pagesFetched = pagesFetched;
      diagnostics.scrolls = scrolls;
      diagnostics.paginationReason = paginationReason;
      diagnostics.paginationHttpStatus = paginationHttpStatus;
      send(scan.scanId, 'heartbeat', [], step + 1, '', diagnostics);
      if (stale >= 3) { reason = 'Không còn Reel mới khi cuộn; có thể đã tới cuối phần nội dung tải được.'; break; }
    }
    if (needsFinalSnapshot) {
      // A GraphQL end signal can arrive while the first visible tiles or a native
      // response are still rendering. Give them one short final window to settle.
      if (paginationReason === 'end' && !scan.stopped) await new Promise(resolve => setTimeout(resolve, 500));
      const final = collect();
      const target = scrollTarget();
      diagnostics = {
        links: document.querySelectorAll('a[href*="/reel/"], a[href*="/reels/"], a[href*="/videos/"]').length,
        recognized: final.length,
        withViews: final.filter(reel => reel.views !== null).length,
        withLikes: final.filter(reel => reel.likes !== null).length,
        withComments: final.filter(reel => reel.comments !== null).length,
        withShares: final.filter(reel => reel.shares !== null).length,
        withDates: final.filter(reel => reel.published_at !== null).length,
        fromBrowser: state.metadata.size,
        scrollTop: target.scrollTop,
        scrollHeight: target.scrollHeight,
        pagesFetched, scrolls, paginationReason, paginationHttpStatus
      };
      record(final, lastStep);
    }
    if (seen.size === 0) reason = `Không nhận diện được URL Reel trên tab (${diagnostics.links} liên kết ứng viên). Facebook có thể đang tải nội dung hoặc đã đổi cấu trúc trang.`;
    else if (![...seen.values()].some(reel => reel.views !== null)) reason += ' Đã thấy Reel nhưng không đọc được số lượt xem; Facebook có thể đã đổi cách hiển thị.';
    send(scan.scanId, 'done', [...seen.values()], lastStep, reason, diagnostics);
  } catch (error) {
    send(scan.scanId, 'error', [], lastStep, error instanceof Error ? error.message : 'Không thể đọc tab Reels.', diagnostics);
  } finally {
    window.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_CANCEL', scanId: scan.scanId }, location.origin);
    if (state.active === scan) state.active = null;
  }
}

if (!state.installed) {
  state.installed = true;
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== location.origin ||
      event.data?.source !== 'FFB_LENS_OBSERVER' || event.data.type !== 'REELS' || !Array.isArray(event.data.reels)) return;
    for (const reel of event.data.reels.slice(0, 2000) as VisibleReel[]) {
      if (!reel || !/^\d+$/.test(reel.reel_id) || reelIdFromUrl(reel.reel_url) !== reel.reel_id) continue;
      state.metadata.set(reel.reel_id, reel);
    }
  });
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type === 'FFB_SNAPSHOT') {
      respond({ reels: isReelsTab(location.href) ? collect(false) : [] });
    } else if (message?.type === 'FFB_START') {
      if (state.active) state.active.stopped = true;
      const scan = { scanId: message.scanId, stopped: false };
      state.active = scan;
      void run(scan, parseScanLimit(message.maxSteps));
      respond({ ok: true });
    } else if (message?.type === 'FFB_STOP') {
      if (state.active?.scanId === message.scanId) {
        state.active.stopped = true;
        window.postMessage({ source: 'FFB_LENS_CONTENT', type: 'PAGINATION_CANCEL', scanId: message.scanId }, location.origin);
      }
      respond({ ok: true });
    }
  });
}
