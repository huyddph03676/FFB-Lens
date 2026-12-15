export const appTemplate = `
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
