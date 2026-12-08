# Privacy Policy — FFB Lens

Updated December 8, 2026. Applies to FFB Lens extension version 0.9.11.

## Data processed

- When a user clicks **Scan videos on tab** on a Page or profile Reels tab, the extension reloads that tab once, reads Reel cards, and observes GraphQL responses Facebook loads in it. If it recognizes a Reel list response and a usable pagination cursor, it may request subsequent list pages from Facebook using the same tab's browser session. If this does not work, it continues by scrolling. Users can choose 10–100 steps or scan until the platform reports the end of the list or scrolling at the bottom finds no new videos. Until-end mode stops after 1,500 recognized videos or 30 minutes per account as a safety limit. It retains the account display name when available, account and Reel URLs, captions, posted dates, views, likes, comments, and shares when available. A user-selected CSV can also be read. Normalized data is stored in Chrome IndexedDB on the device.
- When the user starts **Rescan saved accounts**, the extension selects only saved accounts on the chosen platform, opens one active tab for each account in turn, reads and saves the available video data within the selected scan scope, then closes that tab. The user can stop the queue. Accounts without a valid profile URL are skipped.
- The account URL provides context for scanned Reels and CSV rows missing `page_url`. Request parameters needed for Facebook Reel pagination are held only in the tab's memory during the scan. The browser handles its own same-origin session cookies; the extension does not read or store cookies, passwords, or content outside the selected tab or tabs it creates for a user-started batch scan. Raw GraphQL responses and request parameters are not saved to IndexedDB or sent to an FFB Lens server.
- Named account groups and their account memberships are stored in a separate local IndexedDB object store. A group can contain Facebook and TikTok accounts. Selecting a group filters rankings or narrows a user-started batch scan; group data is not sent to a server or included in video exports.
- User-selected used marks are stored by video identity in a separate local IndexedDB object store. Rescanning updates video metrics without changing these marks. The marks can filter rankings and are included as a `used` column in CSV/XLSX exports; importing `used=1` restores a mark. Deleting a video does not erase its mark, so restoring or rescanning that video retains the status.
- Before a user-confirmed video deletion, the extension stores one local backup of the deleted videos. **Restore last deletion** merges that backup with current records and removes the backup. A later deletion replaces the previous backup. The backup is not uploaded or included in exports.
- On a TikTok profile, the extension reads visible video cards, page data, and video responses already loaded in that tab. It stores the profile display name when available, profile and video URLs, captions, posted dates, and available view, like, comment, and share counts in the same local IndexedDB. TikTok scans scroll until the selected step limit or the end of loaded videos, subject to the same safety limits in until-end mode. It does not make its own TikTok endpoint requests or store raw responses.
- When the user clicks **Get cover link from tab** on an individual Facebook Reel, the extension reads an image URL already present on that tab, shows it in the side panel, and offers Copy link and Open image. This URL is not saved in IndexedDB or exported with video data. Opening the image navigates Chrome to that URL at the user's request.

## Sharing and transmission

FFB Lens has no server, account system, analytics, or tracking code. The extension does not send collected URLs, metrics, or captions to FFB Lens or third parties. When a user opens an original Reel, Chrome navigates to that URL at the user's request.

## Permissions

The extension requests Chrome's `sidePanel`, `activeTab`, and `scripting` permissions. Scanning asks for optional host access to the selected platform. If Chrome has not exposed the active tab's URL when a user clicks **Use account from tab** or **Scan**, the extension asks for optional Facebook and TikTok host access so it can identify that tab. Chrome may retain this access for later scans, and the user can revoke it in extension settings. The extension registers a platform content script to observe video responses while on a Reels or TikTok profile tab. The card-reading and scrolling script is injected into the selected tab or the platform tabs opened for a batch scan the user starts. The extension does not request browsing-history access.

The Vietnamese/English language choice, expanded section states, and last selected batch-scan platform are stored in the extension's localStorage on the device so they persist when the side panel is reopened. The extension includes separate privacy pages for both languages.

## Deletion and export

Users can export displayed videos, all saved videos, one group, or one account as CSV or XLSX. Chrome saves the exported file as directed by the user. After an account is selected and the user confirms, **Delete account videos** removes only that account's saved videos. Each video card also has a delete button for that item. Before deletion, one local copy of the deleted videos is kept for **Restore last deletion**; the next deletion replaces it. Deleting videos leaves account group memberships in place. Deleting a group removes its name and memberships but keeps its accounts' videos. Older versions may have saved Facebook posts in a separate IndexedDB store. This version does not read, display, update, or delete those legacy records. Uninstalling the extension or clearing its data in Chrome may remove local records. FFB Lens has no server copy from which to restore them.

## Limitations

Results reflect only videos reached and recognized during scans, plus imported video data. Facebook metrics may be rounded or missing. Automated collection must comply with Meta's terms and the user's access rights.

If a future version changes how data is processed or shared, this policy and the notice in the extension must be updated before release.
