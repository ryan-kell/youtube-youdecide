# YouDecide

A browser extension that makes you decide how long you'll watch YouTube.

1. **When you open YouTube**, it asks how long this viewing session is.
2. **During the session**, it only shows videos that fit in the time you have left
   (home, search, the "up next" sidebar). Shorts, live streams and anything whose
   length can't be read are hidden. A small timer sits in the bottom-left corner.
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

## Settings

Edit the top of `shared.js`: cooldown length, minimum reason length, preset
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
in `chrome://extensions`. To cover incognito windows, enable "Allow in Incognito"
on the extension's details page.
