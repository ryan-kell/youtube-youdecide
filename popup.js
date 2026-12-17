const statusEl = document.getElementById("status");
const detailEl = document.getElementById("detail");
const endBtn = document.getElementById("end");
const reasonsEl = document.getElementById("reasons");

let state = null;

function render() {
  if (!state) return;
  const eff = YD.effective(state);
  const now = Date.now();
  endBtn.hidden = eff !== "active";
  if (eff === "active") {
    statusEl.textContent = `${YD.fmt(state.endsAt - now)} left`;
    detailEl.textContent = `${state.minutes}-minute session, ends at ${YD.fmtClock(state.endsAt)}`;
  } else if (eff === "ended") {
    statusEl.textContent = "Session ended";
    detailEl.textContent = `Ended at ${YD.fmtClock(state.endsAt)}`;
  } else if (eff === "cooldown") {
    statusEl.textContent = `Cooldown ${YD.fmt(state.cooldownEndsAt - now)}`;
    detailEl.textContent = "Maybe stare at a wall for a bit.";
  } else {
    statusEl.textContent = "No session";
    detailEl.textContent = "You'll be asked how long when you open YouTube.";
  }

  const today = YD.todaysExtensions(state);
  reasonsEl.replaceChildren();
  if (!today.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "None. Nice.";
    reasonsEl.append(li);
  }
  for (const e of today.slice().reverse()) {
    const li = document.createElement("li");
    const when = document.createElement("span");
    when.className = "when";
    when.textContent = YD.fmtClock(e.at) + " ";
    li.append(when, `"${e.reason}"`);
    reasonsEl.append(li);
  }
}

endBtn.addEventListener("click", async () => {
  const fresh = await YD.load();
  await YD.save({ ...fresh, status: "ended", endsAt: Date.now() });
});

chrome.storage.onChanged.addListener(async () => { state = await YD.load(); render(); });
YD.load().then((s) => { state = s; render(); });
setInterval(render, 1000);
