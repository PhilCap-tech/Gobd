"use client";

/**
 * Auffangnetz für unerwartete Fehler im Fragebogen.
 * Ohne SiteHeader/SiteFooter: Die Client-Grenze darf keine Server-Module laden (SiteFooter liest Dateien).
 */
export default function FragebogenError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="wrap page">
      <div className="card">
        <h1>Der Fragebogen konnte gerade nicht geladen werden</h1>
        <p className="prose">
          Bitte versuchen Sie es in einem Moment erneut. Ihre gespeicherten Angaben bleiben erhalten.
        </p>
        <button type="button" className="btn" onClick={() => reset()}>
          Erneut versuchen
        </button>
        <p className="prose">
          <a href="/account">← Zum Konto</a>
        </p>
      </div>
    </main>
  );
}
