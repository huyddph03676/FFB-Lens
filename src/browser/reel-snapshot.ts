import { readReelMetricsFromOpenTab, type ReelMetricsSnapshot } from '../facebook/detail';
import { reelIdFromUrl } from '../facebook/extract';
import { reloadAndWait, type NavigableTabs } from './tab-navigation';

export interface ReelSnapshotBrowser {
  tabs: NavigableTabs & {
    query(query: { active: boolean; currentWindow: boolean }): Promise<Array<{ id?: number; url?: string }>>;
    create(options: { active: boolean; url: string }): Promise<{ id?: number }>;
    remove(tabId: number): Promise<void>;
  };
  scripting: {
    executeScript(options: { target: { tabId: number }; func: typeof readReelMetricsFromOpenTab }): Promise<Array<{ result?: ReelMetricsSnapshot | null }>>;
  };
  permissions: { request(options: { origins: string[] }): Promise<boolean> };
}

export async function readSavedReelSnapshot(browser: ReelSnapshotBrowser, reelId: string): Promise<ReelMetricsSnapshot> {
  const granted = await browser.permissions.request({ origins: ['https://*.facebook.com/*'] });
  if (!granted) throw new Error('Chrome chưa được cấp quyền đọc Reel Facebook.');
  const [active] = await browser.tabs.query({ active: true, currentWindow: true });
  let tabId: number;
  let openedTabId: number | null = null;
  try {
    if (active?.id && reelIdFromUrl(active.url || '') === reelId) {
      tabId = active.id;
      await reloadAndWait(browser.tabs, tabId);
    } else {
      const tab = await browser.tabs.create({ active: false, url: `https://www.facebook.com/reel/${reelId}` });
      if (!tab.id) throw new Error('Không mở được Reel để cập nhật.');
      tabId = tab.id;
      openedTabId = tab.id;
    }
    const snapshot: ReelMetricsSnapshot = { reelId, views: null, likes: null, comments: null, shares: null };
    const startedAt = Date.now();
    let firstMetricAt: number | null = null;
    let lastNewMetricAt: number | null = null;
    let lastReadError: unknown = null;
    while (Date.now() - startedAt < 15_000) {
      try {
        const [injection] = await browser.scripting.executeScript({ target: { tabId }, func: readReelMetricsFromOpenTab });
        const current = injection?.result;
        if (current?.reelId === reelId) {
          for (const metric of ['views', 'likes', 'comments', 'shares'] as const) {
            if (current[metric] !== null && current[metric] !== snapshot[metric]) lastNewMetricAt = Date.now();
            snapshot[metric] = current[metric] ?? snapshot[metric];
          }
          if (firstMetricAt === null && lastNewMetricAt !== null) firstMetricAt = lastNewMetricAt;
          if (snapshot.likes !== null && snapshot.comments !== null && snapshot.shares !== null) break;
        }
      } catch (error) {
        // Facebook can replace the initial document while the temporary tab opens.
        lastReadError = error;
      }
      if (lastNewMetricAt !== null && Date.now() - lastNewMetricAt >= 2_500) break;
      if (firstMetricAt !== null && Date.now() - firstMetricAt >= 6_000) break;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    if (snapshot.views === null && snapshot.likes === null && snapshot.comments === null && snapshot.shares === null) {
      if (lastReadError) throw lastReadError;
      throw new Error('Facebook chưa hiển thị số liệu của Reel này. Hãy mở Reel để kiểm tra rồi thử lại.');
    }
    return snapshot;
  } finally {
    if (openedTabId !== null) await browser.tabs.remove(openedTabId).catch(() => {});
  }
}
