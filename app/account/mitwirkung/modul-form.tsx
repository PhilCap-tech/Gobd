"use client";

import { useMemo, useState } from "react";
import { IntakeQuestionnaire } from "@/components/intake-questionnaire";
import type { FirmFacts } from "@/lib/intake-catalog";
import { draftRevision, type IntakeDraft } from "@/lib/intake-draft-shared";
import {
  draftConflictCopy,
} from "@/lib/membership-copy";
import { setModulEintrag } from "@/lib/module/status";
import type { IntakeAnswers } from "@/lib/types";
import { measurePageHints } from "@/lib/measure-client";
import { ModulSeitenLeiste } from "@/components/modul-seiten-leiste";
import { CATALOG_STEPS } from "@/lib/intake-catalog";
import { MODUL_FOOTER_GESPEICHERT, MODUL_FOOTER_SPEICHERN, MODUL_FOOTER_UEBERSICHT } from "@/lib/modul-footer";

export function MitwirkungModulForm({
  draftKey,
  ownerEmail,
  entityId,
  moduleId,
  step,
  initialAnswers,
  initialRevision,
  initialUpdatedAt,
  firm,
}: {
  draftKey: string;
  ownerEmail: string;
  entityId: string;
  moduleId: string;
  step: number;
  initialAnswers: IntakeAnswers;
  initialRevision: number;
  initialUpdatedAt: string;
  firm: FirmFacts;
}) {
  const [answers, setAnswers] = useState(initialAnswers);
  const [revision, setRevision] = useState(initialRevision);
  const [updatedAt, setUpdatedAt] = useState(initialUpdatedAt);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Unterseiten desselben Moduls (z. B. Modul 1). Alle Seiten liegen in denselben Antworten.
  const [seite, setSeite] = useState(step);
  const seiten = CATALOG_STEPS.map((item, index) => ({ item, index }))
    .filter(({ item }) => item.when?.modul?.[0] === moduleId)
    .map(({ index }) => index);

  const shown = useMemo(() => {
    if (!answers.module) return answers;
    const current = answers.module.status?.[moduleId];
    return setModulEintrag(answers, moduleId, { ...current, status: "tool" });
  }, [answers, moduleId]);

  /** true: Server hat den Stand. Ohne Eingabe kein PUT. */
  async function save(): Promise<boolean> {
    if (pending) return false;
    if (!dirty) return true;
    setError("");
    setNotice("");
    setPending(true);
    const nextRevision = Math.max(revision, 0) + 1;
    try {
      const response = await fetch("/api/intake/draft", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftKey,
          email: ownerEmail,
          entityId,
          modus: "gesamt",
          step,
          answers,
          revision: nextRevision,
          clientUpdatedAt: updatedAt,
          ...measurePageHints(),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        updatedBy?: string;
        draft?: IntakeDraft;
      };
      if (response.status === 409 && data.draft?.answers) {
        setAnswers(data.draft.answers);
        setRevision(draftRevision(data.draft));
        setUpdatedAt(data.draft.updatedAt ?? "");
        setError(draftConflictCopy(data.updatedBy || data.draft.updatedBy || ""));
        return false;
      }
      if (!response.ok) {
        setError(
          data.error?.trim() ||
            "Der Entwurf konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
        );
        return false;
      }
      if (data.draft?.answers) {
        setAnswers(data.draft.answers);
        setRevision(draftRevision(data.draft));
        setUpdatedAt(data.draft.updatedAt ?? "");
      } else {
        setRevision(nextRevision);
      }
      setDirty(false);
      return true;
    } catch {
      setError("Die Verbindung ist abgebrochen. Bitte versuchen Sie es erneut.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function speichern() {
    if (await save()) {
      setNotice(MODUL_FOOTER_GESPEICHERT);
      window.setTimeout(() => setNotice(""), 2500);
    }
  }

  async function zurUebersicht() {
    if (await save()) window.location.assign(`/account/mitwirkung/${entityId}`);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void speichern();
      }}
    >
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="banner ok" role="status">
          {notice}
        </p>
      ) : null}
      <ModulSeitenLeiste seiten={seiten} aktuell={seite} onSeite={(next) => seiten.includes(next) && setSeite(next)} />
      <IntakeQuestionnaire
        step={seite}
        answers={shown}
        onChange={(next) => {
          setDirty(true);
          setAnswers((current) => ({ ...current, katalog: next.katalog }));
        }}
        firm={firm}
      />
      <div className="actions" style={{ marginTop: 16 }}>
        <button
          className="btn ghost"
          type="button"
          data-modul-footer="uebersicht"
          disabled={pending}
          onClick={() => void zurUebersicht()}
        >
          {MODUL_FOOTER_UEBERSICHT}
        </button>
        <button className="btn" type="submit" data-modul-footer="speichern" disabled={pending}>
          {pending ? "Bitte warten…" : MODUL_FOOTER_SPEICHERN}
        </button>
      </div>
    </form>
  );
}
