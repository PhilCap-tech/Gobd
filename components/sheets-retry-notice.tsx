import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SheetsRetryButton } from "@/components/sheets-retry-button";
import { SHEETS_RETRY_MESSAGE } from "@/lib/sheets-unavailable";

/** Hinweis statt Fehlerseite, wenn Google Sheets kurz nicht antwortet (z. B. 429). */
export function SheetsRetryNotice() {
  return (
    <>
      <SiteHeader backHref="/account" backLabel="← Zum Konto" />
      <main className="wrap page">
        <div className="card">
          <h1>Bitte einen Moment</h1>
          <p className="prose">{SHEETS_RETRY_MESSAGE}</p>
          <p className="prose">Ihre gespeicherten Angaben bleiben erhalten.</p>
          <SheetsRetryButton />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
