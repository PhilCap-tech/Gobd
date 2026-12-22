"use client";

import { useEffect } from "react";
import { IntakeQuestionHint } from "@/components/intake-question-hint";
import { NICHT_RELEVANT_CHECK_HINWEIS, nichtRelevantAufgehobenBeiCheck } from "@/lib/module/nicht-relevant";
import { prefillKnownFacts, prefillStammdatenInput, removeKanzleiEintrag, type CatalogIssue } from "@/lib/intake-catalog";
import {
  KANZLEI_JA,
  KANZLEI_NEIN,
  KANZLEI_WIDERSPRUCH,
  kanzleiWiderspruch,
  retourenHinweis,
} from "@/lib/modul-verstaendnis";
import {
  toggleSoftwarePreset,
  uebernehmeEinstiegVorschlaege,
  BRANCHEN_VORLAGEN,
  CHECK_FRAGEN,
  modulFortschritt,
  setBuchfuehrung,
  setCheckAntwort,
  setVorlage,
  SOFTWARE_PRESETS,
  STATUS_HILFE,
  STATUS_OPTION_LABEL,
  vollstaendigkeitsZeilen,
} from "@/lib/module/status";
import { einstiegVorschlaegeFuerBetriebsCheck } from "@/lib/basis-modul-vorschau";
import {
  BUCHFUEHRUNG_HINWEIS,
  BUCHFUEHRUNG_LABEL,
  BUCHFUEHRUNG_OPTIONS,
  parseBuchfuehrung,
} from "@/lib/angaben-vorschlaege";
import { MODUL_STATUSES, MODUL_STATUS_AUSWAHL, type CheckAntwort } from "@/lib/module/typen";
import { customerUploadHref } from "@/lib/blob-ref";
import { FreitextAlert } from "@/components/freitext-alert";
import { IntakeStepHeading } from "@/components/intake-step-heading";
import { GUEST_UPLOAD_HINT } from "@/lib/guest-start";
import { INTAKE_EFFORT_LINE } from "@/lib/offer-copy";
import type { IntakeAnswers } from "@/lib/types";

const ANTWORTEN: Array<{ value: CheckAntwort; label: string }> = [
  { value: "ja", label: "Ja" },
  { value: "nein", label: "Nein" },
  { value: "unbekannt", label: "Weiß ich nicht" },
];

/** Shared Stammdaten block on the Betriebs-Check. Role fields want person names. */
const STAMMDATEN_FELDER = [
  { key: "gf", label: "Geschäftsführung", placeholder: "Name" },
  { key: "buchhaltung", label: "Buchhaltung", placeholder: "Name" },
  { key: "it", label: "IT", placeholder: "Name" },
  { key: "kanzlei", label: "Steuerkanzlei", placeholder: "Name" },
  { key: "fibu", label: "FiBu-System", placeholder: "Systemname" },
  { key: "archiv", label: "Archiv / Ablage", placeholder: "Ablageort" },
] as const;

