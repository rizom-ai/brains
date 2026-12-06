/**
 * A short, human name for the browser and system behind a User-Agent, such
 * as "Firefox on macOS". Sessions keep only this name, never the raw string.
 *
 * Order matters: browsers built on Chrome also claim "Chrome" and "Safari",
 * and Chrome claims "Safari", so the more specific tokens are checked first.
 */
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(?:e|A|iOS)?\//, "Edge"],
  [/\b(?:OPR|Opera)\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(?:Firefox|FxiOS)\//, "Firefox"],
  [/\b(?:Chrome|CriOS|Chromium)\//, "Chrome"],
  [/\bVersion\/[\d.]+.*\bSafari\//, "Safari"],
];

/** Systems, again most specific first: iPhone and Android also claim others. */
const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bWindows\b/, "Windows"],
  [/\bMac OS X\b|\bMacintosh\b/, "macOS"],
  [/\bLinux\b/, "Linux"],
];

function firstMatch(
  value: string,
  patterns: readonly (readonly [RegExp, string])[],
): string | undefined {
  return patterns.find(([pattern]) => pattern.test(value))?.[1];
}

export function describeUserAgent(userAgent: string): string | undefined {
  const browser = firstMatch(userAgent, BROWSERS);
  if (!browser) return undefined;
  const system = firstMatch(userAgent, SYSTEMS);
  return system ? `${browser} on ${system}` : browser;
}
