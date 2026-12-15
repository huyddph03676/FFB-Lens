import { translateError, type Language } from '../i18n';
import type { ScanPlatform } from './batch-accounts';
import type { ScanUpdate } from './scan-protocol';

export interface LocalizedStatus { vi: string; en: string }

export function paginationLabel(reason: string | undefined, httpStatus: number | undefined, language: Language): string {
  if (reason === 'http_error' && Number.isInteger(httpStatus) && httpStatus! >= 100 && httpStatus! <= 599)
    return language === 'vi' ? `Facebook trả HTTP ${httpStatus}` : `Facebook returned HTTP ${httpStatus}`;
  const labels: Record<string, [string, string]> = {
    checking: ['đang kiểm tra', 'checking'], active: ['đã nhận trang mới', 'loading pages'],
    no_graphql: ['không thấy GraphQL', 'no GraphQL response'],
    no_reel_list: ['không thấy phản hồi danh sách Reel', 'no Reel list response'],
    no_cursor: ['không thấy cursor', 'no cursor'],
    no_template: ['không nhận diện được mẫu request', 'request template not recognized'],
    end: ['đã hết trang', 'end of list'],
    invalid_response: ['phản hồi trang mới không hợp lệ', 'invalid next-page response'],
    request_failed: ['request trang mới thất bại', 'next-page request failed'],
    cursor_repeated: ['cursor bị lặp', 'repeated cursor'],
    timeout: ['request quá thời gian', 'request timed out'],
    network_error: ['lỗi mạng khi tải trang', 'network error while loading page'],
    response_too_large: ['phản hồi quá lớn', 'response too large'],
    context_changed: ['đã đổi tài khoản đang xem', 'account changed'],
    cancelled: ['request đã bị dừng', 'request was cancelled'],
    no_new_reels: ['hai trang liên tiếp không có Reel mới', 'two pages without new Reels']
  };
  return (labels[reason || 'checking'] || labels.checking)[language === 'vi' ? 0 : 1];
}

export function scanProgressStatus(message: ScanUpdate, platform: ScanPlatform, count: number): LocalizedStatus {
  const d = message.diagnostics;
  const detailVi = d ? ` · ${d.fromBrowser} từ ${platform === 'tiktok' ? 'TikTok' : 'Facebook'} · views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, ngày ${d.withDates}${platform === 'facebook' ? ` · tự tải: ${paginationLabel(d.paginationReason, d.paginationHttpStatus, 'vi')}` : ''}` : '';
  const detailEn = d ? ` · ${d.fromBrowser} from ${platform === 'tiktok' ? 'TikTok' : 'Facebook'} · views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, dates ${d.withDates}${platform === 'facebook' ? ` · page loading: ${paginationLabel(d.paginationReason, d.paginationHttpStatus, 'en')}` : ''}` : '';
  const effortVi = platform === 'facebook' ? `${message.step} bước (${d?.pagesFetched ?? 0} trang tự tải, ${d?.scrolls ?? 0} lần cuộn)` : `${message.step} lần cuộn`;
  const effortEn = platform === 'facebook' ? `${message.step} steps (${d?.pagesFetched ?? 0} pages requested, ${d?.scrolls ?? 0} scrolls)` : `${message.step} scrolls`;
  return {
    vi: `Đang quét: ${count} video nhận diện · ${effortVi}${detailVi}.`,
    en: `Scanning: ${count} videos found · ${effortEn}${detailEn}.`
  };
}

export function scanFinishedStatus(message: ScanUpdate, platform: ScanPlatform, count: number, initialCount: number, inBatch: boolean): LocalizedStatus {
  const d = message.diagnostics;
  const initialVi = platform === 'facebook' && !inBatch ? ` Trước tải lại: ${initialCount} Reel.` : '';
  const initialEn = platform === 'facebook' && !inBatch ? ` Before reload: ${initialCount} Reels.` : '';
  const paginationVi = platform === 'facebook' ? ` ${d?.pagesFetched ?? 0} trang tự tải, ${d?.scrolls ?? 0} lần cuộn; tự tải: ${paginationLabel(d?.paginationReason, d?.paginationHttpStatus, 'vi')}.` : '';
  const paginationEn = platform === 'facebook' ? ` ${d?.pagesFetched ?? 0} pages requested, ${d?.scrolls ?? 0} scrolls; page loading: ${paginationLabel(d?.paginationReason, d?.paginationHttpStatus, 'en')}.` : '';
  const detailVi = d ? `${initialVi} Bước cuối: ${d.links} liên kết ứng viên, ${d.fromBrowser} video từ ${platform === 'tiktok' ? 'TikTok' : 'Facebook'}; views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, ngày ${d.withDates}.${paginationVi}` : initialVi;
  const detailEn = d ? `${initialEn} Final step: ${d.links} candidate links, ${d.fromBrowser} videos from ${platform === 'tiktok' ? 'TikTok' : 'Facebook'}; views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, dates ${d.withDates}.${paginationEn}` : initialEn;
  return {
    vi: `${message.phase === 'error' ? 'Quét lỗi' : 'Đã quét'}: ${count} video nhận diện.${detailVi} ${message.reason} Kết quả chỉ phản ánh phần đã quét.`,
    en: `${message.phase === 'error' ? 'Scan failed' : 'Scan complete'}: ${count} videos found.${detailEn} ${translateError(message.reason, 'en')} Results cover only content reached during the scan.`
  };
}
