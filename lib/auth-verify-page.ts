/**
 * Bestätigungsseite für jeden GET auf einen gültigen Anmeldelink.
 * Erst der Klick (POST) meldet an und verbraucht den Link.
 * Kein externes Asset. Der Token steht nur im versteckten Formularfeld.
 */

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function buildVerifyInterstitial(input: {
  token: string;
  next: string | null;
  /** Standard: normaler Anmeldelink. Der Inhaber-Login nutzt eigenen Pfad, Feldnamen und Hinweis. */
  variant?: { action: string; field: string; hint: string };
}): string {
  const action = input.variant?.action ?? "/auth/verify";
  const field = input.variant?.field ?? "token";
  const hint = input.variant?.hint ?? "Der Link ist 24 Stunden gültig und lässt sich einmal verwenden.";
  const nextField = input.next
    ? `<input type="hidden" name="next" value="${escapeAttr(input.next)}">`
    : "";
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="referrer" content="same-origin">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Anmeldung bestätigen</title>
<style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f4f5f2;color:#24302b}
.site-header{background:#fff;border-bottom:1px solid #d8ddd8}
.header-bar{max-width:1120px;margin:0 auto;padding:12px 24px;display:flex;align-items:center}
.logo{display:inline-flex;align-items:center;gap:10px;color:#1f6b4a;text-decoration:none}
.logo svg{display:block;width:40px;height:40px;flex:none}
.logo span{font-size:17px;font-weight:650;letter-spacing:-0.02em;line-height:1.15;white-space:nowrap}
main{max-width:32rem;margin:10vh auto 0;padding:2rem 1.5rem;background:#fff;border:1px solid #d8ddd8;border-radius:12px}
h1{font-size:1.4rem;margin:0 0 .75rem}
p{line-height:1.5;margin:0 0 1.25rem}
button{font:inherit;font-weight:600;padding:.8rem 1.4rem;border:0;border-radius:8px;background:#1f6b4a;color:#fff;cursor:pointer;width:100%}
.hint{font-size:.9rem;color:#5b6475;margin:1rem 0 0}
@media (max-width:600px){main{margin:6vh 1rem 0}.header-bar{padding:12px 16px}}
</style>
</head>
<body>
<header class="site-header">
<div class="header-bar">
<a class="logo" href="/" aria-label="GoBD Verfahrensdoku, Startseite">
<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="8" fill="currentColor"/><path fill="#fff" d="M12.5 10h9.4l6.6 6.6V29a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2z"/><path fill="currentColor" d="M21.9 10v6.6H28.5L21.9 10z"/><path stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M15.2 22.2h8.2M15.2 26h5.4"/></svg>
<span>GoBD Verfahrensdoku</span>
</a>
</div>
</header>
<main>
<h1>Anmeldung bestätigen</h1>
<p>Bitte bestätigen Sie die Anmeldung mit einem Klick auf den Button.</p>
<form method="post" action="${action}">
<input type="hidden" name="${field}" value="${escapeAttr(input.token)}">
${nextField}
<button type="submit">Jetzt anmelden</button>
</form>
<p class="hint">${hint}</p>
</main>
</body>
</html>`;
}

export const VERIFY_INTERSTITIAL_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'",
} as const;
