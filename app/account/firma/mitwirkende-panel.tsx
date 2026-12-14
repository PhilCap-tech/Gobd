"use client";

import { useRef, useState } from "react";
import { PREVIEW_GESPERRT_HINWEIS } from "@/lib/preview-copy";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { moduleSummary } from "@/lib/membership-summary";
import { INVITE_BLOCKED } from "@/lib/invite-copy";
import {
  REVOKE_ALREADY_MESSAGE,
  REVOKE_CONFIRM,
  REVOKE_DONE_MESSAGE,
  REVOKE_MAIL_NOTE,
} from "@/lib/membership-copy";

export type MitwirkendeListItem = {
  membershipId: string;
  memberEmail: string;
  status: "pending" | "active";
  moduleIds: string[];
};

export type ModuleChoice = {
  id: string;
  nr: number;
  titel: string;
};

function ModuleChoiceFields({
  name,
  scope,
  selected,
  modules,
  onScope,
  onToggle,
}: {
  name: string;
  scope: "all" | "some";
  selected: string[];
  modules: ModuleChoice[];
  onScope: (scope: "all" | "some") => void;
  onToggle: (id: string) => void;
}) {
  return (
    <fieldset className="field">
      <legend>Module</legend>
      <label>
        <input
          type="radio"
          name={name}
          checked={scope === "all"}
          onChange={() => onScope("all")}
        />{" "}
        Alle aktiven Module
      </label>
      <label style={{ display: "block", marginTop: 8 }}>
        <input
          type="radio"
          name={name}
          checked={scope === "some"}
          onChange={() => onScope("some")}
        />{" "}
        Nur diese
      </label>
      {scope === "some" ? (
        <div style={{ maxHeight: 240, overflow: "auto", marginTop: 8 }}>
          {modules.map((modul) => (
            <label key={modul.id} style={{ display: "block" }}>
              <input
                type="checkbox"
                checked={selected.includes(modul.id)}
                onChange={() => onToggle(modul.id)}
              />{" "}
              {modul.nr} {modul.titel}
            </label>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}

export function MitwirkendePanel({
  entityId,
  firmName,
  members,
  modules,
  unavailable,
  inviteBlocked = null,
  bookingHref = "",
  bookingLabel = "",
  previewReadOnly = false,
  ohneUeberschrift = false,
}: {
  entityId: string;
  firmName: string;
  members: MitwirkendeListItem[];
  modules: ModuleChoice[];
  unavailable: boolean;
  /** Neues Modell vor der Zahlung: Einladen gesperrt, Hinweistext. */
  inviteBlocked?: string | null;
  /** Bestehende Paketwahl; mit inviteBlocked der Weg zur Buchung. */
  bookingHref?: string;
  /** Beschriftung des Buchungsknopfs (kommt vom Server, aus der Buchungskarte). */
  bookingLabel?: string;
  /** Nur-Lese-Vorschau: „Module ändern“ und „Zugriff entziehen“ gesperrt. */
  previewReadOnly?: boolean;
  /**
   * Unter /account/firma/<id>/daten steht die Überschrift „Mitwirkende“ schon über der Liste.
   * Dann keine zweite Überschrift; der Bereich heißt über aria-label gleich.
   */
  ohneUeberschrift?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [scope, setScope] = useState<"all" | "some">("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [target, setTarget] = useState<MitwirkendeListItem | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editScope, setEditScope] = useState<"all" | "some">("all");
  const [editSelected, setEditSelected] = useState<string[]>([]);

  const active = members.filter((item) => item.status === "active");
  const invited = members.filter((item) => item.status === "pending");

  async function send(memberEmail: string, moduleIds: string[]) {
    setError("");
    setNotice("");
    setPending(true);
    try {
      const response = await fetch("/api/auth/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityId, memberEmail, moduleIds }),
      });
      const data = (await response.json()) as { error?: string; ok?: boolean; throttled?: boolean };
      if (!response.ok || !data.ok) {
        setError(data.error?.trim() || "Die Einladung konnte nicht gesendet werden. Bitte versuchen Sie es erneut.");
        return;
      }
      setNotice(
        data.throttled
          ? "Die Einladung ist bereits unterwegs. Bitte warten Sie einen Moment, bevor Sie erneut senden."
          : "Die Einladung ist unterwegs. Der Link ist 7 Tage gültig.",
      );
      setEmail("");
      router.refresh();
    } catch {
      setError("Die Verbindung ist abgebrochen. Bitte versuchen Sie es erneut.");
    } finally {
      setPending(false);
    }
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (scope === "some" && selected.length === 0) {
      setError("Bitte wählen Sie mindestens ein Modul oder alle aktiven Module.");
      return;
    }
    void send(email, scope === "all" ? [] : selected);
  }

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function startEdit(item: MitwirkendeListItem) {
    if (pending) return;
    setError("");
    setNotice("");
    setEditing(item.membershipId);
    setEditScope(item.moduleIds.length === 0 ? "all" : "some");
    setEditSelected(item.moduleIds);
  }

  function toggleEdit(id: string) {
    setEditSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  }

  async function saveEdit(item: MitwirkendeListItem) {
    if (pending || previewReadOnly) return;
    if (editScope === "some" && editSelected.length === 0) {
      setError("Bitte wählen Sie mindestens ein Modul oder alle aktiven Module.");
      return;
    }
    setError("");
    setNotice("");
    setPending(true);
    try {
      const response = await fetch("/api/auth/invite/modules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entityId,
          membershipId: item.membershipId,
          moduleIds: editScope === "all" ? [] : editSelected,
        }),
      });
      const data = (await response.json()) as { error?: string; ok?: boolean };
      if (!response.ok || !data.ok) {
        setError(data.error?.trim() || "Die Module konnten nicht gespeichert werden. Bitte versuchen Sie es erneut.");
        return;
      }
      setNotice("Die Module wurden gespeichert.");
      setEditing(null);
      router.refresh();
    } catch {
      setError("Die Verbindung ist abgebrochen. Bitte versuchen Sie es erneut.");
    } finally {
      setPending(false);
    }
  }

  function askRevoke(item: MitwirkendeListItem) {
    if (pending) return;
    flushSync(() => setTarget(item));
    dialogRef.current?.showModal();
  }

  async function confirmRevoke() {
    if (previewReadOnly) return;
    const item = target;
    dialogRef.current?.close();
    if (!item || pending) return;
    setError("");
    setNotice("");
    setPending(true);
    try {
      const response = await fetch("/api/auth/invite/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityId, membershipId: item.membershipId }),
      });
      const data = (await response.json()) as {
        error?: string;
        ok?: boolean;
        mailed?: boolean;
        already?: boolean;
      };
      if (!response.ok || !data.ok) {
        setError(data.error?.trim() || "Der Zugriff konnte nicht entzogen werden. Bitte versuchen Sie es erneut.");
        return;
      }
      setNotice(data.already ? REVOKE_ALREADY_MESSAGE : data.mailed ? REVOKE_DONE_MESSAGE : REVOKE_MAIL_NOTE);
      router.refresh();
    } catch {
      setError("Die Verbindung ist abgebrochen. Bitte versuchen Sie es erneut.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="card"
      style={{ marginTop: 24 }}
      {...(ohneUeberschrift ? { "aria-label": "Mitwirkende" } : { "aria-labelledby": "mitwirkende-heading" })}
    >
      {ohneUeberschrift ? null : <h2 id="mitwirkende-heading">Mitwirkende</h2>}
      <p>
        Personen, die Module ausfüllen. Höchstens fünf aktive Personen je Firma. Abo,
        Rechnungen und die PDF-Fassung bleiben bei Ihnen.
      </p>
      <p className="hint">Firma: {firmName}</p>
      {unavailable ? (
        <p className="error">
          Die Liste konnte gerade nicht geladen werden. Bitte laden Sie die Seite neu.
        </p>
      ) : null}
      {inviteBlocked ? (
        <div className="invite-blocked" data-invite-blocked>
          <h3>{INVITE_BLOCKED.title}</h3>
          <p>{INVITE_BLOCKED.text}</p>
          {bookingHref ? (
            <p>
              <a className="btn" href={bookingHref} data-invite-booking>
                {bookingLabel}
              </a>
            </p>
          ) : (
            <p className="hint">{INVITE_BLOCKED.noBooking}</p>
          )}
        </div>
      ) : (
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="mitwirkende-email">E-Mail</label>
          <input
            id="mitwirkende-email"
            name="email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <ModuleChoiceFields
          name="modul-umfang"
          scope={scope}
          selected={selected}
          modules={modules}
          onScope={setScope}
          onToggle={toggle}
        />
        {error ? <p className="error">{error}</p> : null}
        {notice ? <p className="hint">{notice}</p> : null}
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Bitte warten…" : "Einladung senden"}
        </button>
      </form>
      )}
      {error && inviteBlocked ? <p className="error">{error}</p> : null}
      {notice && inviteBlocked ? <p className="hint">{notice}</p> : null}

      <h3 style={{ marginTop: 28 }}>Aktiv</h3>
      {previewReadOnly ? (
        <p className="hint" data-vorschau-gesperrt>
          {PREVIEW_GESPERRT_HINWEIS}
        </p>
      ) : null}
      {active.length === 0 ? (
        // Nur wenn es auch keine offene Einladung gibt: sonst steht dort schon eine Person.
        invited.length === 0 ? <p className="hint">Noch keine aktive Person.</p> : null
      ) : (
        <ul>
          {active.map((item) => (
            <li key={item.membershipId}>
              {item.memberEmail} · {moduleSummary(item.moduleIds)}{" "}
              <button className="btn ghost" type="button" disabled={pending || previewReadOnly} onClick={() => startEdit(item)}>
                Module ändern
              </button>{" "}
              <button className="btn ghost" type="button" disabled={pending || previewReadOnly} onClick={() => askRevoke(item)}>
                Zugriff entziehen
              </button>
              {editing === item.membershipId ? (
                <div data-mitwirkende-module-aendern>
                  <ModuleChoiceFields
                    name={"modul-umfang-" + item.membershipId}
                    scope={editScope}
                    selected={editSelected}
                    modules={modules}
                    onScope={setEditScope}
                    onToggle={toggleEdit}
                  />
                  <button className="btn" type="button" disabled={pending} onClick={() => void saveEdit(item)}>
                    {pending ? "Bitte warten…" : "Speichern"}
                  </button>{" "}
                  <button className="btn ghost" type="button" disabled={pending} onClick={() => setEditing(null)}>
                    Abbrechen
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <h3>Eingeladen, Link 7 Tage gültig</h3>
      {invited.length === 0 ? (
        <p className="hint">Keine offene Einladung.</p>
      ) : (
        <ul>
          {invited.map((item) => (
            <li key={item.membershipId}>
              {item.memberEmail} · {moduleSummary(item.moduleIds)}{" "}
              <button
                className="btn ghost"
                type="button"
                disabled={pending}
                onClick={() => void send(item.memberEmail, item.moduleIds)}
              >
                Erneut senden
              </button>{" "}
              <button className="btn ghost" type="button" disabled={pending} onClick={() => askRevoke(item)}>
                Zurücknehmen
              </button>
            </li>
          ))}
        </ul>
      )}
      <dialog
        ref={dialogRef}
        className="info-dialog"
        aria-labelledby="mitwirkende-revoke-title"
        onClose={() => setTarget(null)}
      >
        <h3 id="mitwirkende-revoke-title">
          {target?.status === "pending" ? "Einladung zurücknehmen" : "Zugriff entziehen"}
        </h3>
        <p>{REVOKE_CONFIRM}</p>
        <div className="actions" style={{ marginTop: 16 }}>
          <button className="btn" type="button" disabled={pending} onClick={() => void confirmRevoke()}>
            {target?.status === "pending" ? "Zurücknehmen" : "Zugriff entziehen"}
          </button>
          <button className="btn ghost" type="button" onClick={() => dialogRef.current?.close()}>
            Abbrechen
          </button>
        </div>
      </dialog>
    </section>
  );
}
