# FFB Lens — Facebook Reels and TikTok Video Analyzer

FFB Lens is a Manifest V3 Chrome extension with a side panel for Facebook Reels and TikTok profile videos. On Facebook, it can request further Reel list pages when the tab exposes a usable pagination cursor; otherwise it scrolls. TikTok scans by scrolling. It ranks results locally. CSV import is an optional secondary input. The interface supports Vietnamese and English and remembers the selected language locally. Data is processed and stored in IndexedDB on the device; it is not sent to an FFB Lens server.

## What you can do

- Scan a Facebook Page or profile Reels tab, or a TikTok `@username` profile, with a limit of 10–100 steps or **Until the end of videos**. A Facebook step requests the next Reel list page when possible or scrolls the tab; a TikTok step scrolls. Stop early or rescan to update saved records without duplicating videos. Choose Facebook or TikTok to rescan saved accounts on that platform, one tab at a time.
- While viewing an individual Facebook Reel, get the cover image URL loaded on that tab, then copy the link or open the image. The link is read on demand and is not added to saved video records.
- Expand or collapse each numbered section (current account, overview, and video rankings) and the smaller tools inside them. The side panel remembers which sections you opened; video counts remain visible when their sections are collapsed. An active advanced filter is marked even when that filter panel is collapsed.
- Create named account groups, rename or delete them, and add saved Facebook or TikTok accounts to several groups. Drag an account by its handle or use the up and down buttons to set each group's account order; that order also controls its account dropdown and batch rescan sequence. Selecting a group narrows the account dropdown to its members in video rankings. Filter rankings by group or rescan only accounts in a selected group and platform. Groups stay in local IndexedDB; deleting saved videos leaves group memberships in place.
- Select Top N videos by views, likes, comments, shares, or posted date, then optionally reorder that Top N by another criterion. Add a final tie-breaker; filter by account, date, source, minimum views, and used status; inspect summary statistics and Outlier Score. Mark each video as used or unused from its card. The mark remains when the video is rescanned.
- Recognize accounts by their Facebook or TikTok display name when available. `[Facebook]` and `[TikTok]` labels distinguish platforms in the account selector, status, and video cards.
- Keep results on your device. Delete one video from its card or delete the selected account's videos. The most recent deletion can be restored from a local backup. Video CSV/XLSX export and CSV import are available when needed.

## Interface preview

These screenshots show version 0.7.3 with fictional accounts and synthetic data. The numbers illustrate the interface; they are not measurements from live Facebook or TikTok scans.

| Set up a profile scan | Compare videos from both platforms |
| --- | --- |
| <img src="docs/images/scan-panel.png" alt="FFB Lens side panel showing a TikTok profile URL, scroll limit, and Scan videos on tab button" width="360"> | <img src="docs/images/platform-results.png" alt="Ranked video cards with Facebook and TikTok account labels and view, like, comment, and share counts" width="360"> |

## Install and run

Requires Node.js 20.19+ or 22.12+ and Chrome 114+.

```bash
npm install
npm test
npm run build
```

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Choose **Load unpacked** and select this project's `dist` directory.
3. Open the Facebook Reels tab or TikTok profile you want to analyze. Recognized URL forms include `facebook.com/<username>/reels/`, `facebook.com/profile.php?id=<id>&sk=reels_tab`, `facebook.com/people/<name>/<id>/reels/`, and `tiktok.com/@<username>`.
4. Click the **FFB Lens** toolbar icon to open the side panel. The extension reads the account URL from the tab; use **Use account from tab** if needed. If Chrome has not granted access to that tab's URL, this button asks for Facebook/TikTok site access before reading the URL.
5. Select 10–100 scan steps or **Until the end of videos**, click **Scan videos on tab**, and grant access to the selected platform when Chrome asks for it the first time. The extension reloads the tab once to capture initial responses. On Facebook it requests subsequent Reel list pages using a recognized request and cursor from that tab, with the browser's existing same-origin session. Requests run sequentially with a short pause; if pagination is unavailable or rejected, it scrolls and continues as soon as new Reels appear. It stops when Facebook reports that the Reel list has ended. Without that signal, it stops after reaching the bottom with no new Reels across three checks. TikTok scans by scrolling and stops at the bottom after three checks without a new video. Until-end mode has safety limits of 1,500 recognized videos or 30 minutes per account. The side panel reports requested pages, scrolls, video counts, data coverage, and rankings. Click **Stop** to end early. DevTools and console commands are not needed.
   To refresh several accounts, choose **Facebook** or **TikTok** under **Rescan saved accounts**, optionally choose a named group, then click **Scan all**. The extension opens one tab per saved account in the selected scope, waits for that account's scan to finish and save, closes the tab it created, then continues. The selected scan scope applies to each account; a safety-limit stop is reported as incomplete in the account log. Keep the side panel open; **Stop** ends the queue after the current account. Accounts without a valid profile URL are skipped. The panel shows per-account results and failures.
   To get a cover image link, open an individual Facebook Reel and click **Get cover link from tab** in the side panel. Use **Copy link** or **Open image** to check the result. The extension prefers the visible video's poster, then a full-size image over that video, then matching page preview metadata. Page preview metadata may lag behind a Reel change, and image URLs may stop working later. If nothing suitable is loaded, the field stays empty.
