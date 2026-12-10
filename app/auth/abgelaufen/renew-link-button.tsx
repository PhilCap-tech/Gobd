"use client";

import { useState } from "react";
import { useLoginCooldown } from "@/lib/login-cooldown-client";
import { loginCooldownNotice } from "@/lib/login-cooldown-copy";
import { RENEW_LINK_LABEL, RENEW_SENT_NOTICE } from "@/lib/expired-onboarding-link";

export function RenewExpiredLinkButton({
  renewToken,
  masked,
  next,
}: {
  /** Alter Link. Der Server liest daraus die Adresse; sie steht nicht im Browser. */
  renewToken: string;
  masked: string;
  next?: string | null;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const cooldown = useLoginCooldown();

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = event.currentTarget.querySelector("button[type=submit]");
    if (!(button instanceof HTMLButtonElement) || button.disabled) return;
    button.disabled = true;
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next ? { renewToken, next } : { renewToken }),
      });
      const data = (await response.json()) as {
        error?: string;
        ok?: boolean;
        cooldown?: boolean;
        retryAfterSeconds?: number;
      };
      if (data.cooldown && typeof data.retryAfterSeconds === "number") {
        setSent(false);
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

  return (
    <form className="card" onSubmit={onSubmit}>
      {error && <p className="error">{error}</p>}
      {cooldown.seconds > 0 ? (
        <p className="banner" role="status">
          {loginCooldownNotice(cooldown.seconds)}
        </p>
      ) : (
        sent && <p className="banner">{RENEW_SENT_NOTICE}</p>
      )}
      <button className="btn" type="submit" disabled={pending || cooldown.seconds > 0}>
        {pending ? "Bitte warten…" : RENEW_LINK_LABEL}
      </button>
      <p className="hint">Wir senden den Link an {masked}.</p>
    </form>
  );
}
