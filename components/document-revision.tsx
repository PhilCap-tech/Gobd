import Link from "next/link";
import { PdfDownloadLink } from "@/components/pdf-download-link";
import {
  customerChangedBy,
  customerChangeSummary,
} from "@/lib/account-display";
import { loginPath } from "@/lib/auth";
import { maskCheckoutEmail } from "@/lib/checkout-session";
import {
  documentDownloadPath,
  documentEditPath,
  intakeEditPath,
} from "@/lib/documents";
import type { SheetRow } from "@/lib/types";
import {
  CURRENT_VERSION_RULE,
  berlinTodayIso,
  currentVersionBadge,
  formatValidityRange,
  selectCurrentVersion,
  versionLabelFromRow,
  versionNumber,
} from "@/lib/versioning";

export function DocumentRevisionActions({
  row,
  sessionId,
  showDownload = true,
  showAccountLink = false,
  downloadLabel = "PDF herunterladen",
  loggedIn = true,
  writesOpen = true,
  downloadsOpen = true,
}: {
  row: Pick<SheetRow, "documentId" | "stripeSessionId">;
  sessionId?: string;
  showDownload?: boolean;
  showAccountLink?: boolean;
  downloadLabel?: string;
  /** Ohne Login führt „Angaben überarbeiten“ zur Anmeldung und danach zurück ins Intake. */
  loggedIn?: boolean;
  /** Nach Vertragsende keine neuen Versionen. */
  writesOpen?: boolean;
  /** Nach der 30-Tage-Frist kein Download. */
  downloadsOpen?: boolean;
}) {
  const intakeHref = intakeEditPath(row, sessionId);
  const editHref = loggedIn ? intakeHref : loginPath(intakeHref);
  const documentHref = documentEditPath(row);

  return (
    <>
      <div className="actions" style={{ marginTop: 12 }}>
        {showDownload && downloadsOpen && (
          <PdfDownloadLink className="btn" href={documentDownloadPath(row, sessionId)}>
            {downloadLabel}
          </PdfDownloadLink>
        )}
        {writesOpen && (
          <>
            <Link className="btn" href={editHref}>
              Angaben überarbeiten
            </Link>
            <Link className="btn ghost" href={documentHref}>
              Dokument bearbeiten
            </Link>
            <Link className="btn ghost" href={editHref}>
              Neue PDF-Version erzeugen
            </Link>
          </>
        )}
        {showAccountLink && (
          <Link className="btn ghost" href="/account">
            Zum Konto
          </Link>
        )}
      </div>
      <p className="hint revision-hint">
        {writesOpen
          ? "„Angaben überarbeiten“ ändert Ihre Antworten im Fragebogen. „Dokument bearbeiten“ ändert den Kapiteltext des Entwurfs. Beides erzeugt die nächste PDF-Version — bisherige Downloads bleiben."
          : "Online-Pflege und neue Versionen sind mit dem Vertragsende entfallen. Bereits erzeugte PDFs können Sie in der Frist herunterladen."}
      </p>
    </>
  );
}

export function VersionHistory({
  versions,
  sessionId,
  headingId = "versionshistorie",
  downloadsOpen = true,
  maskActors = false,
}: {
  versions: SheetRow[];
  sessionId?: string;
  headingId?: string;
  downloadsOpen?: boolean;
  /** Ohne Inhaber-Sitzung keine volle Adresse in „Wer“. */
  maskActors?: boolean;
}) {
  const current = selectCurrentVersion(versions, berlinTodayIso());
  const ordered = [...versions].sort((a, b) => {
    const diff = versionNumber(b) - versionNumber(a);
    if (diff !== 0) return diff;
    return b.timestamp.localeCompare(a.timestamp);
  });

  return (
    <section className="version-history" aria-labelledby={headingId}>
      <h3 className="version-heading" id={headingId}>
        Versionshistorie
      </h3>
      <p className="version-hint">{CURRENT_VERSION_RULE}</p>
      {versions.length <= 1 && (
        <p className="version-hint">
          Nach dem Überarbeiten erscheint hier Version 2.0.
        </p>
      )}
      {versions.length > 0 && (
        <ul className="version-list">
          {ordered.map((row) => {
            const isCurrent = current?.row.documentId === row.documentId;
            const summary = customerChangeSummary(row.changeSummary);
            const actor = customerChangedBy(row.changedBy);
            const who =
              maskActors && actor.includes("@") ? maskCheckoutEmail(actor) : actor;
            return (
              <li key={row.documentId}>
                <div className="version-copy">
                  <span className="version-line">
                    Version {versionLabelFromRow(row)}
                    {isCurrent && (
                      <span className="version-badge">
                        {currentVersionBadge(current.fallback)}
                      </span>
                    )}
                  </span>
                  <span className="version-detail">
                    Gültig {formatValidityRange(row, versions)} · {summary} ·{" "}
                    {who}
                  </span>
                </div>
                {downloadsOpen ? (
                  <PdfDownloadLink href={documentDownloadPath(row, sessionId)}>Download</PdfDownloadLink>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
