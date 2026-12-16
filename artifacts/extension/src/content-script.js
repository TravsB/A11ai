(function () {
  "use strict";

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
  const ACTIVE_CLASS = "visionadapt-active";
  const STYLE_ID = "visionadapt-styles";
  const FILTER_ID = "visionadapt-filters";
  const GUIDE_ID = "visionadapt-reading-guide";

  const FILTER_SVG = `<svg id="${FILTER_ID}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;">
    <defs>
      <filter id="va-protanopia" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix" values="0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0"/>
      </filter>
      <filter id="va-deuteranopia" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix" values="0.625 0.375 0 0 0 0.700 0.300 0 0 0 0 0.300 0.700 0 0 0 0 0 1 0"/>
      </filter>
      <filter id="va-tritanopia" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix" values="0.950 0.050 0 0 0 0 0.433 0.567 0 0 0 0.475 0.525 0 0 0 0 0 1 0"/>
      </filter>
      <filter id="va-achromatopsia" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix" values="0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0.299 0.587 0.114 0 0 0 0 0 1 0"/>
      </filter>
      <filter id="va-daltonize" color-interpolation-filters="linearRGB">
        <feColorMatrix type="matrix" values="1.15 -0.15 0 0 0 -0.15 1.15 0 0 0 0 -0.15 1.15 0 0 0 0 0 1 0"/>
      </filter>
    </defs>
  </svg>`;

  const MODE_URLS = {
    protanopia: "url(#va-protanopia)",
    deuteranopia: "url(#va-deuteranopia)",
    tritanopia: "url(#va-tritanopia)",
    achromatopsia: "url(#va-achromatopsia)",
  };

  let currentSettings = { ...DEFAULTS };
  let guideMoveListener = null;

  function loadSettings() {
    return new Promise((resolve) => {
      try {
        chrome.storage.sync.get(STORAGE_KEY, (data) => {
          if (chrome.runtime.lastError) {
            resolve({ ...DEFAULTS });
            return;
          }
          const saved = data[STORAGE_KEY];
          resolve(
            saved && typeof saved === "object"
              ? { ...DEFAULTS, ...saved }
              : { ...DEFAULTS },
          );
        });
      } catch {
        resolve({ ...DEFAULTS });
      }
    });
  }

  function buildFilterChain(s) {
    const chain = [];
    if (MODE_URLS[s.mode]) chain.push(MODE_URLS[s.mode]);
    if (s.daltonize) chain.push("url(#va-daltonize)");
    const contrast = 0.5 + Number(s.contrastBoost ?? 50) / 100;
    if (Math.abs(contrast - 1) > 0.03) {
      chain.push(`contrast(${contrast.toFixed(2)})`);
      if (contrast > 1.05) {
        chain.push(`brightness(${(1 + (contrast - 1) * 0.06).toFixed(3)})`);
      }
    }
    if (s.mode === "low-contrast") {
      chain.push("contrast(1.6) brightness(1.04)");
    }
    return chain.length ? chain.join(" ") : "none";
  }

  function buildCss(s) {
    if (!s.enabled) return "";
    const filter = buildFilterChain(s);
    const fontFamily = s.readableFont
      ? "font-family: Verdana, 'Trebuchet MS', 'Segoe UI', system-ui, sans-serif !important;"
      : "";
    const fontSize =
      s.fontSize !== 100 ? `font-size: ${s.fontSize}% !important;` : "";
    const lineHeight =
      s.lineHeight !== 100
        ? `line-height: ${((s.lineHeight / 100) * 1.5).toFixed(2)} !important;`
        : "";
    const spacing = s.highReadability
      ? "letter-spacing: 0.05em !important; word-spacing: 0.1em !important;"
      : "";

    const linkCss = s.highlightLinks
      ? `html.${ACTIVE_CLASS} a:not([role=button]):not(.btn) { text-decoration: underline !important; text-underline-offset: 3px !important; outline: 2px solid currentColor !important; outline-offset: 2px !important; }`
      : `html.${ACTIVE_CLASS} a:not([role=button]):not(.btn) { text-decoration: underline !important; text-underline-offset: 2px !important; }`;

    const highContrastOverrides =
      s.mode === "low-contrast"
        ? `html.${ACTIVE_CLASS} * { color: #111 !important; border-color: #333 !important; }
           html.${ACTIVE_CLASS} body { background: #fff !important; }
           html.${ACTIVE_CLASS} a { color: #0000ee !important; }
           html.${ACTIVE_CLASS} a:visited { color: #551a8b !important; }`
        : "";

    return `/* VisionAdapt by A11ai */
html.${ACTIVE_CLASS} body { filter: ${filter} !important; transition: filter 200ms ease !important; }
${
  fontFamily || fontSize || lineHeight || spacing
    ? `html.${ACTIVE_CLASS} body, html.${ACTIVE_CLASS} p, html.${ACTIVE_CLASS} li, html.${ACTIVE_CLASS} td, html.${ACTIVE_CLASS} span { ${fontFamily}${fontSize}${lineHeight}${spacing} }`
    : ""
}
${linkCss}
html.${ACTIVE_CLASS} :focus-visible { outline: 3px solid #f59e0b !important; outline-offset: 2px !important; border-radius: 3px !important; }
${highContrastOverrides}`;
  }

  function ensureSvgFilters() {
    if (document.getElementById(FILTER_ID) || !document.body) return;
    const holder = document.createElement("div");
    holder.innerHTML = FILTER_SVG;
    document.body.insertBefore(holder.firstElementChild, document.body.firstChild);
  }

  function syncReadingGuide(active) {
    const existing = document.getElementById(GUIDE_ID);
    if (!active) {
      if (existing) existing.remove();
      if (guideMoveListener) {
        window.removeEventListener("mousemove", guideMoveListener);
        guideMoveListener = null;
      }
      return;
    }

    if (!document.body) return;
    let bar = existing;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = GUIDE_ID;
      bar.setAttribute("aria-hidden", "true");
      bar.style.cssText =
        "position:fixed;left:0;right:0;top:40vh;height:44px;pointer-events:none;z-index:2147483647;background:rgba(59,130,246,0.12);border-top:2px solid rgba(37,99,235,0.65);border-bottom:2px solid rgba(37,99,235,0.65);transform:translateY(-50%);";
      document.body.appendChild(bar);
    }

    if (!guideMoveListener) {
      guideMoveListener = (e) => {
        const el = document.getElementById(GUIDE_ID);
        if (el) el.style.top = `${e.clientY}px`;
      };
      window.addEventListener("mousemove", guideMoveListener, { passive: true });
    }
  }

  function updateStyleTag(css) {
    let styleEl = document.getElementById(STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = css;
  }

  function applySettings(settings) {
    currentSettings = { ...DEFAULTS, ...settings };
    if (currentSettings.enabled) {
      document.documentElement.classList.add(ACTIVE_CLASS);
      ensureSvgFilters();
    } else {
      document.documentElement.classList.remove(ACTIVE_CLASS);
    }
    updateStyleTag(buildCss(currentSettings));
    syncReadingGuide(Boolean(currentSettings.enabled && currentSettings.readingGuide));
  }

  function resetAll() {
    document.documentElement.classList.remove(ACTIVE_CLASS);
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(FILTER_ID)?.remove();
    syncReadingGuide(false);
    currentSettings = { ...DEFAULTS };
  }

  function detectWebsiteContext() {
    const host = location.hostname.toLowerCase();
    const title = document.title.toLowerCase();
    const hasCharts = !!document.querySelector(
      "canvas,[class*='chart'],[class*='graph'],[class*='plot'],[class*='recharts'],[class*='d3']",
    );
    const hasCode = !!document.querySelector(
      "code,pre,[class*='syntax'],[class*='hljs'],[class*='prism']",
    );

    let type = "general";
    if (hasCharts || title.includes("dashboard") || title.includes("analytic")) {
      type = "dashboard";
    } else if (hasCode || host.includes("github") || host.includes("stackoverflow")) {
      type = "development";
    } else if (
      document.querySelectorAll("article,[class*='post'],[class*='article']").length > 2
    ) {
      type = "reading";
    }

    const suggestedMode =
      type === "dashboard" ? "protanopia" : type === "reading" ? "deuteranopia" : "none";
    return { type, domain: location.hostname, hasCharts, hasCode, suggestedMode };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    try {
      switch (msg?.type) {
        case "APPLY_SETTINGS":
          applySettings(msg.settings);
          sendResponse({ type: "OK" });
          break;
        case "RESET_SETTINGS":
          resetAll();
          sendResponse({ type: "OK" });
          break;
        case "GET_STATUS":
          sendResponse({
            type: "STATUS",
            active: currentSettings.enabled,
            mode: currentSettings.mode,
          });
          break;
        case "GET_WEBSITE_CONTEXT": {
          const context = detectWebsiteContext();
          sendResponse({
            type: "WEBSITE_CONTEXT",
            context,
            suggestedMode: context.suggestedMode,
          });
          break;
        }
        default:
          sendResponse({ type: "OK" });
      }
    } catch {
      sendResponse({ type: "OK" });
    }
    return true;
  });

  try {
    chrome.storage.onChanged.addListener((changes) => {
      if (STORAGE_KEY in changes && changes[STORAGE_KEY].newValue) {
        applySettings(changes[STORAGE_KEY].newValue);
      }
    });
  } catch {
    // Ignore storage listener errors in restricted contexts
  }

  const observer = new MutationObserver(() => {
    if (currentSettings.enabled && !document.getElementById(FILTER_ID)) {
      ensureSvgFilters();
    }
    if (
      currentSettings.enabled &&
      currentSettings.readingGuide &&
      !document.getElementById(GUIDE_ID)
    ) {
      syncReadingGuide(true);
    }
  });

  async function init() {
    const saved = await loadSettings();
    applySettings(saved);
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: false });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => void init());
  } else {
    void init();
  }
})();
