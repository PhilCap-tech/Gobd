"use client";

import { useRef, useState, type ReactNode } from "react";
import { IntakeFieldHelp } from "@/components/intake-field-help";
import { AngabenVorschlagBox, AngabenVorschlagProvider } from "@/components/angaben-vorschlag-box";
import { fieldCopy, fieldHelpId } from "@/lib/intake-field-copy";
import {
  applyDerivedStatus,
  askVorschlag,
  asList,
  clearCatalogStatus,
  confirmVorschlag,
  listFieldDisplay,
  PROCESS_STATUSES,
  setCatalogMeta,
  setCatalogReason,
  setCatalogStatus,
  setCatalogValues,
  statusLabel,
  type CatalogStatus,
} from "@/lib/intake-catalog";
import {
  ENTFAELLT_CHIP,
  ENTFAELLT_GRUND,
  storedEntfaelltStatus,
  unconfirmedSuggestionKeys,
  VORSCHLAG_ANPASSEN,
  VORSCHLAG_JA,
} from "@/lib/modul-verstaendnis";
import {
  AENDERUNGSANLAESSE,
  ANBIETER_UNTERLAGEN,
  ANLAGE_STATUS,
  ANLAGEN_CHECKLISTE,
  BELEG_REIN,
  channelPlaceLabel,
  composeCatalogValues,
  DIGITAL_CHANNELS,
  emptyChannelDetail,
  FREIGABE_SCHRITTE,
  HOSTING_OPTIONS,
  KANZLEI_AUFGABEN,
  KONTROLL_TURNUS,
  optionLabel,
  PAPER_CHANNEL,
  PRUEF_KRITERIEN,
  SICHERUNG_OPTIONS,
  statusChoiceVisible,
  TURNUS_OPTIONS,
  TYPISCHE_KONTROLLEN,
  ZUGRIFF_RECHTE,
  ZUGRIFF_ROLLEN,
  type ChannelDetail,
} from "@/lib/intake-present";
import { KEINE_AUSNAHMEN, KEINE_REGELMAESSIGE_KONTROLLE, KONTROLLEN_HINWEIS } from "@/lib/keine-angaben";
import { FreitextAlert } from "@/components/freitext-alert";
import { freitextTooLong } from "@/lib/intake-payload";
import type { IntakeAnswers } from "@/lib/types";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function markEdited(row: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  return { ...row, ...patch, bearbeitet: true };
}

function fieldClass(missing: string[] | undefined, key: string): string {
  return missing?.includes(key) ? "field field-invalid" : "field";
}

function CardFrame({
  questionId,
  index,
  invalidCards,
  children,
}: {
  questionId: string;
  index: number;
  invalidCards?: Record<number, { message: string; missing: string[] }>;
  children: ReactNode;
}) {
  const message = invalidCards?.[index]?.message;
  return (
    <div
      className={message ? "system-card system-card-invalid" : "system-card"}
      id={`card-${questionId}-${index}`}
      tabIndex={message ? -1 : undefined}
    >
      {message ? (
        <p className="field-error" role="alert">
          {message}
        </p>
      ) : null}
      {children}
    </div>
  );
}

function list(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item));
  if (typeof value === "string" && value.trim()) return value.split(",").map((item) => item.trim()).filter(Boolean);
  return [];
}

function rowsOf(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === "object") as Record<string, unknown>[];
}

function Chips({
  options,
  value,
  multi,
  onChange,
  labelOf,
}: {
  options: readonly string[];
  value: string[];
  multi?: boolean;
  onChange: (next: string[]) => void;
  labelOf?: (option: string) => string;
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
              if (multi) onChange(on ? value.filter((item) => item !== option) : [...value, option]);
              else onChange([option]);
            }}
          >
            {labelOf ? labelOf(option) : option}
          </button>
        );
      })}
    </div>
  );
}

function ListTextField({
  questionId,
  fieldKey,
  label,
  value,
  onChange,
  rewrite,
}: {
  questionId: string;
  fieldKey: string;
  label: string;
  value: unknown;
  onChange: (next: string[]) => void;
  rewrite?: (answers: IntakeAnswers, text: string) => IntakeAnswers;
}) {
  const displayed = listFieldDisplay(value);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? displayed;
  const copy = fieldCopy(questionId, fieldKey);
  const helpId = copy.help ? fieldHelpId(questionId, fieldKey) : undefined;
  return (
    <label>
      {label}
      <input
        value={shown}
        placeholder={copy.placeholder}
        aria-describedby={helpId}
        aria-invalid={freitextTooLong(shown) || undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          const parsed = asList(draft ?? displayed);
          setDraft(null);
          onChange(parsed);
        }}
      />
      {copy.help ? <IntakeFieldHelp id={helpId!} text={copy.help} /> : null}
      <AngabenVorschlagBox
        questionId={questionId}
        fieldKey={fieldKey}
        value={shown}
        rewrite={rewrite ?? ((answers, text) => saveQuestion(answers, questionId, { [fieldKey]: text ? [text] : [] }))}
      />
      <FreitextAlert value={shown} />
    </label>
  );
}

