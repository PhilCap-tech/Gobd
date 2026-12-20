"use client";

import { useState } from "react";
import {
  LOGIN_CODE_FAILED_NOTICE,
  LOGIN_CODE_HEADING,
  LOGIN_CODE_HINT,
  LOGIN_CODE_LEAD,
  LOGIN_CODE_SUBMIT_LABEL,
} from "@/lib/login-code-copy";

/**
 * Anmeldung mit dem sechsstelligen Code aus der Mail. Funktioniert in jedem
 * Browser. Die Adresse kommt getippt, über den alten Link (renewToken) oder
 * aus dem Ziel (resolveOwner); sie steht dann nicht im Browser.
 */
export function LoginCodeForm({
  next,
  renewToken = "",
  resolveOwner = false,
  lead = LOGIN_CODE_LEAD,
  maskedEmail = "",
}: {
  next?: string | null;
  renewToken?: string;
  resolveOwner?: boolean;
  /** Eigener Einleitungssatz, z. B. Rückkehr nach dem Gastkauf. */
  lead?: string;
  maskedEmail?: string;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const askEmail = !resolveOwner && !renewToken;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/auth/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          code: code.trim(),
          next: next || undefined,
          ...(renewToken ? { renewToken } : {}),
          ...(askEmail ? { email: email.trim() } : {}),
        }),
      });
      const data = (await response.json()) as { ok?: boolean; error?: string; redirect?: string };
      if (!response.ok || !data.ok) {
        setError(data.error || LOGIN_CODE_FAILED_NOTICE);
        return;
      }
      window.location.assign(data.redirect || next || "/account");
    } catch {
      setError("Netzwerkfehler. Bitte erneut versuchen.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="login-code-heading">
      <h2 id="login-code-heading">{LOGIN_CODE_HEADING}</h2>
      <p className="lead">{lead}</p>
      <form className="card" onSubmit={onSubmit}>
        {askEmail ? (
          <div className="field">
            <label htmlFor="login-code-email">E-Mail</label>
            <input
              id="login-code-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@firma.de"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        ) : maskedEmail ? (
          <p className="hint">Der Code gehört zur Adresse {maskedEmail}.</p>
        ) : null}
        <div className="field">
          <label htmlFor="login-code-input">Code aus der E-Mail</label>
          <input
            id="login-code-input"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={9}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Bitte warten…" : LOGIN_CODE_SUBMIT_LABEL}
        </button>
        <p className="hint">{LOGIN_CODE_HINT}</p>
      </form>
    </section>
  );
}
