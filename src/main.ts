import './style.css';
import { toCsv } from './data/csv';
import { accountDisplayLabel, dedupe, distinctAccountLabels, filterAndRank, filterReels, outlierBaselines, pageKey, reelOutlierScore, removeAccountReels, summarize } from './data/engine';
import { markVideoIdsUsed, readDeletionBackup, readGroups, readReels, readUsedVideoIds, restoreDeletionBackup, toggleVideoUsed, updateReels, writeGroups } from './data/db';
import { moveGroupMember, namedGroup, orderedGroupAccounts, placeGroupMember, renameGroup, setGroupMember, type AccountGroup } from './data/groups';
import { browserVisibleBatch, csvFileSource, ingestSourceBatch, tiktokVisibleBatch } from './data/sources';
import { toXlsx } from './data/xlsx';
import { selectExportReels, type ExportScope } from './data/export-scope';
import { filterByUsage, usedVideoCount, type UsageFilter } from './data/usage';
import { reelIdentity } from './data/normalize';
import { mergeSavedReelMetrics } from './data/reel-refresh';
import { pageContextFromTab } from './data/account-context';
import { isReelsTab, reelIdFromUrl, type VisibleReel } from './facebook/extract';
import { readCoverFromOpenReel, type ReelCover } from './facebook/cover';
import { readReelMetricsFromOpenTab, type ReelMetricsSnapshot } from './facebook/detail';
import { facebookReelsContext } from './facebook/context';
import { isDisplayAccountName } from './facebook/name';
import { tiktokProfileContext } from './tiktok/context';
import { englishUi, translateError, type Language } from './i18n';
import type { DateRange, Filters, Reel, SortKey } from './types';
import { activeBrowserTab, readableActiveTab } from './browser/active-tab';
import { batchAccounts, type BatchAccount, type ScanPlatform } from './browser/batch-accounts';
import { parseScanLimit, type ScanLimit } from './browser/scan-limit';
import { createScanBuffer, type ScanBuffer } from './browser/scan-buffer';

declare const chrome: {
  tabs?: {
    query(queryInfo: { active: boolean; currentWindow?: boolean; lastFocusedWindow?: boolean }): Promise<Array<{ id?: number; url?: string }>>;
    create(options: { active: boolean; url?: string }): Promise<{ id?: number }>;
    update(tabId: number, options: { url: string }): Promise<unknown>;
    remove(tabId: number): Promise<void>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    reload(tabId: number): Promise<void>;
    onUpdated: {
      addListener(listener: (tabId: number, changeInfo: { status?: string }) => void): void;
      removeListener(listener: (tabId: number, changeInfo: { status?: string }) => void): void;
    };
  };
  scripting?: {
    executeScript(options: { target: { tabId: number }; files: string[] }): Promise<Array<{ result?: unknown }>>;
    executeScript(options: { target: { tabId: number }; func: typeof readCoverFromOpenReel }): Promise<Array<{ result?: ReelCover | null }>>;
    executeScript(options: { target: { tabId: number }; func: typeof readReelMetricsFromOpenTab }): Promise<Array<{ result?: ReelMetricsSnapshot | null }>>;
    getRegisteredContentScripts(options: { ids: string[] }): Promise<Array<{ id: string }>>;
    registerContentScripts(scripts: Array<{ id: string; js: string[]; matches: string[]; runAt: 'document_start'; world: 'MAIN'; persistAcrossSessions: boolean }>): Promise<void>;
  };
  permissions?: { request(options: { origins: string[] }): Promise<boolean> };
  runtime?: { onMessage: { addListener(listener: (message: ScanUpdate, sender: { tab?: { id?: number } }) => void): void } };
} | undefined;

