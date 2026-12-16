import { useMemo, useState } from "react";
import { ArrowLeftRight, Check, Copy, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { VISION_MODES, type VisionMode, visionClass } from "@/lib/vision";
import {
  buildShadeScale,
  evaluateWcag,
  generateAccessibleTheme,
  normalizeHex,
  simulateCvdHex,
} from "@/lib/color";

const SEEDS = [
  { name: "Enterprise navy", hues: ["#0F1B3D", "#1E3A5F", "#3B6FA0", "#9BB8D9", "#E8EDF3"] },
  { name: "Clinical neutral", hues: ["#1A1A1A", "#3F3F46", "#71717A", "#D4D4D8", "#FAFAFA"] },
  { name: "Trust blue", hues: ["#0C2340", "#1A4A6E", "#2D8A9E", "#5CBDB9", "#E0F2FE"] },
  { name: "Editorial mono", hues: ["#0D0D0D", "#2D2D2D", "#737373", "#C9C9C9", "#F5F3EE"] },
];

function Pill({ ok }: { ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
        ok ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
      }`}
    >
      {ok ? "Pass" : "Fail"}
    </span>
  );
}

export default function Palette() {
  const [brandInput, setBrandInput] = useState("#3B6FA0");
  const [brand, setBrand] = useState("#3B6FA0");
  const [mode, setMode] = useState<VisionMode>("deuteranopia");
  const [targetLevel, setTargetLevel] = useState<4.5 | 7.0>(4.5);
  const [copied, setCopied] = useState(false);

  // Interactive pair checker colors
  const [pairFg, setPairFg] = useState("#1E3A5F");
  const [pairBg, setPairBg] = useState("#FFFFFF");

  const palette = useMemo(() => buildShadeScale(brand), [brand]);
  const theme = useMemo(
    () => generateAccessibleTheme(brand, targetLevel),
    [brand, targetLevel],
  );

  const matrixRows = useMemo(() => {
    const pairs = [
      { p: "Foreground / Background", fg: theme.foreground, bg: theme.background },
      { p: "Primary / Background", fg: theme.primary, bg: theme.background },
      { p: "Primary Text / Primary", fg: theme.primaryForeground, bg: theme.primary },
      { p: "Accent / Surface", fg: theme.accent, bg: theme.surface },
      { p: "Muted Text / Background", fg: theme.mutedForeground, bg: theme.background },
      { p: "Border / Surface (UI 3:1)", fg: theme.border, bg: theme.surface },
    ];
    return pairs.map((row) => {
      const normal = evaluateWcag(row.fg, row.bg);
      const cvdFg = simulateCvdHex(row.fg, mode);
      const cvdBg = simulateCvdHex(row.bg, mode);
      const cvd = evaluateWcag(cvdFg, cvdBg);
      return { ...row, normal, cvd, cvdFg, cvdBg };
    });
  }, [theme, mode]);

  const customPair = useMemo(() => {
    const fg = normalizeHex(pairFg) ?? theme.foreground;
    const bg = normalizeHex(pairBg) ?? theme.background;
    const normal = evaluateWcag(fg, bg);
    const cvdFg = simulateCvdHex(fg, mode);
    const cvdBg = simulateCvdHex(bg, mode);
    const cvd = evaluateWcag(cvdFg, cvdBg);
    return { fg, bg, normal, cvd, cvdFg, cvdBg };
  }, [pairFg, pairBg, mode, theme]);

  const css = useMemo(() => {
    const scaleTokens = palette.map((c) => `  --color-brand-${c.label}: ${c.hex};`).join("\n");
    const semanticTokens = [
      `  --color-background: ${theme.background};`,
      `  --color-surface: ${theme.surface};`,
      `  --color-foreground: ${theme.foreground};`,
      `  --color-primary: ${theme.primary};`,
      `  --color-primary-foreground: ${theme.primaryForeground};`,
      `  --color-accent: ${theme.accent};`,
      `  --color-accent-foreground: ${theme.accentForeground};`,
      `  --color-muted: ${theme.muted};`,
      `  --color-muted-foreground: ${theme.mutedForeground};`,
      `  --color-border: ${theme.border};`,
    ].join("\n");
    return `:root {\n  /* Auto-tuned WCAG ${targetLevel === 7.0 ? "AAA (7:1)" : "AA (4.5:1)"} semantic tokens */\n${semanticTokens}\n\n  /* Brand shade scale */\n${scaleTokens}\n}`;
  }, [palette, theme, targetLevel]);

  function handleBrandChange(next: string) {
    setBrandInput(next);
    const valid = normalizeHex(next);
    if (valid) {
      setBrand(valid);
    }
  }

  function handleGenerateVariants() {
    const nextTarget: 4.5 | 7.0 = targetLevel === 4.5 ? 7.0 : 4.5;
    setTargetLevel(nextTarget);
    const tuned = generateAccessibleTheme(brand, nextTarget);
    setPairFg(tuned.primary);
    setPairBg(tuned.background);
  }

  function copy() {
    navigator.clipboard.writeText(css).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <div className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
        Palette generator
      </div>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
        Accessibility-safe color systems
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Generate WCAG-compliant palettes with real luminance contrast math and color-vision
        deficiency simulation so semantic states stay distinguishable for every eye.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-5 rounded-2xl border border-border bg-surface-elevated p-5 shadow-soft">
          <div>
            <label
              htmlFor="brand-hex-input"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Brand seed
            </label>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="color"
                value={brand}
                onChange={(e) => handleBrandChange(e.target.value)}
                className="h-10 w-12 cursor-pointer rounded-md border border-border bg-transparent"
                aria-label="Brand color picker"
              />
              <Input
                id="brand-hex-input"
                value={brandInput}
                onChange={(e) => handleBrandChange(e.target.value)}
                className="font-mono uppercase"
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Presets
            </div>
            <div className="mt-2 space-y-2">
              {SEEDS.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => handleBrandChange(s.hues[2])}
                  className="flex w-full items-center justify-between rounded-md border border-border bg-surface-elevated p-2 text-left hover:bg-muted"
                >
                  <span className="text-sm font-medium text-ink">{s.name}</span>
                  <div className="flex">
                    {s.hues.map((h) => (
                      <span
                        key={h}
                        className="h-5 w-5 rounded-sm border border-border"
                        style={{ background: h }}
                      />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Preview through
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1">
              {VISION_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium ${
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

          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Compliance target
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setTargetLevel(4.5)}
                className={`rounded-md px-2 py-1.5 text-xs font-medium ${
                  targetLevel === 4.5
                    ? "bg-ink text-background"
                    : "bg-surface text-muted-foreground hover:text-ink"
                }`}
              >
                WCAG AA (4.5:1)
              </button>
              <button
                type="button"
                onClick={() => setTargetLevel(7.0)}
                className={`rounded-md px-2 py-1.5 text-xs font-medium ${
                  targetLevel === 7.0
                    ? "bg-ink text-background"
                    : "bg-surface text-muted-foreground hover:text-ink"
                }`}
              >
                WCAG AAA (7.0:1)
              </button>
            </div>
          </div>

          <Button
            type="button"
            onClick={handleGenerateVariants}
            className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
          >
            <Sparkles className="mr-1.5 h-4 w-4" />
            {targetLevel === 4.5
              ? "Auto-tune AAA high-contrast variant"
              : "Switch to AA balanced variant"}
          </Button>
        </aside>

        <div className="space-y-6">
          {/* Generated shade scale */}
          <div className="rounded-2xl border border-border bg-surface-elevated p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">Generated palette</h2>
              <span className="text-xs text-muted-foreground">
                WCAG 2.2 {targetLevel === 7.0 ? "AAA" : "AA"} · {palette.length} swatches · click any swatch to test
              </span>
            </div>
            <div
              className={`mt-5 grid grid-cols-2 overflow-hidden rounded-xl border border-border sm:grid-cols-5 lg:grid-cols-10 ${visionClass(mode)}`}
            >
              {palette.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setPairFg(c.hex)}
                  className="flex h-28 flex-col justify-between p-2.5 text-left transition-opacity hover:opacity-90"
                  style={{ background: c.hex, color: c.fg }}
                  title={`Test ${c.hex} as foreground`}
                >
                  <span className="text-[10px] font-semibold uppercase tracking-wider">
                    {c.label}
                  </span>
                  <div>
                    <div className="font-mono text-[11px]">{c.hex}</div>
                    <div className="text-[10px] opacity-75">
                      {c.contrastOnBg.toFixed(1)}:1 vs #FFF
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Interactive custom pair contrast checker */}
          <div className="rounded-2xl border border-border bg-surface-elevated p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">
                Live contrast &amp; CVD pair checker
              </h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setPairFg(customPair.bg);
                  setPairBg(customPair.fg);
                }}
              >
                <ArrowLeftRight className="mr-1.5 h-3.5 w-3.5" /> Swap colors
              </Button>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Foreground
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="color"
                      value={customPair.fg}
                      onChange={(e) => setPairFg(e.target.value)}
                      className="h-9 w-10 cursor-pointer rounded border border-border"
                      aria-label="Foreground color"
                    />
                    <Input
                      value={pairFg}
                      onChange={(e) => setPairFg(e.target.value)}
                      className="font-mono text-xs uppercase"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Background
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="color"
                      value={customPair.bg}
                      onChange={(e) => setPairBg(e.target.value)}
                      className="h-9 w-10 cursor-pointer rounded border border-border"
                      aria-label="Background color"
                    />
                    <Input
                      value={pairBg}
                      onChange={(e) => setPairBg(e.target.value)}
                      className="font-mono text-xs uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div
                  className="rounded-xl border border-border p-3"
                  style={{ background: customPair.bg, color: customPair.fg }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                    Standard ({customPair.normal.ratio.toFixed(2)}:1)
                  </div>
                  <div className="mt-1 text-sm font-semibold">Sample body text</div>
                  <div className="mt-2 flex gap-1.5">
                    <Pill ok={customPair.normal.aaNormal} />
                    <span className="text-[10px] opacity-80">AA</span>
                  </div>
                </div>
                <div
                  className="rounded-xl border border-border p-3"
                  style={{ background: customPair.cvdBg, color: customPair.cvdFg }}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
                    {mode} ({customPair.cvd.ratio.toFixed(2)}:1)
                  </div>
                  <div className="mt-1 text-sm font-semibold">Simulated perception</div>
                  <div className="mt-2 flex gap-1.5">
                    <Pill ok={customPair.cvd.aaNormal} />
                    <span className="text-[10px] opacity-80">CVD AA</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Calculated semantic contrast matrix */}
          <div className="rounded-2xl border border-border bg-surface-elevated p-6 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink">
                Computed contrast matrix
              </h2>
              <span className="text-xs text-muted-foreground">
                Live WCAG 2.2 ratios + {mode} simulation
              </span>
            </div>
            <div className="mt-4 overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-surface text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">Pair</th>
                    <th className="px-3 py-2 text-left">Swatches</th>
                    <th className="px-3 py-2 text-left">Ratio</th>
                    <th className="px-3 py-2 text-left">CVD ({mode})</th>
                    <th className="px-3 py-2 text-left">AA Normal</th>
                    <th className="px-3 py-2 text-left">AA Large</th>
                    <th className="px-3 py-2 text-left">AAA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {matrixRows.map((row) => (
                    <tr key={row.p}>
                      <td className="px-3 py-2.5 font-medium text-ink">{row.p}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                          <span
                            className="inline-block h-4 w-4 rounded border border-border"
                            style={{ background: row.fg }}
                            title={row.fg}
                          />
                          <span>/</span>
                          <span
                            className="inline-block h-4 w-4 rounded border border-border"
                            style={{ background: row.bg }}
                            title={row.bg}
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {row.normal.ratio.toFixed(2)}:1
                      </td>
                      <td className="px-3 py-2.5 font-mono text-muted-foreground">
                        {row.cvd.ratio.toFixed(2)}:1
                      </td>
                      <td className="px-3 py-2.5">
                        <Pill ok={row.normal.aaNormal} />
                      </td>
                      <td className="px-3 py-2.5">
                        <Pill ok={row.normal.aaLarge} />
                      </td>
                      <td className="px-3 py-2.5">
                        <Pill ok={row.normal.aaaNormal} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-ink p-6 text-background shadow-soft">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Design tokens</h2>
              <button
                type="button"
                onClick={copy}
                className="flex items-center gap-1.5 text-xs text-background/60 hover:text-background"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied!" : "Copy CSS"}
              </button>
            </div>
            <pre className="mt-4 overflow-x-auto text-xs leading-relaxed text-background/70">
              <code>{css}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
