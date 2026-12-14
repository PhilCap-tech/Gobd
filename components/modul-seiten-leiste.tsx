"use client";

/**
 * Seitenleiste oben im Modul mit Unterseiten (z. B. Modul 1, 5 Seiten).
 * Reine Navigation: der Wechsel ist nur ein Schrittwechsel wie bisher „Weiter“/„Zurück“.
 */
export function ModulSeitenLeiste({
  seiten,
  aktuell,
  onSeite,
}: {
  /** Schritt-Indizes der Unterseiten dieses Moduls. */
  seiten: readonly number[];
  aktuell: number;
  onSeite: (step: number) => void;
}) {
  if (seiten.length < 2) return null;
  const pos = seiten.indexOf(aktuell);
  return (
    <nav className="modul-seiten" aria-label="Seiten dieses Moduls" data-modul-seiten>
      <span className="modul-seiten-stand" data-modul-seiten-stand>
        Seite {pos + 1} von {seiten.length}
      </span>
      <button
        type="button"
        className="btn ghost btn-sm"
        data-modul-seite="zurueck"
        disabled={pos <= 0}
        onClick={() => onSeite(seiten[pos - 1])}
        aria-label="Vorige Seite"
      >
        ‹
      </button>
      {seiten.map((index, i) => (
        <button
          key={index}
          type="button"
          className="btn ghost btn-sm modul-seite"
          data-modul-seite={i + 1}
          aria-current={index === aktuell ? "page" : undefined}
          aria-label={"Seite " + (i + 1)}
          onClick={() => onSeite(index)}
        >
          {i + 1}
        </button>
      ))}
      <button
        type="button"
        className="btn ghost btn-sm"
        data-modul-seite="vor"
        disabled={pos >= seiten.length - 1}
        onClick={() => onSeite(seiten[pos + 1])}
        aria-label="Nächste Seite"
      >
        ›
      </button>
    </nav>
  );
}