interface ScanUpdate {
  type: 'FFB_SCAN_UPDATE';
  scanId: string;
  phase: 'progress' | 'heartbeat' | 'done' | 'error';
  reels: VisibleReel[];
  step: number;
  reason: string;
  diagnostics?: { links: number; recognized: number; withViews: number; withLikes: number; withComments: number; withShares: number; withDates: number; fromBrowser: number; scrollTop: number; scrollHeight: number; pagesFetched?: number; scrolls?: number; paginationReason?: string; paginationHttpStatus?: number };
}

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="masthead">
    <div class="brand"><div class="brand-mark">◈</div><div><strong>FFB Lens</strong><span>REELS &amp; VIDEOS ANALYZER</span></div></div>
    <div class="masthead-actions"><label class="language-control" for="language-select"><span>Ngôn ngữ</span><select id="language-select" aria-label="Ngôn ngữ"><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label><div class="local-badge"><span class="dot"></span> Dữ liệu trên máy</div></div>
  </header>
  <main>
    <section class="hero">
      <div class="eyebrow">FACEBOOK REELS / TIKTOK VIDEOS</div>
      <h1>Phân tích video<br><em>ngay trên trang.</em></h1>
      <p>Mở mục Reels Facebook hoặc hồ sơ TikTok, bấm Quét để tải và xếp hạng video.</p>
    </section>
    <section class="import-card page-workspace">
      <details class="section-panel disclosure" data-panel="workspace" open>
      <summary class="section-head"><div><div class="eyebrow">01 / TÀI KHOẢN ĐANG XEM</div><h2>Quét video</h2></div></summary>
      <label class="field-label" for="page-url">URL tài khoản Facebook hoặc TikTok</label>
      <input id="page-url" type="url" placeholder="https://www.tiktok.com/@username" spellcheck="false" />
      <div class="page-actions"><button id="detect-page" class="button ghost" type="button">Nhận tài khoản từ tab</button><a id="open-page" class="button ghost" target="_blank" rel="noopener noreferrer" hidden>Mở mục Reels ↗</a></div>
      <p id="page-status" class="field-help">Mở mục Reels Facebook hoặc hồ sơ TikTok rồi bấm biểu tượng FFB Lens.</p>
      <div class="scan-controls"><label class="control"><span>PHẠM VI QUÉT</span><select id="scan-steps"><option value="10">10 bước</option><option value="30" selected>30 bước</option><option value="60">60 bước</option><option value="100">100 bước</option><option value="all">Đến khi hết video</option></select></label><button id="scan-start" class="button primary" type="button">Quét video trên tab</button><button id="scan-stop" class="button ghost" type="button" disabled>Dừng</button></div>
      <p class="field-help">Chế độ đến hết tự dừng khi danh sách kết thúc; giới hạn an toàn 1.500 video hoặc 30 phút mỗi tài khoản. Áp dụng cả quét lại danh sách.</p>
      <div id="scan-status" class="scan-status" role="status" aria-live="polite">Chưa quét. Chrome sẽ hỏi quyền đọc Facebook hoặc TikTok khi bạn bấm Quét lần đầu.</div>
      <details class="cover-card disclosure" data-panel="cover">
        <summary>Ảnh bìa Reel đang mở</summary>
        <p>Đang xem một Reel Facebook? Lấy URL ảnh bìa được tải trên tab đó.</p>
        <button id="cover-get" class="button ghost" type="button">Lấy link ảnh bìa từ tab</button>
        <div id="cover-result" hidden>
          <label class="control" for="cover-url"><span>LINK ẢNH BÌA</span><input id="cover-url" type="url" readonly /></label>
          <div class="cover-actions"><button id="cover-copy" class="button ghost" type="button">Sao chép link</button><a id="cover-open" class="button ghost" target="_blank" rel="noopener noreferrer">Mở ảnh ↗</a></div>
        </div>
        <p id="cover-status" class="field-help" role="status" aria-live="polite"></p>
      </details>
      <details class="batch-scan disclosure" data-panel="batch">
        <summary>Quét lại danh sách tài khoản</summary>
        <p class="batch-description">Quét lần lượt các tài khoản đã lưu trên nền tảng bạn chọn.</p>
        <div class="batch-controls"><label class="control"><span>NỀN TẢNG</span><select id="batch-platform"><option value="facebook">Facebook</option><option value="tiktok">TikTok</option></select></label><label class="control batch-group-control"><span>NHÓM</span><select id="batch-group"><option value="">Tất cả nhóm</option></select></label><button id="batch-start" class="button ghost" type="button">Quét tất cả</button><button id="batch-stop" class="button ghost" type="button" disabled>Dừng</button></div>
        <p id="batch-coverage" class="field-help"></p>
        <div id="batch-status" class="batch-status" role="status" aria-live="polite"></div>
        <ol id="batch-log" class="batch-log"></ol>
      </details>
      <details class="account-groups disclosure" data-panel="groups">
        <summary>Nhóm tài khoản</summary>
        <p class="group-help">Tạo nhóm để gom các tài khoản đã lưu. Một tài khoản có thể thuộc nhiều nhóm. Kéo biểu tượng ⋮⋮ hoặc dùng ↑ ↓ để đổi thứ tự.</p>
        <form id="group-create-form" class="group-create"><label class="control"><span>TÊN NHÓM MỚI</span><input id="group-name" maxlength="60" placeholder="Ví dụ: Đối thủ" required /></label><button id="group-create" class="button ghost" type="submit">Tạo nhóm</button></form>
        <div id="group-manage" hidden>
          <label class="control"><span>CHỌN NHÓM</span><select id="group-manage-select"><option value="">Chọn nhóm</option></select></label>
          <div class="group-actions"><button id="group-rename" class="button ghost" type="button">Đổi tên</button><button id="group-delete" class="button ghost" type="button">Xóa nhóm</button></div>
          <div class="group-add"><label class="control"><span>THÊM TÀI KHOẢN</span><select id="group-account-select"><option value="">Chọn tài khoản</option></select></label><button id="group-add" class="button ghost" type="button">Thêm</button></div>
          <ul id="group-members" class="group-members"></ul>
        </div>
        <p id="group-status" class="field-help" role="status" aria-live="polite"></p>
      </details>
      <p class="field-help">Số liệu có thể được làm tròn. Chỉ số không hiển thị sẽ để trống; kết quả là Top video đã đọc, không phải toàn bộ lịch sử tài khoản.</p>
      <details class="secondary-import disclosure" data-panel="import"><summary>Nhập dữ liệu hoặc xem mẫu</summary><div class="import-actions"><button id="import-button" class="button ghost" type="button">Nhập CSV</button><button id="sample-button" class="button ghost" type="button">Xem dữ liệu mẫu</button><input id="file-input" type="file" accept=".csv,text/csv,text/plain" hidden /></div></details>
      <div id="notice" class="notice" role="status" aria-live="polite"></div>
      </details>
    </section>
    <section class="insights" aria-label="Tổng quan">
      <details class="section-panel disclosure" data-panel="insights" open>
      <summary class="section-head compact"><div><div class="eyebrow">02 / TỔNG QUAN</div><h2>Tập dữ liệu hiện tại</h2></div></summary>
      <div class="stats-grid">
        <div class="stat"><span>VIDEOS</span><strong id="stat-count">—</strong><small>Sau bộ lọc</small></div>
        <div class="stat"><span>TỔNG LƯỢT XEM</span><strong id="stat-views">—</strong><small>Có dữ liệu views</small></div>
        <div class="stat"><span>TRUNG VỊ VIEWS</span><strong id="stat-median">—</strong><small id="stat-coverage">—</small></div>
        <div class="stat"><span>TB VIEWS</span><strong id="stat-mean">—</strong><small>Trên Reel có views</small></div>
        <div class="stat"><span>MAX VIEWS</span><strong id="stat-max">—</strong><small>Trong tập đã lọc</small></div>
        <div class="stat"><span>CÓ NGÀY ĐĂNG</span><strong id="stat-dates">—</strong><small id="stat-date-coverage">—</small></div>
      </div>
      <div id="highlight" class="highlight" hidden><div><span>VIDEO NỔI BẬT NHẤT THEO VIEWS</span><strong id="highlight-title"></strong></div><a id="highlight-link" target="_blank" rel="noopener noreferrer">Mở video ↗</a></div>
      </details>
    </section>
    <section class="results">
      <details class="section-panel disclosure" data-panel="results" open>
      <summary class="section-head"><div><div class="eyebrow">03 / BẢNG XẾP HẠNG</div><h2>Danh sách video</h2></div><span id="result-count" class="result-count">0 kết quả</span></summary>
      <div class="scope-note">Xếp hạng phản ánh video đã quét hoặc nhập. Phạm vi quét có giới hạn và có thể thiếu video hoặc chỉ số.</div>
      <div class="filter-grid">
        <label class="control wide"><span>TÌM KIẾM</span><input id="query" type="search" placeholder="Caption, Page, URL..." /></label>
        <label class="control"><span>CHỌN TOP THEO</span><select id="sort"><option value="views">Nhiều lượt xem</option><option value="likes">Nhiều lượt thích</option><option value="comments">Nhiều bình luận</option><option value="shares">Nhiều chia sẻ</option><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option></select></label>
        <label class="control"><span>THỜI GIAN</span><select id="range"><option value="all">Tất cả dữ liệu</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="90">90 ngày</option><option value="custom">Tùy chỉnh</option></select></label>
        <label class="control"><span>TOP</span><select id="top"><option>10</option><option>20</option><option>50</option><option>100</option></select></label>
      </div>
      <div class="sort-stages">
        <label class="control"><span>XẾP LẠI TOP THEO</span><select id="sort-within-top"><option value="">Không dùng</option></select></label>
        <label class="control"><span>PHÁ HÒA THEO</span><select id="sort-tie-breaker"><option value="">Không dùng</option></select></label>
        <p class="field-help">Bước 1: lấy Top theo tiêu chí đầu. Bước 2: xếp lại chỉ các video trong Top. Tiêu chí phá hòa chỉ dùng khi giá trị bước 2 bằng nhau.</p>
      </div>
      <div id="date-controls" class="date-controls" hidden><label>Từ ngày<input id="from" type="date" /></label><label>Đến ngày<input id="to" type="date" /></label></div>
      <details class="filter-disclosure disclosure" data-panel="advanced-filters" open>
      <summary>Bộ lọc nâng cao <span id="advanced-active" class="filter-active" hidden></span></summary>
      <div class="advanced-filters">
        <label class="control"><span>NHÓM TÀI KHOẢN</span><select id="group-filter"><option value="">Tất cả nhóm</option></select></label>
        <label class="control"><span>TÀI KHOẢN</span><select id="page-filter"><option value="">Tất cả tài khoản</option></select></label>
        <label class="control"><span>NGUỒN DỮ LIỆU</span><select id="source-filter"><option value="">Tất cả nguồn</option></select></label>
        <label class="control"><span>TRẠNG THÁI SỬ DỤNG</span><select id="usage-filter"><option value="">Tất cả video</option><option value="unused">Chưa dùng</option><option value="used">Đã dùng</option></select></label>
        <label class="control"><span>VIEWS TỐI THIỂU</span><input id="min-views" type="number" min="0" step="1" placeholder="Không giới hạn" /></label>
      </div>
      </details>
      <div id="scope-detail" class="scope-detail"></div>
      <div class="baseline-note">Outlier = views ÷ trung vị views của cùng tài khoản trong kỳ đã chọn. Cần ít nhất 5 video có views và trung vị &gt; 0. Tìm kiếm, nguồn, ngưỡng views và Top không đổi nhóm so sánh.</div>
      <div class="export-panel">
        <div class="export-controls">
          <label class="control"><span>PHẠM VI XUẤT</span><select id="export-scope"><option value="visible">Bảng hiện tại (Top)</option><option value="all">Tất cả video đã lưu</option><option value="group">Một nhóm tài khoản</option><option value="account">Một tài khoản</option></select></label>
          <label id="export-target-control" class="control" hidden><span id="export-target-label">CHỌN NHÓM</span><select id="export-target"></select></label>
        </div>
        <p id="export-coverage" class="export-coverage"></p>
        <div class="export-actions"><button id="csv-button" class="button ghost" disabled>↓ CSV</button><button id="xlsx-button" class="button ghost" disabled>↓ XLSX</button></div>
      </div>
      <div class="toolbar"><span id="data-count">0 video đã lưu</span><div><button id="restore-deletion-button" class="text-button" hidden>Khôi phục lần xóa gần nhất</button><button id="delete-account-button" class="text-button danger" disabled>Xóa video của tài khoản</button></div></div>
      <p id="delete-scope" class="field-help">Chọn một tài khoản để xóa riêng video của tài khoản đó.</p>
      <div id="list" class="reel-list"></div>
      </details>
    </section>
    <footer>FFB LENS <span>·</span> LOCAL FIRST <span>·</span> <a id="privacy-link" href="./privacy.html" target="_blank" rel="noopener noreferrer">QUYỀN RIÊNG TƯ</a></footer>
  </main>`;

for (const id of ['sort-within-top', 'sort-tie-breaker']) {
  const select = document.getElementById(id) as HTMLSelectElement;
  for (const option of Array.from((document.getElementById('sort') as HTMLSelectElement).options)) select.add(option.cloneNode(true) as HTMLOptionElement);
}
for (const panel of Array.from(app.querySelectorAll<HTMLDetailsElement>('details[data-panel]'))) {
  const key = `ffb-lens-panel-${panel.dataset.panel}`;
  const saved = localStorage.getItem(key);
  if (saved !== null) panel.open = saved === 'open';
  panel.addEventListener('toggle', () => localStorage.setItem(key, panel.open ? 'open' : 'closed'));
}
if (localStorage.getItem('ffb-lens-batch-platform') === 'tiktok') (document.getElementById('batch-platform') as HTMLSelectElement).value = 'tiktok';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let language: Language = localStorage.getItem('ffb-lens-language') === 'en' ? 'en' : 'vi';
let numberFormat = new Intl.NumberFormat(language === 'en' ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 });
let compactFormat = new Intl.NumberFormat(language === 'en' ? 'en-US' : 'vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const t = (vi: string, en: string): string => language === 'en' ? en : vi;
const staticText: Array<{ node: Text; vi: string }> = [];
const staticAttributes: Array<{ node: Element; name: string; vi: string }> = [];
const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
while (walker.nextNode()) {
  const node = walker.currentNode as Text;
  const vi = node.nodeValue?.trim() || '';
  if (englishUi[vi]) staticText.push({ node, vi });
}
for (const node of Array.from(app.querySelectorAll('*'))) {
  for (const name of ['placeholder', 'title', 'aria-label']) {
    const vi = node.getAttribute(name);
    if (vi && englishUi[vi]) staticAttributes.push({ node, name, vi });
  }
}
let scanStatus = {
  vi: 'Chưa quét. Chrome sẽ hỏi quyền đọc Facebook hoặc TikTok khi bạn bấm Quét lần đầu.',
  en: 'No scan yet. Chrome will ask for Facebook or TikTok access on the first scan.'
};
let lastNotice: { vi: string; en: string; error: boolean } | null = null;
function setScanStatus(vi: string, en: string) {
  scanStatus = { vi, en };
  el('scan-status').textContent = t(vi, en);
}
function applyLanguage(next: Language) {
  language = next;
  localStorage.setItem('ffb-lens-language', next);
  document.documentElement.lang = next;
  el<HTMLSelectElement>('language-select').value = next;
  for (const { node, vi } of staticText) {
    const current = node.nodeValue || '';
    node.nodeValue = current.replace(current.trim(), next === 'en' ? englishUi[vi] : vi);
  }
  for (const { node, name, vi } of staticAttributes) node.setAttribute(name, next === 'en' ? englishUi[vi] : vi);
  el<HTMLAnchorElement>('privacy-link').href = next === 'en' ? './privacy-en.html' : './privacy.html';
  numberFormat = new Intl.NumberFormat(next === 'en' ? 'en-US' : 'vi-VN', { maximumFractionDigits: 1 });
  compactFormat = new Intl.NumberFormat(next === 'en' ? 'en-US' : 'vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
  refreshFilterOptions();
  render();
  updatePageContext();
  el('scan-status').textContent = t(scanStatus.vi, scanStatus.en);
  el('cover-status').textContent = t(coverStatus.vi, coverStatus.en);
  el('group-status').textContent = t(groupStatus.vi, groupStatus.en);
  renderBatchMessages();
  if (lastNotice) notice(lastNotice.vi, lastNotice.error, lastNotice.en);
}
let allReels: Reel[] = [];
let usedVideoIds = new Set<string>();
const usageBusy = new Set<string>();
let refreshingReelKey: string | null = null;
const reelRefreshStatus = new Map<string, { vi: string; en: string; error: boolean }>();
let deletionBackupCount = 0;
let accountGroups: AccountGroup[] = [];
let groupBusy = false;
let draggedGroupMember: { groupId: string; key: string } | null = null;
let renderedGroupId = '';
let groupStatus = { vi: '', en: '' };
let visibleReels: Reel[] = [];
let visibleScores: (number | null)[] = [];
interface ScanOutcome { ok: boolean; count: number; reason: string }
interface ScanSession {
  id: string;
  tabId: number;
  pageUrl: string;
  platform: ScanPlatform;
  initialCount: number;
  seen: Set<string>;
  lastUpdate: number;
  ingestError: string;
  buffer: ScanBuffer<VisibleReel>;
  finish: (result: ScanOutcome) => void;
}
interface BatchRun {
  platform: ScanPlatform;
  total: number;
  completed: number;
  succeeded: number;
  failed: number;
  stopRequested: boolean;
  tabId: number | null;
  navigation: AbortController | null;
}
let activeScan: ScanSession | null = null;
let batchRun: BatchRun | null = null;
let scanStarting = false;
let scanFinalizing = false;
let deletingAccount = false;
let batchStatus = { vi: '', en: '' };
let coverStatus = { vi: '', en: '' };
let coverBusy = false;
const batchLog: Array<{ vi: string; en: string; failed: boolean }> = [];

function notice(message: string, error = false, english = translateError(message, 'en')) {
  lastNotice = { vi: message, en: english, error };
  const box = el<HTMLDivElement>('notice');
  box.textContent = t(message, english);
  box.className = `notice ${error ? 'error' : 'success'}`;
}

function setCoverStatus(vi: string, en: string) {
  coverStatus = { vi, en };
  el('cover-status').textContent = t(vi, en);
}

function renderBatchMessages() {
  el('batch-status').textContent = t(batchStatus.vi, batchStatus.en);
  const list = el<HTMLOListElement>('batch-log');
  list.replaceChildren();
  for (const item of batchLog) {
    const row = document.createElement('li');
    row.textContent = t(item.vi, item.en);
    if (item.failed) row.className = 'failed';
    list.append(row);
  }
}

function setBatchStatus(vi: string, en: string) {
  batchStatus = { vi, en };
  renderBatchMessages();
}

function batchAccountList(): BatchAccount[] {
  const selected = accountGroups.find(group => group.id === el<HTMLSelectElement>('batch-group').value);
  return batchAccounts(allReels, el<HTMLSelectElement>('batch-platform').value as ScanPlatform,
    selected ? new Set(selected.accountKeys) : undefined, selected?.accountKeys);
}

function updateBatchCoverage() {
  const platform = el<HTMLSelectElement>('batch-platform').value;
  const count = batchAccountList().length;
  el('batch-coverage').textContent = t(
    `${count} tài khoản ${platform === 'facebook' ? 'Facebook' : 'TikTok'} có URL để quét. Mỗi lần chỉ mở một tab; hãy giữ bảng điều khiển này mở.`,
    `${count} ${platform === 'facebook' ? 'Facebook' : 'TikTok'} accounts have scannable URLs. One tab opens at a time; keep this panel open.`
  );
  el<HTMLButtonElement>('batch-start').disabled = !count || !!batchRun || !!activeScan || scanStarting || scanFinalizing || deletingAccount || coverBusy || groupBusy || !!refreshingReelKey;
}

function validPageContext(): string | null {
  const raw = el<HTMLInputElement>('page-url').value.trim();
  if (!raw) return '';
  return pageContextFromTab(raw);
}

let lastRecognizedAccountUrl = '';

function resetFiltersForNewAccount() {
  const defaults: Record<string, string> = {
    query: '', sort: 'views', 'sort-within-top': '', 'sort-tie-breaker': '',
    range: 'all', top: '10', from: '', to: '', 'group-filter': '',
    'page-filter': '', 'source-filter': '', 'usage-filter': '', 'min-views': '', 'batch-group': '',
    'export-scope': 'visible', 'export-target': ''
  };
  if (!Object.entries(defaults).some(([id, value]) => el<HTMLInputElement | HTMLSelectElement>(id).value !== value)) return;
  for (const [id, value] of Object.entries(defaults)) el<HTMLInputElement | HTMLSelectElement>(id).value = value;
  el('date-controls').hidden = true;
  syncSortStages();
  refreshVideoAccountFilterOptions();
  refreshExportOptions();
  updateBatchCoverage();
  render();
}

function handleManualAccountUrlInput() {
  const accountUrl = validPageContext();
  if (accountUrl && accountUrl !== lastRecognizedAccountUrl) resetFiltersForNewAccount();
  updatePageContext();
}

function updatePageContext() {
  const pageUrl = validPageContext();
  if (pageUrl) lastRecognizedAccountUrl = pageUrl;
  const status = el('page-status');
  const link = el<HTMLAnchorElement>('open-page');
  if (pageUrl) {
    const context = facebookReelsContext(pageUrl) || tiktokProfileContext(pageUrl)!;
    const label = accountDisplayLabel(`url:${pageUrl}`, allReels.find(reel => pageKey(reel) === `url:${pageUrl}` && isDisplayAccountName(reel.page_name, pageUrl))?.page_name || context.label);
    status.textContent = t(`Tài khoản: ${label}. Bấm Quét khi tab đang mở ${'reelsUrl' in context ? 'mục Reels' : 'hồ sơ TikTok'}.`, `Account: ${label}. Click Scan when the tab shows ${'reelsUrl' in context ? 'Reels' : 'the TikTok profile'}.`);
    link.href = 'reelsUrl' in context ? context.reelsUrl : context.videosUrl;
    link.textContent = t('reelsUrl' in context ? 'Mở mục Reels ↗' : 'Mở hồ sơ TikTok ↗', 'reelsUrl' in context ? 'Open Reels tab ↗' : 'Open TikTok profile ↗');
    link.hidden = false;
  } else {
    status.textContent = pageUrl === null
      ? t('URL này không phải tài khoản Facebook hoặc hồ sơ TikTok hợp lệ.', 'This is not a valid Facebook account or TikTok profile URL.')
      : el<HTMLSelectElement>('page-filter').value.startsWith('name:')
        ? t('Tài khoản đã chọn chưa có URL trong dữ liệu đã lưu.', 'The selected account has no URL in the saved data.')
        : t('Mở mục Reels Facebook hoặc hồ sơ TikTok rồi bấm biểu tượng FFB Lens.', 'Open Facebook Reels or a TikTok profile and click FFB Lens.');
    link.hidden = true;
  }
}

function updateUrlFromAccountFilter() {
  const selected = el<HTMLSelectElement>('page-filter').value;
  el<HTMLInputElement>('page-url').value = selected.startsWith('url:') ? selected.slice(4) : '';
  updatePageContext();
}

async function detectActivePage(silent = false) {
  try {
    if (typeof chrome === 'undefined' || !chrome.tabs) throw new Error('Chức năng này chỉ hoạt động trong Chrome Extension.');
    const tab = silent ? await activeBrowserTab(chrome.tabs) : (await readableActiveTab(chrome.tabs, chrome.permissions)).tab;
    const pageUrl = pageContextFromTab(tab?.url || '');
    if (!pageUrl) throw new Error('Hãy mở mục Reels Facebook hoặc hồ sơ TikTok rồi bấm lại biểu tượng addon.');
    el<HTMLInputElement>('page-url').value = pageUrl;
    updatePageContext();
    const option = Array.from(el<HTMLSelectElement>('page-filter').options).find(item => item.value === `url:${pageUrl}`);
    if (option) { el<HTMLSelectElement>('page-filter').value = option.value; render(); }
  } catch (error) { if (!silent) notice(error instanceof Error ? error.message : 'Không thể nhận diện Page.', true); }
}

async function getOpenReelCover() {
  if (coverBusy || batchRun || activeScan || scanStarting || scanFinalizing) return;
  coverBusy = true;
  el('cover-result').hidden = true;
  el<HTMLInputElement>('cover-url').value = '';
  setCoverStatus('Đang tìm ảnh bìa trên Reel đang mở…', 'Finding the cover image on the open Reel…');
  scanButtons(false);
  try {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting || !chrome.permissions) throw new Error('Tính năng này chỉ hoạt động trong Chrome Extension.');
    const { tab, grantedAll } = await readableActiveTab(chrome.tabs, chrome.permissions);
    const reelId = reelIdFromUrl(tab.url || '');
    if (!tab.id || !reelId) throw new Error('Hãy mở một Reel Facebook rồi bấm lại nút lấy ảnh bìa.');
    const granted = grantedAll || await chrome.permissions.request({ origins: ['https://*.facebook.com/*'] });
    if (!granted) throw new Error('Chrome chưa được cấp quyền đọc tab Facebook.');
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readCoverFromOpenReel });
    const cover = injection?.result;
    if (!cover || cover.reelId !== reelId) throw new Error('Không tìm thấy ảnh bìa của Reel đang mở. Hãy đợi Reel tải xong rồi thử lại.');
    const url = new URL(cover.url);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('URL ảnh bìa không hợp lệ.');
    el<HTMLInputElement>('cover-url').value = url.href;
    el<HTMLAnchorElement>('cover-open').href = url.href;
    el('cover-result').hidden = false;
    if (cover.source === 'metadata') setCoverStatus('Đã lấy ảnh preview của trang. Hãy mở ảnh để kiểm tra, nhất là khi vừa chuyển sang Reel khác.', 'Page preview found. Open the image to verify it, especially after switching Reels.');
    else setCoverStatus('Đã lấy link ảnh bìa. Bạn có thể sao chép hoặc mở ảnh.', 'Cover image link found. You can copy or open it.');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không thể lấy link ảnh bìa.';
    setCoverStatus(message, translateError(message, 'en'));
  } finally { coverBusy = false; scanButtons(false); }
}

async function copyCoverUrl() {
  const input = el<HTMLInputElement>('cover-url');
  if (!input.value) return;
  try {
    await navigator.clipboard.writeText(input.value);
    setCoverStatus('Đã sao chép link ảnh bìa.', 'Cover image link copied.');
  } catch {
    input.focus();
    input.select();
    setCoverStatus('Không thể sao chép tự động. Hãy nhấn Ctrl+C để sao chép link đã chọn.', 'Could not copy automatically. Press Ctrl+C to copy the selected link.');
  }
}

function scanButtons(running: boolean) {
  const busy = running || !!activeScan || scanStarting || scanFinalizing || !!batchRun || deletingAccount || coverBusy || groupBusy || !!refreshingReelKey;
  el<HTMLButtonElement>('scan-start').disabled = busy;
  el<HTMLButtonElement>('scan-stop').disabled = !activeScan || !!batchRun || scanFinalizing;
  el<HTMLButtonElement>('batch-stop').disabled = !batchRun || batchRun.stopRequested;
  el<HTMLSelectElement>('batch-platform').disabled = !!batchRun;
  el<HTMLSelectElement>('batch-group').disabled = !!batchRun;
  el<HTMLSelectElement>('scan-steps').disabled = busy;
  el<HTMLButtonElement>('delete-account-button').disabled = busy || !selectedAccountDeletion();
  el<HTMLButtonElement>('restore-deletion-button').disabled = busy || deletionBackupCount === 0;
  el<HTMLButtonElement>('import-button').disabled = busy;
  el<HTMLButtonElement>('sample-button').disabled = busy;
  el<HTMLButtonElement>('cover-get').disabled = busy;
  for (const button of Array.from(app.querySelectorAll<HTMLButtonElement>('[data-delete-item]'))) button.disabled = busy;
  updateBatchCoverage();
  renderGroupManager();
}

async function reloadAndWait(tabId: number): Promise<void> {
  if (!chrome?.tabs) throw new Error('Không truy cập được tab đang mở.');
  const tabs = chrome.tabs;
  let resolveReady!: () => void;
  let rejectReady!: (reason: Error) => void;
  const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const listener = (updatedId: number, change: { status?: string }) => {
    if (updatedId === tabId && change.status === 'complete') resolveReady();
  };
  tabs.onUpdated.addListener(listener);
  const timeout = setTimeout(() => rejectReady(new Error('Tab tải quá lâu. Hãy đợi nội dung hiện lên rồi quét lại.')), 30_000);
  try {
    await tabs.reload(tabId);
    await ready;
  } finally {
    clearTimeout(timeout);
    tabs.onUpdated.removeListener(listener);
  }
}

async function navigateAndWait(tabId: number, url: string, signal: AbortSignal): Promise<void> {
  if (!chrome?.tabs) throw new Error('Không truy cập được tab vừa mở.');
  const tabs = chrome.tabs;
  let resolveReady!: () => void;
  let rejectReady!: (reason: Error) => void;
  const ready = new Promise<void>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const listener = (updatedId: number, change: { status?: string }) => {
    if (updatedId === tabId && change.status === 'complete') resolveReady();
  };
  const abort = () => rejectReady(new Error('Đã dừng quét hàng loạt.'));
  tabs.onUpdated.addListener(listener);
  signal.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => rejectReady(new Error('Tab tải quá lâu.')), 30_000);
  try {
    if (signal.aborted) throw new Error('Đã dừng quét hàng loạt.');
    await tabs.update(tabId, { url });
    await ready;
  } finally {
    clearTimeout(timeout);
    tabs.onUpdated.removeListener(listener);
    signal.removeEventListener('abort', abort);
  }
}

async function ensureObserver(platform: ScanPlatform) {
  if (!chrome?.scripting) throw new Error('Không thể chuẩn bị bộ đọc dữ liệu trên tab.');
  const origin = platform === 'tiktok' ? 'https://*.tiktok.com/*' : 'https://*.facebook.com/*';
  const observerId = platform === 'tiktok' ? 'ffb-tiktok-observer' : 'ffb-facebook-observer';
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [observerId] });
  if (!registered.length) await chrome.scripting.registerContentScripts([{
    id: observerId, js: [platform === 'tiktok' ? 'tiktok-observer.js' : 'facebook-observer.js'], matches: [origin],
    runAt: 'document_start', world: 'MAIN', persistAcrossSessions: false
  }]);
}

async function runInjectedScan(tabId: number, pageUrl: string, platform: ScanPlatform, maxSteps: ScanLimit, signal?: AbortSignal, initialReels: VisibleReel[] = []): Promise<ScanOutcome> {
  if (!chrome?.tabs || !chrome.scripting) throw new Error('Không thể truy cập tab cần quét.');
  if (signal?.aborted) throw new Error('Đã dừng quét hàng loạt.');
  await chrome.scripting.executeScript({ target: { tabId }, files: [platform === 'tiktok' ? 'tiktok-content.js' : 'content.js'] });
  if (signal?.aborted) throw new Error('Đã dừng quét hàng loạt.');
  let finish!: (result: ScanOutcome) => void;
  const result = new Promise<ScanOutcome>(resolve => { finish = resolve; });
  let scan!: ScanSession;
  const buffer = createScanBuffer<VisibleReel>(reel => reel.reel_id, async reels => {
    const batch = scan.platform === 'tiktok' ? tiktokVisibleBatch(scan.pageUrl, reels) : browserVisibleBatch(scan.pageUrl, reels);
    const result = await ingestSourceBatch(allReels, batch);
    allReels = result.reels;
    scan.ingestError = '';
    refreshFilterOptions();
    el<HTMLSelectElement>('page-filter').value = `url:${scan.pageUrl}`;
    render();
    updatePageContext();
  }, error => {
    scan.ingestError = error instanceof Error ? error.message : 'Không lưu được kết quả quét.';
    setScanStatus(scan.ingestError, translateError(scan.ingestError, 'en'));
  }, 2_000, (previous, incoming) => ({
    ...previous, ...incoming,
    account_name: incoming.account_name || previous.account_name,
    caption: incoming.caption || previous.caption,
    views: incoming.views ?? previous.views,
    likes: incoming.likes ?? previous.likes,
    comments: incoming.comments ?? previous.comments,
    shares: incoming.shares ?? previous.shares,
    published_at: incoming.published_at || previous.published_at
  }));
  scan = { id: crypto.randomUUID(), tabId, pageUrl, platform, initialCount: initialReels.length, seen: new Set<string>(), lastUpdate: Date.now(), ingestError: '', buffer, finish };
  activeScan = scan;
  scanStarting = false;
  el<HTMLInputElement>('page-url').value = pageUrl;
  updatePageContext();
  if (initialReels.length) handleScanUpdate({ type: 'FFB_SCAN_UPDATE', scanId: scan.id, phase: 'progress', reels: initialReels, step: 0, reason: '' }, { tab: { id: tabId } });
  setScanStatus(platform === 'tiktok' ? 'Đang đọc và cuộn tab TikTok…' : `Đang đọc Reel và tải thêm trang trên Facebook…${initialReels.length ? ` Đã giữ ${initialReels.length} Reel trước khi tải lại.` : ''}`,
    platform === 'tiktok' ? 'Reading and scrolling the TikTok tab…' : `Reading Reels and loading more Facebook pages…${initialReels.length ? ` Saved ${initialReels.length} Reels before reload.` : ''}`);
  scanButtons(true);
  try { await chrome.tabs.sendMessage(tabId, { type: 'FFB_START', scanId: scan.id, maxSteps }); }
  catch (error) {
    if (activeScan === scan) activeScan = null;
    await scan.buffer.flush().catch(() => {});
    finish({ ok: false, count: scan.seen.size, reason: error instanceof Error ? error.message : 'Không thể bắt đầu quét.' });
  }
  return result;
}

async function startScan() {
  if (activeScan || scanStarting || scanFinalizing || batchRun || deletingAccount || refreshingReelKey) return;
  scanStarting = true;
  reelRefreshStatus.clear();
  scanButtons(true);
  try {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting || !chrome.permissions) throw new Error('Quét video chỉ hoạt động trong Chrome Extension.');
    const { tab, grantedAll } = await readableActiveTab(chrome.tabs, chrome.permissions);
    const tiktokContext = tiktokProfileContext(tab?.url || '');
    const platform: 'tiktok' | 'facebook' = tiktokContext ? 'tiktok' : 'facebook';
    if (!tab?.id || !tab.url || (!tiktokContext && !isReelsTab(tab.url))) throw new Error('Hãy mở mục Reels Facebook hoặc hồ sơ TikTok rồi bấm biểu tượng addon trên chính tab đó.');
    const pageUrl = pageContextFromTab(tab.url);
    if (!pageUrl) throw new Error('Không nhận diện được tài khoản từ tab đang mở.');
    const origin = platform === 'tiktok' ? 'https://*.tiktok.com/*' : 'https://*.facebook.com/*';
    const granted = grantedAll || await chrome.permissions.request({ origins: [origin] });
    if (!granted) throw new Error('Chrome chưa được cấp quyền đọc tab. Bấm Quét và cho phép để tiếp tục.');
    await ensureObserver(platform);
    let initialReels: VisibleReel[] = [];
    if (platform === 'facebook') {
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
        const snapshot = await chrome.tabs.sendMessage(tab.id, { type: 'FFB_SNAPSHOT' }) as { reels?: VisibleReel[] };
        if (Array.isArray(snapshot?.reels)) initialReels = snapshot.reels.filter(reel => reel && reelIdFromUrl(reel.reel_url) === reel.reel_id);
      } catch { /* Continue with the capture from the reloaded tab. */ }
    }
    setScanStatus(`Đang tải lại tab ${platform === 'tiktok' ? 'TikTok' : 'Reels'} để ghi nhận số liệu…`, `Reloading the ${platform === 'tiktok' ? 'TikTok profile' : 'Reels'} tab to capture metrics…`);
    await reloadAndWait(tab.id);
    const result = await runInjectedScan(tab.id, pageUrl, platform, parseScanLimit(el<HTMLSelectElement>('scan-steps').value), undefined, initialReels);
    if (!result.ok && result.reason) setScanStatus(result.reason, translateError(result.reason, 'en'));
  } catch (error) {
    activeScan = null;
    scanStarting = false;
    scanButtons(false);
    const message = error instanceof Error ? error.message : 'Không thể bắt đầu quét.';
    setScanStatus(message, translateError(message, 'en'));
  } finally { scanButtons(false); }
}

async function stopScan() {
  const scan = activeScan;
  if (!scan || typeof chrome === 'undefined' || !chrome.tabs) return;
  setScanStatus('Đang dừng sau bước quét hiện tại…', 'Stopping after the current scan step…');
  try { await chrome.tabs.sendMessage(scan.tabId, { type: 'FFB_STOP', scanId: scan.id }); }
  catch {
    activeScan = null;
    scanFinalizing = true;
    void scan.buffer.flush().catch(() => {}).finally(() => {
      scanFinalizing = false;
      scanButtons(false);
      scan.finish({ ok: false, count: scan.seen.size, reason: 'Không thể dừng tab đang quét.' });
    });
    scanButtons(false);
  }
}

async function startBatchScan() {
  if (batchRun || activeScan || scanStarting || scanFinalizing || deletingAccount || groupBusy || refreshingReelKey) return;
  const platform = el<HTMLSelectElement>('batch-platform').value as ScanPlatform;
  const accounts = batchAccountList();
  if (!accounts.length) {
    setBatchStatus('Chưa có tài khoản có URL hợp lệ trên nền tảng đã chọn.', 'No saved account has a valid URL on the selected platform.');
    return;
  }
  if (!chrome?.tabs || !chrome.permissions || !chrome.scripting) {
    setBatchStatus('Quét hàng loạt chỉ hoạt động trong Chrome Extension.', 'Batch scanning works only in the Chrome extension.');
    return;
  }
  const tabs = chrome.tabs;
  const run: BatchRun = { platform, total: accounts.length, completed: 0, succeeded: 0, failed: 0, stopRequested: false, tabId: null, navigation: null };
  reelRefreshStatus.clear();
  batchRun = run;
  batchLog.length = 0;
  setBatchStatus(`Chuẩn bị quét ${run.total} tài khoản ${platform === 'facebook' ? 'Facebook' : 'TikTok'}…`, `Preparing to scan ${run.total} ${platform === 'facebook' ? 'Facebook' : 'TikTok'} accounts…`);
  scanButtons(false);
  let setupError = '';
  try {
    const origin = platform === 'facebook' ? 'https://*.facebook.com/*' : 'https://*.tiktok.com/*';
    const granted = await chrome.permissions.request({ origins: [origin] });
    if (run.stopRequested) return;
    if (!granted) throw new Error('Chrome chưa được cấp quyền cho nền tảng đã chọn.');
    await ensureObserver(platform);
    const maxSteps = parseScanLimit(el<HTMLSelectElement>('scan-steps').value);
    for (const account of accounts) {
      if (run.stopRequested) break;
      try {
        setBatchStatus(`Đang quét ${run.completed + 1}/${run.total}: ${account.label}`, `Scanning ${run.completed + 1}/${run.total}: ${account.label}`);
        const tab = await tabs.create({ active: true });
        if (!tab.id) throw new Error('Chrome không tạo được tab quét.');
        run.tabId = tab.id;
        if (run.stopRequested) break;
        run.navigation = new AbortController();
        await navigateAndWait(tab.id, account.scanUrl, run.navigation.signal);
        if (run.stopRequested) break;
        const result = await runInjectedScan(tab.id, account.pageUrl, platform, maxSteps, run.navigation.signal);
        run.completed++;
        const reachedSafetyLimit = maxSteps === 'all' && /^(?:Đã đạt giới hạn an toàn 30 phút|Đã đạt giới hạn 1\.500)/u.test(result.reason);
        if (result.ok && !reachedSafetyLimit) run.succeeded++;
        else run.failed++;
        batchLog.push({
          vi: `${account.label}: ${reachedSafetyLimit ? `đã cập nhật ${result.count} video nhưng chưa tới cuối (${result.reason})` : result.ok ? `đã cập nhật ${result.count} video` : `không hoàn tất (${result.reason})`}`,
          en: `${account.label}: ${reachedSafetyLimit ? `updated ${result.count} videos before reaching the end (${translateError(result.reason, 'en')})` : result.ok ? `updated ${result.count} videos` : `did not complete (${translateError(result.reason, 'en')})`}`,
          failed: !result.ok || reachedSafetyLimit
        });
        renderBatchMessages();
      } catch (error) {
        if (!run.stopRequested) {
          const reason = error instanceof Error ? error.message : 'Không thể quét tài khoản.';
          run.completed++;
          run.failed++;
          batchLog.push({ vi: `${account.label}: ${reason}`, en: `${account.label}: ${translateError(reason, 'en')}`, failed: true });
          renderBatchMessages();
        }
      } finally {
        const tabId = run.tabId;
        run.tabId = null;
        run.navigation = null;
        if (tabId !== null) await tabs.remove(tabId).catch(() => {});
        scanButtons(false);
      }
    }
  } catch (error) { setupError = error instanceof Error ? error.message : 'Không thể chuẩn bị quét hàng loạt.'; }
  finally {
    batchRun = null;
    scanButtons(false);
    if (setupError) setBatchStatus(setupError, translateError(setupError, 'en'));
    else setBatchStatus(
      `${run.stopRequested ? 'Đã dừng' : 'Đã xong'}: ${run.completed}/${run.total} tài khoản · ${run.succeeded} thành công · ${run.failed} lỗi.`,
      `${run.stopRequested ? 'Stopped' : 'Complete'}: ${run.completed}/${run.total} accounts · ${run.succeeded} succeeded · ${run.failed} failed.`
    );
  }
}

async function stopBatchScan() {
  const run = batchRun;
  if (!run || run.stopRequested) return;
  run.stopRequested = true;
  run.navigation?.abort();
  setBatchStatus(`Đang dừng sau tài khoản hiện tại (${run.completed}/${run.total})…`, `Stopping after the current account (${run.completed}/${run.total})…`);
  scanButtons(false);
  if (activeScan) await stopScan();
}

function paginationLabel(reason: string | undefined, httpStatus: number | undefined, language: Language): string {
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

function handleScanUpdate(message: ScanUpdate, sender: { tab?: { id?: number } }) {
  const scan = activeScan;
  if (!scan || message?.type !== 'FFB_SCAN_UPDATE' || message.scanId !== scan.id || sender.tab?.id !== scan.tabId) return;
  scan.lastUpdate = Date.now();
  if ((message.phase === 'progress' || message.phase === 'done') && Array.isArray(message.reels) && message.reels.length) {
    for (const reel of message.reels) scan.seen.add(reel.reel_id);
    scan.buffer.add(message.reels);
  }
  if (message.phase === 'progress' || message.phase === 'heartbeat') {
    const d = message.diagnostics;
    const detailVi = d ? ` · ${d.fromBrowser} từ ${scan.platform === 'tiktok' ? 'TikTok' : 'Facebook'} · views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, ngày ${d.withDates}${scan.platform === 'facebook' ? ` · tự tải: ${paginationLabel(d.paginationReason, d.paginationHttpStatus, 'vi')}` : ''}` : '';
    const detailEn = d ? ` · ${d.fromBrowser} from ${scan.platform === 'tiktok' ? 'TikTok' : 'Facebook'} · views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, dates ${d.withDates}${scan.platform === 'facebook' ? ` · page loading: ${paginationLabel(d.paginationReason, d.paginationHttpStatus, 'en')}` : ''}` : '';
    const effortVi = scan.platform === 'facebook' ? `${message.step} bước (${d?.pagesFetched ?? 0} trang tự tải, ${d?.scrolls ?? 0} lần cuộn)` : `${message.step} lần cuộn`;
    const effortEn = scan.platform === 'facebook' ? `${message.step} steps (${d?.pagesFetched ?? 0} pages requested, ${d?.scrolls ?? 0} scrolls)` : `${message.step} scrolls`;
    setScanStatus(`Đang quét: ${scan.seen.size} video nhận diện · ${effortVi}${detailVi}.`, `Scanning: ${scan.seen.size} videos found · ${effortEn}${detailEn}.`);
  } else if (message.phase === 'done' || message.phase === 'error') {
    activeScan = null;
    scanFinalizing = true;
    scanButtons(false);
    setScanStatus(`Đang lưu ${scan.seen.size} video đã quét…`, `Saving ${scan.seen.size} scanned videos…`);
    void scan.buffer.flush().catch(() => {}).then(() => {
      const d = message.diagnostics;
      const initialVi = scan.platform === 'facebook' && !batchRun ? ` Trước tải lại: ${scan.initialCount} Reel.` : '';
      const initialEn = scan.platform === 'facebook' && !batchRun ? ` Before reload: ${scan.initialCount} Reels.` : '';
      const paginationVi = scan.platform === 'facebook' ? ` ${d?.pagesFetched ?? 0} trang tự tải, ${d?.scrolls ?? 0} lần cuộn; tự tải: ${paginationLabel(d?.paginationReason, d?.paginationHttpStatus, 'vi')}.` : '';
      const paginationEn = scan.platform === 'facebook' ? ` ${d?.pagesFetched ?? 0} pages requested, ${d?.scrolls ?? 0} scrolls; page loading: ${paginationLabel(d?.paginationReason, d?.paginationHttpStatus, 'en')}.` : '';
      const detailVi = d ? `${initialVi} Bước cuối: ${d.links} liên kết ứng viên, ${d.fromBrowser} video từ ${scan.platform === 'tiktok' ? 'TikTok' : 'Facebook'}; views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, ngày ${d.withDates}.${paginationVi}` : initialVi;
      const detailEn = d ? `${initialEn} Final step: ${d.links} candidate links, ${d.fromBrowser} videos from ${scan.platform === 'tiktok' ? 'TikTok' : 'Facebook'}; views ${d.withViews}, likes ${d.withLikes}, comments ${d.withComments}, shares ${d.withShares ?? 0}, dates ${d.withDates}.${paginationEn}` : initialEn;
      if (scan.ingestError) setScanStatus(scan.ingestError, translateError(scan.ingestError, 'en'));
      else setScanStatus(`${message.phase === 'error' ? 'Quét lỗi' : 'Đã quét'}: ${scan.seen.size} video nhận diện.${detailVi} ${message.reason} Kết quả chỉ phản ánh phần đã quét.`, `${message.phase === 'error' ? 'Scan failed' : 'Scan complete'}: ${scan.seen.size} videos found.${detailEn} ${translateError(message.reason, 'en')} Results cover only content reached during the scan.`);
    }).catch(error => {
      scan.ingestError = error instanceof Error ? error.message : 'Không lưu được kết quả quét.';
      setScanStatus(scan.ingestError, translateError(scan.ingestError, 'en'));
    })
      .finally(() => {
        scanFinalizing = false;
        scanButtons(false);
        scan.finish({ ok: message.phase === 'done' && scan.seen.size > 0 && !scan.ingestError, count: scan.seen.size, reason: scan.ingestError || message.reason });
      });
  }
}

function currentFilters(): Filters {
  const rawMinViews = el<HTMLInputElement>('min-views').value;
  const parsedMinViews = rawMinViews === '' ? null : Number(rawMinViews);
  const selectedGroup = accountGroups.find(group => group.id === el<HTMLSelectElement>('group-filter').value);
  return {
    query: el<HTMLInputElement>('query').value,
    pageKey: el<HTMLSelectElement>('page-filter').value,
    groupAccountKeys: selectedGroup ? new Set(selectedGroup.accountKeys) : null,
    source: el<HTMLSelectElement>('source-filter').value,
    minViews: parsedMinViews !== null && Number.isFinite(parsedMinViews) ? Math.max(0, Math.floor(parsedMinViews)) : null,
    sort: el<HTMLSelectElement>('sort').value as SortKey,
    sortWithinTop: el<HTMLSelectElement>('sort-within-top').value as SortKey | '',
    sortTieBreaker: el<HTMLSelectElement>('sort-tie-breaker').value as SortKey | '',
    range: el<HTMLSelectElement>('range').value as DateRange,
    from: el<HTMLInputElement>('from').value,
    to: el<HTMLInputElement>('to').value,
    top: Number(el<HTMLSelectElement>('top').value)
  };
}

function syncSortStages() {
  const selects = ['sort', 'sort-within-top', 'sort-tie-breaker'].map(id => el<HTMLSelectElement>(id));
  const used = new Set<string>();
  selects.forEach((select, index) => {
    if (index === 2 && !selects[1].value) select.value = '';
    const field = select.value === 'newest' || select.value === 'oldest' ? 'published_at' : select.value;
    if (field && used.has(field)) select.value = '';
    select.disabled = index === 2 && !selects[1].value;
    for (const option of Array.from(select.options)) {
      const optionField = option.value === 'newest' || option.value === 'oldest' ? 'published_at' : option.value;
      option.disabled = !!optionField && used.has(optionField);
    }
    if (select.value) used.add(select.value === 'newest' || select.value === 'oldest' ? 'published_at' : select.value);
  });
}

function populateFilter(id: string, options: [string, string][], allLabel: string) {
  const select = el<HTMLSelectElement>(id);
  const selected = select.value;
  select.replaceChildren(new Option(allLabel, ''));
  options.forEach(([key, label]) => select.add(new Option(label, key)));
  select.value = options.some(([key]) => key === selected) ? selected : '';
}

function videoAccountOptions(): [string, string][] {
  const pages = new Map<string, string>();
  for (const reel of allReels) {
    const key = pageKey(reel);
    if (key && (!pages.has(key) || (key.startsWith('url:') && isDisplayAccountName(reel.page_name, reel.page_url) && !isDisplayAccountName(pages.get(key)!, reel.page_url)))) {
      pages.set(key, reel.page_name || reel.page_url);
    }
  }
  return distinctAccountLabels([...pages]).sort((a, b) => a[1].localeCompare(b[1], language));
}

function accountsInSelectedGroup(options: [string, string][], selectId: string): [string, string][] {
  const group = accountGroups.find(item => item.id === el<HTMLSelectElement>(selectId).value);
  return group ? orderedGroupAccounts(options, group) : options;
}

function sourceLabel(source: string): string {
  if (source === 'Facebook · tab Reels') return t(source, 'Facebook · Reels tab');
  if (source === 'TikTok · hồ sơ') return t(source, 'TikTok · profile');
  if (source === 'Nhập khi xem Page') return t(source, 'Added from account');
  if (source === 'Nhập từ Facebook') return t(source, 'Added from Facebook');
  if (source === 'Nhập từ TikTok') return t(source, 'Added from TikTok');
  return source;
}

function setGroupStatus(vi: string, en = translateError(vi, 'en')) {
  groupStatus = { vi, en };
  el('group-status').textContent = t(vi, en);
}

function clearGroupDropTargets() {
  for (const row of Array.from(el<HTMLUListElement>('group-members').querySelectorAll('li'))) {
    delete row.dataset.dropPosition;
  }
}

function clearGroupDragVisuals() {
  clearGroupDropTargets();
  for (const row of Array.from(el<HTMLUListElement>('group-members').querySelectorAll('li'))) row.classList.remove('group-dragging');
}

function renderGroupManager() {
  const group = accountGroups.find(item => item.id === el<HTMLSelectElement>('group-manage-select').value);
  el('group-manage').hidden = accountGroups.length === 0;
  const labels = new Map(videoAccountOptions());
  const accountOptions = [...labels].filter(([key]) => !group?.accountKeys.includes(key))
    .sort((a, b) => a[1].localeCompare(b[1], language));
  populateFilter('group-account-select', accountOptions, t('Chọn tài khoản', 'Choose account'));
  const members = el<HTMLUListElement>('group-members');
  const previousScroll = renderedGroupId === group?.id ? members.scrollTop : 0;
  members.replaceChildren();
  renderedGroupId = group?.id || '';
  const disabled = groupBusy || !!batchRun || deletingAccount;
  members.ondragover = event => {
    if (disabled || draggedGroupMember?.groupId !== group?.id) return;
    const rect = members.getBoundingClientRect();
    if (event.clientY < rect.top + 24) members.scrollTop -= 14;
    else if (event.clientY > rect.bottom - 24) members.scrollTop += 14;
  };
  if (group) {
    for (const [index, key] of group.accountKeys.entries()) {
      const row = document.createElement('li');
      const label = labels.get(key) || key.replace(/^(?:url:|name:)/u, '');
      const handle = addText(row, 'span', 'group-drag-handle', '⋮⋮');
      handle.draggable = !disabled;
      handle.title = t('Kéo để đổi thứ tự', 'Drag to reorder');
      handle.setAttribute('aria-hidden', 'true');
      handle.addEventListener('dragstart', event => {
        if (disabled || !event.dataTransfer) { event.preventDefault(); return; }
        draggedGroupMember = { groupId: group.id, key };
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', 'ffb-lens-account');
        row.classList.add('group-dragging');
      });
      handle.addEventListener('dragend', () => { draggedGroupMember = null; clearGroupDragVisuals(); });
      row.addEventListener('dragover', event => {
        if (disabled || draggedGroupMember?.groupId !== group.id || draggedGroupMember.key === key) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        clearGroupDropTargets();
        const rect = row.getBoundingClientRect();
        row.dataset.dropPosition = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      });
      row.addEventListener('drop', event => {
        const dragged = draggedGroupMember;
        if (disabled || !dragged || dragged.groupId !== group.id || dragged.key === key) return;
        event.preventDefault();
        const position = row.dataset.dropPosition === 'after' ? 'after' : 'before';
        draggedGroupMember = null;
        clearGroupDragVisuals();
        const next = placeGroupMember(accountGroups, group.id, dragged.key, key, position);
        if (next !== accountGroups) void updateGroups(next, group.id, 'Đã đổi thứ tự tài khoản trong nhóm.', 'Account order updated.');
      });
      addText(row, 'span', 'group-member-name', label);
      const actions = document.createElement('div');
      actions.className = 'group-member-actions';
      for (const [direction, symbol] of [[-1, '↑'], [1, '↓']] as const) {
        const move = document.createElement('button');
        move.type = 'button';
        move.className = 'group-move';
        move.textContent = symbol;
        move.setAttribute('aria-label', t(`${direction === -1 ? 'Đưa lên' : 'Đưa xuống'}: ${label}`, `Move ${direction === -1 ? 'up' : 'down'}: ${label}`));
        move.title = t(direction === -1 ? 'Đưa lên' : 'Đưa xuống', direction === -1 ? 'Move up' : 'Move down');
        move.disabled = disabled || (direction === -1 ? index === 0 : index === group.accountKeys.length - 1);
        move.addEventListener('click', () => void updateGroups(moveGroupMember(accountGroups, group.id, key, direction), group.id,
          'Đã đổi thứ tự tài khoản trong nhóm.', 'Account order updated.'));
        actions.append(move);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'text-button';
      remove.textContent = t('Bỏ', 'Remove');
      remove.title = t('Bỏ tài khoản khỏi nhóm', 'Remove account from group');
      remove.disabled = disabled;
      remove.addEventListener('click', () => void updateGroups(setGroupMember(accountGroups, group.id, key, false), group.id, 'Đã bỏ tài khoản khỏi nhóm.', 'Account removed from group.'));
      actions.append(remove);
      row.append(actions);
      members.append(row);
    }
  }
  if (group && !group.accountKeys.length) addText(members, 'li', 'group-empty', t('Nhóm chưa có tài khoản.', 'No accounts in this group yet.'));
  members.scrollTop = previousScroll;
  el<HTMLButtonElement>('group-create').disabled = disabled;
  el<HTMLButtonElement>('group-rename').disabled = disabled || !group;
  el<HTMLButtonElement>('group-delete').disabled = disabled || !group;
  el<HTMLButtonElement>('group-add').disabled = disabled || !group || !el<HTMLSelectElement>('group-account-select').value;
  el<HTMLSelectElement>('group-manage-select').disabled = disabled;
  el<HTMLSelectElement>('group-account-select').disabled = disabled || !group;
}

async function updateGroups(next: AccountGroup[], selectedId: string, vi: string, en: string): Promise<boolean> {
  if (groupBusy || batchRun || deletingAccount) return false;
  groupBusy = true;
  scanButtons(false);
  try {
    await writeGroups(next);
    accountGroups = next;
    refreshFilterOptions();
    el<HTMLSelectElement>('group-manage-select').value = selectedId;
    renderGroupManager();
    render();
    setGroupStatus(vi, en);
    return true;
  } catch {
    setGroupStatus('Không lưu được nhóm tài khoản.');
    return false;
  } finally {
    groupBusy = false;
    scanButtons(false);
  }
}

function refreshFilterOptions() {
  const sources = new Set<string>();
  allReels.forEach(reel => { if (reel.source) sources.add(reel.source); });
  populateFilter('source-filter', [...sources].sort((a, b) => a.localeCompare(b, language)).map(source => [source, sourceLabel(source)]), t('Tất cả nguồn', 'All sources'));
  const groupOptions = accountGroups.map(group => [group.id, group.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], language));
  populateFilter('group-filter', groupOptions, t('Tất cả nhóm', 'All groups'));
  populateFilter('batch-group', groupOptions, t('Tất cả nhóm', 'All groups'));
  populateFilter('group-manage-select', groupOptions, t('Chọn nhóm', 'Choose group'));
  refreshVideoAccountFilterOptions();
  refreshExportOptions();
  renderGroupManager();
  updateBatchCoverage();
}

function exportScope(): ExportScope {
  return el<HTMLSelectElement>('export-scope').value as ExportScope;
}

function exportReels(): Reel[] {
  return selectExportReels(allReels, visibleReels, currentFilters(), accountGroups, exportScope(), el<HTMLSelectElement>('export-target').value);
}

function refreshExportOptions() {
  const scope = exportScope();
  const targetControl = el<HTMLLabelElement>('export-target-control');
  targetControl.hidden = scope !== 'group' && scope !== 'account';
  if (targetControl.hidden) return;
  const group = scope === 'group';
  el('export-target-label').textContent = t(group ? 'CHỌN NHÓM' : 'CHỌN TÀI KHOẢN', group ? 'CHOOSE GROUP' : 'CHOOSE ACCOUNT');
  populateFilter('export-target', group
    ? accountGroups.map(item => [item.id, item.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], language))
    : videoAccountOptions(), t(group ? 'Chọn nhóm' : 'Chọn tài khoản', group ? 'Choose group' : 'Choose account'));
}

function updateExportCoverage() {
  const scope = exportScope();
  const target = el<HTMLSelectElement>('export-target').value;
  const count = exportReels().length;
  el<HTMLButtonElement>('csv-button').disabled = count === 0;
  el<HTMLButtonElement>('xlsx-button').disabled = count === 0;
  el('export-coverage').textContent = scope === 'visible'
    ? t(`Sẽ xuất ${numberFormat.format(count)} video đang hiển thị, theo bộ lọc và Top hiện tại.`, `Exports ${numberFormat.format(count)} displayed videos, using the current filters and Top.`)
    : scope === 'group' && !target
      ? t('Chọn nhóm để xuất video của các tài khoản trong nhóm.', 'Choose a group to export videos from its accounts.')
      : scope === 'account' && !target
        ? t('Chọn tài khoản để xuất video của tài khoản đó.', 'Choose an account to export its videos.')
        : t(`Sẽ xuất ${numberFormat.format(count)} video đã lưu; bỏ qua bộ lọc và Top hiện tại. Sắp xếp theo tiêu chí Chọn Top theo.`, `Exports ${numberFormat.format(count)} saved videos; current filters and Top are ignored. Sorted by Select Top by.`);
}

function refreshVideoAccountFilterOptions() {
  const select = el<HTMLSelectElement>('page-filter');
  const selected = select.value;
  populateFilter('page-filter', accountsInSelectedGroup(videoAccountOptions(), 'group-filter'), t('Tất cả tài khoản', 'All accounts'));
  if (selected && select.value !== selected) updateUrlFromAccountFilter();
}

function selectedAccountDeletion(): { key: string; label: string; videos: number } | null {
  const select = el<HTMLSelectElement>('page-filter');
  const key = select.value;
  if (!key) return null;
  const videos = allReels.filter(reel => pageKey(reel) === key).length;
  if (!videos) return null;
  return { key, label: (select.selectedOptions[0]?.textContent || key).replace(/\s+/gu, ' ').trim().slice(0, 240), videos };
}

function addText(parent: HTMLElement, tag: string, className: string, value: string): HTMLElement {
  const child = document.createElement(tag);
  child.className = className;
  child.textContent = value;
  parent.append(child);
  return child;
}

function itemDeleteButton(url: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'item-delete';
  button.dataset.deleteItem = 'video';
  button.textContent = t('Xóa', 'Delete');
  button.setAttribute('aria-label', t('Xóa video này', 'Delete this video'));
  button.disabled = deletionLocked();
  button.addEventListener('click', () => void deleteSavedItem(url));
  return button;
}

async function toggleUsed(reel: Reel) {
  const id = reelIdentity(reel);
  if (usageBusy.has(id)) return;
  usageBusy.add(id);
  render();
  try {
    const used = await toggleVideoUsed(reel);
    if (used) usedVideoIds.add(id);
    else usedVideoIds.delete(id);
  } catch {
    notice('Không lưu được trạng thái sử dụng của video.', true, 'Could not save the video usage status.');
  } finally {
    usageBusy.delete(id);
    render();
  }
}

function reelRefreshKey(reel: Reel): string {
  return `${reelIdentity(reel)}|${pageKey(reel) || ''}`;
}

async function refreshSavedReel(reel: Reel) {
  const key = reelRefreshKey(reel);
  const reelId = reelIdFromUrl(reel.reel_url);
  if (!reelId || refreshingReelKey || activeScan || scanStarting || scanFinalizing || batchRun || deletingAccount || coverBusy || groupBusy) return;
  refreshingReelKey = key;
  reelRefreshStatus.set(key, { vi: 'Đang mở Reel và đọc số liệu…', en: 'Opening the Reel and reading its metrics…', error: false });
  render();
  scanButtons(false);
  let openedTabId: number | null = null;
  try {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting || !chrome.permissions) throw new Error('Tính năng này chỉ hoạt động trong Chrome Extension.');
    const granted = await chrome.permissions.request({ origins: ['https://*.facebook.com/*'] });
    if (!granted) throw new Error('Chrome chưa được cấp quyền đọc Reel Facebook.');
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    let tabId: number;
    if (active?.id && reelIdFromUrl(active.url || '') === reelId) {
      tabId = active.id;
      await reloadAndWait(tabId);
    } else {
      const tab = await chrome.tabs.create({ active: false, url: `https://www.facebook.com/reel/${reelId}` });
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
        const [injection] = await chrome.scripting.executeScript({ target: { tabId }, func: readReelMetricsFromOpenTab });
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
        // The new tab can reject script injection while Facebook replaces its initial document.
        lastReadError = error;
      }
      if (lastNewMetricAt !== null && Date.now() - lastNewMetricAt >= 2_500) break;
      if (firstMetricAt !== null && Date.now() - firstMetricAt >= 6_000) break;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    const fields = (['views', 'likes', 'comments', 'shares'] as const).filter(key => snapshot[key] !== null);
    if (!fields.length) {
      if (lastReadError) throw lastReadError;
      throw new Error('Facebook chưa hiển thị số liệu của Reel này. Hãy mở Reel để kiểm tra rồi thử lại.');
    }
    const collectedAt = new Date().toISOString();
    allReels = await updateReels(current => mergeSavedReelMetrics(current, reel, snapshot, collectedAt));
    const names: Record<typeof fields[number], [string, string]> = {
      views: ['view', 'views'], likes: ['like', 'likes'], comments: ['comment', 'comments'], shares: ['share', 'shares']
    };
    reelRefreshStatus.set(key, {
      vi: `Đã đọc lại ${fields.map(key => names[key][0]).join(', ')}.${fields.length < 4 ? ' Các chỉ số còn thiếu chưa được Facebook hiển thị.' : ''}`,
      en: `Refreshed ${fields.map(key => names[key][1]).join(', ')}.${fields.length < 4 ? ' Facebook did not show the remaining metrics.' : ''}`,
      error: false
    });
    refreshFilterOptions();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không thể cập nhật Reel.';
    reelRefreshStatus.set(key, { vi: message, en: translateError(message, 'en'), error: true });
  } finally {
    if (openedTabId !== null && chrome?.tabs) await chrome.tabs.remove(openedTabId).catch(() => {});
    refreshingReelKey = null;
    render();
    scanButtons(false);
  }
}

