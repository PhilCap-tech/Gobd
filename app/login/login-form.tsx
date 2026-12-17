"use client";

import { useEffect, useState } from "react";
import { useLoginCooldown } from "@/lib/login-cooldown-client";
import { loginCooldownNotice } from "@/lib/login-cooldown-copy";
import {
  LOGIN_CODE_SENT_HINT,
  LOGIN_SENT_HEADLINE,
  LOGIN_SENT_LINK_NOTE,
  LOGIN_SENT_NEW_CUSTOMER,
  LOGIN_SENT_SPAM_HINT,
} from "@/lib/login-code-copy";
import { LOGIN_WAIT_POLL_MS, loginWaitShouldPoll } from "@/lib/login-wait";

export function LoginForm({
  next,
  refId = "",
  maskedEmail = "",
  resolveOwner = false,
  initialSent = false,
  emailNotice = "",
  emailHint = "",
  submitLabel = "",
  hidePasswordHint = false,
}: {
  next?: string | null;
  /** Kennung aus dem Mail-Button. Nur ein Formularfeld für den internen Alarm, nie in Mails oder Cookies. */
  refId?: string;
  maskedEmail?: string;
  /** Send to the checkout owner resolved from next. The address is not in the browser. */
  resolveOwner?: boolean;
  initialSent?: boolean;
  /** Hinweis direkt am E-Mail-Feld (aria-describedby), z. B. Widerspruchshinweis. */
  emailNotice?: string;
  /** Kurzer Hilfetext am E-Mail-Feld (aria-describedby), nur wo explizit gesetzt. */
  emailHint?: string;
  /** Eigene Beschriftung, z. B. „Neuen Link senden“ auf der Ablaufseite. */
  submitLabel?: string;
  /** Blendet „Kein Passwort. Ein Link und ein Code per E-Mail.“ aus. */
  hidePasswordHint?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(initialSent);
  const cooldown = useLoginCooldown();
  const destination = next || "/fragebogen";
  const buttonLabel =
    resolveOwner && maskedEmail ? `Link an ${maskedEmail} senden` : submitLabel || "Anmeldelink senden";

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    if (!(button instanceof HTMLButtonElement) || button.disabled) return;
    button.disabled = true;
    setError("");
    setPending(true);
    setSent(false);
    try {
      const response = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          resolveOwner
            ? { next: next || undefined, ref: refId || undefined }
            : { email: email.trim(), next: next || undefined, ref: refId || undefined },
        ),
      });
      const data = (await response.json()) as {
        error?: string;
        ok?: boolean;
        message?: string;
        cooldown?: boolean;
        retryAfterSeconds?: number;
      };
      if (data.cooldown && typeof data.retryAfterSeconds === "number") {
        cooldown.start(data.retryAfterSeconds);
        return;
      }
      if (!response.ok || !data.ok) {
        setError(
          data.error ||
            "Der Anmeldelink konnte gerade nicht gesendet werden. Bitte versuchen Sie es später erneut.",
        );
        return;
      }
      setSent(true);
    } catch {
      setError("Netzwerkfehler. Bitte erneut versuchen.");
    } finally {
      setPending(false);
    }
  }

  // Warte-Tab: prüft selbst, ob die Anmeldung in einem anderen Tab geklappt hat
  // (gemeinsames Sitzungs-Cookie). Alle 5 s, höchstens 10 min, danach bei Fokus.
  // Das Ziel (/fragebogen) übernimmt die Gast-Angaben dieses Browsers.
  useEffect(() => {
    if (!sent) return;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let inFlight = false;
    const clear = () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
    };
    const arm = () => {
      clear();
      if (stopped) return;
      if (!loginWaitShouldPoll({ startedAt: started, now: Date.now(), visible: document.visibilityState === "visible" })) return;
      timer = setTimeout(() => void tick(), LOGIN_WAIT_POLL_MS);
    };
    async function tick() {
      if (stopped || inFlight) return;
      inFlight = true;
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" });
        const data = (await response.json()) as { ok?: boolean };
        if (data.ok) {
          stopped = true;
          clear();
          window.location.assign(destination);
          return;
        }
      } catch {
        // Der nächste Takt oder Fokus fragt erneut.
      } finally {
        inFlight = false;
      }
      arm();
    }
    const onReturn = () => {
      if (stopped || document.visibilityState !== "visible") return;
      clear();
      void tick();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    void tick();
    return () => {
      stopped = true;
      clear();
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [sent, destination]);


  return (
    <form className="card" method="post" action="/api/auth/magic-link" onSubmit={onSubmit}>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {refId ? <input type="hidden" name="ref" value={refId} /> : null}
      {resolveOwner ? null : (
        <div className="field">
          <label htmlFor="login-email">E-Mail</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@firma.de"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            aria-describedby={
              [emailHint ? "login-email-hint" : "", emailNotice ? "email-objection" : ""]
                .filter(Boolean)
                .join(" ") || undefined
            }
          />
          {emailHint ? (
            <p className="hint" id="login-email-hint">
              {emailHint}
            </p>
          ) : null}
          {emailNotice ? (
            <p className="hint" id="email-objection">
              {emailNotice}
            </p>
          ) : null}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {cooldown.seconds > 0 && (
        <p className="banner" role="status">
          {loginCooldownNotice(cooldown.seconds)}
        </p>
      )}
      {sent && cooldown.seconds === 0 && (
        <>
          <div className="banner login-sent" role="status">
            <p>
              <strong>{LOGIN_SENT_HEADLINE}</strong> {LOGIN_SENT_LINK_NOTE}
            </p>
            <p>{LOGIN_SENT_NEW_CUSTOMER}</p>
            <p>
              Öffnen Sie den Link am besten in diesem Browser. Diese Seite prüft selbst, ob die Anmeldung geklappt hat,
              und leitet Sie dann weiter. {LOGIN_CODE_SENT_HINT}
            </p>
            <p>{LOGIN_SENT_SPAM_HINT}</p>
          </div>
        </>
      )}
      <button className="btn" type="submit" disabled={pending || cooldown.seconds > 0}>
        {pending ? "Bitte warten…" : buttonLabel}
      </button>
      {maskedEmail ? (
        <p className="hint">Wir senden den Anmeldelink an {maskedEmail}.</p>
      ) : hidePasswordHint ? null : (
        <p className="hint">Kein Passwort. Ein Link und ein Code per E-Mail.</p>
      )}
    </form>
  );
}
