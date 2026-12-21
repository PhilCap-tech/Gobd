"use client";

import {
  PLAN_ENTRY_SELECTED_HINT,
  PLAN_PACKAGES_FOOTER,
  PLAN_ENTRY_WITH_MEMBER_TOTAL,
  PLAN_PACKAGE_ENTRY_TITLE,
  PLAN_PACKAGE_INTRO,
  PLAN_OPTION_1_SUMMARY_NOTE,
  PLAN_PACKAGE_MEMBER_TITLE,
  type PlanPackage,
  type PlanPackageTexts,
} from "@/lib/plan-copy";
import {
  V3_ENTRY_GROSS_LABEL,
  V3_ENTRY_LABEL,
  V3_ENTRY_WITH_YEAR_GROSS_LABEL,
  V3_ENTRY_WITH_YEAR_LABEL,
  V3_YEAR_GROSS_LABEL,
  V3_YEAR_LABEL,
} from "@/lib/pricing";

/**
 * Kurztexte der Paketkacheln (Philip 13.12. 12:29). Jede Aussage entspricht den
 * Leistungen in der Paketwahl und den AGB v3 (§ 12, § 12a): Einladen ist nach
 * der Bestellung möglich, bei „Einmalig“ nur während der 30 Tage. Das
 * Jahrespaket läuft zwölf Monate und verlängert sich, wenn nicht spätestens
 * drei Monate vor Ablauf gekündigt wird; deshalb „kündbar laut AGB“ statt
 * „jährlich kündbar“.
 */
const ENTRY_POINTS = [
  "Vollständig individuelle Verfahrensdokumentation als PDF",
  "30 Tage Zugang zum Ändern",
  "Personen einladen (in den 30 Tagen)",
];
const MEMBER_POINTS = [
  "Alles aus „Einmalig“",
  "Fortlaufende Updates & Änderungshistorie, solange das Jahrespaket läuft",
  "Kündbar laut AGB",
];

function Points({ items }: { items: string[] }) {
  return (
    <ul className="paket-punkte">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/** Zwei Pakete (Preismodell v2). Vorauswahl kommt vom Server. */
export function PlanPackageSelect({
  value,
  onChange,
  texts,
}: {
  value: PlanPackage;
  onChange: (next: PlanPackage) => void;
  /** Wortlaut Legal je Paket, vom Server (Löschsatz hängt an RETENTION_DELETE_ENABLED). */
  texts: PlanPackageTexts;
}) {
  return (
    <fieldset className="field paket-wahl">
      <legend>Paket</legend>
      {PLAN_PACKAGE_INTRO ? <p className="hint">{PLAN_PACKAGE_INTRO}</p> : null}
      <div className="paket-kacheln">
        <label className={`card paket-kachel${value === "einstieg" ? " gewaehlt" : ""}`}>
          <input
            type="radio"
            name="paket"
            value="einstieg"
            checked={value === "einstieg"}
            onChange={() => onChange("einstieg")}
          />
          <span className="paket-inhalt">
            <strong className="paket-name">{PLAN_PACKAGE_ENTRY_TITLE}</strong>
            <span className="paket-preis">{V3_ENTRY_LABEL} € netto</span>
            <small className="paket-brutto">{V3_ENTRY_GROSS_LABEL} € brutto</small>
            <span className="paket-sub">einmalig je Firma</span>
            <Points items={ENTRY_POINTS} />
          </span>
        </label>
        <label className={`card paket-kachel${value === "mitglied" ? " gewaehlt" : ""}`}>
          <input
            type="radio"
            name="paket"
            value="mitglied"
            checked={value === "mitglied"}
            onChange={() => onChange("mitglied")}
          />
          <span className="paket-inhalt">
            <strong className="paket-name">{PLAN_PACKAGE_MEMBER_TITLE}</strong>
            <span className="paket-preis">
              {V3_ENTRY_LABEL} € + {V3_YEAR_LABEL} €/Jahr netto
            </span>
            <small className="paket-brutto">
              {V3_ENTRY_GROSS_LABEL} € + {V3_YEAR_GROSS_LABEL} €/Jahr brutto
            </small>
            <span className="paket-sub">mit Jahrespaket, je Firma</span>
            <Points items={MEMBER_POINTS} />
          </span>
        </label>
      </div>
      <details className="paket-details">
        <summary>Was ist enthalten?</summary>
        <p>
          <strong>Paket „{PLAN_PACKAGE_ENTRY_TITLE}“:</strong> {texts.entry}
        </p>
        <p>
          <strong>Paket „{PLAN_PACKAGE_MEMBER_TITLE}“:</strong> {texts.member}
        </p>
      </details>
      {value === "einstieg" ? <p className="hint">{PLAN_ENTRY_SELECTED_HINT}</p> : null}
      <p className="hint">{PLAN_PACKAGES_FOOTER}</p>
    </fieldset>
  );
}

export function PlanCheckoutSummary({ paket }: { paket: PlanPackage }) {
  const member = paket === "mitglied";
  return (
    <>
      <div className="line">
        <span>{PLAN_PACKAGE_ENTRY_TITLE}</span>
        <strong>{V3_ENTRY_LABEL} € netto</strong>
      </div>
      {member ? (
        <div className="line">
          <span>Jahrespaket, 1. Jahr</span>
          <strong>{V3_YEAR_LABEL} € netto</strong>
        </div>
      ) : null}
      <p className="paket-faellig">
        Heute fällig:{" "}
        {member
          ? `${V3_ENTRY_WITH_YEAR_LABEL} € netto (${V3_ENTRY_WITH_YEAR_GROSS_LABEL} € brutto)`
          : `${V3_ENTRY_LABEL} € netto (${V3_ENTRY_GROSS_LABEL} € brutto)`}
      </p>
      {member ? (
        <p className="hint">
          Danach {V3_YEAR_LABEL} €/Jahr netto ({V3_YEAR_GROSS_LABEL} € brutto), kündbar laut{" "}
          <a href="/agb" target="_blank" rel="noopener">
            AGB
          </a>
          .
        </p>
      ) : (
        <p className="hint">{PLAN_OPTION_1_SUMMARY_NOTE}</p>
      )}
    </>
  );
}
