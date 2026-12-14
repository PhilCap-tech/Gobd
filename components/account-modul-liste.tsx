"use client";

import { useState } from "react";
import type { DashTeil } from "@/lib/account-dashboard";
import {
  DASH_BADGE,
  DASH_FILTER_LABEL,
  DASH_FILTERS,
  dashFilterMatches,
  type DashFilter,
} from "@/lib/account-dashboard-filter";
import { vorschlaegeOffenText } from "@/lib/vorschlag-status";
import { NichtRelevantAktion } from "@/components/nicht-relevant-aktion";
import { NICHT_RELEVANT_LABEL } from "@/lib/module/nicht-relevant";

/**
 * Alle 24 Bereiche nach den vier Teilen, mit Filter-Chips.
 * Filtern ist reine Anzeige im Browser; es wird nichts gespeichert.
 */
export function AccountModulListe({
  teile,
  filterCounts,
  writesOpen,
  relevanz = null,
  previewReadOnly = false,
}: {
  teile: readonly DashTeil[];
  filterCounts: Record<DashFilter, number>;
  writesOpen: boolean;
  /** Entwurf für „Nicht relevant“. null: Aktion nicht anbieten (kein Entwurf). */
  relevanz?: { draftKey: string; entityId: string } | null;
  /** Nur-Lese-Vorschau: Aktion deaktiviert mit Hinweis. */
  previewReadOnly?: boolean;
}) {
  const [filter, setFilter] = useState<DashFilter>("alle");
  return (
    <div className="dash-liste">
      <div className="dash-filters" role="group" aria-label="Bereiche filtern">
        <span className="dash-filters-label">Anzeigen:</span>
        {DASH_FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            className="dash-chip"
            data-filter={key}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {DASH_FILTER_LABEL[key]} ({filterCounts[key]})
          </button>
        ))}
      </div>
      {teile.map((teil) => {
        const visible = teil.module.filter((item) => dashFilterMatches(filter, item));
        if (visible.length === 0) return null;
        return (
          <section className="dash-teil" key={teil.teil} data-teil={teil.teil}>
            <h3>{teil.titel}</h3>
            <p className="hint">
              {teil.kurz}{" "}
              <strong>
                {teil.begonnen} von {teil.module.length} {teil.module.length === 1 ? "Bereich" : "Bereichen"} begonnen.
              </strong>
            </p>
            <ul className="dash-rows">
              {visible.map((item) => {
                const percent = item.gesamt > 0 ? Math.round((item.beantwortet / item.gesamt) * 100) : 0;
                const showBar = !item.nichtRelevant && (item.kategorie === "angaben" || item.kategorie === "abgeschlossen");
                return (
                  <li
                    className={`dash-row ${item.kategorie}`}
                    key={item.modul}
                    data-kategorie={item.kategorie}
                    data-status={item.nichtRelevant ? "nicht_relevant" : undefined}
                    id={`bereich-${item.modul}`}
                  >
                    <div className="dash-row-main">
                      <span className="dash-nr" aria-hidden="true">
                        {item.nr}
                      </span>
                      <strong>
                        <span className="sr-only">Modul {item.nr}: </span>
                        {item.titel}
                      </strong>
                    </div>
                    <div className="dash-row-status">
                      {item.nichtRelevant ? (
                        <span className="dash-badge nicht-relevant" data-badge="nicht-relevant">
                          {NICHT_RELEVANT_LABEL}
                        </span>
                      ) : (
                        <span className={`dash-badge ${item.kategorie}`}>
                          {item.kategorie === "abgeschlossen" ? "✓ " : ""}
                          {item.nichtVorhanden ? "Nicht vorhanden" : DASH_BADGE[item.kategorie]}
                        </span>
                      )}
                    </div>
                    <div className="dash-row-prog">
                      <span className="dash-row-pl">{item.fortschritt}</span>
                      {item.vorschlaege > 0 ? (
                        <span className="dash-row-vorschlaege" data-vorschlaege-offen={item.vorschlaege}>
                          {vorschlaegeOffenText(item.vorschlaege)}
                        </span>
                      ) : null}
                      {showBar ? (
                        <span className={item.kategorie === "abgeschlossen" ? "dash-mini done" : "dash-mini"} aria-hidden="true">
                          <i style={{ width: `${percent}%` }} />
                        </span>
                      ) : null}
                      {item.lastEdit ? (
                        <span className="dash-row-edit">
                          Zuletzt von {item.lastEdit.who}, {item.lastEdit.when} Uhr
                        </span>
                      ) : null}
                    </div>
                    <div className="dash-row-act">
                      {relevanz && (writesOpen || previewReadOnly) ? (
                        <NichtRelevantAktion
                          draftKey={relevanz.draftKey}
                          entityId={relevanz.entityId}
                          modulId={item.modul}
                          gesetzt={item.nichtRelevant}
                          grund={item.nichtRelevantGrund}
                          abwaehlbar={item.abwaehlbar}
                          sperre={item.nichtRelevantSperre}
                          sperreLink={item.nichtRelevantSperreLink}
                          aufgehoben={item.nichtRelevantAufgehoben}
                          grundFehlt={item.grundFehlt}
                          hatAngaben={item.hatAngaben}
                          previewReadOnly={previewReadOnly}
                        />
                      ) : null}
                      {writesOpen && item.href ? (
                        <a
                          className={item.spaeter ? "btn ghost btn-sm btn-spaeter" : "btn ghost btn-sm"}
                          href={item.href}
                          data-modul-oeffnen={item.nichtRelevant ? "nicht-relevant" : undefined}
                          data-spaeter={item.spaeter ? "true" : undefined}
                        >
                          {item.nichtRelevant
                            ? "Ansehen"
                            : item.kategorie === "offen"
                              ? "Beginnen"
                              : item.kategorie === "angaben"
                                ? "Weiter ausfüllen"
                                : "Ansehen"}
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
