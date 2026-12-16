const DEFAULT_SETTINGS = {
  enabled: false,
  mode: "none",
  contrastBoost: 50, // 50 = 100% neutral
  fontSize: 100,
  lineHeight: 100,
  readableFont: false,
  highReadability: false,
  highlightLinks: false,
  daltonize: false,
  readingGuide: false,
};

const STORAGE_KEY = "visionadapt_settings";

async function getSettings() {
  return new Promise((resolve) => {
    try {
      chrome.storage.sync.get(STORAGE_KEY, (data) => {
        if (chrome.runtime.lastError) {
          resolve({ ...DEFAULT_SETTINGS });
          return;
        }
        const saved = data[STORAGE_KEY];
        resolve(
          saved && typeof saved === "object"
            ? { ...DEFAULT_SETTINGS, ...saved }
            : { ...DEFAULT_SETTINGS },
        );
      });
    } catch {
      resolve({ ...DEFAULT_SETTINGS });
    }
  });
}

async function sendToTab(tabId, settings) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "APPLY_SETTINGS", settings });
  } catch {
    // Tab may be chrome:// or not yet injected
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === "install" || details.reason === "update") {
    console.log(`[VisionAdapt by A11ai] ${details.reason} v3.1.0`);
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo) => {
  if (changeInfo.status === "complete") {
    const settings = await getSettings();
    if (settings.enabled) {
      await sendToTab(tabId, settings);
    }
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "RELAY_TO_ACTIVE_TAB") {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      const active = tabs[0];
      if (active?.id) {
        await sendToTab(active.id, msg.settings);
      }
      sendResponse({ ok: true });
    });
    return true;
  }
  return false;
});
