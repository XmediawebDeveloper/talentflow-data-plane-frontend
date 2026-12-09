/**
 * Turns a stored User-Agent string (audit_logs.user_agent) into a short,
 * readable label such as "Chrome on Windows" for the Audit Trail.
 * Not for feature detection — see browserCompat.ts for the live browser.
 */
export interface UserAgentInfo {
  browser: string | null;
  os: string | null;
  mobile: boolean;
  /** "Chrome on Windows", "Safari on iPhone", or the best partial match. */
  label: string;
}

const BROWSERS: Array<[RegExp, string]> = [
  [/Edg(?:e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Version\/[\d.]+.*Safari\//, 'Safari'],
  [/python-requests|aiohttp|httpx|curl\/|PostmanRuntime|okhttp/i, 'API client'],
];

const SYSTEMS: Array<[RegExp, string]> = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows NT/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/CrOS/, 'ChromeOS'],
  [/Linux/, 'Linux'],
];

export function parseUserAgent(ua: string | null | undefined): UserAgentInfo | null {
  const s = (ua || '').trim();
  if (!s) return null;
  const browser = BROWSERS.find(([re]) => re.test(s))?.[1] ?? null;
  const os = SYSTEMS.find(([re]) => re.test(s))?.[1] ?? null;
  const mobile = /Mobi|iPhone|Android(?!.*Tablet)/.test(s);
  const label =
    browser && os ? `${browser} on ${os}` : browser || os || 'Unknown device';
  return { browser, os, mobile, label };
}
