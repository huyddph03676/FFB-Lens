import type { Reel } from '../types';
import { reelIdFromUrl } from '../facebook/extract';
import type { ReelMetricsSnapshot } from '../facebook/detail';
import { reelIdentity } from './normalize';
import { pageKey } from './engine';

export function mergeSavedReelMetrics(current: Reel[], selected: Reel, snapshot: ReelMetricsSnapshot, collectedAt: string): Reel[] {
  const identity = reelIdentity(selected);
  const account = pageKey(selected);
  if (reelIdFromUrl(selected.reel_url) !== snapshot.reelId) throw new Error('Dữ liệu Reel trả về không khớp bản ghi đã chọn.');
  let updated = false;
  const result = current.map(item => {
    if (reelIdentity(item) !== identity || pageKey(item) !== account || reelIdFromUrl(item.reel_url) !== snapshot.reelId) return item;
    updated = true;
    return {
      ...item,
      views: snapshot.views ?? item.views,
      likes: snapshot.likes ?? item.likes,
      comments: snapshot.comments ?? item.comments,
      shares: snapshot.shares ?? item.shares,
      collected_at: collectedAt
    };
  });
  if (!updated) throw new Error('Reel này không còn trong dữ liệu đã lưu.');
  return result;
}
