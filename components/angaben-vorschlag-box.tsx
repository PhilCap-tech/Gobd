"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  ANGABEN_GEAENDERT,
  ANGABEN_UEBERNEHMEN,
  ANGABEN_VERWERFEN,
  ANGABEN_VORSCHLAG_MARKE,
  computeAngabenVorschlag,
  uebernehmeAngabenVorschlag,
  verwerfeAngabenVorschlag,
} from "@/lib/angaben-vorschlaege";
import type { IntakeAnswers } from "@/lib/types";

type AngabenVorschlagContextValue = {
  answers: IntakeAnswers;
  onAnswersChange: (next: IntakeAnswers) => void;
};

const AngabenVorschlagContext = createContext<AngabenVorschlagContextValue | null>(null);

export function AngabenVorschlagProvider({
  answers,
  onAnswersChange,
  children,
}: AngabenVorschlagContextValue & { children: ReactNode }) {
  return (
    <AngabenVorschlagContext.Provider value={{ answers, onAnswersChange }}>
      {children}
    </AngabenVorschlagContext.Provider>
  );
}

export function useAngabenVorschlagContext(): AngabenVorschlagContextValue | null {
  return useContext(AngabenVorschlagContext);
}

export function AngabenVorschlagBox({
  questionId,
  fieldKey,
  value,
  rewrite,
  answers: answersProp,
  onAnswersChange: onAnswersChangeProp,
}: {
  questionId: string;
  fieldKey: string;
  value: unknown;
  rewrite?: (answers: IntakeAnswers, text: string) => IntakeAnswers;
  answers?: IntakeAnswers;
  onAnswersChange?: (next: IntakeAnswers) => void;
}) {
  const ctx = useAngabenVorschlagContext();
  const answers = answersProp ?? ctx?.answers;
  const onAnswersChange = onAnswersChangeProp ?? ctx?.onAnswersChange;
  if (!answers || !onAnswersChange) return null;
  const vorschlag = computeAngabenVorschlag(answers, questionId, fieldKey, value);
  if (!vorschlag) return null;
  const geaendert = vorschlag.modus === "geaendert";
  return (
    <div
      className={geaendert ? "angaben-vorschlag angaben-vorschlag-geaendert" : "angaben-vorschlag"}
      data-angaben-vorschlag={`${questionId}-${fieldKey}`}
      data-modus={vorschlag.modus}
    >
      <p className="angaben-vorschlag-kicker">{geaendert ? ANGABEN_GEAENDERT : ANGABEN_VORSCHLAG_MARKE}</p>
      <p className="angaben-vorschlag-text">{vorschlag.text}</p>
      <div className="angaben-vorschlag-actions">
        <button
          type="button"
          className="btn"
          onClick={() =>
            onAnswersChange(uebernehmeAngabenVorschlag(answers, questionId, fieldKey, vorschlag.text, rewrite))
          }
        >
          {ANGABEN_UEBERNEHMEN}
        </button>
        {geaendert ? null : (
          <button
            type="button"
            className="btn ghost"
            onClick={() => onAnswersChange(verwerfeAngabenVorschlag(answers, questionId, fieldKey, vorschlag.text))}
          >
            {ANGABEN_VERWERFEN}
          </button>
        )}
      </div>
    </div>
  );
}
