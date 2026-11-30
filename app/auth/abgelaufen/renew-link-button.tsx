"use client";

import { useState } from "react";
import { RENEW_LINK_LABEL } from "@/lib/expired-onboarding-link";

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
      };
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
      {sent && (
        <p className="banner">
          Ein neuer Link ist unterwegs. Er ist 24 Stunden gültig.
        </p>
      )}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Bitte warten…" : RENEW_LINK_LABEL}
      </button>
      <p className="hint">Wir senden den Link an {masked}.</p>
    </form>
  );
}
