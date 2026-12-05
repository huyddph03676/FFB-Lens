import { filterAndRank, pageKey } from './engine';
import type { AccountGroup } from './groups';
import type { Filters, Reel } from '../types';

export type ExportScope = 'visible' | 'all' | 'group' | 'account';

export function selectExportReels(
  reels: Reel[], visible: Reel[], filters: Filters, groups: AccountGroup[], scope: ExportScope, target: string
): Reel[] {
  if (scope === 'visible') return visible;
  if (scope === 'group' && !groups.some(group => group.id === target)) return [];
  if (scope === 'account' && (!target || !reels.some(reel => pageKey(reel) === target))) return [];
  const group = scope === 'group' ? groups.find(item => item.id === target)! : null;
  return filterAndRank(reels, {
    ...filters,
    query: '', pageKey: scope === 'account' ? target : '',
    groupAccountKeys: group ? new Set(group.accountKeys) : null,
    source: '', minViews: null, range: 'all', from: '', to: '',
    top: reels.length, sortWithinTop: '', sortTieBreaker: ''
  });
}
