import { PdfDownloadLink } from "@/components/pdf-download-link";
import {
  ENTWURF_IN_BEARBEITUNG,
  VERSIONEN_LEER,
  type DashboardVersionen,
} from "@/lib/account-versionen";

/** Versionen der Verfahrensdokumentation im Dashboard. */
export function AccountVersionen({ entityId, versionen }: { entityId: string; versionen: DashboardVersionen }) {
  const headingId = "dash-versionen-" + entityId;
  const liste = versionen.versionen;
  return (
    <section className="dash-card dash-versionen" aria-labelledby={headingId} data-versionen>
      <h3 id={headingId}>Versionen</h3>
      {liste.length === 0 ? (
        <p className="hint dash-small" data-versionen-leer>
          {VERSIONEN_LEER}
        </p>
      ) : (
        <ul className="dash-versionen-liste">
          {liste.map((v) => (
            <li key={v.key} data-version-status={v.status}>
              <span className="dash-version-nr">{v.nummer}</span>
              {v.datum ? <span className="doc-meta">{v.datum}</span> : null}
              <span className="dash-badge angaben">{v.status}</span>
              {v.downloadHref ? (
                <PdfDownloadLink className="btn ghost btn-sm" href={v.downloadHref}>
                  PDF herunterladen
                </PdfDownloadLink>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {versionen.entwurfInBearbeitung ? (
        <p className="hint dash-small" data-entwurf-in-bearbeitung>
          {ENTWURF_IN_BEARBEITUNG}
        </p>
      ) : null}
    </section>
  );
}
