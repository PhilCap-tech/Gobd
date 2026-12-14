"use client";

import {
  groupOpenItems,
  OPEN_KIND_LABEL,
  openItemsHeading,
  type ReviewOpenItem,
} from "@/lib/intake-offene-punkte";

/**
 * „Angaben prüfen und absenden“: offene Punkte oben, nach Abschnitt gruppiert, jeder mit
 * Knopf direkt zur Frage. Reine Anzeige; der Sprung läuft über onOpen.
 */
export function IntakeOffenePunkte({
  items,
  onOpen,
}: {
  items: readonly ReviewOpenItem[];
  onOpen: (item: ReviewOpenItem) => void;
}) {
  const groups = groupOpenItems(items);
  return (
    <section className="card open-points" id="offene-punkte" aria-labelledby="offene-punkte-title" data-offene-punkte={items.length}>
      <h2 id="offene-punkte-title">{openItemsHeading(items.length)}</h2>
      {items.length === 0 ? (
        <p className="hint">Zu allen Fragen liegt eine Angabe vor. Die Übersicht darunter zeigt Ihre Angaben im Einzelnen.</p>
      ) : (
        <>
          <p className="hint">
            Diese Punkte können Sie jetzt ergänzen. Was offen bleibt, erscheint in der Liste offener Punkte in
            Ihrer PDF. Mit „Zur Frage“ springen Sie direkt an die Stelle.
          </p>
          {groups.map((group) => (
            <details key={group.stepIndex} className="open-points-group" open={groups.length === 1}>
              <summary>
                {group.stepTitle} ({group.items.length})
              </summary>
              <ul>
                {group.items.map((item) => (
                  <li key={item.kind + item.id} data-open-kind={item.kind}>
                    <span className="open-points-text">
                      {item.prompt} <span className="open-points-kind">{OPEN_KIND_LABEL[item.kind]}</span>
                    </span>{" "}
                    <button type="button" className="btn ghost btn-sm" onClick={() => onOpen(item)}>
                      {item.kind === "spaeter" ? "Zum Modul" : "Zur Frage"}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