6. Choose **English** from the **Language** menu at the top of the side panel if desired. After scanning, **ACCOUNT** shows `[Facebook]` or `[TikTok]` before the display name when the selected platform provides it; the same label appears in account status and video cards. Accounts with the same name on one platform also show their URLs in **ACCOUNT**. Rescanning updates older saved videos for that account. The account URL or ID remains the stable key. Selecting an **ACCOUNT** updates the account URL field and its profile link; **All accounts** clears the field. Typing a different valid account URL resets search, ranking, time, account, group, source, minimum-view, Top, and batch-group filters. Open **Account groups** to create a group, select it, then add saved accounts. Choose a group under **Advanced filters** to rank only its accounts. CSV import is under **Import data or view sample**.
7. Choose **Select Top by**, **Top**, then optionally **Reorder Top by**. For example, **Most shares → Top 10 → Newest** selects the ten most-shared videos from the filtered data, then shows only those ten in newest-first order. **Break ties by** applies only when two videos match on the reorder criterion. Videos with missing values rank last at the relevant step. Use the button on a video card to mark it **Used** or **Unused**, then choose a usage status under **Advanced filters**. Under **Export scope**, choose **Current list (Top)** to export exactly the displayed rows and order, **All saved videos**, **One account group**, or **One account**. The latter three export all saved videos in that scope, regardless of ranking filters or Top, ordered by **Select Top by**. The export panel shows the row count before downloading CSV or XLSX. Group membership selects videos but is not added as a column. CSV/XLSX includes a `used` column; importing a CSV with `used=1` restores that mark. **Restore last deletion** brings back videos from the most recent delete action and then clears that backup.

   On a saved Facebook Reel card, click **Update** to reload that Reel if it is already open, or load it in a temporary background tab, then read its visible view, like, comment, and share counts again. Only values Facebook displays are updated; missing counters retain their saved values. The temporary tab closes when the check finishes. A message on the card reports which counters were read or why the update failed.

`npm run dev` serves the UI in a browser for quick development. To test extension behavior, run `npm run build`, load `dist` in `chrome://extensions`, and click **Reload** on the extension card after each new build. Run `npm run package` when you need a ZIP in `release/`.

## Architecture

```
public/manifest.json       MV3 manifest; sidePanel, activeTab, scripting, optional Facebook/TikTok host access
public/service-worker.js   opens the side panel when the extension icon is clicked
src/main.ts                side-panel state, scan coordination, filters, and export
src/ui/template.ts         side-panel HTML template
src/ui/dashboard-model.ts  filtered rankings and statistics for one render
src/ui/group-manager.ts    account group controls and drag ordering
src/ui/reel-card.ts        video result cards and row actions
src/ui/static-translations.ts binds static template text for language changes
src/ui/dom.ts              small DOM text helper
src/style.css              formatted dashboard and responsive styles
src/browser/scan-protocol.ts shared scan messages and diagnostics
src/browser/scan-session.ts validates scan updates and buffers Reel progress
src/browser/scan-status.ts bilingual scan progress and completion messages
src/browser/tab-navigation.ts tab load and navigation waits
src/browser/reel-snapshot.ts reads metrics from one Facebook Reel tab
src/i18n.ts                English UI and error-message translations
src/data/csv.ts            CSV parsing, writing, and column mapping
src/data/normalize.ts      counts, URLs, dates, and Reel identity
src/data/engine.ts         deduplication, filtering, ranking, and statistics
src/data/visible-reel.ts   merges partial video observations from the tab
src/data/reel-writes.ts    plans changed IndexedDB records for each update
src/data/sources.ts        source contract, CSV adapter, and ingestion validation
src/data/account-context.ts account URL context
src/data/groups.ts        named account group operations
src/facebook/content.ts    visible Reel cards and bounded page requests or scrolling
src/facebook/context.ts    Page and profile Reels URL recognition
src/facebook/extract.ts    Reel URL and visible metric extraction
src/facebook/observer.ts   observes GraphQL responses and requests more Reel list pages when possible
src/facebook/pagination.ts parses Reel cursors and updates a recognized request variable
src/facebook/graph.ts      extracts Reel URLs, captions, dates, and metrics from those responses
src/facebook/name.ts       resolves Facebook display names for saved accounts
src/tiktok/context.ts      TikTok profile and video URL recognition
src/tiktok/parse.ts        extracts video metrics from TikTok data loaded in the tab
src/tiktok/observer.ts     observes TikTok video responses already loaded in the profile tab
src/tiktok/content.ts      reads visible video cards and scrolls the profile tab
scripts/build-content.mjs  builds MV3 content scripts separately
src/data/db.ts             local IndexedDB storage
src/data/xlsx.ts           local XLSX generation
public/sample-reels.csv    synthetic UI test data, not real Facebook data
public/privacy.html        Vietnamese privacy page included in the extension
public/privacy-en.html     English privacy page included in the extension
```

