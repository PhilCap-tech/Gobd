"use client";

import {
  EARLY_DRAFT_HINT,
  groupOpenItemsByPriority,
  nextOpenItem,
  OPEN_ITEM_PRIORITY_META,
  OPEN_KIND_LABEL,
  openItemPriority,
  openItemResponsibility,
  openItemsHeading,
  type OpenItemsProgress,
  type ReviewOpenItem,
} from "@/lib/intake-offene-punkte";

/**
 * „Angaben prüfen und absenden“: offene Punkte nach Priorität & Zuständigkeit
 * gegliedert (Kernfragen zuerst, weitere eigene Angaben, Zuarbeit & später),
 * mit klarem nächstem Schritt, Fortschritt und direktem Sprung je Punkt.
 * Keine Einladungs-Links in Fragebogen-Modulen.
 */
export function IntakeOffenePunkte({
  items,
  onOpen,
  progress,
}: {
  items: readonly ReviewOpenItem[];
  onOpen: (item: ReviewOpenItem) => void;
  progress?: OpenItemsProgress | null;
}) {
  const sections = groupOpenItemsByPriority(items);
  const focusItem = nextOpenItem(items);
  const kernSection = sections.find((section) => section.priority === "kern")!;
  const weitereSection = sections.find((section) => section.priority === "weitere")!;
  const spaeterSection = sections.find((section) => section.priority === "spaeter")!;

  return (
    <section
      className="card open-points"
      id="offene-punkte"
      aria-labelledby="offene-punkte-title"
      data-offene-punkte={items.length}
    >
      <h2 id="offene-punkte-title">{openItemsHeading(items.length)}</h2>
      {items.length === 0 ? (
        <p className="hint">
          Zu allen Fragen liegt eine Angabe vor. Die Übersicht darunter zeigt Ihre Angaben im Einzelnen.
        </p>
      ) : (
        <>
          <p className="hint" data-early-draft-hint>
            {EARLY_DRAFT_HINT}
          </p>

          <div className="open-points-guide" data-open-points-guide>
            {focusItem ? (
              <div className="open-points-guide-card open-points-guide-next" data-guide-next>
                <p className="open-points-guide-kicker">Ihr nächster Schritt</p>
                <p className="open-points-guide-title">
                  <span className="open-points-prio-badge" data-priority={openItemPriority(focusItem)}>
                    {OPEN_ITEM_PRIORITY_META[openItemPriority(focusItem)].badge}
                  </span>{" "}
                  {focusItem.stepTitle}
                </p>
                <p className="open-points-guide-text">{focusItem.prompt}</p>
                <button
                  type="button"
                  className="btn btn-sm"
                  data-next-open-cta
                  onClick={() => onOpen(focusItem)}
                >
                  {openItemPriority(focusItem) === "kern"
                    ? "Nächste Kernfrage öffnen"
                    : "Nächsten offenen Punkt öffnen"}
                </button>
              </div>
            ) : null}

            <div className="open-points-guide-card" data-guide-done>
              <p className="open-points-guide-kicker">Was Sie schon geschafft haben</p>
              {progress && progress.totalQuestions > 0 ? (
                <ul className="open-points-progress-list">
                  <li>
                    <strong>Kernfragen:</strong> {progress.byPriority.kern.done} von{" "}
                    {progress.byPriority.kern.total} erledigt ({progress.byPriority.kern.open} offen)
                  </li>
                  <li>
                    <strong>Weitere &amp; Zuarbeit:</strong> {progress.restDone} von{" "}
                    {progress.restTotal} erledigt ({progress.restOpen} offen)
                  </li>
                </ul>
              ) : (
                <ul className="open-points-progress-list">
                  <li>
                    <strong>Kernfragen:</strong> {kernSection.items.length} offen
                  </li>
                  <li>
                    <strong>Weitere eigene Angaben:</strong> {weitereSection.items.length} offen
                  </li>
                </ul>
              )}
            </div>

            <div className="open-points-guide-card" data-guide-later>
              <p className="open-points-guide-kicker">Was Sie später erledigen können</p>
              <p className="open-points-guide-text">
                <strong>{spaeterSection.items.length}</strong>{" "}
                {spaeterSection.items.length === 1 ? "Punkt" : "Punkte"} für Steuerberatung, IT,
                Lohnabrechnung oder zurückgestellte Module. Diese können Sie nach dem ersten
                nutzbaren Entwurf ergänzen.
              </p>
            </div>
          </div>

          {sections.map((section) => (
            <div
              key={section.priority}
              className="open-points-priority"
              data-priority-group={section.priority}
              data-priority-count={section.items.length}
            >
              <div className="open-points-priority-head">
                <h3>
                  {section.meta.title} ({section.items.length})
                </h3>
                <p className="hint">{section.meta.subtitle}</p>
              </div>
              {section.items.length === 0 ? (
                <p className="hint open-points-empty">
                  {section.priority === "kern"
                    ? "Alle Kernfragen sind beantwortet — gute Grundlage für Ihren ersten nutzbaren Entwurf."
                    : "Keine offenen Punkte in dieser Gruppe."}
                </p>
              ) : (
                section.groups.map((group, groupIndex) => (
                  <details
                    key={group.stepIndex}
                    className="open-points-group"
                    open={section.priority === "kern" && groupIndex === 0}
                  >
                    <summary>
                      {group.stepTitle} ({group.items.length})
                    </summary>
                    <ul>
                      {group.items.map((item) => (
                        <li key={item.kind + item.id} data-open-kind={item.kind}>
                          <span className="open-points-text">
                            {item.prompt}{" "}
                            <span className="open-points-kind">{OPEN_KIND_LABEL[item.kind]}</span>
                            {section.priority === "spaeter" ? (
                              <span className="open-points-resp">{openItemResponsibility(item)}</span>
                            ) : null}
                          </span>{" "}
                          <button type="button" className="btn ghost btn-sm" onClick={() => onOpen(item)}>
                            {item.kind === "spaeter" ? "Zum Modul" : "Zur Frage"}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </details>
                ))
              )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
