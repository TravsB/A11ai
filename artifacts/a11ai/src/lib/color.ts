import type { VisionMode } from "./vision";

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface WcagCompliance {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
}

export interface PaletteSwatch {
  label: string;
  hex: string;
  fg: string;
  contrastOnBg: number;
}

export interface AccessibleSemanticTheme {
  targetRatio: number;
  background: string;
  surface: string;
  foreground: string;
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  muted: string;
  mutedForeground: string;
  border: string;
}

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return (
      "#" +
      cleaned
        .split("")
        .map((c) => c + c)
        .join("")
        .toUpperCase()
    );
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return "#" + cleaned.toUpperCase();
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex) ?? "#000000";
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function srgbToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(linear: number): number {
  const clamped = Math.max(0, Math.min(1, linear));
  const c =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(c * 255);
}

/** WCAG 2.1/2.2 relative luminance (0.0 = black, 1.0 = white). */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * srgbToLinear(r) +
    0.7152 * srgbToLinear(g) +
    0.0722 * srgbToLinear(b)
  );
}

/** WCAG 2.1/2.2 contrast ratio between two sRGB hex colors (1.0 to 21.0). */
export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function evaluateWcag(fgHex: string, bgHex: string): WcagCompliance {
  const ratio = getContrastRatio(fgHex, bgHex);
  return {
    ratio,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3.0,
    aaaNormal: ratio >= 7.0,
    aaaLarge: ratio >= 4.5,
  };
}

/**
 * Simulates color appearance under a Color Vision Deficiency (CVD) or low-contrast mode
 * using the same color matrices as the A11ai SVG/CSS filters.
 */
export function simulateCvdHex(hex: string, mode: VisionMode): string {
  if (mode === "normal") return normalizeHex(hex) ?? hex;

  const { r, g, b } = hexToRgb(hex);
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  if (mode === "achromatopsia") {
    const lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
    const v = linearToSrgb(lum);
    return rgbToHex({ r: v, g: v, b: v });
  }

  if (mode === "low-contrast") {
    const compress = (ch: number) => 128 + (ch - 128) * 0.55 + 10;
    return rgbToHex({ r: compress(r), g: compress(g), b: compress(b) });
  }

  const matrices: Record<
    "protanopia" | "deuteranopia" | "tritanopia",
    readonly [number, number, number, number, number, number, number, number, number]
  > = {
    protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
    deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
    tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  };

  const m = matrices[mode];
  return rgbToHex({
    r: linearToSrgb(m[0] * lr + m[1] * lg + m[2] * lb),
    g: linearToSrgb(m[3] * lr + m[4] * lg + m[5] * lb),
    b: linearToSrgb(m[6] * lr + m[7] * lg + m[8] * lb),
  });
}

export function blendHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex({
    r: ca.r + (cb.r - ca.r) * t,
    g: ca.g + (cb.g - ca.g) * t,
    b: ca.b + (cb.b - ca.b) * t,
  });
}

export function pickReadableForeground(bgHex: string): "#0D0D0D" | "#FFFFFF" {
  const darkRatio = getContrastRatio("#0D0D0D", bgHex);
  const lightRatio = getContrastRatio("#FFFFFF", bgHex);
  return darkRatio >= lightRatio ? "#0D0D0D" : "#FFFFFF";
}

/**
 * Adjusts a color toward black or white until it meets the target WCAG contrast ratio
 * against `bgHex`, preserving hue as closely as possible.
 */
export function tuneColorForContrast(
  fgHex: string,
  bgHex: string,
  targetRatio = 4.5,
): string {
  const normalizedFg = normalizeHex(fgHex) ?? "#3B6FA0";
  if (getContrastRatio(normalizedFg, bgHex) >= targetRatio) {
    return normalizedFg;
  }

  const bgLum = getRelativeLuminance(bgHex);
  const anchor = bgLum > 0.5 ? "#090D16" : "#FFFFFF";

  let low = 0;
  let high = 1;
  let best = anchor;

  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2;
    const candidate = blendHex(normalizedFg, anchor, mid);
    if (getContrastRatio(candidate, bgHex) >= targetRatio) {
      best = candidate;
      high = mid;
    } else {
      low = mid;
    }
  }

  return best;
}

export function buildShadeScale(brandHex: string): PaletteSwatch[] {
  const norm = normalizeHex(brandHex) ?? "#3B6FA0";
  const stops: Array<{ label: string; hex: string }> = [
    { label: "50", hex: blendHex("#FFFFFF", norm, 0.08) },
    { label: "100", hex: blendHex("#FFFFFF", norm, 0.18) },
    { label: "200", hex: blendHex("#FFFFFF", norm, 0.34) },
    { label: "300", hex: blendHex("#FFFFFF", norm, 0.55) },
    { label: "400", hex: blendHex("#FFFFFF", norm, 0.78) },
    { label: "500", hex: norm },
    { label: "600", hex: blendHex(norm, "#090D16", 0.22) },
    { label: "700", hex: blendHex(norm, "#090D16", 0.42) },
    { label: "800", hex: blendHex(norm, "#090D16", 0.62) },
    { label: "900", hex: blendHex(norm, "#090D16", 0.8) },
  ];

  return stops.map((s) => ({
    label: s.label,
    hex: s.hex,
    fg: pickReadableForeground(s.hex),
    contrastOnBg: getContrastRatio(s.hex, "#FFFFFF"),
  }));
}

export function generateAccessibleTheme(
  brandHex: string,
  targetRatio: 4.5 | 7.0 = 4.5,
): AccessibleSemanticTheme {
  const norm = normalizeHex(brandHex) ?? "#3B6FA0";
  const background = "#FFFFFF";
  const surface = blendHex("#FFFFFF", norm, 0.04);
  const foreground = tuneColorForContrast(blendHex(norm, "#0D0D0D", 0.85), background, 12);
  const primary = tuneColorForContrast(norm, background, targetRatio);
  const primaryForeground = pickReadableForeground(primary);
  const accent = tuneColorForContrast(blendHex(norm, "#2563EB", 0.25), surface, targetRatio);
  const accentForeground = pickReadableForeground(accent);
  const muted = blendHex("#FFFFFF", norm, 0.1);
  const mutedForeground = tuneColorForContrast(blendHex(norm, "#52525B", 0.7), background, 4.6);
  const border = tuneColorForContrast(blendHex("#FFFFFF", norm, 0.45), surface, 3.0);

  return {
    targetRatio,
    background,
    surface,
    foreground,
    primary,
    primaryForeground,
    accent,
    accentForeground,
    muted,
    mutedForeground,
    border,
  };
}
