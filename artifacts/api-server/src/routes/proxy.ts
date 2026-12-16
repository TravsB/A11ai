import { Router } from "express";
import { logger } from "../lib/logger";
import { safeFetch, validateScanUrl } from "../lib/url-validator";

const router = Router();

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Serve the preview client script as an external file so upstream inline-script
// CSP restrictions are less likely to block execution inside the preview iframe.
router.get("/__a11ai_preview.js", (_req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, must-revalidate");
  const js = `(function(){
  function ensureFilters(){
    if(document.getElementById('__a11ai_filters')) return;
    try{
      var svgNS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('aria-hidden','true');
      svg.setAttribute('focusable','false');
      svg.style.position='absolute'; svg.style.width='0'; svg.style.height='0'; svg.id='__a11ai_filters';
      svg.innerHTML =
        '<defs>' +
          '<filter id="a11ai-filter-protanopia"><feColorMatrix type="matrix" values="0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0"/></filter>' +
          '<filter id="a11ai-filter-deuteranopia"><feColorMatrix type="matrix" values="0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0"/></filter>' +
          '<filter id="a11ai-filter-tritanopia"><feColorMatrix type="matrix" values="0.95 0.05 0 0 0 0 0.433 0.567 0 0 0 0.475 0.525 0 0 0 0 0 1 0"/></filter>' +
          '<filter id="a11ai-filter-daltonize"><feColorMatrix type="matrix" values="1.15 -0.15 0 0 0 -0.15 1.15 0 0 0 0 -0.15 1.15 0 0 0 0 0 1 0"/></filter>' +
        '</defs>';
      (document.head || document.documentElement).appendChild(svg);
    }catch(e){}
  }

  function applyConfig(cfg){
    try{
      var mode = (cfg && (cfg.mode || cfg.visionMode)) || 'normal';
      var modeFilter = '';
      if(mode && mode !== 'normal' && mode !== 'none'){
        ensureFilters();
        if(mode === 'achromatopsia'){
          modeFilter = 'grayscale(100%)';
        } else if(mode === 'low-contrast' || mode === 'lowvision'){
          modeFilter = 'contrast(150%) brightness(1.05)';
        } else {
          var safeMode = (mode||'').toString().replace(/[^a-z-]/gi, '');
          modeFilter = 'url(#a11ai-filter-' + safeMode + ')';
        }
      }
      var daltonizeFilter = '';
      if(cfg && cfg.daltonize){
        ensureFilters();
        daltonizeFilter = 'url(#a11ai-filter-daltonize)';
      }
      var contrastFilter = '';
      if(cfg && cfg.contrast && Number(cfg.contrast) !== 100){
        contrastFilter = 'contrast(' + (Number(cfg.contrast)/100) + ')';
      }
      var filters = [modeFilter, daltonizeFilter, contrastFilter].filter(Boolean).join(' ');
      var STYLE_ID = '__a11ai_styles';
      var css = '';
      if(filters) css += 'html { filter: ' + filters + ' !important; }\\n';
      else css += 'html { filter: none !important; }\\n';
      if(cfg && cfg.fontScale && Number(cfg.fontScale) !== 100){
        css += 'html { font-size: ' + Number(cfg.fontScale) + '% !important; }\\n';
      }
      if(cfg && cfg.lineHeight && Number(cfg.lineHeight) !== 100){
        css += 'body, p, li, td, div { line-height: ' + (Number(cfg.lineHeight)/100 * 1.5).toFixed(2) + ' !important; }\\n';
      }
      var styleEl = document.getElementById(STYLE_ID);
      if(!styleEl){ styleEl = document.createElement('style'); styleEl.id = STYLE_ID; (document.head || document.documentElement).appendChild(styleEl); }
      styleEl.textContent = css;

      var GUIDE_ID = '__a11ai_reading_guide';
      var guideEl = document.getElementById(GUIDE_ID);
      if(cfg && cfg.readingGuide){
        if(!guideEl && document.body){
          guideEl = document.createElement('div');
          guideEl.id = GUIDE_ID;
          guideEl.setAttribute('aria-hidden', 'true');
          guideEl.style.cssText = 'position:fixed;left:0;right:0;top:40vh;height:42px;pointer-events:none;z-index:2147483647;background:rgba(59,130,246,0.12);border-top:2px solid rgba(37,99,235,0.6);border-bottom:2px solid rgba(37,99,235,0.6);transform:translateY(-50%);';
          document.body.appendChild(guideEl);
        }
        if(!window.__a11aiGuideBound){
          window.__a11aiGuideBound = true;
          window.addEventListener('mousemove', function(ev){
            var g = document.getElementById(GUIDE_ID);
            if(g) g.style.top = ev.clientY + 'px';
          }, { passive: true });
        }
      } else if(guideEl) {
        guideEl.remove();
      }

      var DY_STYLE_ID = '__a11ai_dyslexia';
      if(cfg && cfg.dyslexia){
        if(!document.getElementById(DY_STYLE_ID)){
          try{
            if(!document.querySelector('link[href*="open-dyslexic"]')){
              var l = document.createElement('link'); l.rel='stylesheet'; l.href='https://cdn.jsdelivr.net/gh/antijingoist/open-dyslexic@master/open-dyslexic.css'; (document.head || document.documentElement).appendChild(l);
            }
          }catch(e){}
          var s = document.createElement('style'); s.id = DY_STYLE_ID;
          s.textContent = '\\nhtml, body, * { font-family: "OpenDyslexic", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif !important; font-weight: 600 !important; letter-spacing: 0.02em !important; word-spacing: 0.03em !important; line-height: 1.5 !important; -webkit-font-smoothing: antialiased !important; text-rendering: optimizeLegibility !important; }\\n';
          (document.head || document.documentElement).appendChild(s);
        }
      } else { var sv = document.getElementById(DY_STYLE_ID); if(sv) sv.remove(); }

      if(cfg && cfg.link){
        if(!document.getElementById('__va_links')){
          var s2 = document.createElement('style'); s2.id='__va_links';
          s2.textContent='a{text-decoration:underline!important;outline:2px solid currentColor!important;}';
          (document.head || document.documentElement).appendChild(s2);
        }
      } else {
        var s3 = document.getElementById('__va_links'); if(s3) s3.remove();
      }

      try{ document.documentElement.dataset.a11aiConfig = JSON.stringify(cfg||{}); }catch(e){}
    }catch(e){}
  }

  try{ window.addEventListener('message', function(e){ if(e && e.data && e.data.__va === 'config'){ applyConfig(e.data.config || {}); } }); }catch(e){}
  try{
    document.addEventListener('click', function(e){
      var target = e.target;
      var anchor = target && target.closest ? target.closest('a[href]') : null;
      if(!anchor) return;
      var rawHref = anchor.getAttribute('href') || '';
      if(!rawHref || rawHref.charAt(0) === '#' || /^(mailto:|tel:|javascript:)/i.test(rawHref) || anchor.hasAttribute('download')) return;
      var resolved = anchor.href;
      if(/^https?:\\/\\//i.test(resolved)){
        e.preventDefault();
        window.parent.postMessage({ __va: 'navigate', url: resolved }, '*');
      }
    }, true);
  }catch(e){}
  try{ window.parent.postMessage({ __va: 'ready' }, '*'); }catch(e){}

  try{
    var mo = new MutationObserver(function(m){
      var reapply = false;
      for(var i=0;i<m.length;i++){
        var t=m[i].target;
        if(t && (t.nodeName==='HEAD' || t.nodeName==='BODY' || t.nodeName==='HTML')){ reapply = true; break; }
      }
      if(reapply && !document.getElementById('__a11ai_styles')){
        var cfg = null;
        try{ cfg = JSON.parse(document.documentElement.dataset.a11aiConfig || '{}'); }catch(e){}
        applyConfig(cfg);
      }
    });
    mo.observe(document.documentElement || document, { childList: true, subtree: true });
  }catch(e){}
})();`;
  res.send(js);
});

