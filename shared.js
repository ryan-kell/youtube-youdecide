// Shared settings and session-state helpers.
// Loaded by the content script, the toolbar popup and the background worker.

globalThis.YD = {
  // ---- Settings you may want to tweak ----
  COOLDOWN_MS: 5 * 60 * 1000,   // wait after submitting an unlock reason
  MIN_REASON_CHARS: 20,         // minimum length of the unlock reason
  PRESETS: [10, 15, 30, 45, 60, 90],
  MAX_MINUTES: 480,
  ALMOST_OVER_MS: 5 * 60 * 1000, // show the "session almost over" banner
  HIDE_SHORTS: true,            // Shorts have no fixed length, so hide them
  HIDE_LIVE: true,              // live streams have no fixed length either

  STORAGE_KEY: "ydState",

  defaultState() {
    return {
      status: "none",          // none | active | ended | cooldown
      minutes: null,
      startedAt: null,
      endsAt: null,
      cooldownEndsAt: null,
      extensions: [],          // [{ at, reason }]
    };
  },

  startOfToday(now = Date.now()) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  },

  // Work out the real status from saved timestamps, so reloading the page or
  // opening a new tab can never reset the clock.
  // A lockout from a previous day is cleared at midnight.
  effective(state, now = Date.now()) {
    const s = state || YD.defaultState();
    const today = YD.startOfToday(now);
    switch (s.status) {
      case "active":
        if (now < s.endsAt) return "active";
        return s.endsAt < today ? "none" : "ended";
      case "ended":
        return s.endsAt < today ? "none" : "ended";
      case "cooldown":
        return now < s.cooldownEndsAt ? "cooldown" : "none";
      default:
        return "none";
    }
  },

  todaysExtensions(state, now = Date.now()) {
    const today = YD.startOfToday(now);
    return ((state && state.extensions) || []).filter((e) => e.at >= today);
  },

  async load() {
    const got = await chrome.storage.local.get(YD.STORAGE_KEY);
    return Object.assign(YD.defaultState(), got[YD.STORAGE_KEY] || {});
  },

  async save(state) {
    await chrome.storage.local.set({ [YD.STORAGE_KEY]: state });
  },

  // 754000 -> "12:34", 3723000 -> "1:02:03"
  fmt(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  },

  fmtClock(ts) {
    return new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  },
};
