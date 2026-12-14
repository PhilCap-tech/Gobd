/** Texte rund um den Anmeldecode. Sie-Form, keine Zeitversprechen außer den festen Gültigkeiten. */

export const LOGIN_CODE_HEADING = "Mit Code anmelden";

export const LOGIN_CODE_LEAD =
  "In der Anmeldemail steht ein sechsstelliger Code. Er funktioniert in jedem Browser, auch wenn Ihr Mailprogramm den Link schon geöffnet hat.";

export const LOGIN_CODE_HINT =
  "Der Code gilt wie der Link 24 Stunden und lässt sich einmal verwenden. Nach mehreren falschen Eingaben sperrt er sich. Fordern Sie dann einen neuen Link mit Code an.";

export const LOGIN_CODE_SUBMIT_LABEL = "Mit Code anmelden";

export const LOGIN_CODE_FAILED_NOTICE =
  "Dieser Code passt nicht oder lässt sich nicht mehr verwenden. Prüfen Sie die Eingabe oder fordern Sie einen neuen Link mit Code an.";

export const LOGIN_CODE_LIMITED_NOTICE =
  "Zu viele Versuche für diese Adresse. Bitte versuchen Sie es später erneut oder nutzen Sie den Link aus der Mail.";

/** Bestätigung nach dem Absenden. Gilt für Neu- und Bestandskunden; es wird nicht verraten, ob die Adresse schon bekannt ist. */
export const LOGIN_SENT_HEADLINE = "Wir haben Ihnen einen Anmeldelink per E-Mail geschickt.";
export const LOGIN_SENT_NEW_CUSTOMER =
  "Sind Sie neu bei uns? Dann brauchen Sie nichts weiter anzulegen: Ihr Konto entsteht automatisch, sobald Sie den Link in der E-Mail öffnen. Es gibt kein Passwort.";
export const LOGIN_SENT_SPAM_HINT =
  "Nichts angekommen? Bitte schauen Sie auch im Spam-Ordner nach und prüfen Sie die Schreibweise Ihrer Adresse.";
export const LOGIN_SENT_LINK_NOTE = "Der Link ist 24 Stunden gültig und lässt sich einmal verwenden.";

export const LOGIN_LINK_LIMITED_NOTICE =
  "Zu viele Anfragen für einen Anmeldelink. Bitte versuchen Sie es später erneut.";

export const LOGIN_CODE_SENT_HINT =
  "In der Mail steht auch ein sechsstelliger Code. Sie können ihn weiter unten in jedem Browser eingeben.";

/** Satz in der Anmeldemail zur Sitzungsdauer (gleich `SESSION_MAX_AGE_SECONDS`, 30 Tage). */
export function loginMailSessionSentence(accountUrl: string): string {
  return `Nach der Anmeldung bleiben Sie in diesem Browser 30 Tage angemeldet. Setzen Sie am besten ein Lesezeichen auf ${accountUrl}, dann brauchen Sie die Mail nicht erneut zu öffnen.`;
}

/** Absatz mit dem Code in der Anmeldemail. */
export function loginMailCodeParagraph(loginUrl: string): string {
  return `Wenn sich der Link nicht öffnen lässt oder Ihr Mailprogramm ihn schon geöffnet hat, geben Sie auf ${loginUrl} stattdessen diesen Code ein:`;
}

export const LOGIN_MAIL_CODE_NOTE =
  "Der Code gilt ebenfalls 24 Stunden und lässt sich einmal verwenden. Link und Code gelten gemeinsam: Sobald Sie einen davon verwendet haben, ist der andere verbraucht. Haben Sie mehrere Mails angefordert, zählt der Code der neuesten.";
