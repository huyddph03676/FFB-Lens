import { describe, expect, it } from 'vitest';
import { paginationLabel, scanFinishedStatus, scanProgressStatus } from './scan-status';
import type { ScanUpdate } from './scan-protocol';

const message: ScanUpdate = {
  type: 'FFB_SCAN_UPDATE', scanId: 'test', phase: 'progress', reels: [], step: 4, reason: '',
  diagnostics: {
    links: 12, recognized: 10, withViews: 10, withLikes: 8, withComments: 8,
    withShares: 7, withDates: 8, fromBrowser: 8, scrollTop: 100, scrollHeight: 900,
    pagesFetched: 2, scrolls: 2, paginationReason: 'active', paginationHttpStatus: 0
  }
};

describe('scan status text', () => {
  it('shows Facebook progress with loaded pages and metric coverage', () => {
    const status = scanProgressStatus(message, 'facebook', 10);
    expect(status.vi).toContain('4 bước (2 trang tự tải, 2 lần cuộn)');
    expect(status.vi).toContain('likes 8, comments 8, shares 7, ngày 8');
    expect(status.en).toContain('4 steps (2 pages requested, 2 scrolls)');
  });

  it('shows a TikTok scan as scrolls without Facebook pagination', () => {
    const status = scanProgressStatus(message, 'tiktok', 10);
    expect(status.vi).toContain('4 lần cuộn');
    expect(status.vi).not.toContain('tự tải');
  });

  it('reports final Facebook coverage and translates known reasons', () => {
    const status = scanFinishedStatus({ ...message, phase: 'done', reason: 'Facebook báo đã hết danh sách Reel.' }, 'facebook', 10, 6, false);
    expect(status.vi).toContain('Trước tải lại: 6 Reel.');
    expect(status.vi).toContain('Bước cuối: 12 liên kết ứng viên');
    expect(status.en).toContain('Facebook reported the end of the Reel list.');
    expect(paginationLabel('http_error', 429, 'vi')).toBe('Facebook trả HTTP 429');
  });
});
