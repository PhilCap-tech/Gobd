function requestHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  try {
    hosts.add(new URL(request.url).host.toLowerCase());
  } catch {
    // The request URL is still used as the redirect base below.
  }
  const host = request.headers.get("host")?.split(",")[0]?.trim().toLowerCase() ?? "";
  if (host) hosts.add(host);
  return hosts;
}

/**
 * Matching Origin is accepted. A missing Origin keeps the Referer rule.
 * The literal `Origin: null` (opaque origin after a strict referrer policy)
 * is accepted only together with `Sec-Fetch-Site: same-origin`.
 */
export function verifyPostIsSameOrigin(request: Request): boolean {
  const hosts = requestHosts(request);
  const originHeader = request.headers.get("origin");
  if (originHeader !== null) {
    const origin = originHeader.trim();
    if (origin.toLowerCase() === "null") {
      return request.headers.get("sec-fetch-site")?.trim().toLowerCase() === "same-origin";
    }
    try {
      return hosts.has(new URL(origin).host.toLowerCase());
    } catch {
      return false;
    }
  }
  const referer = request.headers.get("referer")?.trim() ?? "";
  if (!referer) return true;
  try {
    return hosts.has(new URL(referer).host.toLowerCase());
  } catch {
    return false;
  }
}
