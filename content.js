// YouDecide content script: session prompt, video filtering, progress bar,
// "won't finish" notice, lock screen, unlock reason and cooldown.
// Runs on every YouTube page.

(() => {
  if (globalThis.__ydLoaded) return;
  globalThis.__ydLoaded = true;

  const SEL = globalThis.YD_SEL;
  const TIME_RE = /(?:^|\s)((?:\d+:)?\d{1,2}:\d{2})(?:\s|$)/;

  let state = null;       // saved state; null until loaded
  let uiStep = null;      // "reason" while the user is writing an unlock reason
  let currentView = null; // loading | none | active | ended | reason | cooldown
  let tooLongCount = 0;   // results hidden on this page for being too long
  // "Won't finish" notice: each video is checked once, when it starts playing.
  let fitSession = null;    // startedAt of the session the results below belong to
  let checkedVideo = null;  // video id already checked
  let longVideo = null;     // video id that won't finish before the session ends
  let dismissedVideo = null; // video id whose notice was acknowledged

  // ---------------------------------------------------------------------------
  // Page-level styles (hiding cards, freezing scroll while locked)
  // ---------------------------------------------------------------------------
  const pageStyle = document.createElement("style");
  pageStyle.textContent = `
    .yd-hidden { display: none !important; }
    .yd-pending { opacity: 0 !important; pointer-events: none !important; }
    html.yd-locked, html.yd-locked body { overflow: hidden !important; }
  `;

  // ---------------------------------------------------------------------------
  // Our UI lives in a shadow root so YouTube's CSS can't touch it.
  // ---------------------------------------------------------------------------
  const host = document.createElement("yd-root");
  const shadow = host.attachShadow({ mode: "open" });
  const uiStyle = document.createElement("style");
  uiStyle.textContent = UI_CSS();
  const overlay = document.createElement("div");
  overlay.id = "overlay";
  overlay.hidden = true;
  const pill = document.createElement("div");
  pill.id = "pill";
  pill.hidden = true;
  const banner = document.createElement("div");
  banner.id = "banner";
  banner.setAttribute("role", "status");
  banner.hidden = true;
  const fitNote = document.createElement("div");
  fitNote.id = "fitnote";
  fitNote.setAttribute("role", "status");
  fitNote.hidden = true;
  for (const t of ["keydown", "keyup", "keypress"]) {
    fitNote.addEventListener(t, (e) => e.stopPropagation());
  }
  const progress = document.createElement("div");
  progress.id = "progress";
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", "Viewing session time left");
  progress.hidden = true;
  const progressFill = document.createElement("div");
  progressFill.id = "progress-fill";
  progress.append(progressFill);
  shadow.append(uiStyle, overlay, pill, banner, fitNote, progress);

  // Keys typed in our text boxes must not reach YouTube's keyboard shortcuts.
  for (const t of ["keydown", "keyup", "keypress"]) {
    overlay.addEventListener(t, (e) => e.stopPropagation());
  }

  function mount() {
    const root = document.documentElement;
    if (!root) return;
    if (!pageStyle.isConnected) root.appendChild(pageStyle);
    if (!host.isConnected) root.appendChild(host);
  }
  mount();
  // Put our elements back if anything removes them.
  new MutationObserver(mount).observe(document, { childList: true, subtree: false });
  new MutationObserver(mount).observe(document.documentElement, { childList: true });

  // ---------------------------------------------------------------------------
  // Blocking: while not in an active session, nothing on YouTube can be used.
  // ---------------------------------------------------------------------------
  const isBlocking = () => currentView !== "active";

  const swallow = (e) => {
    if (!isBlocking()) return;
    if (e.composedPath().includes(host)) return; // our own buttons/inputs
    e.stopImmediatePropagation();
    e.preventDefault();
  };
  for (const t of ["keydown", "keyup", "keypress", "mousedown", "mouseup", "click",
                   "dblclick", "wheel", "touchstart", "touchmove", "contextmenu"]) {
    window.addEventListener(t, swallow, { capture: true, passive: false });
  }

  function pauseAllMedia() {
    document.querySelectorAll("video, audio").forEach((m) => {
      if (!m.paused) m.pause();
    });
  }
  document.addEventListener("play", (e) => {
    if (!(e.target instanceof HTMLMediaElement)) return;
    if (currentView === "active") tick(); // run the "won't finish" check right away
    if (isBlocking()) e.target.pause();
  }, true);
  document.addEventListener("durationchange", (e) => {
    if (currentView === "active" && e.target instanceof HTMLMediaElement) tick();
  }, true);

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  function computeView() {
    if (!state) return "loading";
    const eff = YD.effective(state);
    if (eff !== "ended") uiStep = null;
    if (eff === "ended" && uiStep === "reason") return "reason";
    if (eff === "active") checkVideoFits();
    return eff;
  }

  // ---------------------------------------------------------------------------
  // "Won't finish" notice. The feed only lists videos that fit, but a video can
  // still be opened that doesn't: time passed since the list loaded, autoplay,
  // end-of-video suggestions, playlists or a direct link. Check when it starts
  // and show a small dismissible notice; the video keeps playing.
  // ---------------------------------------------------------------------------
  function currentVideoId() {
    if (location.pathname !== "/watch") return null;
    return new URLSearchParams(location.search).get("v");
  }

  function checkVideoFits() {
    if (fitSession !== state.startedAt) { // new session: start fresh
      fitSession = state.startedAt;
      checkedVideo = longVideo = dismissedVideo = null;
    }
    const id = currentVideoId();
    if (!id || id === checkedVideo) return;
    if (document.querySelector(SEL.adShowing)) return; // wait for the real video
    const video = document.querySelector(SEL.mainVideo);
    if (!video || !isFinite(video.duration) || video.duration <= 0) return; // not loaded yet
    const needSec = video.duration - video.currentTime;
    const leftSec = (state.endsAt - Date.now()) / 1000;
    checkedVideo = id;
    longVideo = needSec > leftSec + 5 ? id : null;
  }

  function updateFitNote(left) {
    const id = currentVideoId();
    const video = id && document.querySelector(SEL.mainVideo);
    const show = !!video && id === longVideo && id !== dismissedVideo;
    fitNote.hidden = !show;
    if (!show) return;
    const cutSec = video.duration - video.currentTime - left / 1000;
    if (cutSec <= 5) { fitNote.hidden = true; return; } // it fits now (e.g. skipped ahead)
    const text = `About ${YD.fmt(cutSec * 1000)} of it won't play before your session ends at ${YD.fmtClock(state.endsAt)}.`;
    const p = fitNote.querySelector("p");
    if (p) { p.textContent = text; return; }
    fitNote.replaceChildren(
      h("strong", {}, "This video is longer than your session"),
      h("p", {}, text),
      h("button", { onclick: () => { dismissedVideo = id; fitNote.hidden = true; } }, "Got it"),
    );
  }

  async function startSession(minutes) {
    minutes = Math.round(Number(minutes));
    if (!(minutes >= 1 && minutes <= YD.MAX_MINUTES)) return;
    const now = Date.now();
    const fresh = await YD.load();
    await YD.save({
      ...fresh,
      status: "active",
      minutes,
      startedAt: now,
      endsAt: now + minutes * 60_000,
      cooldownEndsAt: null,
    });
  }

  async function submitReason(reason) {
    const fresh = await YD.load();
    const now = Date.now();
    const extensions = [...(fresh.extensions || []), { at: now, reason }].slice(-200);
    uiStep = null;
    await YD.save({
      ...fresh,
      status: "cooldown",
      cooldownEndsAt: now + YD.COOLDOWN_MS,
      extensions,
    });
  }

  function closeTab() {
    chrome.runtime.sendMessage({ type: "closeTab" }).catch(() => {});
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  function append(parent, ...children) {
    parent.append(...children.filter((c) => c != null && c !== false));
  }

  function render(view) {
    currentView = view;
    document.documentElement.classList.toggle("yd-locked", isBlocking());
    overlay.hidden = view === "active";
    pill.hidden = view !== "active";
    progress.hidden = view !== "active";
    if (view !== "active") fitNote.hidden = true;
    if (view !== "active") banner.hidden = true;
    overlay.replaceChildren();

    if (view === "active") {
      filterVideos();
      return;
    }
    pauseAllMedia();
    if (view === "loading") return; // just the dark backdrop
    const card = h("div", { class: "card", role: "dialog", "aria-modal": "true" });
    overlay.append(card);
    ({ none: renderPrompt, ended: renderEnded, reason: renderReason, cooldown: renderCooldown })[view](card);
    const focusable = card.querySelector("[autofocus]");
    if (focusable) setTimeout(() => focusable.focus(), 0);
  }

  function renderPrompt(card) {
    const afterCooldown = state.status === "cooldown";
    const input = h("input", {
      type: "number", min: 1, max: YD.MAX_MINUTES, placeholder: "Custom", "aria-label": "Minutes",
    });
    append(card,
      h("div", { class: "eyebrow" }, "YouDecide"),
      h("h1", {}, "How long is this viewing session?"),
      h("p", { class: "sub" },
        afterCooldown
          ? "Cooldown's over. If you still want to watch, pick a length."
          : "You'll only see videos that fit in the time you have left."),
      h("div", { class: "presets" },
        YD.PRESETS.map((m) => h("button", { class: "preset", onclick: () => startSession(m) },
          m >= 60 && m % 60 === 0 ? `${m / 60} hr` : `${m} min`))),
      h("form", {
        class: "custom",
        onsubmit: (e) => { e.preventDefault(); startSession(input.value); },
      }, input, h("span", {}, "minutes"), h("button", { type: "submit", class: "primary" }, "Start")),
      h("button", { class: "link", onclick: closeTab }, "Actually, close YouTube"),
    );
  }

  function renderEnded(card) {
    const count = YD.todaysExtensions(state).length;
    append(card,
      h("div", { class: "eyebrow" }, "YouDecide"),
      h("h1", {}, "Viewing session has ended"),
      h("p", { class: "sub" },
        `Your ${state.minutes}-minute session ended at ${YD.fmtClock(state.endsAt)}.`),
      h("div", { class: "actions" },
        h("button", { class: "link", onclick: closeTab, autofocus: true }, "Close YouTube"),
        h("button", { class: "secondary", onclick: () => { uiStep = "reason"; tick(); } },
          "Unlock new viewing session")),
      count ? h("p", { class: "note" },
        `You've extended ${count} time${count === 1 ? "" : "s"} today.`) : null,
    );
  }

  function renderReason(card) {
    const min = YD.MIN_REASON_CHARS;
    const counter = h("div", { class: "count" }, `0 / ${min}`);
    const submit = h("button", { type: "submit", class: "secondary", disabled: true },
      `Submit and wait ${Math.round(YD.COOLDOWN_MS / 60000)} minutes`);
    const area = h("textarea", {
      rows: 4, autofocus: true, "aria-label": "Why are you extending this session?",
      placeholder: "Type it out. Pasting is turned off.",
      onpaste: (e) => e.preventDefault(),
      ondrop: (e) => e.preventDefault(),
      oninput: () => {
        const n = area.value.trim().length;
        counter.textContent = `${n} / ${min}`;
        counter.classList.toggle("ok", n >= min);
        submit.disabled = n < min;
      },
    });
    const earlier = YD.todaysExtensions(state);
    append(card,
      h("h1", {}, "Why are you extending this session?"),
      h("p", { class: "sub" },
        `Be honest with yourself. After you submit, there's a ${Math.round(YD.COOLDOWN_MS / 60000)}-minute cooldown.`),
      h("form", {
        class: "reason",
        onsubmit: (e) => {
          e.preventDefault();
          const reason = area.value.trim();
          if (reason.length >= min) submitReason(reason);
        },
      }, area, counter,
        h("div", { class: "actions" },
          h("button", { type: "button", class: "link", onclick: () => { uiStep = null; tick(); } },
            "Never mind"),
          submit)),
      earlier.length ? h("div", { class: "history" },
        h("div", { class: "history-title" }, "Your reasons earlier today"),
        h("ul", {}, earlier.slice(-5).reverse().map((e) =>
          h("li", {}, h("span", { class: "when" }, YD.fmtClock(e.at)), ` "${e.reason}"`)))) : null,
    );
  }

  function renderCooldown(card) {
    const last = (state.extensions || []).at(-1);
    card.classList.add("cooldown");
    append(card,
      h("div", { class: "timer", id: "cooldown-timer" }, YD.fmt(state.cooldownEndsAt - Date.now())),
      h("h1", {}, "Maybe stare at a wall for a bit"),
      h("p", { class: "sub" }, "and decide if you need to continue watching."),
      last ? h("blockquote", {}, `Your reason: "${last.reason}"`) : null,
      h("button", { class: "link", onclick: closeTab }, "I'm done, close YouTube"),
    );
  }

  function updateLiveText() {
    if (currentView === "cooldown") {
      const t = shadow.getElementById("cooldown-timer");
      if (t) t.textContent = YD.fmt(state.cooldownEndsAt - Date.now());
    } else if (currentView === "active") {
      const left = state.endsAt - Date.now();
      let text = `${YD.fmt(left)} left`;
      const v = location.pathname === "/watch" && document.querySelector("video");
      if (v && isFinite(v.duration) && v.duration - v.currentTime > left / 1000 + 5) {
        text += " · this video won't fit";
      }
      pill.textContent = text;
      pill.classList.toggle("warn", left < 2 * 60_000);
      pill.classList.toggle("soon", left >= 2 * 60_000 && left < YD.ALMOST_OVER_MS);
      updateBanner(left);
      updateProgress(left);
      updateFitNote(left);
    }
  }

  // Thin bar across the top of the page that empties over the whole session.
  function updateProgress(left) {
    const total = state.endsAt - state.startedAt;
    const pct = total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 0;
    progressFill.style.width = `${pct}%`;
    progress.setAttribute("aria-valuenow", String(Math.round(pct)));
    progress.title = `${YD.fmt(left)} of ${state.minutes} min left`;
    progressFill.classList.toggle("soon", left >= 2 * 60_000 && left < YD.ALMOST_OVER_MS);
    progressFill.classList.toggle("warn", left < 2 * 60_000);
  }

  // Near the end of a session most results are longer than the time left, so
  // say why the page looks sparse. Not shown on video pages, where it would
  // cover the player.
  function updateBanner(left) {
    const show = left < YD.ALMOST_OVER_MS && location.pathname !== "/watch"
      && !location.pathname.startsWith("/shorts");
    banner.hidden = !show;
    if (!show) return;
    const hidden = tooLongCount
      ? ` ${tooLongCount} longer video${tooLongCount === 1 ? "" : "s"} hidden here.`
      : "";
    banner.replaceChildren(
      h("strong", {}, `Session almost over: ${YD.fmt(left)} left.`),
      ` Only videos shorter than that are shown, so results may be limited.${hidden}`,
    );
    banner.classList.toggle("warn", left < 2 * 60_000);
  }

  // ---------------------------------------------------------------------------
  // Video filtering
  // ---------------------------------------------------------------------------
  function parseDuration(text) {
    const parts = text.split(":").map(Number);
    if (parts.some((n) => Number.isNaN(n))) return null;
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }

  function cardInfo(card) {
    if (card.querySelector(SEL.shortsLink)) return { kind: "short" };
    for (const el of card.querySelectorAll(SEL.durationBadge)) {
      const t = el.textContent.replace(/\s+/g, " ").trim();
      const m = t.match(TIME_RE);
      if (m) return { kind: "video", sec: parseDuration(m[1]) };
      if (/^(live|premiere|upcoming)/i.test(t)) return { kind: "live" };
    }
    if (card.querySelector(SEL.liveBadge)) return { kind: "live" };
    return { kind: "unknown" };
  }

  function filterVideos() {
    if (currentView !== "active" || !state) return;
    const remainingSec = (state.endsAt - Date.now()) / 1000;

    if (YD.HIDE_SHORTS) {
      document.querySelectorAll(SEL.shortsShelves).forEach((el) => el.classList.add("yd-hidden"));
    }

    let tooLong = 0;
    for (const card of document.querySelectorAll(SEL.videoCards)) {
      // Only handle the outermost card; hiding an inner one leaves a gap.
      if (card.parentElement && card.parentElement.closest(SEL.videoCards)) continue;
      const info = cardInfo(card);
      let hide = false;
      let pending = false;
      if (info.kind === "video") {
        hide = info.sec > remainingSec;
        if (hide) tooLong++;
      }
      else if (info.kind === "short") hide = YD.HIDE_SHORTS;
      else if (info.kind === "live") hide = YD.HIDE_LIVE;
      else pending = true; // length not loaded yet (or a mix/ad): keep invisible
      card.classList.toggle("yd-hidden", hide);
      card.classList.toggle("yd-pending", !hide && pending);
    }
    tooLongCount = tooLong;
  }

  let filterQueued = false;
  function queueFilter() {
    if (filterQueued || currentView !== "active") return;
    filterQueued = true;
    setTimeout(() => { filterQueued = false; filterVideos(); }, 150);
  }
  new MutationObserver(queueFilter).observe(document, {
    childList: true, subtree: true, characterData: true,
  });
  window.addEventListener("yt-navigate-finish", queueFilter);

  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------
  function tick() {
    mount();
    const view = computeView();
    if (view !== currentView) render(view);
    if (isBlocking()) pauseAllMedia();
    else filterVideos();
    if (state) updateLiveText();
  }

  render("loading");
  YD.load().then((s) => { state = s; tick(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[YD.STORAGE_KEY]) {
      state = Object.assign(YD.defaultState(), changes[YD.STORAGE_KEY].newValue || {});
      currentView = null; // force a re-render with the new data
      tick();
    }
  });
  setInterval(tick, 1000);

  // ---------------------------------------------------------------------------
  function UI_CSS() {
    return `
      :host { all: initial; }
      #overlay {
        position: fixed; inset: 0; z-index: 2147483647;
        background: rgba(12, 12, 14, 0.97);
        display: flex; align-items: center; justify-content: center;
        font: 15px/1.5 "Roboto", system-ui, -apple-system, "Segoe UI", sans-serif;
        color: #f1f1f1; padding: 24px; box-sizing: border-box;
      }
      #overlay[hidden], #pill[hidden] { display: none; }
      * { box-sizing: border-box; }
      .card {
        width: min(520px, 100%); background: #1c1c1f; border: 1px solid #2e2e33;
        border-radius: 16px; padding: 32px; box-shadow: 0 20px 60px rgba(0,0,0,.5);
      }
      .eyebrow { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #ff4e45; font-weight: 600; }
      h1 { font-size: 24px; line-height: 1.25; margin: 6px 0 8px; font-weight: 600; }
      .sub { margin: 0 0 20px; color: #aaa; }
      .note { margin: 16px 0 0; color: #888; font-size: 13px; }
      button { font: inherit; cursor: pointer; border-radius: 10px; border: 0; padding: 10px 16px; }
      button:disabled { opacity: .4; cursor: not-allowed; }
      button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid #3ea6ff; outline-offset: 2px; }
      .presets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
      .preset { background: #2a2a2f; color: #f1f1f1; padding: 14px 0; font-weight: 500; }
      .preset:hover { background: #36363c; }
      .custom { display: flex; gap: 8px; align-items: center; margin-bottom: 16px; }
      .custom input {
        width: 110px; font: inherit; padding: 9px 12px; border-radius: 10px;
        border: 1px solid #3a3a40; background: #121214; color: #f1f1f1;
      }
      .custom span { color: #aaa; flex: 1; }
      .primary { background: #f1f1f1; color: #0f0f0f; font-weight: 600; }
      .primary:hover { background: #fff; }
      .secondary { background: #2a2a2f; color: #f1f1f1; font-weight: 500; }
      .secondary:hover:not(:disabled) { background: #36363c; }
      .link { background: none; color: #aaa; padding: 8px 0; text-decoration: underline; text-underline-offset: 3px; }
      .link:hover { color: #f1f1f1; }
      .actions { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
      textarea {
        width: 100%; font: inherit; padding: 12px; border-radius: 10px; resize: vertical;
        border: 1px solid #3a3a40; background: #121214; color: #f1f1f1;
      }
      .count { text-align: right; font-size: 12px; color: #888; margin: 4px 0 16px; }
      .count.ok { color: #6fcf97; }
      .history { margin-top: 24px; border-top: 1px solid #2e2e33; padding-top: 16px; }
      .history-title { font-size: 12px; color: #888; text-transform: uppercase; letter-spacing: .06em; margin-bottom: 8px; }
      .history ul { margin: 0; padding: 0; list-style: none; }
      .history li { color: #ccc; font-size: 14px; margin: 6px 0; }
      .when { color: #777; font-variant-numeric: tabular-nums; }
      .cooldown { text-align: center; }
      .timer { font-size: 72px; font-weight: 300; font-variant-numeric: tabular-nums; letter-spacing: -.02em; margin-bottom: 8px; }
      blockquote { margin: 0 0 20px; padding: 12px 16px; background: #141416; border-radius: 10px; color: #bbb; font-style: italic; text-align: left; }
      #pill {
        position: fixed; left: 16px; bottom: 16px; z-index: 2147483646;
        background: rgba(28,28,31,.92); color: #f1f1f1; border: 1px solid #333;
        padding: 6px 12px; border-radius: 999px; pointer-events: none;
        font: 500 13px/1.4 "Roboto", system-ui, sans-serif; font-variant-numeric: tabular-nums;
      }
      #pill.warn { background: #b3261e; border-color: #b3261e; }
      #pill.soon { background: #7a5a00; border-color: #a77c00; }
      #banner {
        position: fixed; top: 64px; left: 50%; transform: translateX(-50%);
        z-index: 2147483646; width: max-content; max-width: min(640px, calc(100vw - 32px));
        background: #3d2f00; color: #ffe8a3; border: 1px solid #a77c00;
        padding: 8px 14px; border-radius: 10px; pointer-events: none;
        box-shadow: 0 4px 16px rgba(0,0,0,.35);
        font: 13px/1.45 "Roboto", system-ui, sans-serif; font-variant-numeric: tabular-nums;
      }
      #banner strong { font-weight: 600; color: #fff3cc; }
      #banner.warn { background: #4a1210; color: #ffd6d3; border-color: #b3261e; }
      #banner.warn strong { color: #fff; }
      #fitnote {
        position: fixed; right: 16px; bottom: 16px; z-index: 2147483646;
        width: min(320px, calc(100vw - 32px));
        background: rgba(28,28,31,.95); color: #f1f1f1; border: 1px solid #a77c00;
        border-left: 4px solid #e0a100; border-radius: 10px; padding: 10px 12px;
        box-shadow: 0 4px 16px rgba(0,0,0,.35);
        font: 13px/1.45 "Roboto", system-ui, sans-serif; font-variant-numeric: tabular-nums;
      }
      #fitnote[hidden] { display: none; }
      #fitnote strong { display: block; font-weight: 600; margin-bottom: 2px; }
      #fitnote p { margin: 0 0 8px; color: #ccc; }
      #fitnote button {
        background: #2a2a2f; color: #f1f1f1; font: 500 13px/1 "Roboto", system-ui, sans-serif;
        padding: 7px 12px; border-radius: 8px;
      }
      #fitnote button:hover { background: #36363c; }
      #progress {
        position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 2147483646;
        background: rgba(255,255,255,.08); pointer-events: none;
      }
      #progress[hidden] { display: none; }
      #progress-fill {
        height: 100%; width: 100%; background: #2ba640;
        transition: width 1s linear, background-color .5s;
      }
      #progress-fill.soon { background: #e0a100; }
      #progress-fill.warn { background: #e53935; }
    `;
  }
})();
