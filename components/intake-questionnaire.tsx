"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { IntakeQuestionHint } from "@/components/intake-question-hint";
import { BetriebsCheckNeinHinweis } from "@/components/betriebs-check-nein-hinweis";
import { betriebsCheckNeinKeys } from "@/lib/betriebs-check-nein";
import { ModulRuhtHinweis } from "@/components/modul-ruht-hinweis";
import { ruhenderModulStatus } from "@/lib/modul-sprung";
import { nichtRelevantAufgehobenText } from "@/lib/module/nicht-relevant";
import { IntakeFieldHelp } from "@/components/intake-field-help";
import { DeDateInput } from "@/components/de-date-input";
import { AngabenVorschlagBox, AngabenVorschlagProvider } from "@/components/angaben-vorschlag-box";
import {
  dateSinceDisplayValue,
  dateSinceHint,
  dateSinceOfferVisible,
  fieldCopy,
  fieldHelpId,
  isDateSinceCompletionField,
  isDateSinceField,
} from "@/lib/intake-field-copy";
import { berlinTodayIso } from "@/lib/versioning";
import {
  af01StatutoryHint,
  fieldIsUnconfirmedSuggestion,
  matchingSuggestionKeys,
  openSuggestionKeys,
  orderSuggestionKeys,
  p1SuggestionBlockId,
  storedEntfaelltStatus,
  unconfirmedSuggestionKeys,
  VORSCHLAG_ANPASSEN_HINWEIS,
  VORSCHLAG_CHECKBOX,
  vorschlagMark,
  vorschlagRueckfrageText,
} from "@/lib/modul-verstaendnis";
import {
  dismissVorschlag,
  listFieldDisplay,
  setVorschlagFieldOk,
  BETRIEBS_CHECK_STEP_ID,
  CATALOG_STEPS,
  catalogQuestionApplies,
  catalogStepApplies,
  catalogStepTitle,
  intakeStepLabel,
  standortPrefillLine,
  firmAddressLine,
  FIRMEN_STAMMDATEN_HINWEIS,
  MODUL_UEBERSICHT_STEP_ID,
  setCatalogValue,
  SPECIAL_STEP_IDS,
  visibleCatalogQuestions,
  type CatalogField,
  type CatalogIssue,
  type FirmFacts,
} from "@/lib/intake-catalog";
import { applyAnswerFieldChange } from "@/lib/intake-field-change";
import {
  istImportierterVorschlag,
  offeneVorschlaegeAnzahl,
  uebernehmeAlleVorschlaege,
  VORSCHLAG_ALLE_UEBERNEHMEN,
  VORSCHLAG_LABEL,
  VORSCHLAG_UEBERNEHMEN,
  vorschlaegeOffenText,
} from "@/lib/vorschlag-status";
import { BetriebsCheckStep, ModulUebersichtStep } from "@/components/betriebs-check";
import { IntakeStepHeading } from "@/components/intake-step-heading";
import { P1_QUESTION_IDS, P1QuestionFields, ProcessStatus } from "@/components/intake-p1-fields";
import {
  activityFollowupsFor,
  columnLabel,
  customerPrompt,
  fieldLabel,
  MITARBEITENDE_OPTIONS,
  optionLabel,
  RECHTSFORM_FREITEXT,
  RECHTSFORMEN,
  TAETIGKEIT_FREITEXT,
  TAETIGKEITEN,
} from "@/lib/intake-present";
import {
  isControlQuestionId,
  isKeineKontrolleValues,
  KEINE_REGELMAESSIGE_KONTROLLE,
} from "@/lib/keine-angaben";
import { M01_PAGE_HINT } from "@/lib/intake-m01";
import { INTAKE_STEPS } from "@/lib/intake-questions";
import { FreitextAlert } from "@/components/freitext-alert";
import type { IntakeAnswers } from "@/lib/types";

function itemFields(field: CatalogField): Array<{ key: string; type: string; options?: string[] }> {
  return Object.entries(field.item ?? {}).map(([key, spec]) =>
    typeof spec === "string"
      ? { key, type: spec }
      : { key, type: spec.type, options: spec.options },
  );
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function issueFor(issues: CatalogIssue[], questionId: string, fieldKey: string): CatalogIssue | undefined {
  return issues.find((issue) => issue.questionId === questionId && issue.fieldKey === fieldKey);
}

function cardMessages(issues: CatalogIssue[], questionId: string): Record<number, { message: string; missing: string[] }> {
  const out: Record<number, { message: string; missing: string[] }> = {};
  for (const issue of issues) {
    if (issue.questionId !== questionId) continue;
    const match = /^card-(\d+)$/.exec(issue.fieldKey);
    if (!match) continue;
    out[Number(match[1])] = { message: issue.message, missing: issue.missing ?? [] };
  }
  return out;
}

export function StepError({ issues }: { issues: CatalogIssue[] }) {
  if (!issues.length) return null;
  if (issues.length === 1) return <p className="error">{issues[0]?.message}</p>;
  return (
    <div className="error" role="alert">
      <ul>
        {issues.map((issue) => (
          <li key={`${issue.questionId}-${issue.fieldKey}-${issue.anchor}`}>{issue.message}</li>
        ))}
      </ul>
    </div>
  );
}

function matchesPrefill(value: unknown, source: string | undefined): boolean {
  const text = asText(value).trim();
  const from = source?.trim() ?? "";
  if (!text || !from) return false;
  return text === from || text.startsWith(`${from}\n`) || text.startsWith(`${from},`);
}

function FieldShell({
  id,
  invalid,
  message,
  highlight,
  children,
}: {
  id?: string;
  invalid?: boolean;
  message?: string;
  highlight?: boolean;
  children: ReactNode;
}) {
  const className = ["field", invalid ? "field-invalid" : "", highlight ? "field-vorschlag-focus" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className} id={id} tabIndex={invalid || highlight ? -1 : undefined}>
      {children}
      {invalid && message ? (
        <p className="field-error" role="alert">
          {message}
        </p>
      ) : null}
    </div>
  );
}

