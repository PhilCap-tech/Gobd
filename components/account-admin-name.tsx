"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PROFILE_NAME_MAX } from "@/lib/profile";
import { PREVIEW_GESPERRT_HINWEIS } from "@/lib/preview-copy";

/** Administrator auf der Firmenseite: Name des Kontoinhabers, gleiche Speicherlogik wie das frühere Profil (PATCH /api/profile). */
export function AccountAdminName({
  initialName,
  previewReadOnly = false,
}: {
  initialName: string;
  /** Nur-Lese-Vorschau: Speichern gesperrt. */
  previewReadOnly?: boolean;
}) {
  const router = useRouter();
  const [editedName, setEditedName] = useState<string | null>(null);
  const name = editedName ?? initialName;
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (previewReadOnly) return;
    setError("");
    setSaved(false);
    setPending(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await response.json()) as { error?: string; ok?: boolean };
      if (!response.ok || !data.ok) {
        setError(data.error || "Name konnte nicht gespeichert werden.");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setError("Netzwerkfehler. Bitte erneut versuchen.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="firma-admin-form">
      <div className="field">
        <label htmlFor="admin-name">Name</label>
        <input
          id="admin-name"
          name="name"
          value={name}
          onChange={(event) => {
            setEditedName(event.target.value);
            setSaved(false);
          }}
          maxLength={PROFILE_NAME_MAX}
          autoComplete="name"
          placeholder="Vor- und Nachname"
        />
      </div>
      {error && <p className="error">{error}</p>}
      {saved && (
        <p className="banner ok" role="status">
          Name gespeichert.
        </p>
      )}
      <button className="btn" type="submit" disabled={pending || previewReadOnly}>
        {pending ? "Bitte warten…" : "Name speichern"}
      </button>
      {previewReadOnly ? (
        <p className="hint" data-vorschau-gesperrt>
          {PREVIEW_GESPERRT_HINWEIS}
        </p>
      ) : null}
    </form>
  );
}