router.get("/public/proxy", async (req, res) => {
  const rawUrl = req.query["url"];
  const validated = validateScanUrl(rawUrl as string);
  if (!validated.valid || !validated.url) {
    res.status(400).json({ error: validated.error ?? "Invalid URL" });
    return;
  }

  const targetUrl = validated.url;
  logger.info({ targetHost: targetUrl.hostname }, "Proxy request received");

  try {
    const { response: upstream, finalUrl } = await safeFetch(targetUrl.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; A11ai/3.0)",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(15000),
    });

    const contentType = upstream.headers.get("content-type") ?? "";

    if (!contentType.includes("text/html")) {
      const buf = await upstream.arrayBuffer();
      res.status(upstream.status);
      res.setHeader("Content-Type", contentType || "application/octet-stream");
      res.send(Buffer.from(buf));
      return;
    }

    let html = await upstream.text();
    const escapedBase = escapeHtml(finalUrl.toString());

    // Strip upstream CSP / frame-blocking meta tags so the injected accessibility
    // script can run inside the preview iframe.
    html = html.replace(
      /<meta\s+[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi,
      "",
    );
    html = html.replace(
      /<meta\s+[^>]*http-equiv\s*=\s*["']?x-frame-options["']?[^>]*>/gi,
      "",
    );
    html = html.replace(
      /<meta\s+[^>]*http-equiv\s*=\s*["']?permissions-policy["']?[^>]*>/gi,
      "",
    );

    try {
      const cheerio = await import("cheerio");
      const $ = cheerio.load(html);

      if ($("head").length === 0) {
        $("html").prepend("<head></head>");
      }

      $("head").prepend(`<base href="${escapedBase}">`);
      $("head").append(`<script src="/api/__a11ai_preview.js" defer></script>`);
      html = $.html();
    } catch {
      html = html.replace(/<head([^>]*)>/i, (m) => {
        return `${m}<base href="${escapedBase}"><script src="/api/__a11ai_preview.js" defer></script>`;
      });
    }

    res.removeHeader("Content-Security-Policy");
    res.removeHeader("X-Frame-Options");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cross-Origin-Embedder-Policy", "unsafe-none");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.send(html);
  } catch (err) {
    logger.warn({ err, url: targetUrl.toString() }, "Proxy fetch failed");
    const safeUrlText = escapeHtml(targetUrl.toString());
    res.status(502)
      .send(`<!DOCTYPE html><html><head>
<script>window.parent.postMessage({__va:"ready"},"*");</script>
</head><body style="font-family:system-ui;padding:2rem;color:#374151">
<h2 style="margin:0 0 .5rem">Could not load page</h2>
<p style="color:#6b7280;margin:0">The server could not fetch <code>${safeUrlText}</code>.<br>
Some sites block cross-origin proxy requests. Try a different URL.</p>
</body></html>`);
  }
});

export default router;