The processing layer accepts `Reel` records, so a permitted data source can be added later without changing the ranking algorithms.

The [Phase 4 research report](docs/facebook-integration-research.md) records earlier Facebook access and API limitations. Scanning starts only when the user clicks Scan on a supported tab. Facebook pagination reuses request parameters in that tab's memory to ask Facebook for subsequent Reel list pages; the browser handles same-origin session cookies. The extension does not read or store cookies, make its own TikTok API requests, or bypass access controls. See the [privacy policy](docs/privacy.md) and [release checklist](docs/release-checklist.md).

## When a scan finds no results

- Read the status line below the Scan button. If Chrome asks for access to Facebook or TikTok, choose **Allow**. If access is denied, Scan reports the missing permission.
- If the status shows **0 candidate links**, confirm that the tab shows the account's Reels grid, wait for it to load, and scan again. If links are present but **0 Reels** are found, Facebook may have changed its Reel URL format. Capture the Reels grid and status line for diagnosis. For profiles, include the URL shape with the name or ID redacted if needed.
- If Reels are found but **0 have views**, the extractor has not recognized how Facebook displays views on that account. Do not invent missing numbers.
- A Facebook scan status of **0 pages requested** means the observed list response did not provide a usable cursor/request, or pagination was rejected. The scan continues by scrolling; send the final scan status to diagnose coverage.
- If views are found but **0 Reels have Facebook response data**, the observer has not recognized that account's response structure. Posted dates, likes, and comments may remain blank; capture the status line for further diagnosis.
- The scan status now shows how many videos have Share counts. A visible Share count on an opened Reel does not establish that Facebook included it in the Reels grid response. If Share coverage stays at zero, capture the relevant GraphQL response for one opened Reel with sensitive fields removed; see [Share count research](docs/facebook-share-research.md).
- On TikTok, scan the public `tiktok.com/@username` profile itself. If video tiles show views but likes, comments, shares, or dates remain blank, TikTok may not have loaded those fields into the tab. Capture the profile URL shape and the scan status for diagnosis. This path needs a live profile check in a logged-in browser.
- `Permissions-Policy` warnings and the `Stop!` message in DevTools Console are emitted by Facebook when the console opens; they are not FFB Lens errors. Do not paste code into the console.

## CSV format

The `reel_url` column is required. Other columns are optional:

`page_name,page_url,reel_id,reel_url,caption,views,likes,comments,shares,published_at,collected_at,source`

Comma, semicolon, and tab delimiters are supported, along with a UTF-8 BOM, quoted fields, and multiline cells. Counts such as `1.2K`, `2.5M`, `1,2 trieu`, and `1,234` are normalized. Invalid or missing values remain blank. Dates may use ISO format or `dd/mm/yyyy`. Rows without a valid HTTP(S) video URL are skipped. The account URL entered in the UI supplies `page_url` only when that CSV field is blank. TikTok video URLs use the same `reel_url` CSV field for compatibility with existing exports.

## Manual test checklist

