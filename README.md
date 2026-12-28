# Clearfeed for X

![Clearfeed for X on macOS. The purple toolbar menu shows tab and all-time ad counts.](media/clearfeed-preview.png)

Clearfeed is a free, open-source Chrome extension for macOS and Windows that hides labeled promoted posts and trends on X. Use its toolbar menu to pause blocking, view your ad counts, hide sidebar suggestions, and change its appearance.

## Install on macOS

1. Download the **macOS DMG** from the [latest release](https://github.com/nikkitaylor00/clearfeed-for-x/releases/latest) and double-click it in Finder.
2. Copy **Clearfeed Extension** into your Home folder. In Finder, choose **Go → Home** or press **⌘⇧H**.
3. In Chrome, open `chrome://extensions`. Turn on **Developer mode**, click **Load unpacked**, and select the copy of **Clearfeed Extension** in your Home folder.
4. Pin Clearfeed from Chrome’s Extensions menu, then open or refresh X. Clearfeed’s welcome page and the **Setup help** button can help you check the connection.

![Clearfeed’s welcome page with pinning and connection check instructions.](media/setup-preview.png)

The DMG also contains **Manual Setup.txt**, **LICENSE.txt**, and **Install Clearfeed.app**. The optional installer app copies the extension into your user Library, opens Chrome’s Extensions page, and copies the folder path. It requires macOS 13 or newer and may be blocked by Gatekeeper. The folder steps above work independently of the helper. Both methods require Chrome 123 or newer. [Chrome’s installation guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)

## Updates and removal

Open the newer DMG and copy the new extension files into the same folder you loaded in Chrome. Click **Reload** on Clearfeed’s card at `chrome://extensions`, then refresh X. Keeping the same folder preserves your settings and all-time count. In **Controls → Updates**, Clearfeed can check its public GitHub release once a day. You can turn checks off or check manually. The check sends no X data. Chrome needs a manual reload to apply the update. If you used the installer app, it placed the extension in `~/Library/Application Support/Clearfeed for X/extension`. You can update that copy using the app’s **Update Extension Files** button.

To remove Clearfeed, click **Remove** on its Chrome card. You can then delete the folder you used for the extension.

## Install on Windows

1. [Open the latest release](https://github.com/nikkitaylor00/clearfeed-for-x/releases/latest), download the Windows ZIP, right-click it in File Explorer, and choose **Extract All**.
2. Move the extracted **Clearfeed Extension** folder somewhere you’ll keep it, such as Documents.
3. In Chrome 123 or newer, open `chrome://extensions`. Turn on **Developer mode**, click **Load unpacked**, and select the **Clearfeed Extension** folder containing `manifest.json`.
4. Pin Clearfeed from Chrome’s Extensions menu, then open or refresh X. You can also open the **Windows Setup.txt** guide included in the ZIP.

To update, copy the new extension files into the same folder to keep your settings and all-time count. Click **Reload** on Clearfeed’s card at `chrome://extensions`, then refresh X.

## Scope and privacy

Clearfeed hides ads locally in Chrome after X loads them. It doesn’t automate any actions on your X account.

Clearfeed processes already loaded posts only on `x.com` and `www.x.com`. It keeps preferences and the all-time count in Chrome’s local extension storage and does not transmit browsing data. The current tab count restarts on page load. Unlabeled sponsorships may still appear, and changes to X’s feed can require a Clearfeed update. Clearfeed is independent of X.

## Build from source

The extension has no runtime dependencies. For development, select this repository folder in **Load unpacked**. Run `./scripts/package-macos.sh` on macOS with Node.js and the Xcode command-line tools to build the same DMG as the public release.

The native installer source is in [installer](installer). Set `CLEARFEED_NATIVE_INSTALLER=0` to build a files-only DMG. For a notarized private build with the app, set `CLEARFEED_CODESIGN_IDENTITY` to a Developer ID Application identity and `CLEARFEED_NOTARY_PROFILE` to an existing notarytool keychain profile. [Apple’s notarization workflow](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution/)

On Windows, run `./scripts/package-windows.ps1` in PowerShell to build the ZIP in `dist`.

Clearfeed is released under the [MIT license](LICENSE).

## Favorites

Open the **Favorites** tab to save people by their @handle and topics by keyword, phrase or hashtag. You can also save a person from their X profile. Matching posts get a subtle blue spotlight by default. Choose Blue, Teal, Sage, Graphite, Amber, Violet or a custom color under **Spotlight color** in Favorites. The color is saved locally and applies to open X tabs. **Open favorites feed** opens X search for your saved people and topics. Each saved item also links to its profile or search. Favorites and preferences stay in local Chrome storage.

Version 1.4.1 fixes feed jumping by retiring the in-place favorites-only filter. Use **Open favorites feed** to view your saved people and topics through X search. Favorites highlights preserve the size and position of posts in Home.

Use **Favorites on X** to pause or resume all Favorites features on X. **Spotlight matching posts** and **Save button on profiles** can also be switched independently. Pausing keeps saved people, topics, colors and individual switch preferences. Ad blocking has its own control.

## Snooze Topics

In Controls, turn on **Snooze Topics** or open **Choose topics & duration**. Select Politics, Sports, Business & Finance, Science & Technology, Entertainment & Arts, Artificial Intelligence, Gaming, Crypto or Videos. Add your own words, phrases or hashtags. Choose 24 hours, 3 days, 7 days, 30 days or **Until I resume**, then apply. Applying a selection starts its duration from now.

While enabled, a **Snooze topics** button on X opens the same popup. Matching posts receive a cover with **Show this post** and **Manage topics**. The cover preserves the original post height to keep X’s scrolling feed stable. Pausing restores posts immediately and keeps your snoozes, with timers continuing to run. Deselect topics to resume them, or deselect everything and choose **Resume all topics**. Timed snoozes expire automatically. Choices and expiry times stay saved locally through Chrome restarts.

Categories match English words and hashtags in loaded post text. They can miss relevant posts or match a word used in another context. Videos detects embedded video players. Clearfeed handles these snoozes locally in Chrome.

## Extension menu

Click Clearfeed’s Chrome toolbar icon to open its original compact menu. **Choose topics & duration** opens a themed Snooze Topics dialog inside that menu. Closing or applying the dialog returns to the menu. Topic choices use two compact columns and follow Clearfeed’s saved System, Light or Dark appearance.

The in-page **Snooze topics** and **Manage topics** buttons request the same toolbar popup. If Chrome cannot open it automatically, click Clearfeed’s toolbar icon to continue. Very long custom-topic lists can scroll within the dialog to keep every choice accessible.

Snooze displays **Posts snoozed this tab** and a saved **All-time snoozed** count in the menu and topic dialog. Counts increase when a post receives a snooze cover, once per post per page load. Rescans and toggling Snooze off and on do not add the same post again. Showing a post keeps its historical count. The tab count resets on refresh, while the all-time total survives Chrome restarts. Counting starts with this update and does not reconstruct earlier snoozes.

## Feed view counts

**Feed view counts** in Preferences shows the post’s local date and time followed by its view count above the action buttons in the feed, when X has already loaded that count. Comments and replies on a post page show a compact views indicator in their action row. It is on by default and can be switched off independently. Native view counters are left in place without duplicates. Clearfeed never invents a count: if X omits the data, no indicator appears.

Opening a post or photo and returning to Home preserves your position when the timeline is available. Photos keep the feed layout behind the viewer.

Enable **Feed engagement counts** in Preferences to try the beta. It restores likes, replies, quotes, and reposts when X has already loaded the counts and does not show them in the action row. Views has its own switch.

This feature reads only the matching post’s already loaded count data from X’s local rendering objects. It does not open posts, call X APIs, intercept requests, read cookies, or automate account actions. The date line reserves its space before counts arrive so updates do not resize posts. Switching the feature off removes the added line. Dates use your device’s timezone. Counts reflect the loaded snapshot and can differ from a freshly opened post. No view counts or post IDs are saved. X can change its page structure and break this feature.

## Analytics quick view

Open **Analytics** in the toolbar menu for a direct link to X Analytics. When you visit the Overview tab, Clearfeed can save the displayed summary cards and time locally. Use **Clear quick view** to remove the snapshot, or switch off **Save a local quick view** to stop saving. The snapshot uses the date range and filters selected on X.

Local display changes are not a guarantee against detection or account enforcement. X controls its rules and enforcement; Clearfeed cannot promise that using an extension is risk-free.
