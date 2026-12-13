"use client";

import {
  DRAFT_LOAD_FAILED_MESSAGE,
  DRAFT_LOAD_RELOAD_LABEL,
  DRAFT_LOAD_RETRYING_MESSAGE,
} from "@/lib/draft-load";

/** Stands in for the Fragebogen while the stored Entwurf could not be loaded (yet). */
export function DraftLoadNotice({ failed }: { failed: boolean }) {
  if (!failed) {
    return (
      <p className="hint" role="status" data-draft-load="retrying">
        {DRAFT_LOAD_RETRYING_MESSAGE}
      </p>
    );
  }
  return (
    <div className="card" role="alert" data-draft-load="failed">
      <p className="prose">{DRAFT_LOAD_FAILED_MESSAGE}</p>
      <button type="button" className="btn" onClick={() => window.location.reload()}>
        {DRAFT_LOAD_RELOAD_LABEL}
      </button>
    </div>
  );
}