function render() {
  const filters = currentFilters();
  const usageFilter = el<HTMLSelectElement>('usage-filter').value as UsageFilter;
  const advancedCount = Number(!!filters.pageKey) + Number(!!el<HTMLSelectElement>('group-filter').value) + Number(!!filters.source) + Number(!!usageFilter) + Number(filters.minViews !== null);
  const advancedActive = el('advanced-active');
  advancedActive.hidden = advancedCount === 0;
  advancedActive.textContent = advancedCount ? t(`${advancedCount} đang áp dụng`, `${advancedCount} active`) : '';
  const rankingReels = filterByUsage(allReels, usedVideoIds, usageFilter);
  visibleReels = filterAndRank(rankingReels, filters);
  const allFiltered = filterReels(rankingReels, filters);
  const baselines = outlierBaselines(allReels, filters);
  visibleScores = visibleReels.map(reel => reelOutlierScore(reel, baselines));
  const stats = summarize(allFiltered);
  el('stat-count').textContent = numberFormat.format(stats.total);
  el('stat-views').textContent = compactFormat.format(stats.totalViews);
  el('stat-median').textContent = stats.median === null ? '—' : compactFormat.format(stats.median);
  el('stat-coverage').textContent = t(`${stats.withViews}/${stats.total} có views`, `${stats.withViews}/${stats.total} with views`);
  el('stat-mean').textContent = stats.mean === null ? '—' : compactFormat.format(stats.mean);
  el('stat-max').textContent = stats.max === null ? '—' : compactFormat.format(stats.max);
  const dated = allFiltered.filter(reel => reel.published_at !== null).length;
  el('stat-dates').textContent = numberFormat.format(dated);
  el('stat-date-coverage').textContent = `${dated}/${stats.total} videos`;
  const maxReel = stats.max === null ? null : allFiltered.find(reel => reel.views === stats.max);
  el('highlight').hidden = !maxReel;
  if (maxReel) {
    el('highlight-title').textContent = maxReel.caption || maxReel.reel_url;
    el<HTMLAnchorElement>('highlight-link').href = maxReel.reel_url;
  }
  el('result-count').textContent = t(`${visibleReels.length}/${allFiltered.length} kết quả`, `${visibleReels.length}/${allFiltered.length} results`);
  el('scope-detail').textContent = t(
    `Phạm vi thống kê: ${numberFormat.format(allFiltered.length)} video sau bộ lọc trên ${numberFormat.format(allReels.length)} video đã lưu. Bảng giới hạn Top ${filters.top}.${filters.range !== 'all' ? ' Video thiếu ngày đăng không xuất hiện khi lọc thời gian.' : ''}`,
    `Scope: ${numberFormat.format(allFiltered.length)} videos after filters out of ${numberFormat.format(allReels.length)} saved. The list shows Top ${filters.top}.${filters.range !== 'all' ? ' Videos without a posted date are excluded by time filters.' : ''}`
  );
  const usedCount = usedVideoCount(allReels, usedVideoIds);
  el('data-count').textContent = t(`${numberFormat.format(allReels.length)} video đã lưu · ${numberFormat.format(usedCount)} đã dùng`, `${numberFormat.format(allReels.length)} videos saved · ${numberFormat.format(usedCount)} used`);
  const restoreButton = el<HTMLButtonElement>('restore-deletion-button');
  restoreButton.hidden = deletionBackupCount === 0;
  restoreButton.disabled = deletionLocked();
  restoreButton.textContent = t(`Khôi phục lần xóa gần nhất (${numberFormat.format(deletionBackupCount)} video)`, `Restore last deletion (${numberFormat.format(deletionBackupCount)} videos)`);
  updateExportCoverage();
  const deletion = selectedAccountDeletion();
  el<HTMLButtonElement>('delete-account-button').disabled = !deletion || !!activeScan || scanStarting || scanFinalizing || !!batchRun || deletingAccount || groupBusy;
  el('delete-scope').textContent = deletion
    ? t(`Sẽ xóa ${numberFormat.format(deletion.videos)} video đã lưu của ${deletion.label}, kể cả video ngoài bộ lọc.`, `Deletes ${numberFormat.format(deletion.videos)} saved videos for ${deletion.label}, including videos outside filters.`)
    : t('Chọn một tài khoản để xóa riêng video của tài khoản đó.', 'Select an account to delete only its videos.');
  const list = el<HTMLDivElement>('list');
  list.replaceChildren();
  if (!visibleReels.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    addText(empty, 'div', 'empty-icon', '◌');
    addText(empty, 'strong', '', allReels.length ? t('Không có video phù hợp', 'No matching videos') : t('Chưa có dữ liệu video', 'No video data yet'));
    addText(empty, 'p', '', allReels.length ? t('Thử đổi từ khóa hoặc bộ lọc thời gian.', 'Try another search or time filter.') : t('Mở mục Reels Facebook hoặc hồ sơ TikTok và bấm Quét để bắt đầu.', 'Open Facebook Reels or a TikTok profile and click Scan to start.'));
    list.append(empty);
    return;
  }
  visibleReels.forEach((reel, i) => {
    const row = document.createElement('article');
    const id = reelIdentity(reel);
    const refreshKey = reelRefreshKey(reel);
    const used = usedVideoIds.has(id);
    row.className = `reel-card${used ? ' used' : ''}`;
    const top = document.createElement('div'); top.className = 'reel-top';
    addText(top, 'span', 'rank', String(i + 1).padStart(2, '0'));
    const identity = document.createElement('div'); identity.className = 'reel-identity';
    addText(identity, 'strong', '', reel.caption || t('Video không có caption', 'Video without a caption'));
    addText(identity, 'span', '', `${accountDisplayLabel(pageKey(reel) || '', reel.page_name || t('Chưa rõ Page', 'Unknown Page'))} · ${reel.published_at ? new Date(reel.published_at).toLocaleDateString(language === 'en' ? 'en-US' : 'vi-VN') : t('Chưa có ngày đăng', 'No posted date')}`);
    top.append(identity);
    const link = document.createElement('a'); link.className = 'open-link'; link.href = reel.reel_url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = '↗'; link.title = t('Mở video gốc', 'Open original video');
    top.append(link, itemDeleteButton(reel.reel_url)); row.append(top);
    const metrics = document.createElement('div'); metrics.className = 'metrics';
    const entries: [string, number | null][] = [['VIEWS', reel.views], ['LIKES', reel.likes], ['COMMENTS', reel.comments], ['SHARES', reel.shares]];
    entries.forEach(([label, value]) => { const metric = document.createElement('div'); addText(metric, 'span', '', label); addText(metric, 'strong', '', value === null ? '—' : compactFormat.format(value)); metrics.append(metric); });
    row.append(metrics);
    const foot = document.createElement('div'); foot.className = 'reel-foot';
    const score = visibleScores[i];
    addText(foot, 'span', 'score', score === null ? 'Outlier —' : `Outlier ${numberFormat.format(score)}×`);
    addText(foot, 'span', 'source', `${sourceLabel(reel.source)} · ${new Date(reel.collected_at).toLocaleDateString(language === 'en' ? 'en-US' : 'vi-VN')}`);
    row.append(foot);
    const usedButton = document.createElement('button');
    usedButton.type = 'button';
    usedButton.className = 'usage-toggle';
    usedButton.setAttribute('aria-pressed', String(used));
    usedButton.setAttribute('aria-label', t(used ? 'Bỏ đánh dấu đã dùng' : 'Đánh dấu video đã dùng', used ? 'Mark video as unused' : 'Mark video as used'));
    usedButton.textContent = t(used ? '✓ Đã dùng · Bỏ đánh dấu' : '○ Đánh dấu đã dùng', used ? '✓ Used · Mark unused' : '○ Mark as used');
    usedButton.disabled = usageBusy.has(id);
    usedButton.addEventListener('click', () => void toggleUsed(reel));
    const actions = document.createElement('div');
    actions.className = 'reel-actions';
    actions.append(usedButton);
    if (reelIdFromUrl(reel.reel_url)) {
      const refresh = document.createElement('button');
      refresh.type = 'button';
      refresh.className = 'reel-refresh';
      refresh.textContent = t(refreshingReelKey === refreshKey ? 'Đang đọc…' : '↻ Cập nhật', refreshingReelKey === refreshKey ? 'Reading…' : '↻ Update');
      refresh.title = t('Đọc lại số liệu từ trang Reel này', 'Read metrics from this Reel page again');
      refresh.disabled = deletionLocked() || !!refreshingReelKey;
      refresh.addEventListener('click', () => void refreshSavedReel(reel));
      actions.append(refresh);
    }
    row.append(actions);
    const refreshStatus = reelRefreshStatus.get(refreshKey);
    if (refreshStatus) {
      const status = addText(row, 'p', `reel-refresh-status${refreshStatus.error ? ' error' : ''}`, t(refreshStatus.vi, refreshStatus.en));
      status.setAttribute('role', 'status');
    }
    list.append(row);
  });
}

