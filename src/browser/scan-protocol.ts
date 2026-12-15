import type { VisibleReel } from '../facebook/extract';
import type { ScanLimit } from './scan-limit';

export type ScanCommand =
  | { type: 'FFB_START'; scanId: string; maxSteps: ScanLimit }
  | { type: 'FFB_STOP'; scanId: string }
  | { type: 'FFB_SNAPSHOT' };

export interface ScanDiagnostics {
  links: number;
  recognized: number;
  withViews: number;
  withLikes: number;
  withComments: number;
  withShares: number;
  withDates: number;
  fromBrowser: number;
  scrollTop: number;
  scrollHeight: number;
  pagesFetched?: number;
  scrolls?: number;
  paginationReason?: string;
  paginationHttpStatus?: number;
}

export interface ScanUpdate {
  type: 'FFB_SCAN_UPDATE';
  scanId: string;
  phase: 'progress' | 'heartbeat' | 'done' | 'error';
  reels: VisibleReel[];
  step: number;
  reason: string;
  diagnostics?: ScanDiagnostics;
}