1. On a Page or profile Reels tab, open the side panel and confirm that the account URL is recognized. Select 10 steps and click **Scan videos on tab**. Check the page-request and scroll counts, that the video count grows, and that each result opens its original video. Repeat on a Page where cursor pagination is available and compare results with a scroll-only scan.
2. Compare several Reels with Facebook and, for a matching Page, a SortLens export. Check posted dates, likes, comments, and the response-data count in the status line. Unavailable metrics must stay blank; rounded values such as `1.2M` are approximate. Stop and rescan to verify that Reels are not duplicated.
3. To test sample data, open **Import data or view sample**. The sample contains six Reels; its Vietnamese 1.2-million count should parse as 1,200,000.
4. Switch between Top 10 and Top 20, select Top by shares, then reorder the chosen videos by date. Confirm that videos outside the selected Top N do not enter after reordering. Try the tie-breaker and the 7/30/90-day, custom date, account, source, and minimum-view filters.
5. Check the six summary cards, the most-viewed Reel, and Outlier Score. Outlier scores should appear for sample Reels with enough view data in the same account cohort.
6. Export CSV and XLSX, then check row order, row counts, source columns, and `outlier_score` in both files.
7. Close and reopen the side panel to confirm that IndexedDB records remain. Select an **ACCOUNT**, then use **Delete account videos** to remove only that account's saved videos. The button is disabled for **All accounts**. The confirmation counts every saved video for that account, including videos outside the current search, time, source, and Top filters.
8. If Facebook changes its DOM, record the account URL, a screenshot of a Reel card, and the visible metric for extractor updates. End-to-end behavior on a logged-in profile has not yet been verified in this environment.
9. On a TikTok profile, confirm the first video tile, another tile loaded after scrolling, and the corresponding records in the side panel. Open a video to compare available metrics. TikTok end-to-end behavior has not yet been verified in this environment.

## Scope and limitations

- Implemented: fixed-step and until-end Facebook Page/profile Reels and TikTok profile video scans, visible URL/metric extraction, observation of platform video responses, experimental Facebook Reel list pagination using the tab's browser session, stop controls, deduplication, named account groups, video rankings, filters, statistics, local storage, CSV import, and video CSV/XLSX export.
- Facebook feed post scanning has been removed. Existing post records saved by older versions remain in Chrome's local IndexedDB but this version does not read, display, or update them.
- Batch rescanning uses accounts already present in saved video records. It opens active tabs in the current Chrome window and closes only tabs it created. An account that has no saved video or valid account URL is not in the batch list. Batch scanning stops if the side panel is closed; it is user-initiated, not scheduled.
- Not implemented: verification of an account's complete Reel history, the official Meta Graph API, or video image/audio analysis. The AI feature was removed.
- Limits: Facebook and TikTok can change their DOM or response structures, and metrics may be rounded or missing. Facebook request pagination depends on a recognized cursor; one Edge Page scan reported four requested pages before Facebook reported the end of the list. A failed request falls back to scrolling. TikTok profile tiles often expose views only; likes, comments, shares, and dates require those fields to be present in data already loaded by the tab. The TikTok path has not yet been checked on a logged-in live profile in this environment. Top N covers **videos reached within the selected scan scope**, not necessarily an account's full history; until-end scans stop at 1,500 recognized videos or 30 minutes per account if the list does not end first. Share counts on Facebook often appear only after opening an individual Reel. CSV input is limited to 20 MB, and the list shows at most 100 rows.

### Outlier Score

`Outlier Score = Reel views / median views of Reels from the same account in the selected period`. It is calculated only when the cohort has at least five Reels with views and a median above zero. The cohort uses the stored data and is unaffected by search, source, minimum views, and Top, so changing those filters does not change a Reel's score. Reels without an account or views have no score. Insufficient data is shown as `—` and exported as a blank value.

## Facebook access notes

1. Prefer exports or data provided by an account owner with confirmed usage rights; retain `source` and `collected_at`.
2. Before designing an official Meta Graph API connector, determine the account type, permissions, and approved features. Access to an owned Page and access to another Page's public content are different cases; do not assume the API returns every Reel's views.
3. After the user clicks Scan, the content script reads the DOM and Reel responses Facebook loads in the open tab. It may request further Reel list pages using the same tab's session, with scrolling as a fallback. [Meta states that automated collection from its products requires permission](https://about.fb.com/news/2021/04/how-we-combat-scraping/). Chrome's `activeTab` permission does not grant Meta permission. Confirm the applicable terms before release or broad use.

References: [Chrome Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel), [Chrome Manifest](https://developer.chrome.com/docs/extensions/reference/manifest), [Meta Page API](https://developers.facebook.com/docs/graph-api/reference/page/), [Meta Page Feed](https://developers.facebook.com/docs/graph-api/reference/page/feed/), and [Meta on automated collection](https://about.fb.com/news/2021/04/how-we-combat-scraping/).