async function handleFile(file: File) {
  if (batchRun || activeScan || scanStarting || scanFinalizing || deletingAccount) return;
  if (file.size > 20 * 1024 * 1024) { notice('CSV vượt giới hạn 20 MB.', true); return; }
  const context = validPageContext();
  if (context === null) { notice('URL tài khoản phải thuộc Facebook hoặc TikTok và dùng http/https.', true); return; }
  try {
    const batch = await csvFileSource.load({ file, fallbackPageUrl: context });
    const result = await ingestSourceBatch(allReels, batch);
    allReels = result.reels;
    if (batch.usedVideoIds?.length) {
      try {
        await markVideoIdsUsed(batch.usedVideoIds);
        batch.usedVideoIds.forEach(id => usedVideoIds.add(id));
      } catch {
        refreshFilterOptions();
        render();
        notice('Đã nhập video nhưng không lưu được dấu Đã dùng.', true, 'Videos imported, but used marks could not be saved.');
        return;
      }
    }
    refreshFilterOptions();
    render();
    notice(
      `Đã đọc ${batch.total} dòng · lưu ${result.newCount} Reel mới · bỏ qua ${batch.skipped} URL lỗi · gộp ${result.duplicateCount} trùng${batch.invalidMetrics ? ` · ${batch.invalidMetrics} chỉ số lỗi để trống` : ''}. Phạm vi CSV chưa được xác minh.`,
      false,
      `Read ${batch.total} rows · saved ${result.newCount} new Reels · skipped ${batch.skipped} invalid URLs · merged ${result.duplicateCount} duplicates${batch.invalidMetrics ? ` · left ${batch.invalidMetrics} invalid metrics blank` : ''}. CSV coverage is unverified.`
    );
  } catch (error) { notice(error instanceof Error ? error.message : 'Không thể nhập CSV.', true); }
}

