/** Warte-Tab nach der Link-Anforderung: leichtes Nachfragen, ob die Anmeldung geklappt hat. */
export const LOGIN_WAIT_POLL_MS = 5_000;
export const LOGIN_WAIT_POLL_WINDOW_MS = 10 * 60 * 1000;

/** Takt-Abfrage nur sichtbar und nur im 10-Minuten-Fenster. Danach fragt der Tab bei Fokus. */
export function loginWaitShouldPoll(input: { startedAt: number; now: number; visible: boolean }): boolean {
  if (!input.visible) return false;
  return input.now - input.startedAt < LOGIN_WAIT_POLL_WINDOW_MS;
}

/** Query-Merker am Login-Ziel: Die Anmeldung kam aus dem Gast-Fragebogen. */
export const GUEST_FLOW_NEXT_PARAM = "gast";

/** Ziel für Anmeldelinks aus dem Gast-Fragebogen. */
export function guestFlowLoginNext(path: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${GUEST_FLOW_NEXT_PARAM}=1`;
}

/**
 * Hinweis nach der Anmeldung: Der Login kam aus dem Gast-Fragebogen, aber in
 * diesem Browser liegt kein Gast-Entwurf. Dann liegen die Angaben vermutlich
 * in einem anderen Browser.
 */
export function guestAnswersLikelyElsewhere(input: { cameFromGuestFlow: boolean; localGuestDraft: boolean }): boolean {
  return input.cameFromGuestFlow && !input.localGuestDraft;
}

export const GUEST_ELSEWHERE_HINT =
  "Sie haben als Gast begonnen, in diesem Browser finden wir aber keine Gast-Angaben. Vermutlich liegen sie in dem Browser, in dem Sie den Fragebogen begonnen haben. Öffnen Sie den Fragebogen bitte in jenem Browser und melden Sie sich dort erneut an; dann übernehmen wir die Angaben in Ihr Konto.";
