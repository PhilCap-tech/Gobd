/** Eine Zeile zum Modulumfang einer Mitwirkung. Leer = alle aktiven Module. */
export function moduleSummary(ids: string[]): string {
  if (ids.length === 0) return "Alle aktiven Module";
  const numbers = ids
    .map((id) => Number.parseInt(id.slice(1), 10))
    .filter((nr) => Number.isFinite(nr))
    .sort((a, b) => a - b);
  return numbers.length > 0 ? `Module ${numbers.join(", ")}` : "Ausgewählte Module";
}
