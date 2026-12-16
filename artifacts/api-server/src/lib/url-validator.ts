import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Validates a target URL to ensure it is valid, uses http/https,
 * and does NOT target private IP ranges, loopback addresses, or internal services (SSRF Prevention).
 */
export function validateScanUrl(rawUrl: string): {
  valid: boolean;
  url?: URL;
  error?: string;
} {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { valid: false, error: "URL parameter is required." };
  }

  let formatted = rawUrl.trim();
  if (formatted.includes("://") && !/^https?:\/\//i.test(formatted)) {
    return {
      valid: false,
      error: "Only http and https protocols are allowed.",
    };
  }
  if (!/^https?:\/\//i.test(formatted)) {
    formatted = `https://${formatted}`;
  }

  let url: URL;
  try {
    url = new URL(formatted);
  } catch {
    return { valid: false, error: "Invalid URL format." };
  }

  if (!["http:", "https:"].includes(url.protocol.toLowerCase())) {
    return {
      valid: false,
      error: "Only http and https protocols are allowed.",
    };
  }

  const hostname = url.hostname.toLowerCase();
  const hostForIpCheck = hostname.replace(/^\[|\]$/g, "");

  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localhost") ||
    hostname === "0.0.0.0"
  ) {
    return {
      valid: false,
      error: "Access to local network hosts is prohibited.",
    };
  }

  const ipType = isIP(hostForIpCheck);
  if (ipType !== 0 && isPrivateOrLoopbackIP(hostForIpCheck)) {
    return {
      valid: false,
      error: "Access to private or loopback IP addresses is prohibited.",
    };
  }

  return { valid: true, url };
}

/**
 * Validates URL syntax/host AND checks DNS-resolved IP addresses against private/loopback ranges.
 */
export async function resolveAndValidateScanUrl(rawUrl: string): Promise<{
  valid: boolean;
  url?: URL;
  error?: string;
}> {
  const basic = validateScanUrl(rawUrl);
  if (!basic.valid || !basic.url) {
    return basic;
  }

  const hostForIpCheck = basic.url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (isIP(hostForIpCheck) !== 0) {
    return basic;
  }

  try {
    const records = await lookup(hostForIpCheck, { all: true, verbatim: true });
    for (const record of records) {
      if (isPrivateOrLoopbackIP(record.address)) {
        return {
          valid: false,
          error: "Access to private or loopback IP addresses is prohibited.",
        };
      }
    }
  } catch {
    // Allow fetch to surface clean network/DNS error if resolution fails transiently
  }

  return basic;
}

/**
 * Performs an SSRF-safe fetch by validating the initial URL, resolved DNS IPs,
 * and every HTTP redirect target manually.
 */
export async function safeFetch(
  rawUrl: string,
  init: RequestInit = {},
  maxRedirects = 5,
): Promise<{ response: Response; finalUrl: URL }> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const validated = await resolveAndValidateScanUrl(currentUrl);
    if (!validated.valid || !validated.url) {
      throw new Error(validated.error ?? "Invalid or prohibited URL.");
    }

    const response = await fetch(validated.url.toString(), {
      ...init,
      redirect: "manual",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return { response, finalUrl: validated.url };
      }
      currentUrl = new URL(location, validated.url).toString();
      continue;
    }

    return { response, finalUrl: validated.url };
  }

  throw new Error("Too many redirects while fetching target URL.");
}

export function isPrivateOrLoopbackIP(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, "");

  if (normalized.startsWith("::ffff:")) {
    const mappedIPv4 = extractMappedIPv4(normalized);
    if (mappedIPv4) {
      return isPrivateOrLoopbackIP(mappedIPv4);
    }
  }

  if (normalized.includes(".")) {
    const parts = normalized.split(".").map((p) => parseInt(p, 10));
    if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
      return true;
    }

    if (parts[0] === 127) return true; // 127.0.0.0/8 (Loopback)
    if (parts[0] === 10) return true; // 10.0.0.0/8 (Private)
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true; // 172.16.0.0/12 (Private)
    if (parts[0] === 192 && parts[1] === 168) return true; // 192.168.0.0/16 (Private)
    if (parts[0] === 169 && parts[1] === 254) return true; // 169.254.0.0/16 (Link-local / Cloud Metadata)
    if (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) return true; // 198.18.0.0/15
    if (parts[0] === 0) return true; // 0.0.0.0/8

    return false;
  }

  if (
    normalized === "::1" ||
    normalized === "::" ||
    normalized.startsWith("fe80:") ||
    normalized.startsWith("fc00:") ||
    normalized.startsWith("fd")
  ) {
    return true;
  }

  return false;
}

function extractMappedIPv4(ipv6: string): string | null {
  const suffix = ipv6.slice("::ffff:".length);
  if (!suffix) return null;

  if (suffix.includes(".")) {
    return suffix;
  }

  const hextets = suffix.split(":").filter(Boolean);
  if (hextets.length < 2) {
    return null;
  }

  const lastTwo = hextets.slice(-2);
  const left = Number.parseInt(lastTwo[0], 16);
  const right = Number.parseInt(lastTwo[1], 16);
  if ([left, right].some((part) => Number.isNaN(part))) {
    return null;
  }

  const bytes = [
    (left >> 8) & 0xff,
    left & 0xff,
    (right >> 8) & 0xff,
    right & 0xff,
  ];

  return bytes.join(".");
}
