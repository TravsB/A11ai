const DEFAULTS = {
  enabled: false,
  mode: "none",
  contrastBoost: 50,
  fontSize: 100,
  lineHeight: 100,
  readableFont: false,
  highReadability: false,
  highlightLinks: false,
  daltonize: false,
  readingGuide: false,
};

const STORAGE_KEY = "visionadapt_settings";
const SERVER_URL_KEY = "visionadapt_server_url";

let state = { ...DEFAULTS };

const els = {
  enabled: document.getElementById("enabled"),
  modeButtons: Array.from(document.querySelectorAll(".mode-btn")),
  contrastBoost: document.getElementById("contrastBoost"),
  contrastVal: document.getElementById("contrast-val"),
  fontSize: document.getElementById("fontSize"),
  fontVal: document.getElementById("font-val"),
  lineHeight: document.getElementById("lineHeight"),
  lineVal: document.getElementById("line-val"),
  readableFont: document.getElementById("readableFont"),
  highReadability: document.getElementById("highReadability"),
  highlightLinks: document.getElementById("highlightLinks"),
  daltonize: document.getElementById("daltonize"),
  readingGuide: document.getElementById("readingGuide"),
  serverUrl: document.getElementById("serverUrl"),
  syncBtn: document.getElementById("syncBtn"),
  statusMsg: document.getElementById("statusMsg"),
  resetBtn: document.getElementById("resetBtn"),
};

function render() {
  els.enabled.checked = Boolean(state.enabled);
  for (const btn of els.modeButtons) {
    btn.classList.toggle("active", btn.dataset.mode === state.mode);
  }
  els.contrastBoost.value = String(state.contrastBoost);
  els.contrastVal.textContent = `${50 + Number(state.contrastBoost)}%`;
  els.fontSize.value = String(state.fontSize);
  els.fontVal.textContent = `${state.fontSize}%`;
  els.lineHeight.value = String(state.lineHeight);
  els.lineVal.textContent = `${state.lineHeight}%`;
  els.readableFont.checked = Boolean(state.readableFont);
  els.highReadability.checked = Boolean(state.highReadability);
  els.highlightLinks.checked = Boolean(state.highlightLinks);
  els.daltonize.checked = Boolean(state.daltonize);
  els.readingGuide.checked = Boolean(state.readingGuide);
}

function saveAndRelay(patch) {
  state = { ...state, ...patch };
  render();
  chrome.storage.sync.set({ [STORAGE_KEY]: state });
  chrome.runtime.sendMessage({ type: "RELAY_TO_ACTIVE_TAB", settings: state });
}

chrome.storage.sync.get([STORAGE_KEY, SERVER_URL_KEY], (data) => {
  if (data[STORAGE_KEY]) {
    state = { ...DEFAULTS, ...data[STORAGE_KEY] };
  }
  if (data[SERVER_URL_KEY]) {
    els.serverUrl.value = data[SERVER_URL_KEY];
  }
  render();
});

els.enabled.addEventListener("change", () => saveAndRelay({ enabled: els.enabled.checked }));

for (const btn of els.modeButtons) {
  btn.addEventListener("click", () => {
    saveAndRelay({ enabled: true, mode: btn.dataset.mode || "none" });
  });
}

els.contrastBoost.addEventListener("input", () =>
  saveAndRelay({ enabled: true, contrastBoost: Number(els.contrastBoost.value) }),
);
els.fontSize.addEventListener("input", () =>
  saveAndRelay({ enabled: true, fontSize: Number(els.fontSize.value) }),
);
els.lineHeight.addEventListener("input", () =>
  saveAndRelay({ enabled: true, lineHeight: Number(els.lineHeight.value) }),
);

els.readableFont.addEventListener("change", () =>
  saveAndRelay({ enabled: true, readableFont: els.readableFont.checked }),
);
els.highReadability.addEventListener("change", () =>
  saveAndRelay({ enabled: true, highReadability: els.highReadability.checked }),
);
els.highlightLinks.addEventListener("change", () =>
  saveAndRelay({ enabled: true, highlightLinks: els.highlightLinks.checked }),
);
els.daltonize.addEventListener("change", () =>
  saveAndRelay({ enabled: true, daltonize: els.daltonize.checked }),
);
els.readingGuide.addEventListener("change", () =>
  saveAndRelay({ enabled: true, readingGuide: els.readingGuide.checked }),
);

els.resetBtn.addEventListener("click", () => {
  state = { ...DEFAULTS };
  render();
  chrome.storage.sync.set({ [STORAGE_KEY]: state });
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.id) {
      chrome.tabs.sendMessage(tabs[0].id, { type: "RESET_SETTINGS" }).catch(() => {});
    }
  });
  els.statusMsg.textContent = "Settings reset to defaults.";
});

els.syncBtn.addEventListener("click", async () => {
  const base = els.serverUrl.value.trim().replace(/\/+$/, "");
  if (!base) return;
  chrome.storage.sync.set({ [SERVER_URL_KEY]: base });
  els.statusMsg.textContent = "Syncing preferences...";
  try {
    const res = await fetch(`${base}/api/preferences`, { credentials: "include" });
    if (!res.ok) {
      els.statusMsg.textContent = "Sign in on A11ai first to sync account preferences.";
      return;
    }
    const data = await res.json();
    const p = data.preferences || {};
    const mappedMode = p.visionMode === "lowvision" ? "low-contrast" : (p.visionMode || "none");
    saveAndRelay({
      enabled: true,
      mode: mappedMode,
      contrastBoost: Math.max(20, Math.min(150, Number(p.contrast ?? 100) - 50)),
      fontSize: Number(p.fontSize ?? 100),
      lineHeight: Number(p.lineHeight ?? 100),
      readableFont: Boolean(p.readableFont),
      highlightLinks: Boolean(p.highlightLinks),
    });
    els.statusMsg.textContent = "Synced from A11ai account.";
  } catch {
    els.statusMsg.textContent = "Could not reach A11ai server.";
  }
});
