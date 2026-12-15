import type { VisibleReel } from '../facebook/extract';
import type { ScanUpdate } from './scan-protocol';

export interface ScanUpdateTarget {
  id: string;
  tabId: number;
  seen: Set<string>;
  lastUpdate: number;
  buffer: { add(reels: VisibleReel[]): void };
}

/** Accept updates only from the tab and scan session that started the scan. */
export function acceptScanUpdate(scan: ScanUpdateTarget, message: ScanUpdate, senderTabId: number | undefined, now = Date.now()): boolean {
  if (message?.type !== 'FFB_SCAN_UPDATE' || message.scanId !== scan.id || senderTabId !== scan.tabId) return false;
  scan.lastUpdate = now;
  if ((message.phase === 'progress' || message.phase === 'done') && Array.isArray(message.reels) && message.reels.length) {
    for (const reel of message.reels) scan.seen.add(reel.reel_id);
    scan.buffer.add(message.reels);
  }
  return true;
}
