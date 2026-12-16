import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Type,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { VISION_MODES, type VisionMode } from "@/lib/vision";
import { usePreferences } from "@/contexts/PreferencesContext";

interface ScanIssue {
  id: string;
  severity: "critical" | "high" | "medium" | "low";
  category?: "visual" | "structure" | "forms" | "aria";
  wcag: string;
  title: string;
  description: string;
  count: number;
  remediation?: string;
  elementSnippet?: string;
}

const SEVERITY_STYLES: Record<ScanIssue["severity"], { dot: string; badge: string }> = {
  critical: { dot: "bg-destructive", badge: "text-destructive border-destructive/30 bg-destructive/5" },
  high: { dot: "bg-warning", badge: "text-warning border-warning/30 bg-warning/5" },
  medium: { dot: "bg-accent", badge: "text-accent border-accent/30 bg-accent/5" },
  low: { dot: "bg-muted-foreground", badge: "text-muted-foreground border-border bg-muted/50" },
};

function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function Studio() {
  const { prefs } = usePreferences();

  const [mode, setMode] = useState<VisionMode>("deuteranopia");
  const [contrast, setContrast] = useState([110]);
  const [fontScale, setFontScale] = useState([100]);
  const [lineHeight, setLineHeight] = useState([100]);
  const [linkHighlight, setLinkHighlight] = useState(true);
  const [dyslexia, setDyslexia] = useState(false);
  const [daltonize, setDaltonize] = useState(false);
  const [readingGuide, setReadingGuide] = useState(false);

  const [urlInput, setUrlInput] = useState(
    "https://en.wikipedia.org/wiki/Color_blindness",
  );
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [mutations, setMutations] = useState(0);

  const [scanScore, setScanScore] = useState<number | null>(null);
  const [scanIssues, setScanIssues] = useState<ScanIssue[]>([]);
  const [scanError, setScanError] = useState<string | null>(null);
  const [showScanResults, setShowScanResults] = useState(false);
  const [issueFilter, setIssueFilter] = useState<"all" | "visual">("visual");

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const loadUrlRef = useRef<(url: string) => void>(() => {});
  const currentUrl = cursor >= 0 ? history[cursor] : "";

  const envApiBase = (import.meta.env as Record<string, string | undefined>).VITE_API_URL;
  const apiBase = envApiBase ? envApiBase.replace(/\/$/, "") : "";

  const proxySrc = useMemo(() => {
    if (!currentUrl) return "";
    const encoded = encodeURIComponent(currentUrl);
    return `${apiBase}/api/public/proxy?url=${encoded}`;
  }, [currentUrl, apiBase]);

  const filteredIssues = useMemo(() => {
    if (issueFilter === "all") return scanIssues;
    return scanIssues.filter((i) => i.category === "visual");
  }, [scanIssues, issueFilter]);

  function currentConfigPayload() {
    return {
      mode,
      contrast: contrast[0],
      fontScale: fontScale[0],
      lineHeight: lineHeight[0],
      link: linkHighlight,
      dyslexia,
      daltonize,
      readingGuide,
    };
  }

  useEffect(() => {
    if (!ready) return;
    iframeRef.current?.contentWindow?.postMessage(
      { __va: "config", config: currentConfigPayload() },
      "*",
    );
    setMutations((n) => n + 1);
  }, [
    ready,
    mode,
    contrast,
    fontScale,
    lineHeight,
    linkHighlight,
    dyslexia,
    daltonize,
    readingGuide,
  ]);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      const data = e.data as { __va?: string; url?: string };
      if (!data || !data.__va) return;
      if (data.__va === "ready") {
        setReady(true);
        setLoading(false);
      }
      if (data.__va === "navigate" && data.url) {
        loadUrlRef.current(data.url);
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!proxySrc) return;
    function postConfigOnce() {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage({ __va: "config", config: currentConfigPayload() }, "*");
    }

    postConfigOnce();
    const t1 = setTimeout(postConfigOnce, 250);
    const t2 = setTimeout(postConfigOnce, 1000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [
    proxySrc,
    ready,
    mode,
    contrast,
    fontScale,
    lineHeight,
    linkHighlight,
    dyslexia,
    daltonize,
    readingGuide,
  ]);

  async function runPageScan(url: string) {
    setScanError(null);
    try {
      const res = await fetch(`${apiBase}/api/public/scan-preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as {
        score?: number;
        issues?: ScanIssue[];
        error?: string;
      };
      if (!res.ok) {
        setScanError(data.error ?? "Scan failed.");
        setScanIssues([]);
        setScanScore(null);
        return;
      }
      setScanScore(typeof data.score === "number" ? data.score : null);
      setScanIssues(data.issues ?? []);
    } catch {
      setScanError("Could not reach scanner service.");
      setScanIssues([]);
      setScanScore(null);
    }
  }

  async function loadUrl(rawUrl: string) {
    const url = normalizeUrl(rawUrl);
    if (!url) return;

    setUrlInput(url);
    setReady(false);
    setLoading(true);
    setScanIssues([]);
    setScanScore(null);
    setHistory((h) => {
      const next = h.slice(0, cursor + 1);
      next.push(url);
      setCursor(next.length - 1);
      return next;
    });

    await runPageScan(url);
  }

  loadUrlRef.current = loadUrl;

  function applySavedPreferences() {
    const mappedMode: VisionMode =
      prefs.visionMode === "none"
        ? "normal"
        : prefs.visionMode === "lowvision"
          ? "low-contrast"
          : (prefs.visionMode as VisionMode);

    setMode(mappedMode);
    setContrast([Math.max(70, Math.min(150, prefs.contrast))]);
    setFontScale([Math.max(80, Math.min(150, prefs.fontSize))]);
    setLineHeight([Math.max(100, Math.min(200, prefs.lineHeight))]);
    setDyslexia(prefs.readableFont);
    setLinkHighlight(prefs.highlightLinks);
  }

  function goBack() {
    if (cursor > 0) {
      const target = history[cursor - 1];
      setCursor(cursor - 1);
      setUrlInput(target);
      setReady(false);
      setLoading(true);
      setShowScanResults(false);
      void runPageScan(target);
    }
  }

  function goForward() {
    if (cursor < history.length - 1) {
      const target = history[cursor + 1];
      setCursor(cursor + 1);
      setUrlInput(target);
      setReady(false);
      setLoading(true);
      setShowScanResults(false);
      void runPageScan(target);
    }
  }

  function reset() {
    setMode("normal");
    setContrast([100]);
    setFontScale([100]);
    setLineHeight([100]);
    setLinkHighlight(false);
    setDyslexia(false);
    setDaltonize(false);
    setReadingGuide(false);
    setShowScanResults(false);
  }

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Live Studio
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">
            Adaptive accessibility preview
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Load any URL through the secure server-side preview. The accessibility
            engine injects vision-deficiency filters, typography scaling, reading
            guides, and real-time contrast diagnostics.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={applySavedPreferences}
        >
          <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
          Apply my preferences
        </Button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* Controls */}
        <aside className="space-y-5 rounded-2xl border border-border bg-surface-elevated p-5 shadow-soft">
          <div>
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Website URL
            </Label>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                loadUrl(urlInput);
              }}
            >
              <div className="relative flex-1">
                <Globe className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="pl-8"
                  placeholder="https://example.com"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                className="bg-ink text-background hover:bg-ink/90"
              >
                Load
              </Button>
            </form>
          </div>

          <div>
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Vision profile
            </Label>
            <div className="mt-2 grid grid-cols-2 gap-1">
              {VISION_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                    mode === m.id
                      ? "bg-ink text-background"
                      : "bg-surface text-muted-foreground hover:text-ink"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Contrast
                </Label>
                <span className="text-xs text-muted-foreground">
                  {contrast[0]}%
                </span>
              </div>
              <Slider
                className="mt-3"
                min={70}
                max={150}
                step={5}
                value={contrast}
                onValueChange={setContrast}
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Font scale
                </Label>
                <span className="text-xs text-muted-foreground">
                  {fontScale[0]}%
                </span>
              </div>
              <Slider
                className="mt-3"
                min={80}
                max={150}
                step={5}
                value={fontScale}
                onValueChange={setFontScale}
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Line height
                </Label>
                <span className="text-xs text-muted-foreground">
                  {lineHeight[0]}%
                </span>
              </div>
              <Slider
                className="mt-3"
                min={100}
                max={200}
                step={10}
                value={lineHeight}
                onValueChange={setLineHeight}
              />
            </div>
          </div>

          <div className="space-y-3">
            <ToggleRow
              label="Highlight links"
              hint="Add underline + outline to all links"
              checked={linkHighlight}
              onChange={setLinkHighlight}
            />
            <ToggleRow
              label="Dyslexic font"
              hint="Switch to OpenDyslexic typeface"
              checked={dyslexia}
              onChange={setDyslexia}
            />
            <ToggleRow
              label="Daltonize"
              hint="Color-shift matrix for CVD"
              checked={daltonize}
              onChange={setDaltonize}
            />
            <ToggleRow
              label="Reading guide"
              hint="Cursor-tracking horizontal focus band"
              checked={readingGuide}
              onChange={setReadingGuide}
            />
          </div>

          {/* Collapsible scan results sidebar */}
          <div className="mt-6 rounded-xl border border-border bg-surface-elevated p-4 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowScanResults((v) => !v)}
                className="flex items-center gap-2 text-left"
              >
                <span className="text-sm font-medium text-ink">
                  {showScanResults ? "Hide" : "Show"} issues ({scanIssues.length})
                </span>
              </button>
              {scanScore !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    scanScore >= 90
                      ? "bg-success/10 text-success"
                      : scanScore >= 70
                        ? "bg-warning/10 text-warning"
                        : "bg-destructive/10 text-destructive"
                  }`}
                >
                  {scanScore}/100
                </span>
              )}
            </div>
            {showScanResults && (
              <div className="mt-3 border-t border-border pt-3">
                <div className="mb-2 flex gap-1">
                  <button
                    type="button"
                    onClick={() => setIssueFilter("visual")}
                    className={`rounded px-2 py-1 text-[11px] font-medium ${
                      issueFilter === "visual"
                        ? "bg-ink text-background"
                        : "bg-surface text-muted-foreground hover:text-ink"
                    }`}
                  >
                    Visual &amp; contrast
                  </button>
                  <button
                    type="button"
                    onClick={() => setIssueFilter("all")}
                    className={`rounded px-2 py-1 text-[11px] font-medium ${
                      issueFilter === "all"
                        ? "bg-ink text-background"
                        : "bg-surface text-muted-foreground hover:text-ink"
                    }`}
                  >
                    All ({scanIssues.length})
                  </button>
                </div>

                <div className="max-h-80 overflow-y-auto">
                  {scanError ? (
                    <div className="py-3 text-xs text-destructive">{scanError}</div>
                  ) : filteredIssues.length === 0 ? (
                    <div className="py-4 text-center text-sm text-muted-foreground">
                      {currentUrl
                        ? issueFilter === "visual" && scanIssues.length > 0
                          ? "No visual-specific issues detected. Switch to All."
                          : "No issues found for this page"
                        : "Load a URL to scan"}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredIssues.map((issue) => (
                        <div key={issue.id} className="rounded-lg border border-border p-3">
                          <div className="flex items-start gap-3">
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${SEVERITY_STYLES[issue.severity].dot}`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-medium text-ink">
                                  {issue.title}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase ${SEVERITY_STYLES[issue.severity].badge}`}
                                >
                                  {issue.severity}
                                </span>
                                <span className="text-[10px] text-muted-foreground">
                                  WCAG {issue.wcag}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {issue.description}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs text-muted-foreground">
                              ×{issue.count}
                            </span>
                          </div>
                          {issue.remediation && (
                            <div className="mt-3 rounded-lg border border-border/60 bg-surface p-2.5">
                              <div className="text-xs font-medium text-ink">
                                Recommended Fix:
                              </div>
                              <code className="mt-1 block overflow-x-auto rounded border border-border/40 bg-background p-2 font-mono text-[11px] text-ink/90">
                                {issue.remediation}
                              </code>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={reset}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset to defaults
          </Button>
        </aside>

        {/* Preview */}
        <div className="overflow-hidden rounded-2xl border border-border bg-surface-elevated shadow-soft">
          <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={cursor <= 0}
              onClick={goBack}
              className="h-7 w-7 p-0"
              aria-label="Back"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={cursor >= history.length - 1}
              onClick={goForward}
              className="h-7 w-7 p-0"
              aria-label="Forward"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <div className="flex flex-1 items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground">
              {loading && <Loader2 className="h-3 w-3 animate-spin" />}
              <span className="truncate">{currentUrl || "No page loaded"}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {ready && <Sparkles className="h-3.5 w-3.5 text-accent" />}
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  ready
                    ? "bg-success/10 text-success"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {ready ? "Adapted" : loading ? "Loading" : "Idle"}
              </span>
            </div>
          </div>

          <div className="relative h-[640px] bg-background">
            {!currentUrl && (
              <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
                <div className="max-w-sm">
                  <div className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-lg bg-accent/10 text-accent">
                    <Globe className="h-5 w-5" />
                  </div>
                  <div className="text-sm font-medium text-ink">
                    Load a website to begin
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enter any URL above. The accessibility engine will fetch the
                    page, inject the DOM observer, and apply your selected
                    vision profile.
                  </p>
                  <Button
                    size="sm"
                    className="mt-4 bg-ink text-background hover:bg-ink/90"
                    onClick={() => loadUrl(urlInput)}
                  >
                    Load example
                  </Button>
                </div>
              </div>
            )}
            {proxySrc && (
              <iframe
                ref={iframeRef}
                key={proxySrc}
                src={proxySrc}
                title="A11ai preview"
                className="h-full w-full border-0"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                referrerPolicy="no-referrer"
                onLoad={() => setLoading(false)}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Type className="h-3.5 w-3.5" />
              {mutations} transformations dispatched · MutationObserver active
            </span>
            <span>
              Profile: <strong className="text-ink">{mode}</strong> · WCAG 2.2
              AA target
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-ink">{label}</div>
        <div className="text-xs text-muted-foreground">{hint}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