export function BetriebsCheckStep({
  answers,
  onChange,
  issues = [],
}: {
  answers: IntakeAnswers;
  onChange: (next: IntakeAnswers) => void;
  issues?: CatalogIssue[];
}) {
  const check = answers.module?.check ?? {};
  const stammdaten = answers.module?.stammdaten ?? {};
  const vorlage = answers.module?.vorlage ?? "";
  const software = answers.module?.software ?? [];
  const einstiegVorschlaege = einstiegVorschlaegeFuerBetriebsCheck(answers.module?.einstiegVorschlag);
  const offeneCheckVorschlaege = Object.entries(einstiegVorschlaege.check).filter(
    ([key]) => !check[key as keyof typeof check],
  );
  const offenerSoftwareVorschlag =
    Boolean(einstiegVorschlaege.softwareId) && !software.includes(einstiegVorschlaege.softwareId);
  const hatOffeneEinstiegVorschlaege = offeneCheckVorschlaege.length > 0 || offenerSoftwareVorschlag;

  return (
    <section>
      <p className="step-label">Betriebs-Check</p>
      <IntakeStepHeading>Welche Bereiche gibt es in Ihrem Betrieb?</IntakeStepHeading>
      <p className="prose">
        Anhand dieser Angaben schaltet das Tool die passenden Module frei. Dieser Schritt ist der
        kurze Einstieg. Sie können Module später im Konto ergänzen. Kernmodule (Organisation,
        Buchführung, Archiv, Systeme, Rechte, Sicherung, Kontrollen, Auslagerung, Prüfung,
        Änderungen, Pflege) sind immer aktiv.
      </p>
      <IntakeQuestionHint />
      {/* A1: mobil eingeklappt, per Klick aufklappbar; ab 640 px immer offen (CSS). Logik unverändert. */}
      <details className="card branchenvorlage-klapp" open={vorlage ? true : undefined}>
        <summary>
          <h2>Branchenvorlage (optional)</h2>
        </summary>
        <p className="hint">
          Vorbelegung der Antworten — bitte prüfen und anpassen. Passt keine Vorlage zu Ihrem Betrieb, lassen
          Sie die Auswahl leer; dann wird nichts vorbelegt.
        </p>
        <div className="chips">
          {BRANCHEN_VORLAGEN.map((item) => (
            <button
              key={item.id}
              type="button"
              className={vorlage === item.id ? "chip on" : "chip"}
              onClick={() => onChange(setVorlage(answers, item.id))}
            >
              {item.label}
            </button>
          ))}
        </div>
      </details>
      {hatOffeneEinstiegVorschlaege ? (
        <div className="card betriebs-check-vorschlag" data-einstieg-vorschlag="">
          <h2>Vorschläge aus Ihrem Einstieg</h2>
          <p className="hint">
            Ihre optionalen Angaben aus dem ersten Schritt sind hier als Vorschlag hinterlegt. Erst mit Ihrer
            Bestätigung werden sie in den Betriebs-Check übernommen:
          </p>
          <ul className="betriebs-check-vorschlag-liste">
            {einstiegVorschlaege.hinweise.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <button
            type="button"
            className="btn ghost"
            onClick={() => onChange(prefillKnownFacts(uebernehmeEinstiegVorschlaege(answers)))}
          >
            Vorschläge übernehmen
          </button>
        </div>
      ) : null}
      <div className="card">
        <h2>Betriebs-Check</h2>
        {Object.values(answers.module?.status ?? {}).some((eintrag) => eintrag?.status === "nicht_relevant") ? (
          <p className="hint" data-nicht-relevant-check-hinweis>
            {NICHT_RELEVANT_CHECK_HINWEIS}
          </p>
        ) : null}
        {CHECK_FRAGEN.map((frage) => {
          const gap = issues.find((issue) => issue.fieldKey === frage.key && issue.anchor === `check-${frage.key}`);
          return (
          <div className={gap ? "field field-invalid" : "field"} id={`check-${frage.key}`} key={frage.key} tabIndex={gap ? -1 : undefined}>
            <label>{frage.label}</label>
            {gap ? (
              <p className="field-error" role="alert">
                {gap.message}
              </p>
            ) : null}
            <p className="hint">{frage.hilfe}</p>
            {nichtRelevantAufgehobenBeiCheck(answers, frage.key).map((eintrag) => (
              <p className="hint" key={eintrag.modul} data-nicht-relevant-aufgehoben={eintrag.modul}>
                <strong>Modul {eintrag.nr}, {eintrag.titel}:</strong> {eintrag.text}
              </p>
            ))}
            {frage.key === "retouren" && retourenHinweis(check) ? <p className="hint">{retourenHinweis(check)}</p> : null}
            {frage.key === "kanzlei" && kanzleiWiderspruch(answers) ? (
              <div className="field">
                <p className="hint">{KANZLEI_WIDERSPRUCH}</p>
                <div className="chips">
                  <button type="button" className="chip" onClick={() => onChange(setCheckAntwort(answers, "kanzlei", "ja"))}>
                    {KANZLEI_JA}
                  </button>
                  <button type="button" className="chip" onClick={() => onChange(removeKanzleiEintrag(answers))}>
                    {KANZLEI_NEIN}
                  </button>
                </div>
              </div>
            ) : null}
            {!check[frage.key] && einstiegVorschlaege.check[frage.key] ? (
              <p className="hint" data-einstieg-frage-vorschlag={frage.key}>
                Vorschlag aus Ihrem Einstieg:{" "}
                <strong>
                  {ANTWORTEN.find((o) => o.value === einstiegVorschlaege.check[frage.key])?.label}
                </strong>
                {frage.key === "papier" && einstiegVorschlaege.papierHinweisBeiDigital
                  ? " („Überwiegend digital“ schließt gelegentliche Papierbelege nicht aus)"
                  : ""}
                {" – bitte bestätigen oder anpassen."}
              </p>
            ) : null}
            <div className="chips">
              {ANTWORTEN.map((option) => {
                const isSelected = check[frage.key] === option.value;
                const isSuggested = !check[frage.key] && einstiegVorschlaege.check[frage.key] === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={isSelected ? "chip on" : isSuggested ? "chip suggested" : "chip"}
                    onClick={() => onChange(setCheckAntwort(answers, frage.key, option.value))}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
          );
        })}
      </div>
      <div className="card">
        <h2>Software-Vorlagen (optional)</h2>
        <p className="hint">Trägt vorgeschlagene Systemnamen ein — den Status setzen Sie selbst.</p>
        {offenerSoftwareVorschlag ? (
          <p className="hint" data-einstieg-software-vorschlag={einstiegVorschlaege.softwareId}>
            Vorschlag aus Ihrem Einstieg:{" "}
            <strong>
              {SOFTWARE_PRESETS.find((p) => p.id === einstiegVorschlaege.softwareId)?.label}
            </strong>{" "}
            – klicken Sie zum Übernehmen auf die Vorlage.
          </p>
        ) : null}
        <div className="chips">
          {SOFTWARE_PRESETS.map((preset) => {
            const isSelected = software.includes(preset.id);
            const isSuggested = offenerSoftwareVorschlag && preset.id === einstiegVorschlaege.softwareId;
            return (
              <button
                key={preset.id}
                type="button"
                className={isSelected ? "chip on" : isSuggested ? "chip suggested" : "chip"}
                aria-pressed={software.includes(preset.id)}
                onClick={() => onChange(prefillKnownFacts(toggleSoftwarePreset(answers, preset.id)))}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="card">
        <h2>Namen der Verantwortlichen — einmal erfassen, überall nutzen</h2>
        <p className="hint">
          Tragen Sie hier die Namen (und Systeme) ein. Wir belegen passende Felder in den Modulen vor.
        </p>
        {STAMMDATEN_FELDER.map((field) => {
          const value = stammdaten[field.key] ?? "";
          const gap = issues.find(
            (issue) => issue.questionId === "stammdaten" && issue.fieldKey === field.key,
          );
          return (
            <div
              className={gap ? "field field-invalid" : "field"}
              key={field.key}
              id={`stamm-${field.key}`}
              tabIndex={gap ? -1 : undefined}
            >
              <label htmlFor={`stamm-input-${field.key}`}>{field.label}</label>
              <input
                id={`stamm-input-${field.key}`}
                value={value}
                placeholder={field.placeholder}
                aria-invalid={Boolean(gap) || undefined}
                onChange={(event) => {
                  onChange(prefillStammdatenInput(answers, { [field.key]: event.target.value }));
                }}
              />
              {gap ? (
                <p className="field-error" role="alert">
                  {gap.message}
                </p>
              ) : (
                <FreitextAlert value={value} />
              )}
            </div>
          );
        })}
      </div>
      <div className="card" id="buchfuehrung-angabe">
        <h2>{BUCHFUEHRUNG_LABEL}</h2>
        <p className="hint">{BUCHFUEHRUNG_HINWEIS}</p>
        <div className="chips">
          {BUCHFUEHRUNG_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={parseBuchfuehrung(answers.module?.buchfuehrung) === option.value ? "chip on" : "chip"}
              aria-pressed={parseBuchfuehrung(answers.module?.buchfuehrung) === option.value}
              onClick={() =>
                onChange(
                  setBuchfuehrung(
                    answers,
                    parseBuchfuehrung(answers.module?.buchfuehrung) === option.value ? "" : option.value,
                  ),
                )
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ModulUebersichtStep({
  answers,
  onChange,
  sessionId = "",
  documentId = "",
  focusModulId = "",
  issues = [],
  uploadsDisabled = false,
}: {
  answers: IntakeAnswers;
  onChange: (next: IntakeAnswers) => void;
  sessionId?: string;
  documentId?: string;
  /** Modulzeile, die aus dem Konto („Jetzt ausfüllen“) angesprungen wird. */
  focusModulId?: string;
  issues?: CatalogIssue[];
  /** Ohne Sitzung: keine Datei an den Server. */
  uploadsDisabled?: boolean;
}) {
  const rows = vollstaendigkeitsZeilen(answers);
  useEffect(() => {
    if (!focusModulId) return;
    document.getElementById(`modul-${focusModulId}`)?.scrollIntoView({ block: "center" });
  }, [focusModulId]);
  return (
    <section id="modul-uebersicht">
      <p className="step-label">Module</p>
      <IntakeStepHeading>Module und Dokumentationsstatus</IntakeStepHeading>
      <p className="prose">
        So wird Ihr Gesamtdokument aufgebaut. {INTAKE_EFFORT_LINE} Ein vorhandener Bereich darf nicht stillschweigend
        fehlen: „{STATUS_OPTION_LABEL.tool}“, bestehende Dokumentation verlinken oder den Status „{STATUS_OPTION_LABEL.offen}“ setzen. „Nicht vorhanden“ nur, wenn es den Ablauf bei Ihnen nicht gibt — mit kurzer Begründung.
      </p>
      <details className="status-hilfe" open>
        <summary>Was die Status bedeuten</summary>
        <ul>
          {MODUL_STATUS_AUSWAHL.map((status) => (
            <li key={status}>
              <strong>{STATUS_OPTION_LABEL[status]}:</strong> {STATUS_HILFE[status]}
            </li>
          ))}
        </ul>
      </details>
      <div className="card">
        <IntakeQuestionHint />
        <div className="intake-table-wrap">
        <table className="summary-table modul-table">
          <thead>
            <tr>
              <th>Modul</th>
              <th>Status</th>
              <th>Angabe</th>
              <th>Stand</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const gespeichert = answers.module?.status?.[row.modul];
              // Ein „Nicht relevant“-Eintrag, den der Betriebs-Check inzwischen sperrt, gilt nicht mehr (row.status).
              const current = gespeichert?.status === "nicht_relevant" && row.status !== "nicht_relevant" ? undefined : gespeichert;
              const gap = issues.find((issue) => issue.anchor === `modul-${row.modul}`);
              return (
                <tr
                  key={row.modul}
                  id={`modul-${row.modul}`}
                  className={[focusModulId === row.modul ? "modul-focus" : "", gap ? "row-invalid" : ""]
                    .filter(Boolean)
                    .join(" ") || undefined}
                >
                  <td data-label="Modul">
                    {row.nr}. {row.titel}
                    {gap ? (
                      <p className="field-error" role="alert">
                        {gap.message}
                      </p>
                    ) : null}
                  </td>
                  <td data-label="Status">
                    <select
                      id={`modul-${row.modul}-status`}
                      className="modul-status-select"
                      aria-invalid={Boolean(gap) || undefined}
                      value={current?.status ?? row.status}
                      onChange={(event) => {
                        const status = event.target.value as typeof row.status;
                        const nextStatus = {
                          ...(answers.module?.status ?? {}),
                          [row.modul]: {
                            ...current,
                            status,
                            reason: current?.reason ?? "",
                            ref: current?.ref ?? "",
                            link: current?.link ?? "",
                          },
                        };
                        onChange({
                          ...answers,
                          module: { ...(answers.module ?? { version: 1, check: {}, status: {} }), status: nextStatus },
                        });
                      }}
                    >
                      {((current?.status ?? row.status) === "nicht_relevant" ? MODUL_STATUSES : MODUL_STATUS_AUSWAHL).map((status) => (
                        <option key={status} value={status}>
                          {STATUS_OPTION_LABEL[status]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td data-label="Angabe">
                    {(current?.status ?? row.status) === "extern" ? (
                      <div style={{ display: "grid", gap: 6 }}>
                        <div id={`modul-${row.modul}-ref`}>
                          <input
                            placeholder="Titel / Ablageort der Dokumentation"
                            value={current?.ref ?? ""}
                            onChange={(event) => {
                              const nextStatus = {
                                ...(answers.module?.status ?? {}),
                                [row.modul]: {
                                  status: "extern" as const,
                                  ref: event.target.value,
                                  link: current?.link ?? "",
                                  uploadUrl: current?.uploadUrl,
                                  uploadName: current?.uploadName,
                                  uploadAt: current?.uploadAt,
                                  uploadSize: current?.uploadSize,
                                  uploadType: current?.uploadType,
                                },
                              };
                              onChange({
                                ...answers,
                                module: {
                                  ...(answers.module ?? { version: 1, check: {}, status: {} }),
                                  status: nextStatus,
                                },
                              });
                            }}
                          />
                          <FreitextAlert value={current?.ref ?? ""} />
                        </div>
                        <div id={`modul-${row.modul}-link`}>
                        <input
                          placeholder="URL (optional)"
                          value={current?.link ?? ""}
                          onChange={(event) => {
                            const nextStatus = {
                              ...(answers.module?.status ?? {}),
                              [row.modul]: {
                                status: "extern" as const,
                                ref: current?.ref ?? "",
                                link: event.target.value,
                                uploadUrl: current?.uploadUrl,
                                uploadName: current?.uploadName,
                                uploadAt: current?.uploadAt,
                                uploadSize: current?.uploadSize,
                                uploadType: current?.uploadType,
                              },
                            };
                            onChange({
                              ...answers,
                              module: {
                                ...(answers.module ?? { version: 1, check: {}, status: {} }),
                                status: nextStatus,
                              },
                            });
                          }}
                        />
                        <FreitextAlert value={current?.link ?? ""} />
                        </div>
                        {uploadsDisabled ? (
                          <p className="hint">{GUEST_UPLOAD_HINT}</p>
                        ) : (
                        <label className="hint" style={{ display: "grid", gap: 4 }}>
                          Datei (PDF, DOCX, JPEG/PNG/WebP, max. 12 MB)
                          <input
                            type="file"
                            accept=".pdf,.docx,image/jpeg,image/png,image/webp"
                            onChange={async (event) => {
                              const file = event.target.files?.[0];
                              if (!file) return;
                              const body = new FormData();
                              body.set("file", file);
                              body.set("modulId", row.modul);
                              if (sessionId) body.set("sessionId", sessionId);
                              if (documentId) body.set("documentId", documentId);
                              try {
                                const response = await fetch("/api/module-upload", {
                                  method: "POST",
                                  body,
                                });
                                const data = (await response.json()) as {
                                  error?: string;
                                  uploadUrl?: string;
                                  uploadName?: string;
                                  uploadAt?: string;
                                  uploadSize?: number;
                                  uploadType?: string;
                                };
                                if (!response.ok) {
                                  window.alert(data.error || "Upload fehlgeschlagen.");
                                  return;
                                }
                                const nextStatus = {
                                  ...(answers.module?.status ?? {}),
                                  [row.modul]: {
                                    status: "extern" as const,
                                    ref: current?.ref || data.uploadName || file.name,
                                    link: current?.link ?? "",
                                    uploadUrl: data.uploadUrl,
                                    uploadName: data.uploadName,
                                    uploadAt: data.uploadAt,
                                    uploadSize: data.uploadSize,
                                    uploadType: data.uploadType,
                                  },
                                };
                                onChange({
                                  ...answers,
                                  module: {
                                    ...(answers.module ?? { version: 1, check: {}, status: {} }),
                                    status: nextStatus,
                                  },
                                });
                              } catch {
                                window.alert("Netzwerkfehler beim Upload.");
                              } finally {
                                event.target.value = "";
                              }
                            }}
                          />
                        </label>
                        )}
                        {current?.uploadName ? (
                          <p className="hint" style={{ margin: 0 }}>
                            Hochgeladen: {current.uploadName}
                            {current.uploadAt
                              ? ` · ${new Date(current.uploadAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}`
                              : ""}
                            {current.uploadUrl ? (
                              <>
                                {" "}
                                ·{" "}
                                <a
                                  href={customerUploadHref(current.uploadUrl, sessionId)}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  öffnen
                                </a>
                              </>
                            ) : null}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {(current?.status ?? row.status) === "nicht_vorhanden" ? (
                      <div id={`modul-${row.modul}-reason`}>
                      <input
                        placeholder="Kurze Begründung"
                        value={current?.reason ?? ""}
                        onChange={(event) => {
                          const nextStatus = {
                            ...(answers.module?.status ?? {}),
                            [row.modul]: {
                              status: "nicht_vorhanden" as const,
                              reason: event.target.value,
                            },
                          };
                          onChange({
                            ...answers,
                            module: {
                              ...(answers.module ?? { version: 1, check: {}, status: {} }),
                              status: nextStatus,
                            },
                          });
                        }}
                      />
                      <FreitextAlert value={current?.reason ?? ""} />
                      </div>
                    ) : null}
                    {(current?.status ?? row.status) === "tool" || (current?.status ?? row.status) === "offen"
                      ? STATUS_OPTION_LABEL[current?.status ?? row.status]
                      : null}
                  </td>
                  <td data-label="Stand">
                    {(() => {
                      if ((current?.status ?? row.status) !== "tool") return "—";
                      const stand = modulFortschritt(answers, row.modul);
                      if (!stand.gesamt) return "—";
                      return `${stand.beantwortet}/${stand.gesamt}${stand.offen ? ` · ${stand.offen} zu klären` : ""}`;
                    })()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>
    </section>
  );
}