function TextField({
  questionId,
  fieldKey,
  label,
  value,
  onChange,
  rewrite,
}: {
  questionId: string;
  fieldKey: string;
  label: ReactNode;
  value: string;
  onChange: (next: string) => void;
  rewrite?: (answers: IntakeAnswers, text: string) => IntakeAnswers;
}) {
  const copy = fieldCopy(questionId, fieldKey);
  const helpId = copy.help ? fieldHelpId(questionId, fieldKey) : undefined;
  return (
    <label>
      {label}
      <input
        value={value}
        placeholder={copy.placeholder}
        aria-describedby={helpId}
        aria-invalid={freitextTooLong(value) || undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {copy.help ? <IntakeFieldHelp id={helpId!} text={copy.help} /> : null}
      <AngabenVorschlagBox
        questionId={questionId}
        fieldKey={fieldKey}
        value={value}
        rewrite={rewrite ?? ((answers, text) => saveQuestion(answers, questionId, { [fieldKey]: text }))}
      />
      <FreitextAlert value={value} />
    </label>
  );
}

function InfoNote({ label, text: body }: { label: string; text: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <div className="field">
      <button type="button" className="btn linkish" onClick={() => ref.current?.showModal()}>
        {label}
      </button>
      <dialog ref={ref} className="info-dialog">
        <p className="prose">{body}</p>
        <button type="button" className="btn ghost" onClick={() => ref.current?.close()}>
          Schließen
        </button>
      </dialog>
    </div>
  );
}

function saveQuestion(
  answers: IntakeAnswers,
  id: string,
  patch: Record<string, unknown>,
  mode?: "derive" | "open",
): IntakeAnswers {
  const current = answers.katalog?.[id]?.values ?? {};
  const merged = composeCatalogValues(id, { ...current, ...patch });
  let next = setCatalogValues(answers, id, merged);
  if (mode === "derive") next = applyDerivedStatus(next, id);
  if (mode === "open") {
    const previous = answers.katalog?.[id]?.status;
    if (previous === "nicht_zutreffend" || previous === "unbekannt") next = clearCatalogStatus(next, id);
  }
  return next;
}

function ChannelFields({
  channel,
  row,
  onChange,
  rewriteWer,
}: {
  channel: string;
  row: ChannelDetail;
  onChange: (next: ChannelDetail) => void;
  rewriteWer?: (answers: IntakeAnswers, text: string) => IntakeAnswers;
}) {
  const questionId = "C02";
  return (
    <div className="system-card">
      <p className="prose">{channel}</p>
      <div className="field">
        <TextField
          questionId={questionId}
          fieldKey="ort"
          label={channelPlaceLabel(channel)}
          value={row.ort}
          onChange={(ort) => onChange({ ...row, ort })}
        />
      </div>
      <div className="field">
        <TextField
          questionId={questionId}
          fieldKey="wer"
          label="Welche Person?"
          value={row.wer}
          onChange={(wer) => onChange({ ...row, wer })}
          rewrite={rewriteWer}
        />
      </div>
      <div className="field">
        <span className="hint">Wie oft wird gesichtet?</span>
        <Chips
          options={TURNUS_OPTIONS}
          value={row.turnus ? [row.turnus] : []}
          onChange={(next) => onChange({ ...row, turnus: next[0] ?? "" })}
        />
        {row.turnus === "anders" ? (
          <TextField
          questionId={questionId}
          fieldKey="turnusFrei"
            label="Welcher Turnus?"
            value={row.turnusFrei}
            onChange={(turnusFrei) => onChange({ ...row, turnusFrei })}
          />
        ) : null}
      </div>
      <div className="field">
        <TextField
          questionId={questionId}
          fieldKey="uebergabe"
          label="Wohin wird übergeben?"
          value={row.uebergabe}
          onChange={(uebergabe) => onChange({ ...row, uebergabe })}
        />
      </div>
      <div className="field">
        <span className="hint">Welche Ausnahmen gibt es?</span>
        <div className="chips">
          <button
            type="button"
            className={row.keineAusnahmen ? "chip on" : "chip"}
            onClick={() =>
              onChange({
                ...row,
                keineAusnahmen: !row.keineAusnahmen,
                ausnahmen: row.keineAusnahmen ? row.ausnahmen : "",
              })
            }
          >
            {KEINE_AUSNAHMEN}
          </button>
        </div>
        {row.keineAusnahmen ? null : (
          <TextField
          questionId={questionId}
          fieldKey="ausnahmen"
            label="Welche Ausnahmen gibt es?"
            value={row.ausnahmen}
            onChange={(ausnahmen) => onChange({ ...row, ausnahmen, keineAusnahmen: false })}
          />
        )}
      </div>
    </div>
  );
}

function RemoveCardButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button type="button" className="btn ghost" aria-label={label} onClick={onRemove}>
      Entfernen
    </button>
  );
}

function StandChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <Chips
      options={ANLAGE_STATUS.map((item) => item.value)}
      value={value ? [value] : []}
      labelOf={(option) => ANLAGE_STATUS.find((item) => item.value === option)?.label ?? option}
      onChange={(next) => onChange(next[0] ?? "")}
    />
  );
}

export function P1QuestionFields(props: {
  questionId: string;
  answers: IntakeAnswers;
  onChange: (next: IntakeAnswers) => void;
  /** Meldung und leere Pflichtfelder je Kartenindex. Nur diese Karte wird rot. */
  invalidCards?: Record<number, { message: string; missing: string[] }>;
}) {
  return (
    <AngabenVorschlagProvider answers={props.answers} onAnswersChange={props.onChange}>
      <P1QuestionFieldsInner {...props} />
    </AngabenVorschlagProvider>
  );
}