function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

el<HTMLButtonElement>('import-button').addEventListener('click', () => el<HTMLInputElement>('file-input').click());
el<HTMLSelectElement>('language-select').addEventListener('change', event => applyLanguage((event.currentTarget as HTMLSelectElement).value === 'en' ? 'en' : 'vi'));
el<HTMLInputElement>('page-url').addEventListener('input', handleManualAccountUrlInput);
el<HTMLSelectElement>('page-filter').addEventListener('change', updateUrlFromAccountFilter);
el<HTMLButtonElement>('detect-page').addEventListener('click', () => void detectActivePage());
el<HTMLButtonElement>('cover-get').addEventListener('click', () => void getOpenReelCover());
el<HTMLButtonElement>('cover-copy').addEventListener('click', () => void copyCoverUrl());
el<HTMLButtonElement>('scan-start').addEventListener('click', () => void startScan());
el<HTMLButtonElement>('scan-stop').addEventListener('click', () => void stopScan());
el<HTMLSelectElement>('batch-platform').addEventListener('change', () => {
  localStorage.setItem('ffb-lens-batch-platform', el<HTMLSelectElement>('batch-platform').value);
  updateBatchCoverage();
});
el<HTMLSelectElement>('batch-group').addEventListener('change', updateBatchCoverage);
el<HTMLButtonElement>('batch-start').addEventListener('click', () => void startBatchScan());
el<HTMLButtonElement>('batch-stop').addEventListener('click', () => void stopBatchScan());
el<HTMLFormElement>('group-create-form').addEventListener('submit', event => {
  event.preventDefault();
  if (groupBusy || batchRun || deletingAccount) return;
  const input = el<HTMLInputElement>('group-name');
  try {
    const id = crypto.randomUUID();
    const next = namedGroup(accountGroups, input.value, id);
    void updateGroups(next, id, 'Đã tạo nhóm tài khoản.', 'Account group created.').then(saved => { if (saved) input.value = ''; });
  } catch (error) { setGroupStatus(error instanceof Error ? error.message : 'Không thể tạo nhóm.'); }
});
el<HTMLSelectElement>('group-manage-select').addEventListener('change', renderGroupManager);
el<HTMLSelectElement>('group-account-select').addEventListener('change', renderGroupManager);
el<HTMLButtonElement>('group-add').addEventListener('click', () => {
  const groupId = el<HTMLSelectElement>('group-manage-select').value;
  const key = el<HTMLSelectElement>('group-account-select').value;
  if (!groupId || !key || groupBusy || batchRun || deletingAccount) return;
  void updateGroups(setGroupMember(accountGroups, groupId, key, true), groupId, 'Đã thêm tài khoản vào nhóm.', 'Account added to group.');
});
el<HTMLButtonElement>('group-rename').addEventListener('click', () => {
  const group = accountGroups.find(item => item.id === el<HTMLSelectElement>('group-manage-select').value);
  if (!group || groupBusy || batchRun || deletingAccount) return;
  const name = window.prompt(t('Tên nhóm mới:', 'New group name:'), group.name);
  if (name === null) return;
  try { void updateGroups(renameGroup(accountGroups, group.id, name), group.id, 'Đã đổi tên nhóm.', 'Group renamed.'); }
  catch (error) { setGroupStatus(error instanceof Error ? error.message : 'Không thể đổi tên nhóm.'); }
});
el<HTMLButtonElement>('group-delete').addEventListener('click', () => {
  const group = accountGroups.find(item => item.id === el<HTMLSelectElement>('group-manage-select').value);
  if (!group || groupBusy || batchRun || deletingAccount) return;
  if (!window.confirm(t(`Xóa nhóm “${group.name}”? Video của các tài khoản vẫn được giữ lại.`, `Delete group “${group.name}”? Account videos will remain saved.`))) return;
  void updateGroups(accountGroups.filter(item => item.id !== group.id), '', 'Đã xóa nhóm. Video vẫn được giữ lại.', 'Group deleted. Videos remain saved.');
});
el<HTMLInputElement>('file-input').addEventListener('change', event => {
  const input = event.currentTarget as HTMLInputElement;
  if (input.files?.[0]) void handleFile(input.files[0]);
  input.value = '';
});
el<HTMLButtonElement>('sample-button').addEventListener('click', async () => {
  try { const response = await fetch('./sample-reels.csv'); await handleFile(new File([await response.text()], 'sample-reels.csv', { type: 'text/csv' })); }
  catch { notice('Không thể tải dữ liệu mẫu.', true); }
});
['sort', 'sort-within-top', 'sort-tie-breaker'].forEach(id => el<HTMLSelectElement>(id).addEventListener('change', () => { syncSortStages(); render(); }));
syncSortStages();
['query', 'range', 'top', 'from', 'to', 'page-filter', 'group-filter', 'source-filter', 'usage-filter', 'min-views'].forEach(id => {
  el(id).addEventListener(['query', 'min-views'].includes(id) ? 'input' : 'change', () => {
    if (id === 'group-filter') refreshVideoAccountFilterOptions();
    el('date-controls').hidden = el<HTMLSelectElement>('range').value !== 'custom';
    render();
  });
});
el<HTMLSelectElement>('export-scope').addEventListener('change', () => {
  const scope = exportScope();
  el<HTMLSelectElement>('export-target').value = '';
  refreshExportOptions();
  const currentTarget = scope === 'group' ? el<HTMLSelectElement>('group-filter').value
    : scope === 'account' ? el<HTMLSelectElement>('page-filter').value : '';
  if (currentTarget) el<HTMLSelectElement>('export-target').value = currentTarget;
  updateExportCoverage();
});
el<HTMLSelectElement>('export-target').addEventListener('change', updateExportCoverage);
function downloadExport(format: 'csv' | 'xlsx') {
  const reels = exportReels();
  if (!reels.length) return;
  const scope = exportScope();
  const selected = el<HTMLSelectElement>('export-target').selectedOptions[0]?.textContent || '';
  const slug = selected.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '').slice(0, 50);
  const name = `ffb-lens-videos-${scope}${slug && (scope === 'group' || scope === 'account') ? `-${slug}` : ''}.${format}`;
  const baselines = scope === 'visible' ? null : outlierBaselines(allReels, { ...currentFilters(), groupAccountKeys: null, range: 'all' });
  const scores = baselines ? reels.map(reel => reelOutlierScore(reel, baselines)) : visibleScores;
  download(name, format === 'csv'
    ? new Blob([toCsv(reels, scores, usedVideoIds)], { type: 'text/csv;charset=utf-8' })
    : new Blob([toXlsx(reels, scores, usedVideoIds) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}
el<HTMLButtonElement>('csv-button').addEventListener('click', () => downloadExport('csv'));
el<HTMLButtonElement>('xlsx-button').addEventListener('click', () => downloadExport('xlsx'));
function deletionLocked(): boolean {
  return !!activeScan || scanStarting || scanFinalizing || !!batchRun || deletingAccount || groupBusy || coverBusy || !!refreshingReelKey;
}

async function deleteAccountData(key: string, label: string) {
  if (!key || deletionLocked()) return;
  const count = allReels.filter(reel => pageKey(reel) === key).length;
  if (!count || !window.confirm(t(`Xóa ${count} video đã lưu của ${label}?`, `Delete ${count} saved videos for ${label}?`))) return;
  deletingAccount = true;
  scanButtons(false);
  try {
    allReels = await updateReels(current => removeAccountReels(current, key), { allowEmpty: true, backupBefore: true });
    try { deletionBackupCount = (await readDeletionBackup())?.reels.length || 0; } catch { deletionBackupCount = 0; }
    refreshFilterOptions();
    render();
    notice(`Đã xóa video của ${label}.`, false, `Deleted videos for ${label}.`);
  } catch { notice('Không thể xóa dữ liệu cục bộ.', true); }
  finally { deletingAccount = false; scanButtons(false); }
}

async function deleteSavedItem(url: string) {
  if (!url || deletionLocked() || !allReels.some(reel => reel.reel_url === url)) return;
  if (!window.confirm(t('Xóa video này khỏi dữ liệu đã lưu?', 'Delete this saved video?'))) return;
  deletingAccount = true;
  scanButtons(false);
  try {
    allReels = await updateReels(current => current.filter(reel => reel.reel_url !== url), { allowEmpty: true, backupBefore: true });
    try { deletionBackupCount = (await readDeletionBackup())?.reels.length || 0; } catch { deletionBackupCount = 0; }
    refreshFilterOptions();
    render();
    notice('Đã xóa video.', false, 'Video deleted.');
  } catch { notice('Không thể xóa dữ liệu cục bộ.', true); }
  finally { deletingAccount = false; scanButtons(false); }
}

el<HTMLButtonElement>('delete-account-button').addEventListener('click', () => {
  const deletion = selectedAccountDeletion();
  if (deletion) void deleteAccountData(deletion.key, deletion.label);
});
el<HTMLButtonElement>('restore-deletion-button').addEventListener('click', async () => {
  if (deletionLocked() || !deletionBackupCount || !window.confirm(t('Khôi phục các video của lần xóa gần nhất?', 'Restore videos from the last deletion?'))) return;
  deletingAccount = true;
  scanButtons(false);
  try {
    const restored = await restoreDeletionBackup();
    if (!restored) { deletionBackupCount = 0; render(); return; }
    allReels = restored;
    deletionBackupCount = 0;
    refreshFilterOptions();
    render();
    notice('Đã khôi phục video của lần xóa gần nhất.', false, 'Restored videos from the last deletion.');
  } catch { notice('Không thể khôi phục dữ liệu cục bộ.', true, 'Could not restore local data.'); }
  finally { deletingAccount = false; scanButtons(false); }
});
if (typeof chrome !== 'undefined' && chrome.runtime) chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'FFB_SCAN_UPDATE') handleScanUpdate(message, sender);
});
window.addEventListener('pagehide', () => {
  if (batchRun?.tabId != null && chrome?.tabs) void chrome.tabs.remove(batchRun.tabId).catch(() => {});
});
setInterval(() => {
  if (activeScan && Date.now() - activeScan.lastUpdate > 25_000) {
    const scan = activeScan;
    activeScan = null;
    scanFinalizing = true;
    scanButtons(false);
    void scan.buffer.flush().catch(() => {}).finally(() => {
      scanFinalizing = false;
      scanButtons(false);
      scan.finish({ ok: false, count: scan.seen.size, reason: 'Mất kết nối với tab đang quét.' });
    });
    setScanStatus('Mất kết nối với tab Reels. Có thể tab đã tải lại hoặc chuyển trang; các Reel đã đọc vẫn được lưu.', 'Lost connection to the Reels tab. The tab may have reloaded or navigated away; Reels already read are still saved.');
  }
}, 5_000);

try {
  allReels = dedupe(await readReels());
  accountGroups = await readGroups();
  usedVideoIds = await readUsedVideoIds();
  try { deletionBackupCount = (await readDeletionBackup())?.reels.length || 0; } catch { deletionBackupCount = 0; }
  applyLanguage(language);
  void detectActivePage(true);
}
catch (error) { applyLanguage(language); notice(error instanceof Error ? error.message : 'Không thể mở lưu trữ cục bộ. Hãy kiểm tra quyền lưu dữ liệu của Chrome.', true); }
