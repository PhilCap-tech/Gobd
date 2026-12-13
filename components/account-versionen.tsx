import { PdfDownloadLink } from "@/components/pdf-download-link";
import { VERSIONEN_LEER, type DashboardVersion } from "@/lib/account-versionen";

/** Versionen der Verfahrensdokumentation im Dashboard. */
export function AccountVersionen({ entityId, versionen }: { entityId: string; versionen: DashboardVersion[] }) {
  const headingId = "dash-versionen-" + entityId;
  return (
    <section className="dash-card dash-versionen" aria-labelledby={headingId} data-versionen>
      <h3 id={headingId}>Versionen</h3>
      {versionen.length === 0 ? (
        <p className="hint dash-small" data-versionen-leer>
          {VERSIONEN_LEER}
        </p>
      ) : (
        <ul className="dash-versionen-liste">
          {versionen.map((v) => (
            <li key={v.key} data-version-status={v.status}>
              <span className="dash-version-nr">{v.nummer}</span>
              {v.datum ? <span className="doc-meta">{v.datum}</span> : null}
              <span className={v.status === "abgeschlossen" ? "dash-badge angaben" : "dash-badge offen"}>{v.status}</span>
              {v.downloadHref ? (
                <PdfDownloadLink className="btn ghost btn-sm" href={v.downloadHref}>
                  PDF herunterladen
                </PdfDownloadLink>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
