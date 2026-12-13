/**
 * Hinweis unter der Modulüberschrift im Fragebogen (Philip 13.12.): nur noch ein Satz, ohne Link.
 * Einladen und Module zuweisen gibt es nur im Konto auf der Firmenseite unter „Mitwirkende“.
 * Nur sichtbar mit PRICING_MODEL=v2 (Build-Zeit, next.config `env`); Legacy unverändert.
 */
export const INTAKE_QUESTION_HINT =
  "Wissen Sie das nicht genau? Kein Problem. Füllen Sie aus, was Sie wissen. Offene Punkte können Sie später in Ihrem Konto unter „Mitwirkende“ einer Person zuweisen.";

export function intakeQuestionHintEnabled(): boolean {
  return process.env.GOBD_PRICING_NEW_MODEL === "1";
}

export function IntakeQuestionHint() {
  if (!intakeQuestionHintEnabled()) return null;
  return <p className="hint intake-question-hint">{INTAKE_QUESTION_HINT}</p>;
}
