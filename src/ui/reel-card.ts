import { accountDisplayLabel, pageKey } from '../data/engine';
import { reelIdentity } from '../data/normalize';
import { reelIdFromUrl } from '../facebook/extract';
import type { Reel } from '../types';
import type { Language } from '../i18n';
import { addText } from './dom';

export interface ReelCardStatus { vi: string; en: string; error: boolean }

export interface ReelCardOptions {
  language: Language;
  t(vi: string, en: string): string;
  numberFormat: Intl.NumberFormat;
  compactFormat: Intl.NumberFormat;
  sourceLabel(source: string): string;
  used: boolean;
  usageBusy: boolean;
  deletionLocked: boolean;
  refreshingReelKey: string | null;
  refreshStatus?: ReelCardStatus;
  onDelete(url: string): void;
  onToggleUsed(reel: Reel): void;
  onRefresh(reel: Reel): void;
}

export function reelRefreshKey(reel: Reel): string {
  return `${reelIdentity(reel)}|${pageKey(reel) || ''}`;
}

export function createReelCard(reel: Reel, rank: number, score: number | null, options: ReelCardOptions): HTMLElement {
  const { t } = options;
  const row = document.createElement('article');
  const key = reelRefreshKey(reel);
  row.className = `reel-card${options.used ? ' used' : ''}`;
  const top = document.createElement('div'); top.className = 'reel-top';
  addText(top, 'span', 'rank', String(rank).padStart(2, '0'));
  const identity = document.createElement('div'); identity.className = 'reel-identity';
  addText(identity, 'strong', '', reel.caption || t('Video không có caption', 'Video without a caption'));
  addText(identity, 'span', '', `${accountDisplayLabel(pageKey(reel) || '', reel.page_name || t('Chưa rõ Page', 'Unknown Page'))} · ${reel.published_at ? new Date(reel.published_at).toLocaleDateString(options.language === 'en' ? 'en-US' : 'vi-VN') : t('Chưa có ngày đăng', 'No posted date')}`);
  top.append(identity);
  const link = document.createElement('a'); link.className = 'open-link'; link.href = reel.reel_url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = '↗'; link.title = t('Mở video gốc', 'Open original video');
  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'item-delete';
  deleteButton.dataset.deleteItem = 'video';
  deleteButton.textContent = t('Xóa', 'Delete');
  deleteButton.setAttribute('aria-label', t('Xóa video này', 'Delete this video'));
  deleteButton.disabled = options.deletionLocked;
  deleteButton.addEventListener('click', () => options.onDelete(reel.reel_url));
  top.append(link, deleteButton); row.append(top);
  const metrics = document.createElement('div'); metrics.className = 'metrics';
  const entries: [string, number | null][] = [['VIEWS', reel.views], ['LIKES', reel.likes], ['COMMENTS', reel.comments], ['SHARES', reel.shares]];
  entries.forEach(([label, value]) => { const metric = document.createElement('div'); addText(metric, 'span', '', label); addText(metric, 'strong', '', value === null ? '—' : options.compactFormat.format(value)); metrics.append(metric); });
  row.append(metrics);
  const foot = document.createElement('div'); foot.className = 'reel-foot';
  addText(foot, 'span', 'score', score === null ? 'Outlier —' : `Outlier ${options.numberFormat.format(score)}×`);
  addText(foot, 'span', 'source', `${options.sourceLabel(reel.source)} · ${new Date(reel.collected_at).toLocaleDateString(options.language === 'en' ? 'en-US' : 'vi-VN')}`);
  row.append(foot);
  const usedButton = document.createElement('button');
  usedButton.type = 'button';
  usedButton.className = 'usage-toggle';
  usedButton.setAttribute('aria-pressed', String(options.used));
  usedButton.setAttribute('aria-label', t(options.used ? 'Bỏ đánh dấu đã dùng' : 'Đánh dấu video đã dùng', options.used ? 'Mark video as unused' : 'Mark video as used'));
  usedButton.textContent = t(options.used ? '✓ Đã dùng · Bỏ đánh dấu' : '○ Đánh dấu đã dùng', options.used ? '✓ Used · Mark unused' : '○ Mark as used');
  usedButton.disabled = options.usageBusy;
  usedButton.addEventListener('click', () => options.onToggleUsed(reel));
  const actions = document.createElement('div');
  actions.className = 'reel-actions';
  actions.append(usedButton);
  if (reelIdFromUrl(reel.reel_url)) {
    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.className = 'reel-refresh';
    refresh.textContent = t(options.refreshingReelKey === key ? 'Đang đọc…' : '↻ Cập nhật', options.refreshingReelKey === key ? 'Reading…' : '↻ Update');
    refresh.title = t('Đọc lại số liệu từ trang Reel này', 'Read metrics from this Reel page again');
    refresh.disabled = options.deletionLocked || !!options.refreshingReelKey;
    refresh.addEventListener('click', () => options.onRefresh(reel));
    actions.append(refresh);
  }
  row.append(actions);
  if (options.refreshStatus) {
    const status = addText(row, 'p', `reel-refresh-status${options.refreshStatus.error ? ' error' : ''}`, t(options.refreshStatus.vi, options.refreshStatus.en));
    status.setAttribute('role', 'status');
  }
  return row;
}
