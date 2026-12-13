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

export type DashboardVersion = {
  key: string;
  nummer: string;
  datum: string;
  status: "Entwurf" | "abgeschlossen";
  downloadHref: string;
};

function draftDate(value: string): string {
  const iso = value.slice(0, 10);
  return formatIsoDateDe(iso);
}

export function dashboardVersionen(
  families: readonly DocumentFamily[],
  drafts: readonly IntakeDraft[],
  downloadsOpen: boolean,
): DashboardVersion[] {
  const out: DashboardVersion[] = [];
  let hoechste = 0;
  for (const family of families) {
    const versions = [...family.versions].sort((a, b) => versionNumber(b) - versionNumber(a));
    for (const row of versions) {
      hoechste = Math.max(hoechste, versionNumber(row));
      const von = formatIsoDateDe(row.validFrom) || draftDate(row.timestamp);
      out.push({
        key: row.documentId,
        nummer: "Version " + versionLabelFromRow(row),
        datum: von ? "gültig ab " + von : "Gültig " + formatValidityRange(row, family.versions),
        status: "abgeschlossen",
        downloadHref: downloadsOpen && row.documentId ? documentDownloadPath(row) : "",
      });
    }
  }
  // Offener Entwurf: die Fassung, an der gerade gearbeitet wird (vor der ersten PDF Version 1.0).
  const draft = drafts[0];
  if (draft) {
    const von = formatIsoDateDe(draft.change?.validFrom ?? "");
    const datum = von ? "gültig ab " + von : draftDate(draft.updatedAt);
    out.unshift({
      key: draft.draftKey,
      nummer: "Version " + (hoechste + 1) + ".0",
      datum: datum ? (von ? datum : "Stand " + datum) : "",
      status: "Entwurf",
      downloadHref: "",
    });
  }
  return out;
}
