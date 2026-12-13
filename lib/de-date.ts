/**
 * Deutsches Datumsformat für Eingabefelder (Kundenreise 13.12., S9).
 * Gespeichert wird weiter ISO (JJJJ-MM-TT); angezeigt und eingegeben wird TT.MM.JJJJ,
 * unabhängig von der Browsersprache.
 */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;

function realDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1) return false;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= last;
}

/** „2026-12-13“ → „13.12.2026“. Alles andere kommt unverändert zurück. */
export function isoToDe(value: string): string {
  const match = ISO.exec(value.trim());
  if (!match) return value;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

/** „13.12.2026“ oder „2026-12-13“ → ISO. Ungültige oder unvollständige Eingaben: null. */
export function deToIso(text: string): string | null {
  const trimmed = text.trim();
  const iso = ISO.exec(trimmed);
  if (iso) return realDate(Number(iso[1]), Number(iso[2]), Number(iso[3])) ? trimmed : null;
  const de = DE.exec(trimmed);
  if (!de) return null;
  const day = Number(de[1]);
  const month = Number(de[2]);
  const year = Number(de[3]);
  if (!realDate(year, month, day)) return null;
  return `${de[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const DE_DATE_PLACEHOLDER = "TT.MM.JJJJ";
export const DE_DATE_ERROR = "Bitte das Datum als TT.MM.JJJJ eingeben, zum Beispiel 31.12.2026.";
