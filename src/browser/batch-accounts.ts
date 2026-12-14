import type { Reel } from '../types';
import { pageKey } from '../data/engine';
import { facebookReelsContext } from '../facebook/context';
import { tiktokProfileContext } from '../tiktok/context';

export type ScanPlatform = 'facebook' | 'tiktok';

export interface BatchAccount {
  key: string;
  pageUrl: string;
  scanUrl: string;
  label: string;
}

export function batchAccounts(reels: Reel[], platform: ScanPlatform, accountKeys?: Set<string>, accountOrder?: string[]): BatchAccount[] {
  const accounts = new Map<string, BatchAccount>();
  for (const reel of reels) {
    const key = pageKey(reel);
    if (!key?.startsWith('url:')) continue;
    if (accountKeys && !accountKeys.has(key)) continue;
    const pageUrl = key.slice(4);
    const context = platform === 'facebook' ? facebookReelsContext(pageUrl) : tiktokProfileContext(pageUrl);
    if (!context) continue;
    const scanUrl = 'reelsUrl' in context ? context.reelsUrl : context.videosUrl;
    const label = reel.page_name.trim() || context.label;
    const existing = accounts.get(key);
    if (!existing) accounts.set(key, { key, pageUrl, scanUrl, label });
    else if (label !== context.label && existing.label === context.label) existing.label = label;
  }
  const positions = new Map(accountOrder?.map((key, index) => [key, index]));
  return [...accounts.values()].sort((a, b) => {
    const first = positions.get(a.key);
    const second = positions.get(b.key);
    if (first !== undefined && second !== undefined) return first - second;
    if (first !== undefined) return -1;
    if (second !== undefined) return 1;
    return a.label.localeCompare(b.label);
  });
}
