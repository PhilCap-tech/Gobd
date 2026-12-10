/** Hinweis, wenn die 60-s-Mailsperre eine neue Anmeldemail unterdrückt. Sie-Form. */
export function loginCooldownNotice(seconds: number): string {
  const value = Math.min(60, Math.max(0, Math.floor(seconds)));
  return `Wir haben Ihnen gerade schon einen Link mit Code geschickt. Bitte prüfen Sie Ihr Postfach. Sie können in ${value} Sekunden erneut senden.`;
}
