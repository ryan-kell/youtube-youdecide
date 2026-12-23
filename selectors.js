// Every YouTube-specific CSS selector lives here.
// YouTube renames its page elements from time to time. When filtering stops
// working, inspect a video card in DevTools and update this file.

globalThis.YD_SEL = {
  // A single video in a feed, search results or the "up next" sidebar.
  // Desktop (old and new layouts) and m.youtube.com.
  videoCards: [
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-grid-video-renderer",
    "ytd-playlist-video-renderer",
    "yt-lockup-view-model",
    "ytm-rich-item-renderer",
    "ytm-video-with-context-renderer",
    "ytm-compact-video-renderer",
  ].join(","),

  // Elements that may hold the "12:34" length label inside a card.
  durationBadge: [
    "ytd-thumbnail-overlay-time-status-renderer",
    "ytm-thumbnail-overlay-time-status-renderer",
    "yt-thumbnail-badge-view-model",
    "badge-shape",
    ".yt-badge-shape__text",
    ".badge-shape-wiz__text",
    "#time-status",
  ].join(","),

  // Marks a card as live / upcoming.
  liveBadge: [
    "ytd-badge-supported-renderer .badge-style-type-live-now-alternate",
    '[overlay-style="LIVE"]',
    '[overlay-style="UPCOMING"]',
  ].join(","),

  // The main video player on a watch page (not thumbnail hover previews).
  mainVideo: ".html5-video-player video",
  // Added to the player while an ad is playing.
  adShowing: ".html5-video-player.ad-showing",

  // A link inside a card that points to a Short.
  shortsLink: 'a[href^="/shorts/"]',

  // Whole Shorts rows/shelves.
  shortsShelves: [
    "ytd-reel-shelf-renderer",
    "ytd-rich-shelf-renderer[is-shorts]",
    "ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts])",
    "grid-shelf-view-model",
    "ytm-reel-shelf-renderer",
    "ytm-shorts-lockup-view-model",
  ].join(","),
};
