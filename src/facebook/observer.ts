import { isReelsTab, type VisibleReel } from './extract';
import { parsePageReelsResponse } from './graph';
import { facebookReelsContext } from './context';
import { hasReelsCursorVariable, nextReelsRequestBody, reelsPageInfo, type ReelsPageInfo } from './pagination';

type RequestTemplate = { url: string; body: string; headers: [string, string][] };

type ObserverWindow = Window & { __ffbLensObserverInstalled?: boolean };
const page = window as ObserverWindow;

if (!page.__ffbLensObserverInstalled) {
  page.__ffbLensObserverInstalled = true;
  const stored = new Map<string, VisibleReel>();
  let currentContext = facebookReelsContext(location.href)?.contextUrl || '';
  const xhrUrls = new WeakMap<XMLHttpRequest, string>();
  const xhrMethods = new WeakMap<XMLHttpRequest, string>();
  const xhrHeaders = new WeakMap<XMLHttpRequest, Map<string, string>>();
  const graphUrl = (raw: string) => {
    try {
      const url = new URL(raw, location.href);
      return url.origin === location.origin && url.pathname === '/api/graphql/';
    } catch { return false; }
  };
  let requestTemplate: RequestTemplate | null = null;
  let pageInfo: ReelsPageInfo | null = null;
  let activeRequest: AbortController | null = null;
  let paginationScanId = '';
  let templateExpiry: ReturnType<typeof setTimeout> | null = null;
  let graphResponses = 0;
  let reelResponses = 0;
  let failedCursor = '';
  let failedReason = '';
  let failedHttpStatus = 0;
  const requestedCursors = new Set<string>();

  function clearTemplate() {
    requestTemplate = null;
    pageInfo = null;
    if (templateExpiry) clearTimeout(templateExpiry);
    templateExpiry = null;
  }

  function deliver(reels: VisibleReel[]) {
    if (!reels.length) return;
    window.postMessage({ source: 'FFB_LENS_OBSERVER', type: 'REELS', reels }, location.origin);
  }

  function record(reels: VisibleReel[]): number {
    const context = facebookReelsContext(location.href)?.contextUrl || '';
    if (currentContext !== context) { stored.clear(); clearTemplate(); currentContext = context; }
    const changed: VisibleReel[] = [];
    for (const reel of reels) {
      const old = stored.get(reel.reel_id);
      const combined = old ? {
        ...old,
        account_name: reel.account_name || old.account_name,
        caption: reel.caption || old.caption,
        views: reel.views ?? old.views,
        likes: reel.likes ?? old.likes,
        comments: reel.comments ?? old.comments,
        shares: reel.shares ?? old.shares,
        published_at: reel.published_at || old.published_at
      } : reel;
      if (!old || JSON.stringify(old) !== JSON.stringify(combined)) {
        stored.set(reel.reel_id, combined);
        changed.push(combined);
      }
      if (stored.size > 2000) stored.delete(stored.keys().next().value!);
    }
    deliver(changed);
    return changed.length;
  }

  function rememberPage(body: string, candidate: RequestTemplate | null) {
    if (!isReelsTab(location.href) || body.length > 8_000_000) return;
    graphResponses++;
    if (!body.includes('aggregated_fb_shorts')) return;
    reelResponses++;
    const info = reelsPageInfo(body);
    if (!info) return;
    // Other Reel queries can finish before the main list and report their own
    // page_info. Do not let those responses replace the list's cursor or end.
    if (!candidate || !hasReelsCursorVariable(candidate.body)) return;
    pageInfo = info;
    if (info.cursor && info.cursor !== failedCursor) { failedCursor = ''; failedReason = ''; failedHttpStatus = 0; }
    requestTemplate = candidate && info.hasNext && info.cursor && nextReelsRequestBody(candidate.body, info.cursor) ? candidate : null;
    if (templateExpiry) clearTimeout(templateExpiry);
    templateExpiry = requestTemplate && !paginationScanId ? setTimeout(clearTemplate, 30_000) : null;
  }

  async function fetchTemplate(input: RequestInfo | URL, init?: RequestInit): Promise<RequestTemplate | null> {
    try {
      const request = new Request(input, init);
      if (request.method !== 'POST' || !graphUrl(request.url)) return null;
      const body = await request.clone().text();
      if (body.length > 100_000 || !new URLSearchParams(body).has('variables')) return null;
      const headers: [string, string][] = [];
      request.headers.forEach((value, name) => headers.push([name, value]));
      return { url: request.url, body, headers };
    } catch { return null; }
  }

  async function requestNextPage(scanId: string, requestId: string) {
    const answer = (status: 'loaded' | 'missing' | 'failed', reason: string, added = 0, httpStatus = 0) => {
      window.postMessage({ source: 'FFB_LENS_OBSERVER', type: 'PAGINATION_RESULT', scanId, requestId,
        status, reason, added, httpStatus, hasNext: pageInfo?.hasNext === true }, location.origin);
    };
    const template = requestTemplate;
    if (!isReelsTab(location.href) || !template || !pageInfo?.hasNext || !pageInfo.cursor) {
      const reason = !graphResponses ? 'no_graphql' : !reelResponses ? 'no_reel_list' : !pageInfo ? 'no_cursor' :
        !pageInfo.hasNext ? 'end' : !pageInfo.cursor ? 'no_cursor' : 'no_template';
      answer('missing', reason);
      return;
    }
    if (activeRequest) { answer('failed', 'request_failed'); return; }
    if (paginationScanId !== scanId) {
      paginationScanId = scanId;
      requestedCursors.clear();
      failedCursor = '';
      failedReason = '';
      failedHttpStatus = 0;
      if (templateExpiry) clearTimeout(templateExpiry);
      templateExpiry = null;
    }
    const cursor = pageInfo.cursor;
    const body = nextReelsRequestBody(template.body, cursor);
    if (!body) { answer('missing', 'no_template'); return; }
    if (failedCursor === cursor) { answer('failed', failedReason, 0, failedHttpStatus); return; }
    if (requestedCursors.has(cursor)) { answer('failed', 'cursor_repeated'); return; }
    const fail = (reason: string, httpStatus = 0) => {
      failedCursor = cursor;
      failedReason = reason;
      failedHttpStatus = httpStatus;
      answer('failed', reason, 0, httpStatus);
    };
    const context = facebookReelsContext(location.href)?.contextUrl;
    const controller = new AbortController();
    activeRequest = controller;
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 12_000);
    try {
      // Keep requests sequential, but do not add a full second after every response.
      await new Promise(resolve => setTimeout(resolve, 250));
      if (controller.signal.aborted) { fail(timedOut ? 'timeout' : 'cancelled'); return; }
      const response = await Reflect.apply(originalFetch, window, [template.url, {
        method: 'POST', headers: template.headers, body, credentials: 'same-origin', signal: controller.signal
      }]) as Response;
      if (!response.ok) { fail('http_error', response.status); return; }
      if (Number(response.headers.get('content-length')) > 8_000_000) { fail('response_too_large'); return; }
      const text = await response.text();
      if (controller.signal.aborted) { fail(timedOut ? 'timeout' : 'cancelled'); return; }
      if (facebookReelsContext(location.href)?.contextUrl !== context) { fail('context_changed'); return; }
      if (text.length > 8_000_000) { fail('response_too_large'); return; }
      const next = reelsPageInfo(text);
      if (!next) { fail('invalid_response'); return; }
      const added = observe(text);
      template.body = body;
      requestTemplate = template;
      pageInfo = next;
      requestedCursors.add(cursor);
      failedCursor = '';
      failedReason = '';
      failedHttpStatus = 0;
      answer('loaded', 'active', added);
    } catch { fail(timedOut ? 'timeout' : 'network_error'); }
    finally { clearTimeout(timeout); if (activeRequest === controller) activeRequest = null; }
  }

  function observe(body: string): number {
    if (!isReelsTab(location.href) || body.length > 8_000_000 || !body.includes('aggregated_fb_shorts')) return 0;
    return record(parsePageReelsResponse(body));
  }

  function readInitialHtml() {
    if (!isReelsTab(location.href)) return;
    let totalBytes = 0;
    for (const script of Array.from(document.querySelectorAll<HTMLScriptElement>('script[type="application/json"]'))) {
      const body = script.textContent || '';
      if (!body.includes('aggregated_fb_shorts')) continue;
      totalBytes += body.length;
      if (totalBytes > 64_000_000) break;
      if (body.length <= 32_000_000) record(parsePageReelsResponse(body));
    }
  }

  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== location.origin || event.data?.source !== 'FFB_LENS_CONTENT') return;
    if (event.data.type === 'SNAPSHOT_REQUEST') {
      const context = facebookReelsContext(location.href)?.contextUrl || '';
      if (currentContext !== context) { stored.clear(); clearTemplate(); currentContext = context; }
      readInitialHtml();
      deliver([...stored.values()]);
    } else if (event.data.type === 'PAGINATION_NEXT' && typeof event.data.scanId === 'string' && typeof event.data.requestId === 'string') {
      void requestNextPage(event.data.scanId, event.data.requestId);
    } else if (event.data.type === 'PAGINATION_CANCEL' && event.data.scanId === paginationScanId) {
      activeRequest?.abort();
      clearTemplate();
      requestedCursors.clear();
      failedCursor = '';
      failedReason = '';
      failedHttpStatus = 0;
      paginationScanId = '';
    }
  });

  const originalFetch = window.fetch;
  window.fetch = function(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = input instanceof Request ? input.url : String(input);
    const candidate = graphUrl(url) ? fetchTemplate(input, init) : Promise.resolve(null);
    const response = Reflect.apply(originalFetch, this, [input, init]) as Promise<Response>;
    if (graphUrl(url)) {
      void Promise.all([response.then(result => result.clone().text()), candidate]).then(([body, template]) => {
        observe(body);
        rememberPage(body, template);
      }).catch(() => {});
    }
    return response;
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
  Object.defineProperty(XMLHttpRequest.prototype, 'open', { configurable: true, writable: true, value: function(this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    xhrUrls.set(this, String(url));
    xhrMethods.set(this, method.toUpperCase());
    xhrHeaders.set(this, new Map());
    return Reflect.apply(originalOpen, this, [method, url, ...rest]);
  } });
  Object.defineProperty(XMLHttpRequest.prototype, 'setRequestHeader', { configurable: true, writable: true, value: function(this: XMLHttpRequest, name: string, value: string) {
    xhrHeaders.get(this)?.set(name, value);
    return Reflect.apply(originalSetRequestHeader, this, [name, value]);
  } });
  Object.defineProperty(XMLHttpRequest.prototype, 'send', { configurable: true, writable: true, value: function(this: XMLHttpRequest, ...args: unknown[]) {
    const url = xhrUrls.get(this) || '';
    if (graphUrl(url)) {
      const candidate: RequestTemplate | null = xhrMethods.get(this) === 'POST' && typeof args[0] === 'string' && args[0].length <= 100_000 ? {
        url: new URL(url, location.href).href, body: args[0], headers: [...(xhrHeaders.get(this) || new Map()).entries()]
      } : null;
      this.addEventListener('loadend', () => {
        try {
          if (this.responseType === '' || this.responseType === 'text') {
            observe(this.responseText);
            rememberPage(this.responseText, candidate);
          }
        } catch { /* ignore non-text responses */ }
      }, { once: true });
    }
    return Reflect.apply(originalSend, this, args);
  } });
}
