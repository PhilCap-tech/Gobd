"use client";

import { useEffect, useMemo, useState } from "react";
import { subscribeConsent, trackFunnelEvent } from "@/lib/tracking";
import {
  berechneBasisModulVorschau,
  type BelegwegAuswahl,
  type KasseAuswahl,
} from "@/lib/basis-modul-vorschau";

const KASSE_OPTIONEN: Array<{ value: KasseAuswahl; label: string }> = [
  { value: "auto", label: "Nach Branche" },
  { value: "ja", label: "Ja (Kasse / Bargeld)" },
  { value: "nein", label: "Nein" },
];

const BELEGWEG_OPTIONEN: Array<{ value: BelegwegAuswahl; label: string }> = [
  { value: "gemischt", label: "Digital & Papier" },
  { value: "digital", label: "Überwiegend digital" },
  { value: "papier", label: "Viele Papierbelege" },
];

/**
 * Live-Vorschau der relevanten GoBD-Module direkt im Einstieg auf /fragebogen.
 * Sichtbar ohne E-Mail-Adresse und ohne Anmeldung; aktualisiert sich sofort mit
 * Rechtsform, Branche, Größe, Kasse/Bargeld und Belegweg.
 */
export function BasisModulVorschau({
  rechtsform,
  branchen,
  mitarbeitende,
}: {
  rechtsform: string;
  branchen: string[];
  mitarbeitende: string;
}) {
  const [kasse, setKasse] = useState<KasseAuswahl>("auto");
  const [belegweg, setBelegweg] = useState<BelegwegAuswahl>("gemischt");
  const hasSelection = Boolean(rechtsform.trim() || branchen.length > 0 || mitarbeitende.trim());

  useEffect(() => {
    if (!hasSelection) return;
    function fire() {
      trackFunnelEvent({
        step: "personalized_result",
        product: "unbekannt",
        dedupKey: "result:fragebogen",
        context: "modul_vorschau",
      });
    }
    fire();
    return subscribeConsent(fire);
  }, [hasSelection]);

  const vorschau = useMemo(
    () =>
      berechneBasisModulVorschau({
        rechtsform,
        branchen,
        mitarbeitende,
        kasse,
        belegweg,
      }),
    [rechtsform, branchen, mitarbeitende, kasse, belegweg],
  );

  return (
    <section
      className="basis-vorschau"
      aria-live="polite"
      data-basis-modul-vorschau=""
    >
      <div className="basis-vorschau-kopf">
        <p className="basis-vorschau-eyebrow">
          Ihre persönliche Modul-Übersicht (ohne E-Mail-Adresse)
        </p>
        <h2 className="basis-vorschau-h2">{vorschau.ueberschrift}</h2>
        <p className="hint basis-vorschau-lead">
          Ermittelt aus {vorschau.gesamt} GoBD-Modulen auf Basis Ihrer Angaben zu Rechtsform,
          Branche und Betriebsgröße. Verfeinern Sie die Vorschau optional nach Kasse und Belegweg:
        </p>
      </div>

      <div className="basis-vorschau-filter">
        <div className="basis-vorschau-gruppe" role="group" aria-label="Kasse oder Bargeld">
          <span className="basis-vorschau-label">Kasse / Bargeld:</span>
          <div className="basis-vorschau-pills">
            {KASSE_OPTIONEN.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`basis-pill${kasse === opt.value ? " aktiv" : ""}`}
                aria-pressed={kasse === opt.value}
                onClick={() => setKasse(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="basis-vorschau-gruppe" role="group" aria-label="Belegweg">
          <span className="basis-vorschau-label">Belegweg:</span>
          <div className="basis-vorschau-pills">
            {BELEGWEG_OPTIONEN.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`basis-pill${belegweg === opt.value ? " aktiv" : ""}`}
                aria-pressed={belegweg === opt.value}
                onClick={() => setBelegweg(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ul className="basis-vorschau-liste">
        {vorschau.schwerpunkte.map((mod) => (
          <li key={mod.id} className="basis-vorschau-item">
            <strong>
              Modul {mod.nr}: {mod.titel}
            </strong>
            <span>{mod.begruendung}</span>
          </li>
        ))}
      </ul>

      <details className="basis-vorschau-alle">
        <summary>Alle {vorschau.anzahl} relevanten Module anzeigen</summary>
        <ol className="basis-vorschau-alle-liste">
          {vorschau.module.map((mod) => (
            <li key={mod.id}>
              <strong>
                Modul {mod.nr}: {mod.titel}
              </strong>{" "}
              – {mod.begruendung}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
