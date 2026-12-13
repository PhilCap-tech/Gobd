"use client";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

/** Auffangnetz für unerwartete Fehler im Fragebogen. */
export default function FragebogenError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <SiteHeader backHref="/account" backLabel="← Zum Konto" />
      <main className="wrap page">
        <div className="card">
          <h1>Der Fragebogen konnte gerade nicht geladen werden</h1>
          <p className="prose">
            Bitte versuchen Sie es in einem Moment erneut. Ihre gespeicherten Angaben bleiben erhalten.
          </p>
          <button type="button" className="btn" onClick={() => reset()}>
            Erneut versuchen
          </button>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