type VorschlagEntry =
  | { values?: Record<string, unknown>; vorschlag?: Record<string, unknown>; vorschlagOk?: string[]; vorschlagQuelle?: Record<string, string> }
  | undefined;

/** Marke „Vorschlag – bitte bestätigen“ mit Knopf „Übernehmen“, am Feld oder an der Karte. Nur für importierte Vorschläge. */
function VorschlagZeile({ ariaLabel, onConfirm }: { ariaLabel: string; onConfirm: () => void }) {
  return (
    <p className="hint vorschlag-zeile">
      <span className="vorschlag-label">{VORSCHLAG_LABEL}</span>{" "}
      <button type="button" className="btn ghost btn-sm" aria-label={ariaLabel} onClick={onConfirm}>
        {VORSCHLAG_UEBERNEHMEN}
      </button>
    </p>
  );
}

function P1SuggestionBlock({
  questionId,
  entry,
  fields,
  highlight,
  onConfirm,
  children,
}: {
  questionId: string;
  entry: VorschlagEntry;
  fields: Array<{ key: string; label?: string }>;
  highlight: boolean;
  onConfirm: (confirmed: boolean, quelle: "import" | "vorlage") => void;
  children: ReactNode;
}) {
  const order = fields.map((field) => field.key);
  const pending = orderSuggestionKeys(order, unconfirmedSuggestionKeys(entry, order));
  const imported = pending.filter((key) => istImportierterVorschlag(entry, key));
  // Branchenvorlage: unverändert wie vor dem Vorschlag-Status (Marke und Kästchen).
  const vorlagePending = pending.filter((key) => !imported.includes(key));
  const vorlageMatching = orderSuggestionKeys(order, matchingSuggestionKeys(entry, order)).filter(
    (key) => entry?.vorschlagQuelle?.[key] !== "import",
  );
  return (
    <div
      id={p1SuggestionBlockId(questionId)}
      tabIndex={-1}
      className={highlight ? "field-vorschlag-focus" : undefined}
    >
      {vorlagePending.map((key) => {
        const field = fields.find((item) => item.key === key);
        return (
          <p className="hint" key={key}>
            {vorschlagMark(fieldLabel(questionId, key, field?.label))}
          </p>
        );
      })}
      {imported.length ? (
        <VorschlagZeile
          ariaLabel={`Vorschlag übernehmen: ${imported
            .map((key) => fieldLabel(questionId, key, fields.find((item) => item.key === key)?.label))
            .join(", ")}`}
          onConfirm={() => onConfirm(true, "import")}
        />
      ) : null}
      {highlight ? <p className="hint">{VORSCHLAG_ANPASSEN_HINWEIS}</p> : null}
      {vorlageMatching.length ? (
        <label className="check">
          <input
            type="checkbox"
            checked={vorlagePending.length === 0}
            onChange={(event) => onConfirm(event.target.checked, "vorlage")}
          />
          <span>{VORSCHLAG_CHECKBOX}</span>
        </label>
      ) : null}
      {children}
    </div>
  );
}

function PrefillHint({ show }: { show: boolean }) {
  if (!show) return null;
  return <p className="hint">Vorausgefüllt aus bereits erfassten Angaben. Bitte prüfen.</p>;
}

