"use client";

import { useEffect, useMemo } from "react";
import { subscribeConsent, trackFunnelEvent } from "@/lib/tracking";
import {
  berechneBasisModulVorschau,
  hatBasisModulAuswahl,
  type BelegwegAuswahl,
  type KasseAuswahl,
  type SoftwareAuswahl,
} from "@/lib/basis-modul-vorschau";

const SOFTWARE_NAMEN: Record<Exclude<SoftwareAuswahl, "">, string> = {
  datev: "DATEV",
  lexoffice: "lexoffice",
  sevdesk: "sevDesk",
};

/**
 * Live-Vorschau der relevanten GoBD-Module direkt im Einstieg auf /fragebogen.
 * Sichtbar ohne E-Mail-Adresse und ohne Anmeldung; erscheint erst, sobald mindestens
 * Branche oder Betriebsgröße gewählt wurden (keine pauschale Modulanzahl im Leerzustand).
 */
export function BasisModulVorschau({
  rechtsform,
  branchen,
  mitarbeitende,
  kasse = "auto",
  belegweg = "",
  buchhaltungssoftware = "",
}: {
  rechtsform: string;
  branchen: string[];
  mitarbeitende: string;
  kasse?: KasseAuswahl;
  belegweg?: BelegwegAuswahl | "";
  buchhaltungssoftware?: SoftwareAuswahl;
}) {
  const hasSelection = hatBasisModulAuswahl({ branchen, mitarbeitende });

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
      hasSelection
        ? berechneBasisModulVorschau({
            rechtsform,
            branchen,
            mitarbeitende,
            kasse,
            belegweg,
            buchhaltungssoftware,
          })
        : null,
    [hasSelection, rechtsform, branchen, mitarbeitende, kasse, belegweg, buchhaltungssoftware],
  );

  if (!vorschau) {
    return (
      <section
        className="basis-vorschau basis-vorschau-leer"
        aria-live="polite"
        data-basis-modul-vorschau="empty"
      >
        <p className="basis-vorschau-eyebrow">
          Ihre persönliche, vorläufige Modul-Übersicht (ohne E-Mail-Adresse)
        </p>
        <h2 className="basis-vorschau-h2">Modul-Übersicht erscheint nach Ihrer Auswahl</h2>
        <p className="hint basis-vorschau-lead">
          Wählen Sie oben mindestens Ihre Branche oder Betriebsgröße aus. Anschließend sehen Sie hier
          direkt Ihre persönliche, vorläufige Modul-Übersicht – komplett ohne E-Mail-Adresse.
        </p>
      </section>
    );
  }

  return (
    <section
      className="basis-vorschau"
      aria-live="polite"
      data-basis-modul-vorschau="ready"
    >
      <div className="basis-vorschau-kopf">
        <p className="basis-vorschau-eyebrow">
          Ihre persönliche, vorläufige Modul-Übersicht (ohne E-Mail-Adresse)
        </p>
        <h2 className="basis-vorschau-h2">{vorschau.ueberschrift}</h2>
        <p className="hint basis-vorschau-lead">
          Vorläufig ermittelt aus {vorschau.gesamt} GoBD-Modulen auf Basis Ihrer Angaben zu Branche
          und Betriebsgröße
          {buchhaltungssoftware ? ` (Software-Hinweis: ${SOFTWARE_NAMEN[buchhaltungssoftware]})` : ""}.
          Ihre optionalen Hinweise zu Kasse, Belegweg und Buchhaltungssoftware übernehmen wir als
          Vorschlag in den späteren Betriebs-Check.
        </p>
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
