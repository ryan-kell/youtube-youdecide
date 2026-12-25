# YouDecide

A browser extension that makes you decide how long you'll watch YouTube.

1. **When you open YouTube**, it asks how long this viewing session is.
2. **During the session**, it only shows videos that fit in the time you have left
   (home, search, the "up next" sidebar). Shorts, live streams and anything whose
   length can't be read are hidden. A small timer sits in the bottom-left corner.
   In the last 5 minutes the timer turns amber, and a banner at the top of the page
   warns that results may be limited and says how many longer videos are hidden.
   A thin bar across the top of the page empties over the whole session.
   If a video is opened that won't finish in the time left (by autoplay, a playlist,
   a direct link, or because time passed after the results loaded), a small notice
   in the bottom-right corner says how much of it won't play. The video keeps
   playing, and "Got it" dismisses the notice.
3. **When time is up**, YouTube is locked behind a "Viewing session has ended" screen.
   Videos pause and clicks and keyboard shortcuts are blocked.
4. **To unlock**, you have to type (not paste) why you're extending, then wait out a
   5-minute cooldown: *"Maybe stare at a wall for a bit and decide if you need to
   continue watching."* Then you pick a new session length.

The timer is saved as an end time, so reloading the page, opening new tabs or
restarting the browser doesn't reset it. All YouTube tabs lock together. A lockout
clears at midnight.

## Install (Chrome, Edge, Brave)

1. Download this folder (Code → Download ZIP, then unzip).
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the folder.
5. Open youtube.com.

The toolbar button shows time left and the reasons you've given today, and has an
"End my session now" button.

## Install (Firefox)

Needs Firefox 140 or newer (142 on Android).

**To try it out** (removed when Firefox restarts):
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `manifest.json` in this folder.

**To keep it installed**, Firefox needs a signed copy. Signing is free and private
(the add-on isn't listed publicly):
1. Create a free account at addons.mozilla.org and get API keys under
   *Developer Hub → Manage API Keys*.
2. In this folder run:
   ```
   npx web-ext sign --channel=unlisted --api-key=YOUR_KEY --api-secret=YOUR_SECRET
   ```
3. Open the `.xpi` file it creates in `web-ext-artifacts/` with Firefox.

(Firefox Developer Edition or Nightly can install it unsigned instead: set
`xpinstall.signatures.required` to `false` in `about:config`.)

**Allow it on YouTube.** Firefox may install it with site access turned off. If the
YouDecide toolbar popup shows "Allow on YouTube", click it. (Or: Extensions button
→ YouDecide → *Always allow on youtube.com*.)

## Settings

Edit the top of `shared.js`: cooldown length, when the "almost over" banner appears, minimum reason length, preset
buttons, whether Shorts and live streams are hidden. Reload the extension in
`chrome://extensions` afterwards.

## When filtering stops working

YouTube changes its page structure from time to time. All the selectors the
extension relies on are in `selectors.js`. Inspect a video card in DevTools and
update the card or duration-badge selectors there.

## Files

| File | What it does |
|---|---|
| `manifest.json` | Extension setup (Manifest V3) |
| `shared.js` | Settings and session-state logic |
| `selectors.js` | YouTube page selectors |
| `content.js` | Prompt, filtering, lock screen, unlock reason, cooldown |
| `background.js` | Toolbar badge, "Close YouTube" button |
| `popup.html` / `popup.js` | Toolbar popup |

## Limits

This adds friction rather than a hard block: you can always disable the extension
in `chrome://extensions` or `about:addons`. A temporarily loaded Firefox add-on
is also removed by restarting Firefox, so use the signed install for real use. To cover incognito windows, enable "Allow in Incognito"
on the extension's details page.
