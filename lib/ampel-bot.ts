/**
 * Server-side User-Agent filter for Ampel step and start counts.
 * Common crawler, bot and headless patterns only. An empty UA is not a bot
 * (privacy browsers may omit it). Cubot phone UAs are not treated as bots.
 * No storage and no new event fields.
 */

const AMPEL_BOT_UA =
  /bot|crawler|spider|headlesschrome|headless|lighthouse|phantomjs|puppeteer|playwright|selenium|slurp|facebookexternalhit|ahrefs|semrush|dotbot|bytespider|gptbot|claudebot|ccbot|applebot|bingbot|googlebot|yandex|duckduckbot|baiduspider|pingdom|chrome-lighthouse/i;

export function isAmpelBotUserAgent(value: string | null | undefined): boolean {
  const ua = (value ?? "").trim();
  if (!ua) return false;
  const withoutPhone = ua.replace(/cubot(?:_[a-z0-9]+)?/gi, "");
  return AMPEL_BOT_UA.test(withoutPhone);
}
