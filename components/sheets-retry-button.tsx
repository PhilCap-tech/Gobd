"use client";

/** Lädt die aktuelle Seite neu. Die Adresse mit Firma und Schritt bleibt erhalten. */
export function SheetsRetryButton() {
  return (
    <button type="button" className="btn" onClick={() => window.location.reload()}>
      Erneut versuchen
    </button>
  );
}