export function OpenOnPage({ issues }: { issues: CatalogIssue[] }) {
  if (!issues.length) return null;
  return (
    <div className="banner warn open-on-page" id="offen-auf-dieser-seite">
      <p>
        <strong>Noch offen auf dieser Seite</strong>
      </p>
      <ul>
        {issues.map((issue) => (
          <li key={`${issue.anchor}-${issue.fieldKey}`}>
            <a
              href={`#${issue.anchor}`}
              onClick={(event) => {
                event.preventDefault();
                const node =
                  document.getElementById(issue.anchor) ??
                  document.getElementById(`angabe-${issue.questionId}`);
                node?.scrollIntoView({ behavior: "smooth", block: "center" });
                const focus = document.getElementById(issue.focusId);
                if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
              }}
            >
              {issue.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function ChoiceList({
  fieldKey,
  options,
  value,
  multi,
  exclusive,
  onChange,
}: {
  fieldKey: string;
  options: string[];
  value: string[];
  multi?: boolean;
  exclusive?: string;
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="chips">
      {options.map((option) => {
        const on = value.includes(option);
        return (
          <button
            key={option}
            type="button"
            className={on ? "chip on" : "chip"}
            onClick={() => {
              if (!multi) {
                onChange([option]);
                return;
              }
              if (exclusive && option === exclusive) {
                onChange(on ? [] : [exclusive]);
                return;
              }
              const withoutExclusive = exclusive ? value.filter((item) => item !== exclusive) : value;
              onChange(on ? withoutExclusive.filter((item) => item !== option) : [...withoutExclusive, option]);
            }}
          >
            {optionLabel(fieldKey, option)}
          </button>
        );
      })}
    </div>
  );
}

function Dropdown({
  id,
  options,
  value,
  onChange,
  invalid = false,
}: {
  id: string;
  options: readonly string[];
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
}) {
  const known = value === "" || options.includes(value);
  return (
    <select id={id} value={value} aria-invalid={invalid || undefined} onChange={(event) => onChange(event.target.value)}>
      <option value="">Bitte wählen</option>
      {!known ? <option value={value}>{value}</option> : null}
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

function FieldInput({
  id,
  questionId,
  field,
  label,
  value,
  onChange,
  invalid = false,
  cleared = false,
}: {
  id: string;
  questionId: string;
  field: CatalogField;
  label: string;
  value: unknown;
  onChange: (next: unknown) => void;
  invalid?: boolean;
  cleared?: boolean;
}) {
  const copy = fieldCopy(questionId, field.key, field);
  const helpId = copy.help ? fieldHelpId(questionId, field.key) : undefined;

  if (field.key === "rechtsform") {
    return (
      <Dropdown id={id} options={RECHTSFORMEN} value={asText(value)} onChange={onChange} invalid={invalid} />
    );
  }
  if (field.key === "mitarbeitende") {
    return (
      <Dropdown
        id={id}
        options={MITARBEITENDE_OPTIONS}
        value={asText(value)}
        onChange={onChange}
        invalid={invalid}
      />
    );
  }
  if (field.key === "branchen") {
    const selected = asList(value);
    const options: string[] = [...TAETIGKEITEN];
    for (const item of selected) {
      if (!options.includes(item)) options.push(item);
    }
    return (
      <ChoiceList
        fieldKey={field.key}
        options={options}
        value={selected}
        multi
        onChange={onChange}
      />
    );
  }
  if (field.type === "textarea") {
    return (
      <>
        <textarea
          id={id}
          placeholder={copy.placeholder}
          aria-describedby={helpId}
          aria-invalid={invalid || undefined}
          value={listFieldDisplay(value)}
          onChange={(event) => onChange(event.target.value)}
        />
        {copy.help ? <IntakeFieldHelp id={helpId!} text={copy.help} /> : null}
      </>
    );
  }
  if (field.type === "date") {
    if (isDateSinceField(questionId, field.key)) {
      return (
        <DateSinceInput
          id={id}
          questionId={questionId}
          fieldKey={field.key}
          stored={asText(value)}
          cleared={cleared}
          invalid={invalid}
          onChange={onChange}
        />
      );
    }
    return (
      <DeDateInput id={id} invalid={invalid} value={asText(value)} onChange={(next) => onChange(next)} />
    );
  }
  if (field.type === "boolean") {
    return (
      <label className="check" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          aria-invalid={invalid || undefined}
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{label}</span>
      </label>
    );
  }
  if (field.type === "enum" && field.options) {
    return (
      <ChoiceList
        fieldKey={field.key}
        options={field.options}
        value={asText(value) ? [asText(value)] : []}
        onChange={(next) => onChange(next[0] ?? "")}
      />
    );
  }
  if ((field.type === "multi" || field.type === "multi_or_text") && field.options) {
    const exclusive = field.options.includes(KEINE_REGELMAESSIGE_KONTROLLE)
      ? KEINE_REGELMAESSIGE_KONTROLLE
      : undefined;
    return (
      <ChoiceList
        fieldKey={field.key}
        options={field.options}
        value={asList(value)}
        multi
        exclusive={exclusive}
        onChange={onChange}
      />
    );
  }
  if (field.type === "multi" || field.type === "multi_or_text") {
    return (
      <>
        <textarea
          id={id}
          placeholder={copy.placeholder || "Mehrere Angaben, eine pro Zeile oder durch Komma"}
          aria-describedby={helpId}
          aria-invalid={invalid || undefined}
          value={Array.isArray(value) ? value.join(", ") : asText(value)}
          onChange={(event) => onChange(event.target.value)}
        />
        {copy.help ? <IntakeFieldHelp id={helpId!} text={copy.help} /> : null}
      </>
    );
  }
  if (field.type === "repeat") {
    const columns = itemFields(field);
    const rows =
      Array.isArray(value) && value.length
        ? (value as Record<string, unknown>[])
        : [Object.fromEntries(columns.map((column) => [column.key, ""]))];
    return (
      <div>
        {rows.map((row, index) => (
          <div className="field" key={`${field.key}-${index}`}>
            <label>
              {label} {index + 1}
            </label>
            {columns.map((column) =>
              column.type === "enum" && column.options ? (
                <div key={column.key}>
                  <span className="hint">{columnLabel(field.key, column.key)}</span>
                  <ChoiceList
                    fieldKey={column.key}
                    options={column.options}
                    value={asText(row[column.key]) ? [asText(row[column.key])] : []}
                    onChange={(next) => {
                      const copy = rows.map((item) => ({ ...item }));
                      copy[index] = { ...copy[index], [column.key]: next[0] ?? "" };
                      onChange(copy);
                    }}
                  />
                </div>
              ) : (
                <RepeatTextInput
                  key={column.key}
                  questionId={questionId}
                  fieldKey={`${field.key}.${column.key}`}
                  label={`${columnLabel(field.key, column.key)} ${index + 1}`}
                  index={index}
                  value={asText(row[column.key])}
                  onChange={(text) => {
                    const next = rows.map((item) => ({ ...item }));
                    next[index] = { ...next[index], [column.key]: text };
                    onChange(next);
                  }}
                />
              ),
            )}
            {rows.length > 1 ? (
              <button
                type="button"
                className="btn ghost"
                aria-label={`Eintrag ${index + 1} entfernen`}
                onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}
              >
                Entfernen
              </button>
            ) : null}
          </div>
        ))}
        <button
          type="button"
          className="btn ghost"
          onClick={() =>
            onChange([...rows, Object.fromEntries(columns.map((column) => [column.key, ""]))])
          }
        >
          Weiterer Eintrag
        </button>
      </div>
    );
  }
  return (
    <>
      <input
        id={id}
        placeholder={copy.placeholder}
        aria-describedby={helpId}
        aria-invalid={invalid || undefined}
        value={asText(value)}
        onChange={(event) => onChange(event.target.value)}
      />
      {copy.help ? <IntakeFieldHelp id={helpId!} text={copy.help} /> : null}
    </>
  );
}

const subscribeNever = () => () => {};

/** Client-only flag without writing state in an effect (avoids hydration mismatch). */
function useClientReady() {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

function DateSinceInput({
  id,
  questionId,
  fieldKey,
  stored,
  cleared,
  invalid = false,
  onChange,
}: {
  id: string;
  questionId: string;
  fieldKey: string;
  stored: string;
  cleared: boolean;
  invalid?: boolean;
  onChange: (next: unknown) => void;
}) {
  const mounted = useClientReady();
  const display = dateSinceDisplayValue(stored, cleared, mounted);
  const showHint = dateSinceOfferVisible(stored);
  const hintId = `${id}-datums-hinweis`;
  const hint = dateSinceHint(questionId, fieldKey);
  const canAdopt = showHint && !isDateSinceCompletionField(questionId, fieldKey);
  return (
    <>
      <DeDateInput
        id={id}
        invalid={invalid}
        describedBy={showHint ? hintId : undefined}
        value={display}
        onChange={(next) => onChange(next)}
      />
      {showHint ? <p id={hintId} className="hint">{hint}</p> : null}
      {canAdopt ? (
        <button type="button" className="btn ghost" onClick={() => onChange(berlinTodayIso())}>
          Übernehmen
        </button>
      ) : null}
    </>
  );
}

function RepeatTextInput({
  questionId,
  fieldKey,
  label,
  index,
  value,
  onChange,
}: {
  questionId: string;
  fieldKey: string;
  label: string;
  index: number;
  value: string;
  onChange: (next: string) => void;
}) {
  const copy = fieldCopy(questionId, fieldKey);
  const helpId = copy.help ? fieldHelpId(questionId, fieldKey, index) : undefined;
  return (
    <>
      <span className="hint">{label}</span>
      <input
        aria-label={label}
        placeholder={copy.placeholder}
        aria-describedby={helpId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {copy.help ? <IntakeFieldHelp id={helpId!} text={copy.help} /> : null}
    </>
  );
}

export function IntakeQuestionnaire({
  step,
  answers,
  onChange,
  sessionId = "",
  documentId = "",
  focusModulId = "",
  issues = [],
  scrollTick = 0,
  scrollIssue = null,
  firm,
  uploadsDisabled = false,
}: {
  step: number;
  answers: IntakeAnswers;
  onChange: (next: IntakeAnswers) => void;
  sessionId?: string;
  documentId?: string;
  focusModulId?: string;
  issues?: CatalogIssue[];
  /** Increments when „Weiter“ failed, so the first open control is scrolled into view once. */
  scrollTick?: number;
  scrollIssue?: CatalogIssue | null;
  firm?: FirmFacts;
  /** Ohne Sitzung: Datei-Upload bleibt aus. */
  uploadsDisabled?: boolean;
}) {
  const [adjustField, setAdjustField] = useState<{ questionId: string; fieldKey: string } | null>(null);
  useEffect(() => {
    if (!scrollTick || !scrollIssue) return;
    const node =
      document.getElementById(scrollIssue.anchor) ??
      document.getElementById(`angabe-${scrollIssue.questionId}`);
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
    const focus = document.getElementById(scrollIssue.focusId);
    if (focus instanceof HTMLElement) focus.focus({ preventScroll: true });
  }, [scrollTick, scrollIssue]);
  const meta = INTAKE_STEPS[step];
  const catalogStep = CATALOG_STEPS[step];
  if (!meta || !catalogStep) return null;
  if (catalogStep.id === BETRIEBS_CHECK_STEP_ID) {
    return (
      <>
        <OpenOnPage issues={issues} />
        <BetriebsCheckStep answers={answers} onChange={onChange} issues={issues} />
      </>
    );
  }
  if (catalogStep.id === MODUL_UEBERSICHT_STEP_ID) {
    return (
      <>
        <OpenOnPage issues={issues} />
        <ModulUebersichtStep
          answers={answers}
          onChange={onChange}
          sessionId={sessionId}
          documentId={documentId}
          focusModulId={focusModulId}
          issues={issues}
          uploadsDisabled={uploadsDisabled}
        />
      </>
    );
  }
  const questions = visibleCatalogQuestions(step, answers);
  const stepLabel = intakeStepLabel(step, answers);
  const modulId = catalogStep.when?.modul?.[0] ?? "";
  const modulVorschlaege = modulId ? offeneVorschlaegeAnzahl(answers, modulId) : 0;
  // Fragen ausgeblendet, weil das Modul einen Status hat, den das Öffnen nicht ändert (Hinweis statt Fragen).
  const ruht = catalogStepApplies(catalogStep, answers) ? null : ruhenderModulStatus(answers, modulId);
  const neinHinweis = betriebsCheckNeinKeys(answers, modulId).length > 0;
  const fragenVerborgen = !catalogStepApplies(catalogStep, answers) && (neinHinweis || Boolean(ruht));

  function commitValue(questionId: string, key: string, value: unknown) {
    onChange(applyAnswerFieldChange(answers, questionId, key, value, firm));
  }

  return (
    <section>
      {stepLabel.startsWith("Etappe") ? null : <p className="step-label">{stepLabel}</p>}
      <IntakeStepHeading>{catalogStepTitle(step, answers)}</IntakeStepHeading>
      {catalogStep.id.startsWith("step-M01") ? <p className="hint">{M01_PAGE_HINT}</p> : null}
      <IntakeQuestionHint />
      <BetriebsCheckNeinHinweis
        answers={answers}
        keys={betriebsCheckNeinKeys(
          answers,
          catalogStep.when?.modul?.[0] ?? "",
        )}
        onChange={onChange}
      />
      <ModulRuhtHinweis status={neinHinweis ? null : ruht} modulId={modulId} answers={answers} onChange={onChange} />
      {modulId && nichtRelevantAufgehobenText(answers, modulId) ? (
        <p className="banner" role="status" data-nicht-relevant-aufgehoben={modulId}>
          {nichtRelevantAufgehobenText(answers, modulId)}
        </p>
      ) : null}
      <OpenOnPage issues={issues} />
      {modulVorschlaege > 0 ? (
        <div className="banner vorschlag-modul" role="status">
          <p>
            In diesem Modul: {vorschlaegeOffenText(modulVorschlaege)}. Bitte prüfen Sie die vorausgefüllten Felder.
          </p>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={() => onChange(uebernehmeAlleVorschlaege(answers, modulId))}
          >
            {VORSCHLAG_ALLE_UEBERNEHMEN}
          </button>
        </div>
      ) : null}
      <AngabenVorschlagProvider answers={answers} onAnswersChange={onChange}>
      {fragenVerborgen ? null : (
      <div className="card">
        {!catalogStepApplies(catalogStep, answers) || (questions.length === 0 && !SPECIAL_STEP_IDS.has(catalogStep.id)) ? (
          <p className="prose">Dieser Schritt entfällt. Er gilt nur, wenn ein passender Weg gewählt ist.</p>
        ) : (
          questions.map((question) => {
            const entry = answers.katalog?.[question.id];
            const values = entry?.values ?? {};
            const activities = asList(values.branchen);
            const excluded = asList(values.ausgeschlossen);
            const shopExcluded = excluded.includes("Shop");
            const prompt = customerPrompt(question.id, question.prompt);
            const blockIssue = issueFor(issues, question.id, "block");
            const statusIssue = issueFor(issues, question.id, "status");
            const gfName = (answers.module?.stammdaten?.gf || asText(answers.katalog?.A01?.values?.gf)).trim();
            return (
              <div
                key={question.id}
                className={blockIssue ? "angabe angabe-invalid" : "angabe"}
                id={`angabe-${question.id}`}
                tabIndex={blockIssue ? -1 : undefined}
              >
                <h2 className="angabe-prompt" id={`${question.id}-prompt`}>
                  {prompt}
                </h2>
                {question.hint ? <p className="hint">{question.hint}</p> : null}
                {question.id === "A04" ? (
                  <p className="hint">
                    Das Datum ist der Beginn des beschriebenen Ablaufs im Betrieb. Es ist nicht das
                    Datum, an dem diese Dokumentation erstellt wird. „Keine Rückdatierung“ heißt: die
                    Dokumentation behauptet nicht, sie habe schon gegolten, bevor sie erstellt wurde.
                    {question.statusOptional
                      ? " Den Stand, das Datum und die Bestätigung können Sie später ergänzen. Ohne Datum sagt die Fassung nicht, sie habe schon vor ihrer Erstellung gegolten, und der Punkt bleibt in der Liste offener Punkte."
                      : " Pflicht ist der Stand (So läuft es heute, Soll künftig so laufen oder Muss ich klären). Datum und die Bestätigung „Verstanden…“ sind zusätzlich Pflicht, wenn der Ablauf als heutige oder künftige Praxis gilt."}
                  </p>
                ) : null}
                {question.id === "F02" ? (
                  <p className="hint">Zum Beispiel VD-BELEG-2026-0142, eine Nummer aus der Ablage.</p>
                ) : null}
                {question.id === "G05" ? (
                  <p className="hint">
                    Die Frist hängt von der Unterlagenart ab. Hier geht es um den Ablauf: wer zuordnet,
                    wer prüft und wer eine Löschung freigibt. Es wird keine einheitliche Frist für alle
                    Belege vorgegeben.
                  </p>
                ) : null}
                {question.id === "I04" ? (
                  <p className="hint">
                    Jemand im Betrieb prüft den Entwurf, nachdem er erstellt wurde. Erst danach kann eine
                    Freigabe folgen. Name und Datum halten fest, wer geprüft hat.
                  </p>
                ) : null}
                {question.id === "I05" ? (
                  <p className="hint">
                    „Gültig ab“ ist der Tag, ab dem diese Fassung gilt. Das ist nicht der Tag, an dem der
                    Ablauf im Betrieb begonnen hat, und nicht das Datum der Erstellung. Frühere Fassungen
                    bleiben an dem genannten Ort liegen. Sie werden nicht überschrieben.
                  </p>
                ) : null}
                {blockIssue ? (
                  <p className="field-error" role="alert">
                    {blockIssue.message}
                  </p>
                ) : null}
                <ProcessStatus
                  questionId={question.id}
                  prompt={prompt}
                  answers={answers}
                  onChange={onChange}
                  issue={statusIssue?.message}
                  allowEntfaellt={
                    question.allowEntfaellt === true || storedEntfaelltStatus(entry?.status)
                  }
                  suggestionFieldKeys={question.fields.map((item) => item.key)}
                  suggestionPrompt={vorschlagRueckfrageText(
                    orderSuggestionKeys(
                      question.fields.map((item) => item.key),
                      openSuggestionKeys(
                        entry,
                        question.fields.map((item) => item.key),
                      ),
                    ).map((key) => {
                      const field = question.fields.find((item) => item.key === key);
                      return fieldLabel(question.id, key, field?.label);
                    }),
                  )}
                  suggestionOpen={
                    openSuggestionKeys(
                      entry,
                      question.fields.map((item) => item.key),
                    ).length > 0
                  }
                  onAdjust={() => {
                    const order = question.fields.map((item) => item.key);
                    const key =
                      orderSuggestionKeys(order, openSuggestionKeys(entry, order))[0] ??
                      orderSuggestionKeys(order, unconfirmedSuggestionKeys(entry, order))[0];
                    onChange(dismissVorschlag(answers, question.id));
                    if (!key && !P1_QUESTION_IDS.has(question.id)) return;
                    if (key) setAdjustField({ questionId: question.id, fieldKey: key });
                    queueMicrotask(() => {
                      const node =
                        (key
                          ? document.getElementById(`${question.id}-${key}`) ??
                            document.getElementById(`angabe-${question.id}-${key}`)
                          : null) ?? document.getElementById(p1SuggestionBlockId(question.id));
                      if (node instanceof HTMLElement) {
                        node.focus();
                        node.scrollIntoView({ block: "center" });
                      }
                    });
                  }}
                />
                {isControlQuestionId(question.id) && /^KF0[1-5]$/.test(question.id) ? (
                  <div className="chips">
                    <button
                      type="button"
                      className={values.keineKontrolle === true ? "chip on" : "chip"}
                      onClick={() => commitValue(question.id, "keineKontrolle", values.keineKontrolle !== true)}
                    >
                      {KEINE_REGELMAESSIGE_KONTROLLE}
                    </button>
                  </div>
                ) : null}
                {P1_QUESTION_IDS.has(question.id) ? (
                  <P1SuggestionBlock
                    questionId={question.id}
                    entry={entry}
                    fields={question.fields}
                    highlight={
                      adjustField?.questionId === question.id &&
                      unconfirmedSuggestionKeys(
                        entry,
                        question.fields.map((item) => item.key),
                      ).length > 0
                    }
                    onConfirm={(confirmed, quelle) => {
                      const order = question.fields.map((item) => item.key);
                      const keys = orderSuggestionKeys(order, matchingSuggestionKeys(entry, order)).filter(
                        (key) => (entry?.vorschlagQuelle?.[key] === "import") === (quelle === "import"),
                      );
                      let next = answers;
                      for (const key of keys) next = setVorschlagFieldOk(next, question.id, key, confirmed);
                      onChange(next);
                    }}
                  >
                    <P1QuestionFields
                      questionId={question.id}
                      answers={answers}
                      onChange={onChange}
                      invalidCards={cardMessages(issues, question.id)}
                    />
                  </P1SuggestionBlock>
                ) : (
                  question.fields.map((field) => {
                    if (/^KF0[1-5]$/.test(question.id) && values.keineKontrolle === true) return null;
                    if (field.key === "details" && isKeineKontrolleValues(values)) return null;
                    const label = fieldLabel(question.id, field.key, field.label);
                    const gap = issueFor(issues, question.id, field.key);
                    const source =
                      question.id === "A01" && field.key === "company"
                        ? firm?.name
                        : question.id === "A01" && field.key === "standort"
                          ? standortPrefillLine(firm)
                          : question.id === "A01" && field.key === "gf"
                            ? answers.module?.stammdaten?.gf
                            : question.id === "UO01" && field.key === "gesellschaften"
                              ? firm?.name || asText(answers.katalog?.A01?.values?.company)
                              : question.id === "UO01" && field.key === "standorte"
                                ? asText(answers.katalog?.A01?.values?.standort) || standortPrefillLine(firm)
                                : undefined;
                    const prefilled =
                      question.id === "UO03" && field.key === "zustaendigkeiten"
                        ? Boolean(gfName) && asText(values.zustaendigkeiten).includes(`Geschäftsleitung: ${gfName}`)
                        : matchesPrefill(values[field.key], source);
                    const suggestionField = fieldIsUnconfirmedSuggestion(entry, field.key);
                    const importedSuggestion = istImportierterVorschlag(entry, field.key);
                    const suggestionMatches =
                      !importedSuggestion &&
                      entry?.vorschlagQuelle?.[field.key] !== "import" &&
                      matchingSuggestionKeys(
                        entry,
                        question.fields.map((item) => item.key),
                      ).includes(field.key);
                    const highlighted =
                      suggestionField &&
                      adjustField?.questionId === question.id &&
                      adjustField.fieldKey === field.key;
                    return (
                      <FieldShell
                        key={field.key}
                        id={`angabe-${question.id}-${field.key}`}
                        invalid={Boolean(gap)}
                        message={gap?.message}
                        highlight={highlighted}
                      >
                        {field.type !== "boolean" ? (
                          <label htmlFor={`${question.id}-${field.key}`}>{label}</label>
                        ) : null}
                        <FieldInput
                          id={`${question.id}-${field.key}`}
                          questionId={question.id}
                          field={field}
                          label={label}
                          value={values[field.key]}
                          invalid={Boolean(gap)}
                          cleared={Boolean(entry?.cleared?.includes(field.key))}
                          onChange={(value) => commitValue(question.id, field.key, value)}
                        />
                        {question.id === "A01" &&
                        (field.key === "company" || field.key === "standort") &&
                        firm &&
                        (firm.name?.trim() || firmAddressLine(firm)) ? (
                          <p className="hint" data-firmen-stammdaten-hinweis={field.key}>
                            {FIRMEN_STAMMDATEN_HINWEIS}
                          </p>
                        ) : null}
                        <AngabenVorschlagBox
                          questionId={question.id}
                          fieldKey={field.key}
                          value={values[field.key]}
                          rewrite={(draft, text) =>
                            applyAnswerFieldChange(draft, question.id, field.key, text, firm)
                          }
                        />
                        {question.id === "AF01" && field.key === "ablauf" && af01StatutoryHint(asText(values.ablauf)) ? (
                          <p className="hint">{af01StatutoryHint(asText(values.ablauf))}</p>
                        ) : null}
                        {suggestionField && !importedSuggestion ? <p className="hint">{vorschlagMark(label)}</p> : null}
                        {importedSuggestion ? (
                          <VorschlagZeile
                            ariaLabel={`Vorschlag übernehmen: ${label}`}
                            onConfirm={() => onChange(setVorschlagFieldOk(answers, question.id, field.key, true))}
                          />
                        ) : null}
                        {highlighted ? <p className="hint">{VORSCHLAG_ANPASSEN_HINWEIS}</p> : null}
                        {suggestionMatches ? (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={(entry?.vorschlagOk ?? []).includes(field.key)}
                              onChange={(event) =>
                                onChange(
                                  setVorschlagFieldOk(answers, question.id, field.key, event.target.checked),
                                )
                              }
                            />
                            <span>{VORSCHLAG_CHECKBOX}</span>
                          </label>
                        ) : null}
                        <PrefillHint show={prefilled} />
                      </FieldShell>
                    );
                  })
                )}
                {question.id === "A01" && activities.includes(TAETIGKEIT_FREITEXT) ? (
                  <FieldShell
                    id="angabe-A01-branchenFreitext"
                    invalid={Boolean(issueFor(issues, "A01", "branchenFreitext"))}
                    message={issueFor(issues, "A01", "branchenFreitext")?.message}
                  >
                    <label htmlFor="a01-taetigkeit-frei">Welche sonstige Tätigkeit?</label>
                    <SpecialTextInput
                      id="a01-taetigkeit-frei"
                      questionId="A01"
                      fieldKey="branchenFreitext"
                      invalid={Boolean(issueFor(issues, "A01", "branchenFreitext"))}
                      value={asText(values.branchenFreitext)}
                      onChange={(value) => commitValue("A01", "branchenFreitext", value)}
                    />
                  </FieldShell>
                ) : null}
                {question.id === "A01" && asText(values.rechtsform) === RECHTSFORM_FREITEXT ? (
                  <FieldShell
                    id="angabe-A01-rechtsformFreitext"
                    invalid={Boolean(issueFor(issues, "A01", "rechtsformFreitext"))}
                    message={issueFor(issues, "A01", "rechtsformFreitext")?.message}
                  >
                    <label htmlFor="a01-rechtsform-frei">Welche Rechtsform genau?</label>
                    <SpecialTextInput
                      id="a01-rechtsform-frei"
                      questionId="A01"
                      fieldKey="rechtsformFreitext"
                      invalid={Boolean(issueFor(issues, "A01", "rechtsformFreitext"))}
                      value={asText(values.rechtsformFreitext)}
                      onChange={(value) => commitValue("A01", "rechtsformFreitext", value)}
                    />
                  </FieldShell>
                ) : null}
                {question.id === "A01"
                  ? activityFollowupsFor(activities).map((group) => (
                      <div key={group.activity}>
                        <p className="hint">Folgefragen zu {group.activity}</p>
                        {group.fields.map((field) => (
                          <div className="field" key={field.key}>
                            <label htmlFor={`a01-${field.key}`}>{field.label}</label>
                            <SpecialTextInput
                              id={`a01-${field.key}`}
                              questionId="A01"
                              fieldKey={field.key}
                              value={asText(values[field.key])}
                              onChange={(value) =>
                                onChange(setCatalogValue(answers, "A01", field.key, value))
                              }
                            />
                            <FreitextAlert value={asText(values[field.key])} />
                          </div>
                        ))}
                      </div>
                    ))
                  : null}
                {question.id === "A02" &&
                (excluded.length > 0 || asText(values.ausgeschlossenSonstiges).trim()) ? (
                  <FieldShell
                    id="angabe-A02-ausgeschlossenWo"
                    invalid={Boolean(issueFor(issues, "A02", "ausgeschlossenWo"))}
                    message={issueFor(issues, "A02", "ausgeschlossenWo")?.message}
                  >
                    <label htmlFor="a02-wo">
                      {shopExcluded
                        ? "Wo ist der Shop dokumentiert?"
                        : "Wo sind diese Vorgänge dokumentiert?"}
                    </label>
                    {shopExcluded ? (
                      <p className="hint">
                        Der Shop bleibt ein realer Vorgang. Bitte nennen, in welcher Dokumentation er
                        beschrieben ist.
                      </p>
                    ) : null}
                    <SpecialTextInput
                      id="a02-wo"
                      questionId="A02"
                      fieldKey="ausgeschlossenWo"
                      invalid={Boolean(issueFor(issues, "A02", "ausgeschlossenWo"))}
                      value={asText(values.ausgeschlossenWo)}
                      onChange={(value) =>
                        onChange(setCatalogValue(answers, "A02", "ausgeschlossenWo", value))
                      }
                    />
                  </FieldShell>
                ) : null}
              </div>
            );
          })
        )}
      </div>
      )}
      </AngabenVorschlagProvider>
    </section>
  );
}

function SpecialTextInput({
  id,
  questionId,
  fieldKey,
  value,
  onChange,
  invalid = false,
}: {
  id: string;
  questionId: string;
  fieldKey: string;
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
}) {
  const copy = fieldCopy(questionId, fieldKey);
  const helpId = copy.help ? fieldHelpId(questionId, fieldKey) : undefined;
  return (
    <>
      <input
        id={id}
        placeholder={copy.placeholder}
        aria-describedby={helpId}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {copy.help ? <IntakeFieldHelp id={helpId!} text={copy.help} /> : null}
    </>
  );
}

export function catalogQuestionVisible(id: string, answers: IntakeAnswers): boolean {
  let found = false;
  for (const step of CATALOG_STEPS) {
    for (const question of step.questions) {
      if (question.id !== id) continue;
      found = true;
      if (catalogQuestionApplies(question, answers)) return true;
    }
  }
  return found ? false : false;
}
