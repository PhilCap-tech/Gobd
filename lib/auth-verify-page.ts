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

export function buildVerifyInterstitial(input: { token: string; next: string | null }): string {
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
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f6f7f9;color:#1d2433}
main{max-width:32rem;margin:12vh auto 0;padding:2rem 1.5rem;background:#fff;border:1px solid #dde1e7;border-radius:12px}
h1{font-size:1.4rem;margin:0 0 .75rem}
p{line-height:1.5;margin:0 0 1.25rem}
button{font:inherit;font-weight:600;padding:.8rem 1.4rem;border:0;border-radius:8px;background:#1f6b4a;color:#fff;cursor:pointer;width:100%}
.hint{font-size:.9rem;color:#5b6475;margin:1rem 0 0}
@media (max-width:600px){main{margin:6vh 1rem 0}}
</style>
</head>
<body>
<main>
<h1>Anmeldung bestätigen</h1>
<p>Bitte bestätigen Sie die Anmeldung mit einem Klick auf den Button.</p>
<form method="post" action="/auth/verify">
<input type="hidden" name="token" value="${escapeAttr(input.token)}">
${nextField}
<button type="submit">Jetzt anmelden</button>
</form>
<p class="hint">Der Link ist 24 Stunden gültig und lässt sich einmal verwenden.</p>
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
