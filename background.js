// Background worker: toolbar badge and the "Close YouTube" button.
// Chrome runs this as a service worker; Firefox loads shared.js first via the manifest.
if (typeof importScripts === "function") importScripts("shared.js");

async function updateBadge() {
  const state = await YD.load();
  const eff = YD.effective(state);
  let text = "";
  let color = "#606060";
  if (eff === "active") {
    text = `${Math.ceil((state.endsAt - Date.now()) / 60000)}m`;
    color = "#2e7d32";
  } else if (eff === "ended") {
    text = "END";
    color = "#b3261e";
  } else if (eff === "cooldown") {
    text = "WAIT";
    color = "#8a6d00";
  }
  await chrome.action.setBadgeText({ text });
  await chrome.action.setBadgeBackgroundColor({ color });
}

chrome.alarms.get("yd-tick", (a) => {
  if (!a) chrome.alarms.create("yd-tick", { periodInMinutes: 0.5 });
});
chrome.alarms.onAlarm.addListener(updateBadge);
chrome.storage.onChanged.addListener(updateBadge);
chrome.runtime.onStartup.addListener(updateBadge);
chrome.runtime.onInstalled.addListener(updateBadge);

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === "closeTab" && sender.tab && sender.tab.id != null) {
    chrome.tabs.remove(sender.tab.id);
  }
});
