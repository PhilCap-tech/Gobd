import { IntakeFieldHelp } from "@/components/intake-field-help";
import { fieldCopy, fieldHelpId } from "@/lib/intake-field-copy";
export type VersionChangeDraft = {
  validFrom: string;
  validTo: string;
  changeSummary: string;
  changedBy: string;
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
      <div className="field">
        <label htmlFor={fromId}>Gültig ab</label>
        <input
          id={fromId}
          type="date"
          required
          value={value.validFrom}
          onChange={(event) => patch({ validFrom: event.target.value })}
        />
      </div>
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
