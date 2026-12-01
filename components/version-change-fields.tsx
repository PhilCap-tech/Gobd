"use client";

import { useSyncExternalStore } from "react";
import { IntakeFieldHelp } from "@/components/intake-field-help";
import { dateSinceDisplayValue, dateSinceOfferVisible, fieldCopy, fieldHelpId, validFromCompletionHint } from "@/lib/intake-field-copy";
import { berlinTodayIso, isIsoDate, VALID_FROM_PAST_HINT } from "@/lib/versioning";
export type VersionChangeDraft = {
  validFrom: string;
  validTo: string;
  changeSummary: string;
  changedBy: string;
  validFromCleared?: boolean;
  validFromPastConfirmed?: boolean;
};

export function VersionChangeFields({
  value,
  onChange,
  summaryRequired = false,
  idPrefix = "version",
}: {
  value: VersionChangeDraft;
  onChange: (next: VersionChangeDraft) => void;
  summaryRequired?: boolean;
  idPrefix?: string;
}) {
  const fromId = `${idPrefix}-valid-from`;
  const toId = `${idPrefix}-valid-to`;
  const summaryId = `${idPrefix}-change-summary`;
  const whoId = `${idPrefix}-changed-by`;

  function patch(partial: Partial<VersionChangeDraft>) {
    onChange({ ...value, ...partial });
  }

  return (
    <fieldset className="version-change">
      <legend>Gültigkeit und Änderung</legend>
      <p className="field-hint">
        Gültig ab darf in der Vergangenheit oder Zukunft liegen. Bleibt Gültig
        bis leer, endet die vorherige Fassung am Tag vor diesem Datum.
      </p>
      <ValidFromField id={fromId} value={value} onPatch={patch} summaryRequired={summaryRequired} />
      <div className="field">
        <label htmlFor={toId}>Gültig bis (optional)</label>
        <input
          id={toId}
          type="date"
          value={value.validTo}
          onChange={(event) => patch({ validTo: event.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor={summaryId}>Kurz-Changelog</label>
        <textarea
          id={summaryId}
          required={summaryRequired}
          placeholder={
            summaryRequired
              ? fieldCopy("version", "changeSummary").placeholder
              : "Erstfassung, falls leer"
          }
          aria-describedby={fieldHelpId("version", "changeSummary")}
          value={value.changeSummary}
          onChange={(event) => patch({ changeSummary: event.target.value })}
        />
        <IntakeFieldHelp id={fieldHelpId("version", "changeSummary")} text={fieldCopy("version", "changeSummary").help} />
      </div>
      <div className="field">
        <label htmlFor={whoId}>Wer</label>
        <input
          id={whoId}
          type="text"
          autoComplete="name"
          placeholder={fieldCopy("version", "changedBy").placeholder}
          aria-describedby={fieldHelpId("version", "changedBy")}
          value={value.changedBy}
          onChange={(event) => patch({ changedBy: event.target.value })}
        />
        <IntakeFieldHelp id={fieldHelpId("version", "changedBy")} text={fieldCopy("version", "changedBy").help} />
      </div>
    </fieldset>
  );
}

const subscribeNever = () => () => {};

function useClientReady() {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

function ValidFromField({
  id,
  value,
  onPatch,
  summaryRequired = false,
}: {
  id: string;
  value: VersionChangeDraft;
  onPatch: (partial: Partial<VersionChangeDraft>) => void;
  summaryRequired?: boolean;
}) {
  const mounted = useClientReady();
  const cleared = Boolean(value.validFromCleared);
  const display = dateSinceDisplayValue(value.validFrom, cleared, mounted);
  const showHint = dateSinceOfferVisible(value.validFrom);
  const hintId = `${id}-datums-hinweis`;
  const hint = validFromCompletionHint(summaryRequired);
  const past = isIsoDate(value.validFrom) && value.validFrom < berlinTodayIso();
  return (
    <div className="field">
      <label htmlFor={id}>Gültig ab</label>
      <input
        id={id}
        type="date"
        aria-describedby={showHint ? hintId : undefined}
        value={display}
        onChange={(event) => {
          const next = event.target.value;
          onPatch(
            next
              ? { validFrom: next, validFromCleared: false, validFromPastConfirmed: false }
              : { validFrom: "", validFromCleared: true, validFromPastConfirmed: false },
          );
        }}
      />
      {showHint ? <p id={hintId} className="hint">{hint}</p> : null}
      {showHint ? (
        <button type="button" className="btn ghost" onClick={() => onPatch({ validFrom: berlinTodayIso(), validFromCleared: false, validFromPastConfirmed: false })}>
          Übernehmen
        </button>
      ) : null}
      {past ? (
        <label className="check">
          <input
            type="checkbox"
            checked={Boolean(value.validFromPastConfirmed)}
            onChange={(event) => onPatch({ validFromPastConfirmed: event.target.checked })}
          />
          <span>{VALID_FROM_PAST_HINT}</span>
        </label>
      ) : null}
    </div>
  );
}