function P1QuestionFieldsInner({
  questionId,
  answers,
  onChange,
  invalidCards,
}: {
  questionId: string;
  answers: IntakeAnswers;
  onChange: (next: IntakeAnswers) => void;
  invalidCards?: Record<number, { message: string; missing: string[] }>;
}) {
  const values = answers.katalog?.[questionId]?.values ?? {};
  const channels = list(answers.katalog?.C01?.values?.kanaele);
  const digital = channels.filter((channel) => (DIGITAL_CHANNELS as readonly string[]).includes(channel));

  function commit(patch: Record<string, unknown>, mode?: "derive" | "open") {
    onChange(saveQuestion(answers, questionId, patch, mode));
  }

  if (questionId === "B01") {
    const systems = rowsOf(values.systeme);
    const cards = systems.length ? systems : [{}];
    return (
      <div>
        {cards.map((row, index) => {
          const missing = invalidCards?.[index]?.missing;
          return (
          <CardFrame key={`system-${index}`} questionId={questionId} index={index} invalidCards={invalidCards}>
            <div className="system-card-head">
              <p className="prose">System {index + 1}</p>
              {cards.length > 1 ? (
                <RemoveCardButton
                  label={`System ${index + 1} entfernen`}
                  onRemove={() => commit({ systeme: cards.filter((_, cardIndex) => cardIndex !== index) })}
                />
              ) : null}
            </div>
            <div className={fieldClass(missing, "name")}>
              <TextField
          questionId={questionId}
          fieldKey="systeme.name"
                label="Name"
                value={text(row.name)}
                onChange={(name) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], name };
                  commit({ systeme: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "funktion")}>
              <TextField
          questionId={questionId}
          fieldKey="systeme.funktion"
                label="Zweck"
                value={text(row.funktion)}
                onChange={(funktion) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], funktion };
                  commit({ systeme: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "typ")}>
              <span className="hint">Art</span>
              <Chips
                options={["fibu", "postfach", "portal", "archiv", "rechnungssoftware", "sonstiges"]}
                value={text(row.typ) ? [text(row.typ)] : []}
                labelOf={(option) => optionLabel("typ", option)}
                onChange={(next) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], typ: next[0] ?? "" };
                  commit({ systeme: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "nutzer")}>
              <TextField
          questionId={questionId}
          fieldKey="systeme.nutzer"
                label="Wer nutzt es?"
                value={text(row.nutzer)}
                onChange={(nutzer) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], nutzer };
                  commit({ systeme: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "belegeRein")}>
              <span className="hint">Welche Belege gehen hinein?</span>
              <Chips
                options={BELEG_REIN}
                value={list(row.belegeRein)}
                multi
                onChange={(belegeRein) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], belegeRein };
                  commit({ systeme: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "uebergabe")}>
              <TextField
          questionId={questionId}
          fieldKey="systeme.uebergabe"
                label="Wohin wird übergeben?"
                value={text(row.uebergabe)}
                onChange={(uebergabe) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], uebergabe };
                  commit({ systeme: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "originalOrt")}>
              <TextField
          questionId={questionId}
          fieldKey="systeme.originalOrt"
                label="Wo liegt das Original?"
                value={text(row.originalOrt)}
                onChange={(originalOrt) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], originalOrt };
                  commit({ systeme: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "hostingArt")}>
              <span className="hint">Hosting</span>
              <Chips
                options={HOSTING_OPTIONS}
                value={text(row.hostingArt) ? [text(row.hostingArt)] : []}
                onChange={(next) => {
                  const copy = cards.map((item) => ({ ...item }));
                  copy[index] = { ...copy[index], hostingArt: next[0] ?? "" };
                  commit({ systeme: copy });
                }}
              />
            </div>
          </CardFrame>
          );
        })}
        <button
          type="button"
          className="btn ghost"
          onClick={() => commit({ systeme: [...cards, {}] })}
        >
          Weiteres System
        </button>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="weitereFreitext"
            label="Weitere Systeme"
            value={text(values.weitereFreitext)}
            onChange={(weitereFreitext) => commit({ weitereFreitext })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="it"
            label="IT-Verantwortung"
            value={text(values.it)}
            onChange={(it) => commit({ it })}
          />
        </div>
      </div>
    );
  }

  if (questionId === "B04") {
    const stored = rowsOf(values.originalJeWeg);
    const suggested = channels.length
      ? channels.map((channel) => ({ belegweg: channel, originalBeschreibung: "" }))
      : [{ belegweg: "", originalBeschreibung: "" }];
    const originals = (stored.length ? stored : suggested) as Record<string, unknown>[];
    const choices = channels.length ? [...channels, "anderer Weg"] : [];
    return (
      <div>
        <p className="hint">
          Das Original ist die Datei, die über den Eingangsweg angekommen ist. Dieselbe Zuordnung
          steht auf der Systemkarte unter „Wo liegt das Original?“.
        </p>
        {originals.map((row, index) => {
          const weg = text(row.belegweg);
          const other = row.andererWeg === true || (Boolean(weg) && !channels.includes(weg));
          const picked = channels.includes(weg) ? weg : other ? "anderer Weg" : "";
          const missing = invalidCards?.[index]?.missing;
          return (
            <CardFrame key={`original-${index}`} questionId={questionId} index={index} invalidCards={invalidCards}>
              {originals.length > 1 ? (
                <div className="system-card-head">
                  <p className="prose">Eingangsweg {index + 1}</p>
                  <RemoveCardButton
                    label={`Eingangsweg ${index + 1} entfernen`}
                    onRemove={() =>
                      commit({ originalJeWeg: originals.filter((_, cardIndex) => cardIndex !== index) })
                    }
                  />
                </div>
              ) : null}
              <div className={fieldClass(missing, "belegweg")}>
                {choices.length ? (
                  <>
                    <span className="hint">Eingangsweg</span>
                    <Chips
                      options={choices}
                      value={picked ? [picked] : []}
                      onChange={(next) => {
                        const copy = originals.map((item) => ({ ...item }));
                        const choice = next[0] ?? "";
                        copy[index] = markEdited(
                          copy[index],
                          choice === "anderer Weg"
                            ? { andererWeg: true, belegweg: channels.includes(weg) ? "" : weg }
                            : { andererWeg: false, belegweg: choice },
                        );
                        commit({ originalJeWeg: copy });
                      }}
                    />
                  </>
                ) : null}
                {!choices.length || other ? (
                  <TextField
          questionId={questionId}
          fieldKey="originalJeWeg.belegweg"
                    label="Eingangsweg"
                    value={channels.includes(weg) ? "" : weg}
                    onChange={(belegweg) => {
                      const copy = originals.map((item) => ({ ...item }));
                      copy[index] = markEdited(copy[index], { andererWeg: true, belegweg });
                      commit({ originalJeWeg: copy });
                    }}
                  />
                ) : null}
              </div>
              <div className={fieldClass(missing, "originalBeschreibung")}>
                <TextField
          questionId={questionId}
          fieldKey="originalBeschreibung"
                  label="Was gilt als Original?"
                  value={text(row.originalBeschreibung)}
                  onChange={(originalBeschreibung) => {
                    const copy = originals.map((item) => ({ ...item }));
                    copy[index] = markEdited(copy[index], { originalBeschreibung });
                    commit({ originalJeWeg: copy });
                  }}
                />
              </div>
            </CardFrame>
          );
        })}
        <button
          type="button"
          className="btn ghost"
          onClick={() => commit({ originalJeWeg: [...originals, { belegweg: "", originalBeschreibung: "" }] })}
        >
          Weiterer Eingangsweg
        </button>
      </div>
    );
  }

  if (questionId === "B05") {
    const gate = text(values.anbieter);
    const systems = rowsOf(values.externeSysteme);
    const cards = systems.length ? systems : [{}];
    return (
      <div>
        <div className="field">
          <span className="hint">Liegen Systeme bei einem Anbieter?</span>
          <Chips
            options={["ja", "nein", "unbekannt"]}
            value={gate ? [gate] : []}
            labelOf={(option) => (option === "unbekannt" ? "weiß ich nicht" : optionLabel("anbieter", option))}
            onChange={(next) => commit({ anbieter: next[0] ?? "" }, next[0] === "ja" ? "open" : "derive")}
          />
        </div>
        {gate === "nein" ? (
          <p className="hint">Dann entfällt die Liste der Anbieterunterlagen.</p>
        ) : null}
        {gate === "ja"
          ? cards.map((row, index) => {
              const stand = (row.unterlagenStand ?? {}) as Record<string, string>;
              const missing = invalidCards?.[index]?.missing;
              return (
                <CardFrame key={`provider-${index}`} questionId={questionId} index={index} invalidCards={invalidCards}>
                  {cards.length > 1 ? (
                    <div className="system-card-head">
                      <p className="prose">System beim Anbieter {index + 1}</p>
                      <RemoveCardButton
                        label={`System beim Anbieter ${index + 1} entfernen`}
                        onRemove={() =>
                          commit({ externeSysteme: cards.filter((_, cardIndex) => cardIndex !== index) })
                        }
                      />
                    </div>
                  ) : null}
                  <div className={fieldClass(missing, "name")}>
                    <TextField
          questionId={questionId}
          fieldKey="externeSysteme.name"
                      label="Name des Systems"
                      value={text(row.name)}
                      onChange={(name) => {
                        const copy = cards.map((item) => ({ ...item }));
                        copy[index] = { ...copy[index], name };
                        commit({ externeSysteme: copy });
                      }}
                    />
                  </div>
                  {ANBIETER_UNTERLAGEN.map((name) => (
                    <div className={fieldClass(missing, `unterlage:${name}`)} key={name}>
                      <span className="hint">{name}</span>
                      <StandChips
                        value={text(stand[name])}
                        onChange={(next) => {
                          const copy = cards.map((item) => ({ ...item }));
                          copy[index] = {
                            ...copy[index],
                            unterlagenStand: { ...stand, [name]: next },
                          };
                          commit({ externeSysteme: copy });
                        }}
                      />
                    </div>
                  ))}
                </CardFrame>
              );
            })
          : null}
        {gate === "ja" ? (
          <button
            type="button"
            className="btn ghost"
            onClick={() => commit({ externeSysteme: [...cards, {}] })}
          >
            Weiteres System beim Anbieter
          </button>
        ) : null}
      </div>
    );
  }

  if (questionId === "C02") {
    const detail = (values.kanaeleDetail ?? {}) as Record<string, ChannelDetail>;
    if (!digital.length) {
      return <p className="hint">Zuerst einen digitalen Eingangsweg wählen.</p>;
    }
    return (
      <div>
        {digital.map((channel) => (
          <ChannelFields
            key={channel}
            channel={channel}
            row={{ ...emptyChannelDetail(), ...detail[channel] }}
            onChange={(row) => commit({ kanaeleDetail: { ...detail, [channel]: row } })}
            rewriteWer={(draft, text) => {
              const stored = (draft.katalog?.C02?.values?.kanaeleDetail ?? {}) as Record<string, ChannelDetail>;
              const current = { ...emptyChannelDetail(), ...stored[channel], wer: text };
              return saveQuestion(draft, "C02", { kanaeleDetail: { ...stored, [channel]: current } });
            }}
          />
        ))}
      </div>
    );
  }

  if (questionId === "C03") {
    const row = { ...emptyChannelDetail(), ...(values.eingang as ChannelDetail | undefined) };
    return (
      <ChannelFields
        channel={PAPER_CHANNEL}
        row={row}
        onChange={(eingang) => commit({ eingang })}
        rewriteWer={(draft, text) => {
          const current = { ...emptyChannelDetail(), ...(draft.katalog?.C03?.values?.eingang as ChannelDetail | undefined), wer: text };
          return saveQuestion(draft, "C03", { eingang: current });
        }}
      />
    );
  }

  if (questionId === "D01") {
    const zweck = text(values.scanZweck);
    return (
      <div>
        <div className="field">
          <span className="hint">Wird gescannt, und wozu?</span>
          <Chips
            options={["nein", "Bearbeitungskopie", "ersetzend"]}
            value={zweck ? [zweck] : []}
            labelOf={(option) => optionLabel("scanZweck", option)}
            onChange={(next) => commit({ scanZweck: next[0] ?? "" })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="eingang"
            label="Wo kommt das Papier an, und wo liegt es bis zur weiteren Bearbeitung?"
            value={text(values.eingang)}
            onChange={(eingang) => commit({ eingang })}
          />
        </div>
        {zweck && zweck !== "nein" ? (
          <>
            <div className="field">
              <TextField
          questionId={questionId}
          fieldKey="scanZeitpunkt"
                label="Wann wird gescannt?"
                value={text(values.scanZeitpunkt)}
                onChange={(scanZeitpunkt) => commit({ scanZeitpunkt })}
              />
            </div>
            <div className="field">
              <TextField
          questionId={questionId}
          fieldKey="vollstaendigkeit"
                label="Wie wird die Vollständigkeit geprüft?"
                value={text(values.vollstaendigkeit)}
                onChange={(vollstaendigkeit) => commit({ vollstaendigkeit })}
              />
            </div>
          </>
        ) : null}
        {zweck ? (
          <div className="field">
            <TextField
          questionId={questionId}
          fieldKey="originalVerbleib"
              label={
                zweck === "ersetzend"
                  ? "Wann wird das Papieroriginal vernichtet?"
                  : "Wo bleibt das Papieroriginal?"
              }
              value={text(values.originalVerbleib)}
              onChange={(originalVerbleib) => commit({ originalVerbleib })}
            />
          </div>
        ) : null}
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="verantwortlich"
            label="Wer ist dafür zuständig?"
            value={text(values.verantwortlich)}
            onChange={(verantwortlich) => commit({ verantwortlich })}
          />
        </div>
      </div>
    );
  }

  if (questionId === "E02") {
    return (
      <div>
        <InfoNote
          label="Was ist das Original?"
          text="Bei einer strukturierten E-Rechnung ist die empfangene Datei im Originalformat das aufzubewahrende Original. Eine lesbare Ansicht ersetzt diese Datei nicht."
        />
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="empfang"
            label="Wie kommt sie an?"
            value={text(values.empfang)}
            onChange={(empfang) => commit({ empfang })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="lesbar"
            label="Wie wird sie lesbar gemacht?"
            value={text(values.lesbar)}
            onChange={(lesbar) => commit({ lesbar })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="pruefung"
            label="Wie wird sie geprüft?"
            value={text(values.pruefung)}
            onChange={(pruefung) => commit({ pruefung })}
          />
        </div>
        <div className="field">
          <span className="hint">Gibt es eine technische Prüfung?</span>
          <Chips
            options={["ja_bestaetigt", "nein", "unbekannt"]}
            value={text(values.validierung) ? [text(values.validierung)] : []}
            labelOf={(option) => optionLabel("validierung", option)}
            onChange={(next) => commit({ validierung: next[0] ?? "" })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="aufbewahrung"
            label="Wie wird das Originalformat aufbewahrt?"
            value={text(values.aufbewahrung)}
            onChange={(aufbewahrung) => commit({ aufbewahrung })}
          />
        </div>
      </div>
    );
  }

  if (questionId === "E03") {
    return (
      <div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="pruefer"
            label="Wer prüft?"
            value={text(values.pruefer)}
            onChange={(pruefer) => commit({ pruefer })}
          />
        </div>
        <div className="field">
          <span className="hint">Worauf wird geprüft?</span>
          <Chips
            options={PRUEF_KRITERIEN}
            value={list(values.kriterienAuswahl)}
            multi
            onChange={(kriterienAuswahl) => commit({ kriterienAuswahl })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="kriterienFrei"
            label="Weitere Prüfkriterien"
            value={text(values.kriterienFrei)}
            onChange={(kriterienFrei) => commit({ kriterienFrei })}
          />
        </div>
      </div>
    );
  }

  if (questionId === "E05") {
    return (
      <div>
        <div className="field">
          <ListTextField
          questionId={questionId}
          fieldKey="systeme"
            label="Welche Software?"
            value={values.systeme}
            onChange={(systeme) => commit({ systeme })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="wer" label="Wer erstellt die Rechnungen?" value={text(values.wer)} onChange={(wer) => commit({ wer })} />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="freigabe"
            label="Wer gibt frei?"
            value={text(values.freigabe)}
            onChange={(freigabe) => commit({ freigabe })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="nummernvergabe"
            label="Welcher Nummernkreis?"
            value={text(values.nummernvergabe)}
            onChange={(nummernvergabe) => commit({ nummernvergabe })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="versand"
            label="Wie werden sie versendet?"
            value={text(values.versand)}
            onChange={(versand) => commit({ versand })}
          />
        </div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="storno"
            label="Wie laufen Korrektur und Storno?"
            value={text(values.storno)}
            onChange={(storno) => commit({ storno })}
          />
        </div>
      </div>
    );
  }

  if (questionId === "F01") {
    const systems = (values.schrittSystem ?? {}) as Record<string, string>;
    const proofs = (values.schrittNachweis ?? {}) as Record<string, string>;
    return (
      <div className="intake-table-wrap">
        <table className="intake-table">
          <thead>
            <tr>
              <th scope="col">Schritt</th>
              <th scope="col">Person oder Rolle</th>
              <th scope="col">System</th>
              <th scope="col">Nachweis</th>
            </tr>
          </thead>
          <tbody>
            {FREIGABE_SCHRITTE.map((step) => (
              <tr key={step.key}>
                <th scope="row">{step.schritt}</th>
                <td>
                  <input
                    aria-label={`${step.schritt}: Person oder Rolle`}
                    placeholder={fieldCopy("F01", step.key).placeholder}
                    aria-describedby={fieldHelpId("F01", step.key)}
                    aria-invalid={freitextTooLong(text(values[step.key])) || undefined}
                    value={text(values[step.key])}
                    onChange={(event) => commit({ [step.key]: event.target.value })}
                  />
                  <IntakeFieldHelp id={fieldHelpId("F01", step.key)} text={fieldCopy("F01", step.key).help} />
                  <AngabenVorschlagBox
                    questionId="F01"
                    fieldKey={step.key}
                    value={text(values[step.key])}
                    rewrite={(draft, next) => saveQuestion(draft, "F01", { [step.key]: next })}
                  />
                  <FreitextAlert value={text(values[step.key])} />
                </td>
                <td>
                  <input
                    aria-label={`${step.schritt}: System`}
                    placeholder={fieldCopy("F01", "schrittSystem").placeholder}
                    aria-describedby={`${fieldHelpId("F01", "schrittSystem")}-${step.key}`}
                    aria-invalid={freitextTooLong(text(systems[step.key])) || undefined}
                    value={text(systems[step.key])}
                    onChange={(event) =>
                      commit({ schrittSystem: { ...systems, [step.key]: event.target.value } })
                    }
                  />
                  <IntakeFieldHelp id={`${fieldHelpId("F01", "schrittSystem")}-${step.key}`} text={fieldCopy("F01", "schrittSystem").help} />
                  <FreitextAlert value={text(systems[step.key])} />
                </td>
                <td>
                  <input
                    aria-label={`${step.schritt}: Nachweis`}
                    placeholder={fieldCopy("F01", "schrittNachweis").placeholder}
                    aria-describedby={`${fieldHelpId("F01", "schrittNachweis")}-${step.key}`}
                    aria-invalid={freitextTooLong(text(proofs[step.key])) || undefined}
                    value={text(proofs[step.key])}
                    onChange={(event) =>
                      commit({ schrittNachweis: { ...proofs, [step.key]: event.target.value } })
                    }
                  />
                  <IntakeFieldHelp id={`${fieldHelpId("F01", "schrittNachweis")}-${step.key}`} text={fieldCopy("F01", "schrittNachweis").help} />
                  <FreitextAlert value={text(proofs[step.key])} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (questionId === "F05") {
    const gate = text(values.kanzleiBeteiligt);
    return (
      <div>
        <div className="field">
          <span className="hint">Ist eine Kanzlei am Belegweg beteiligt?</span>
          <Chips
            options={["ja", "nein", "unbekannt"]}
            value={gate ? [gate] : []}
            labelOf={(option) => (option === "unbekannt" ? "weiß ich nicht" : optionLabel("kanzlei", option))}
            onChange={(next) =>
              commit({ kanzleiBeteiligt: next[0] ?? "" }, next[0] === "ja" ? "open" : "derive")
            }
          />
        </div>
        {gate === "nein" ? <p className="hint">Dann entfallen die Fragen zur Kanzlei.</p> : null}
        {/* „Welche Kanzlei?“ erscheint bei „ja“ wie bisher und sonst, sobald ein Name gespeichert ist. */}
        {gate !== "ja" && text(values.kanzleiName).trim() ? (
          <div className="field">
            <TextField
          questionId={questionId}
          fieldKey="kanzleiName"
              label="Welche Kanzlei?"
              value={text(values.kanzleiName)}
              onChange={(kanzleiName) => commit({ kanzleiName })}
            />
          </div>
        ) : null}
        {gate === "ja" ? (
          <>
            <div className="field">
              <TextField
          questionId={questionId}
          fieldKey="kanzleiName"
                label="Welche Kanzlei?"
                value={text(values.kanzleiName)}
                onChange={(kanzleiName) => commit({ kanzleiName })}
              />
            </div>
            <div className="field">
              <span className="hint">Welche Aufgaben übernimmt sie?</span>
              <Chips
                options={KANZLEI_AUFGABEN}
                value={list(values.aufgaben)}
                multi
                onChange={(aufgaben) => commit({ aufgaben })}
              />
            </div>
            {list(values.aufgaben).includes("Sonstiges") ? (
              <div className="field">
                <TextField
          questionId={questionId}
          fieldKey="aufgabenFrei"
                  label="Welche weitere Aufgabe?"
                  value={text(values.aufgabenFrei)}
                  onChange={(aufgabenFrei) => commit({ aufgabenFrei })}
                />
              </div>
            ) : null}
            <div className="field">
              <span className="hint">Liegt die Vereinbarung vor?</span>
              <Chips
                options={["ja", "nein", "unbekannt"]}
                value={text(values.nachweisVorhanden) ? [text(values.nachweisVorhanden)] : []}
                labelOf={(option) => optionLabel("nachweisVorhanden", option)}
                onChange={(next) => commit({ nachweisVorhanden: next[0] ?? "" })}
              />
            </div>
          </>
        ) : null}
      </div>
    );
  }

  if (questionId === "G01") {
    const scope = list(answers.katalog?.A02?.values?.belegartenScope);
    const stored = rowsOf(values.ablageJeArt);
    const suggested = (scope.length ? scope : ["Belege"]).map((art) => ({ art, ort: "", suche: "" }));
    const table = stored.length ? stored : suggested;
    return (
      <div>
        {table.map((row, index) => {
          const missing = invalidCards?.[index]?.missing;
          return (
          <CardFrame key={`ablage-${index}`} questionId={questionId} index={index} invalidCards={invalidCards}>
            {table.length > 1 ? (
              <div className="system-card-head">
                <p className="prose">Belegart {index + 1}</p>
                <RemoveCardButton
                  label={`Belegart ${index + 1} entfernen`}
                  onRemove={() => commit({ ablageJeArt: table.filter((_, cardIndex) => cardIndex !== index) })}
                />
              </div>
            ) : null}
            <div className="field">
              <TextField
          questionId={questionId}
          fieldKey="art"
                label="Belegart oder Belegweg"
                value={text(row.art)}
                onChange={(art) => {
                  const copy = table.map((item) => ({ ...item }));
                  copy[index] = markEdited(copy[index], { art });
                  commit({ ablageJeArt: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "ort")}>
              <TextField
          questionId={questionId}
          fieldKey="ort"
                label="Ablageort"
                value={text(row.ort)}
                onChange={(ort) => {
                  const copy = table.map((item) => ({ ...item }));
                  copy[index] = markEdited(copy[index], { ort });
                  commit({ ablageJeArt: copy });
                }}
                rewrite={(draft, nextOrt) => {
                  const values = draft.katalog?.G01?.values ?? {};
                  const existing = rowsOf(values.ablageJeArt);
                  const base = existing.length ? existing : table;
                  const copy = base.map((item, cardIndex) => ({ ...item }));
                  const current = copy[index] ?? { art: "", ort: "", suche: "" };
                  copy[index] = markEdited(current, { ort: nextOrt });
                  return saveQuestion(draft, "G01", { ablageJeArt: copy });
                }}
              />
            </div>
            <div className={fieldClass(missing, "suche")}>
              <TextField
          questionId={questionId}
          fieldKey="suche"
                label="Woran findet man den Beleg?"
                value={text(row.suche)}
                onChange={(suche) => {
                  const copy = table.map((item) => ({ ...item }));
                  copy[index] = markEdited(copy[index], { suche });
                  commit({ ablageJeArt: copy });
                }}
              />
            </div>
          </CardFrame>
          );
        })}
        <button
          type="button"
          className="btn ghost"
          onClick={() => commit({ ablageJeArt: [...table, { art: "", ort: "", suche: "" }] })}
        >
          Weitere Belegart
        </button>
      </div>
    );
  }

  if (questionId === "G02") {
    const stored = rowsOf(values.zugriffRollen);
    const kanzlei = text(answers.katalog?.F05?.values?.kanzleiBeteiligt) === "ja";
    const roles = kanzlei ? [...ZUGRIFF_ROLLEN, "Kanzlei"] : [...ZUGRIFF_ROLLEN];
    function rechteFor(rolle: string): string[] {
      const found = stored.find((row) => text(row.rolle) === rolle);
      return list(found?.rechte);
    }
    return (
      <div>
        {roles.map((rolle) => (
          <div className="field" key={rolle}>
            <span className="hint">{rolle}</span>
            <Chips
              options={ZUGRIFF_RECHTE}
              value={rechteFor(rolle)}
              multi
              onChange={(rechte) => {
                const rest = stored.filter((row) => text(row.rolle) !== rolle);
                commit({ zugriffRollen: [...rest, { rolle, rechte }] });
              }}
            />
          </div>
        ))}
        <div className="field">
          <span className="hint">Gibt es eine Liste der Zugriffsrechte?</span>
          <Chips
            options={["ja", "nein", "unbekannt"]}
            value={text(values.berechtigungslisteVorhanden) ? [text(values.berechtigungslisteVorhanden)] : []}
            labelOf={(option) => optionLabel("berechtigungslisteVorhanden", option)}
            onChange={(next) => commit({ berechtigungslisteVorhanden: next[0] ?? "" })}
          />
        </div>
      </div>
    );
  }

  if (questionId === "G06") {
    const chosen = list(values.sicherung);
    return (
      <div>
        <InfoNote
          label="Sicherung und Prüfung"
          text="„Der Anbieter sichert“ beschreibt, was der Betreiber zusagt. „Rücksicherung oder Export geprüft“ heißt, der Betrieb hat selbst probiert, ob Daten zurückkommen oder exportiert werden können. Beides kann zutreffen."
        />
        <div className="field">
          <Chips
            options={SICHERUNG_OPTIONS}
            value={chosen}
            multi
            onChange={(next) => {
              const turnedUnknown = next.includes("weiß ich nicht") && !chosen.includes("weiß ich nicht");
              commit({
                sicherung: turnedUnknown ? ["weiß ich nicht"] : next.filter((item) => item !== "weiß ich nicht"),
              });
            }}
          />
        </div>
      </div>
    );
  }

  if (questionId === "H01") {
    const controls = rowsOf(values.kontrollen);
    const keine = values.keineKontrolle === true;
    const selected = keine
      ? [KEINE_REGELMAESSIGE_KONTROLLE]
      : controls.map((row) => text(row.name)).filter(Boolean);
    const options = [KEINE_REGELMAESSIGE_KONTROLLE, ...TYPISCHE_KONTROLLEN] as string[];
    for (const name of selected) if (!options.includes(name)) options.push(name);
    return (
      <div>
        <p className="hint">{KONTROLLEN_HINWEIS}</p>
        <div className="field">
          <span className="hint">Welche Kontrollen gibt es?</span>
          <Chips
            options={options}
            value={selected}
            multi
            onChange={(next) => {
              const added = next.filter((name) => !selected.includes(name));
              if (added.includes(KEINE_REGELMAESSIGE_KONTROLLE)) {
                commit({ kontrollen: [], keineKontrolle: true });
                return;
              }
              const names = next.filter((name) => name !== KEINE_REGELMAESSIGE_KONTROLLE);
              const kept = controls.filter((row) => names.includes(text(row.name)));
              const addedRows = names
                .filter((name) => !selected.includes(name))
                .map((name) => ({ name, turnusWahl: "", turnusFrei: "", wer: "", nachweis: "" }));
              commit({ kontrollen: [...kept, ...addedRows], keineKontrolle: false });
            }}
          />
        </div>
        {keine
          ? null
          : controls.map((row, index) => {
          const choice =
            text(row.turnusWahl) ||
            ((KONTROLL_TURNUS as readonly string[]).includes(text(row.turnus)) ? text(row.turnus) : "");
          return (
            <div className="system-card" key={`kontrolle-${text(row.name)}`}>
              <p className="prose">{text(row.name)}</p>
              <div className="field">
                <span className="hint">Wie oft?</span>
                <Chips
                  options={KONTROLL_TURNUS}
                  value={choice ? [choice] : []}
                  onChange={(next) => {
                    const copy = controls.map((item) => ({ ...item }));
                    copy[index] = { ...copy[index], turnusWahl: next[0] ?? "" };
                    commit({ kontrollen: copy });
                  }}
                />
                {choice === "anders" ? (
                  <TextField
          questionId={questionId}
          fieldKey="kontrollen.turnusFrei"
                    label="Welcher Turnus?"
                    value={text(row.turnusFrei)}
                    onChange={(turnusFrei) => {
                      const copy = controls.map((item) => ({ ...item }));
                      copy[index] = { ...copy[index], turnusFrei };
                      commit({ kontrollen: copy });
                    }}
                  />
                ) : null}
              </div>
              <div className="field">
                <TextField
          questionId={questionId}
          fieldKey="kontrollen.wer"
                  label="Wer führt sie aus?"
                  value={text(row.wer)}
                  onChange={(wer) => {
                    const copy = controls.map((item) => ({ ...item }));
                    copy[index] = { ...copy[index], wer };
                    commit({ kontrollen: copy });
                  }}
                />
              </div>
              <div className="field">
                <TextField
          questionId={questionId}
          fieldKey="kontrollen.nachweis"
                  label="Woran ist sie erkennbar?"
                  value={text(row.nachweis)}
                  onChange={(nachweis) => {
                    const copy = controls.map((item) => ({ ...item }));
                    copy[index] = { ...copy[index], nachweis };
                    commit({ kontrollen: copy });
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (questionId === "H04") {
    const stand = text(values.status);
    return (
      <div>
        <div className="field">
          <Chips
            options={["bestaetigt", "nie", "unbekannt"]}
            value={stand ? [stand] : []}
            labelOf={(option) =>
              option === "bestaetigt" ? "getestet" : option === "nie" ? "noch nie" : "weiß ich nicht"
            }
            onChange={(next) => commit({ status: next[0] ?? "" }, "derive")}
          />
        </div>
        {stand === "bestaetigt" ? (
          <>
            <div className="field">
              <label>
                Datum der Prüfung
                <input
                  type="date"
                  value={text(values.datum)}
                  onChange={(event) => commit({ datum: event.target.value })}
                />
              </label>
            </div>
            <div className="field">
              <label>
                Ergebnis
                <textarea
                  value={text(values.ergebnis)}
                  placeholder={fieldCopy("H04", "ergebnis").placeholder}
                  aria-describedby={fieldHelpId("H04", "ergebnis")}
                  aria-invalid={freitextTooLong(text(values.ergebnis)) || undefined}
                  onChange={(event) => commit({ ergebnis: event.target.value })}
                />
                <IntakeFieldHelp id={fieldHelpId("H04", "ergebnis")} text={fieldCopy("H04", "ergebnis").help} />
                <FreitextAlert value={text(values.ergebnis)} />
              </label>
            </div>
          </>
        ) : null}
      </div>
    );
  }

  if (questionId === "I01") {
    return (
      <div>
        <div className="field">
          <TextField
          questionId={questionId}
          fieldKey="pfleger"
            label="Wer pflegt die Dokumentation?"
            value={text(values.pfleger)}
            onChange={(pfleger) => commit({ pfleger })}
          />
        </div>
        <div className="field">
          <span className="hint">Wann entsteht eine neue Fassung?</span>
          <Chips
            options={AENDERUNGSANLAESSE}
            value={list(values.ausloeserAuswahl)}
            multi
            onChange={(ausloeserAuswahl) => commit({ ausloeserAuswahl })}
          />
        </div>
        {list(values.ausloeserAuswahl).includes("Sonstiges") ? (
          <div className="field">
            <TextField
          questionId={questionId}
          fieldKey="ausloeserFrei"
              label="Welcher weitere Anlass?"
              value={text(values.ausloeserFrei)}
              onChange={(ausloeserFrei) => commit({ ausloeserFrei })}
            />
          </div>
        ) : null}
      </div>
    );
  }

  if (questionId === "I02") {
    const stored = rowsOf(values.anlagen);
    function standOf(name: string): string {
      return text(stored.find((row) => text(row.name) === name)?.status);
    }
    return (
      <div>
        {ANLAGEN_CHECKLISTE.map((name) => (
          <div className="field" key={name}>
            <span className="hint">{name}</span>
            <StandChips
              value={standOf(name)}
              onChange={(status) => {
                const extras = stored.filter(
                  (row) => !(ANLAGEN_CHECKLISTE as readonly string[]).includes(text(row.name)),
                );
                const checklist = ANLAGEN_CHECKLISTE.map((item) => ({
                  name: item,
                  status: item === name ? status : standOf(item),
                }));
                commit({ anlagen: [...checklist, ...extras] });
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  return null;
}

export const P1_QUESTION_IDS = new Set([
  "B01",
  "B04",
  "B05",
  "C02",
  "C03",
  "D01",
  "E02",
  "E03",
  "E05",
  "F01",
  "F05",
  "G01",
  "G02",
  "G06",
  "H01",
  "H04",
  "I01",
  "I02",
]);

export function ProcessStatus({
  questionId,
  prompt,
  answers,
  onChange,
  issue = "",
  allowEntfaellt = false,
  suggestionPrompt = "",
  suggestionOpen = false,
  suggestionFieldKeys,
  onAdjust,
}: {
  questionId: string;
  prompt: string;
  answers: IntakeAnswers;
  onChange: (next: IntakeAnswers) => void;
  issue?: string;
  allowEntfaellt?: boolean;
  suggestionPrompt?: string;
  suggestionOpen?: boolean;
  suggestionFieldKeys?: readonly string[];
  onAdjust?: () => void;
}) {
  const entry = answers.katalog?.[questionId];
  const values = entry?.values ?? {};
  const showChoice = statusChoiceVisible(questionId, values);
  const showMeta = entry?.status === "geplant" || entry?.status === "unbekannt";
  const chips: CatalogStatus[] = allowEntfaellt
    ? [...PROCESS_STATUSES, "nicht_zutreffend"]
    : [...PROCESS_STATUSES];
  if (!showChoice && !showMeta && !(allowEntfaellt && storedEntfaelltStatus(entry?.status))) return null;
  return (
    <div className={issue ? "field field-invalid" : "field"} id={`angabe-${questionId}-status`}>
      {showChoice ? (
        <>
          <div
            className="chips"
            id={`${questionId}-status`}
            tabIndex={-1}
            role="group"
            aria-label={`Stand: ${prompt}`}
          >
            {chips.map((status) => {
              const active =
                status === "nicht_zutreffend"
                  ? storedEntfaelltStatus(entry?.status)
                  : entry?.status === status;
              return (
                <button
                  key={status}
                  type="button"
                  className={active ? "chip on" : "chip"}
                  aria-pressed={active}
                  onClick={() => {
                    if (active) {
                      onChange(clearCatalogStatus(answers, questionId));
                      return;
                    }
                    if (status === "bestaetigt" && unconfirmedSuggestionKeys(entry, suggestionFieldKeys).length) {
                      onChange(askVorschlag(answers, questionId, suggestionFieldKeys));
                      return;
                    }
                    if (status === "nicht_zutreffend") {
                      const withStatus = setCatalogStatus(answers, questionId, status);
                      const reason = withStatus.katalog?.[questionId]?.reason?.trim();
                      onChange(reason ? withStatus : setCatalogReason(withStatus, questionId, ENTFAELLT_GRUND));
                      return;
                    }
                    onChange(setCatalogStatus(answers, questionId, status));
                  }}
                >
                  {status === "nicht_zutreffend" ? ENTFAELLT_CHIP : statusLabel(status)}
                </button>
              );
            })}
          </div>
          {suggestionOpen ? (
            <div className="field">
              <p className="hint">{suggestionPrompt}</p>
              <div className="chips">
                <button type="button" className="chip" onClick={() => onChange(confirmVorschlag(answers, questionId))}>
                  {VORSCHLAG_JA}
                </button>
                <button type="button" className="chip" onClick={() => onAdjust?.()}>
                  {VORSCHLAG_ANPASSEN}
                </button>
              </div>
            </div>
          ) : null}
          {allowEntfaellt && storedEntfaelltStatus(entry?.status) ? (
            <>
              <label htmlFor={`${questionId}-grund`}>Begründung (optional)</label>
              <textarea
                id={`${questionId}-grund`}
                placeholder={fieldCopy("meta", "reason").placeholder}
                aria-describedby={`${fieldHelpId("meta", "reason")}-${questionId}`}
                value={entry?.reason ?? ""}
                onChange={(event) => onChange(setCatalogReason(answers, questionId, event.target.value))}
              />
              <IntakeFieldHelp id={`${fieldHelpId("meta", "reason")}-${questionId}`} text={fieldCopy("meta", "reason").help} />
            </>
          ) : null}
          {entry?.status === "geplant" ? (
            <p className="hint">
              Dieser Ablauf ist vorgesehen, aber noch nicht die heutige Praxis. Er erscheint nicht als
              bereits gelebter Prozess.
            </p>
          ) : null}
        </>
      ) : null}
      {issue ? (
        <p className="field-error" role="alert">
          {issue}
        </p>
      ) : null}
      {showMeta ? (
        <>
          <label htmlFor={`${questionId}-wer`}>Verantwortung</label>
          <input
            id={`${questionId}-wer`}
            placeholder={fieldCopy("meta", "responsible").placeholder}
            aria-describedby={`${fieldHelpId("meta", "responsible")}-${questionId}`}
            value={entry?.responsible ?? ""}
            aria-invalid={freitextTooLong(entry?.responsible ?? "") || undefined}
            onChange={(event) =>
              onChange(setCatalogMeta(answers, questionId, { responsible: event.target.value }))
            }
          />
          <IntakeFieldHelp id={`${fieldHelpId("meta", "responsible")}-${questionId}`} text={fieldCopy("meta", "responsible").help} />
          <FreitextAlert value={entry?.responsible ?? ""} />
          <label htmlFor={`${questionId}-bis`}>Datum</label>
          <input
            id={`${questionId}-bis`}
            type="date"
            value={entry?.date ?? ""}
            onChange={(event) =>
              onChange(setCatalogMeta(answers, questionId, { date: event.target.value }))
            }
          />
        </>
      ) : null}
    </div>
  );
}
