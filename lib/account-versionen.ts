/**
 * Versionen der Verfahrensdokumentation im Dashboard (Philip 13.12.).
 * Die Versionshistorie steht weiter in der Firmenkarte, erscheint dort aber nur,
 * wenn schon ein Dokument erzeugt ist. Das Dashboard aus #429 zeigte sie nicht.
 * Quelle: dieselben Dokumentzeilen (families) und offenen Entwürfe der Firmenkarte.
 */
import type { DocumentFamily } from "@/lib/documents";
import { documentDownloadPath } from "@/lib/documents";
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import {
  formatIsoDateDe,
  formatValidityRange,
  versionLabelFromRow,
  versionNumber,
} from "@/lib/versioning";

export const VERSIONEN_LEER = "Noch keine Version erstellt";

export const ENTWURF_IN_BEARBEITUNG = "Entwurf in Bearbeitung";

export type DashboardVersion = {
  key: string;
  nummer: string;
  datum: string;
  status: "abgeschlossen";
  downloadHref: string;
};

export type DashboardVersionen = {
  versionen: DashboardVersion[];
  /** Offener Entwurf, solange daraus noch keine neue Fassung erzeugt ist. */
  entwurfInBearbeitung: boolean;
};

function rowDate(value: string): string {
  return formatIsoDateDe(value.slice(0, 10));
}

/**
 * Nur abgeschlossene Fassungen (mit documentId) sind Versionen. Ein offener Entwurf
 * bekommt keine Versionsnummer; er erscheint höchstens als „Entwurf in Bearbeitung“.
 */
export function dashboardVersionen(
  families: readonly DocumentFamily[],
  drafts: readonly IntakeDraft[],
  downloadsOpen: boolean,
): DashboardVersionen {
  const versionen: DashboardVersion[] = [];
  for (const family of families) {
    const versions = [...family.versions]
      .filter((row) => Boolean(row.documentId && row.documentId.trim()))
      .sort((a, b) => versionNumber(b) - versionNumber(a));
    for (const row of versions) {
      const von = formatIsoDateDe(row.validFrom) || rowDate(row.timestamp);
      versionen.push({
        key: row.documentId,
        nummer: "Version " + versionLabelFromRow(row),
        datum: von ? "gültig ab " + von : "Gültig " + formatValidityRange(row, family.versions),
        status: "abgeschlossen",
        downloadHref: downloadsOpen ? documentDownloadPath(row) : "",
      });
    }
  }
  return { versionen, entwurfInBearbeitung: drafts.length > 0 };
}
