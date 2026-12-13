/**
 * Fragebogen: a failed Entwurf load must not lead to a save.
 * Retry with backoff, a friendly hint with a reload button instead of an empty
 * form, no save until a load succeeded, the server still answers 409 to a stale
 * or revision-less PUT, and the marker text. No network, no Blob, no mail.
 *
 *   npm run check:draft-load-guard
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { putIntakeDraft, type DraftWriteIo } from "../app/api/intake/draft/route";
import { DraftLoadNotice } from "../components/draft-load-notice";
import { SESSION_COOKIE, createSessionToken } from "../lib/auth";
import {
  DRAFT_LOAD_FAILED_MESSAGE,
  DRAFT_LOAD_RETRY_MS,
  draftFormHidden,
  draftSavesAllowed,
  loadDraftWithRetry,
} from "../lib/draft-load";
import { normalizeDraftKey, type IntakeDraft } from "../lib/intake-draft-shared";
import { prefillStammdatenInput, withCatalogDraft } from "../lib/intake-catalog";
import { ensureGesamt } from "../lib/module/status";
import { emptyAnswers } from "../lib/types";
import { VORSCHLAG_LABEL } from "../lib/vorschlag-status";

for (const key of [
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "BLOB_READ_WRITE_TOKEN",
  "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
  "GOOGLE_SHEETS_SPREADSHEET_ID",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
]) {
  delete process.env[key];
}
const lifecycle = process.env.npm_lifecycle_event ?? "";
if (!lifecycle.startsWith("check:") && lifecycle !== "prebuild" && lifecycle !== "build") {
  process.env.npm_lifecycle_event = "check:draft-load-guard";
}

function ok(cond: unknown, msg: string): void {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const PLUS = "gobd-test+dlg@mail.grokbot.com";
const KEY = normalizeDraftKey({ email: PLUS, modus: "gesamt" });
const TICK = "\u0060";
const FETCH_READ = "fetch(" + TICK + "/api/intake/draft?" + "$" + "{params}" + TICK + ', { cache: "no-store" })';

function memoryIo(drafts: Map<string, IntakeDraft>): DraftWriteIo {
  return {
    loadIntakeDraft: async (key) => drafts.get(key) ?? null,
    saveIntakeDraft: async (draft) => {
      drafts.set(draft.draftKey, draft);
      return { backend: "file" };
    },
    clearIntakeDraft: async (key) => {
      drafts.delete(key);
    },
    rememberOpenDraft: async () => true,
    forgetOpenDraft: async () => {},
    lookup: {
      findDocumentById: async () => null,
      listDocumentFamily: async () => [],
      findLatestDocumentByStripeSessionId: async () => null,
    },
    resolveCheckout: async () => ({ error: "invalid" }),
  };
}

function putRequest(cookie: string, revision: number | undefined, answers: unknown) {
  return new Request("http://localhost/api/intake/draft", {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({
      draftKey: KEY,
      email: PLUS,
      modus: "gesamt",
      step: 0,
      ...(revision === undefined ? {} : { revision }),
      answers,
      change: { validFrom: "2026-11-07", validTo: "", changeSummary: "", changedBy: PLUS },
      formId: "formdlg000001",
      gobd_test: "1",
    }),
  });
}

async function main(): Promise<void> {
  // 1) Retry with backoff, then give up.
  const waits: number[] = [];
  let calls = 0;
  let retries = 0;
  const failed = await loadDraftWithRetry({
    load: async () => {
      calls += 1;
      throw new Error("draft load 503");
    },
    onRetry: () => {
      retries += 1;
    },
    wait: async (ms) => {
      waits.push(ms);
    },
  });
  ok(!failed.ok, "a load that keeps failing reports failure");
  ok(calls === 4 && retries === 3, "first attempt plus three retries (got " + calls + " calls)");
  ok(waits.join(",") === "500,1500,3000" && DRAFT_LOAD_RETRY_MS.join(",") === "500,1500,3000", "backoff 0.5 / 1.5 / 3 s");

  // 2) A later success unlocks; an empty stored draft is a success, not a failure.
  let n = 0;
  const later = await loadDraftWithRetry({
    load: async () => {
      n += 1;
      if (n < 3) throw new Error("draft load 503");
      return { draft: { revision: 7 } };
    },
    wait: async () => {},
  });
  ok(later.ok && later.value.draft.revision === 7 && n === 3, "a successful retry returns the stored draft");
  const empty = await loadDraftWithRetry<{ draft: null }>({ load: async () => ({ draft: null }), wait: async () => {} });
  ok(empty.ok && empty.value.draft === null, "no stored draft (200, draft null) is a successful load");
  let tries = 0;
  const cancelled = await loadDraftWithRetry({
    load: async () => {
      tries += 1;
      throw new Error("x");
    },
    cancelled: () => true,
    wait: async () => {},
  });
  ok(!cancelled.ok && tries === 1, "an unmounted form does not keep retrying");

  // 3) Saving is locked until a load succeeded; the failed state hides the form.
  ok(!draftSavesAllowed("loading") && !draftSavesAllowed("retrying") && !draftSavesAllowed("failed"), "no save while loading, retrying or failed");
  ok(draftSavesAllowed("ok"), "saving is allowed after a successful load");
  ok(draftFormHidden("retrying") && draftFormHidden("failed") && !draftFormHidden("ok") && !draftFormHidden("loading"), "form hidden while retrying or failed");

  // 4) The hint: formal, reload button, no form fields.
  const html = renderToStaticMarkup(createElement(DraftLoadNotice, { failed: true }));
  ok(html.includes("Ihre Daten konnten gerade nicht geladen werden – bitte Seite neu laden."), "failure hint wording");
  ok(DRAFT_LOAD_FAILED_MESSAGE.startsWith("Ihre"), "hint uses Sie-form");
  ok(html.includes("<button") && html.includes("Seite neu laden"), "reload button");
  ok(!html.includes("<input") && !html.includes("<textarea") && !html.includes("<form"), "no editable field in the failed state");
  ok(renderToStaticMarkup(createElement(DraftLoadNotice, { failed: false })).includes("Ihre Daten werden geladen"), "retrying shows a loading line");

  // 5) Wiring in the form: every PUT goes through the lock, a failed load returns before any restore.
  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  ok(form.includes(FETCH_READ), "the draft read still bypasses the browser cache");
  ok(form.includes("if (!response.ok) throw"), "a non-2xx draft read counts as failed");
  const postAt = form.indexOf("const postServerDraft = useCallback");
  const postBlock = form.slice(postAt, form.indexOf("const [autosave]", postAt));
  ok((postBlock.match(/draftSavesAllowed\(loadStateRef\.current\)/g) ?? []).length === 2, "save entry and every attempt (409 retry) check the lock");
  ok((form.match(/method: "PUT"/g) ?? []).length === 1 && postBlock.includes('method: "PUT"'), "postServerDraft is the only PUT sender");
  const failAt = form.indexOf('setLoadState("failed")');
  ok(failAt > 0 && failAt < form.indexOf("preferIntakeSnapshot(server, local)"), "a failed load returns before the local restore or any push");
  ok(form.indexOf('loadStateRef.current = "ok"') < form.indexOf("void postServerDraft(revision);"), "the restore push runs only after the lock is released");
  ok(form.includes("if (draftFormHidden(loadState)) return <DraftLoadNotice"), "the form is replaced by the notice");
  ok(!form.includes("offline: nur lokal"), "no silent local-only fallback after a failed read");

  // 6) Server: a revision-less or older PUT is a 409 against a stored draft.
  const cookie = SESSION_COOKIE + "=" + createSessionToken(PLUS);
  const stored = prefillStammdatenInput(ensureGesamt(withCatalogDraft(emptyAnswers(), "")), { gf: "Testperson DLG" }, { name: "" });
  const drafts = new Map<string, IntakeDraft>();
  const io = memoryIo(drafts);
  const first = await putIntakeDraft(putRequest(cookie, 5, stored), io);
  ok(first.status === 200, "seed save is 200 (got " + first.status + ")");
  const noBase = await putIntakeDraft(putRequest(cookie, undefined, emptyAnswers()), io);
  ok(noBase.status === 409, "a PUT without revision does not overwrite a stored draft (got " + noBase.status + ")");
  const older = await putIntakeDraft(putRequest(cookie, 1, emptyAnswers()), io);
  ok(older.status === 409, "an empty state at an older revision does not overwrite (got " + older.status + ")");
  ok(drafts.get(KEY)?.answers.module?.stammdaten?.gf === "Testperson DLG", "the stored draft is unchanged");

  // 7) Marker text.
  ok(VORSCHLAG_LABEL === "Vorschlag – bitte bestätigen", "marker reads Vorschlag – bitte bestätigen");
  for (const file of ["lib/vorschlag-status.ts", "components/intake-questionnaire.tsx", "scripts/check-vorschlag-status.ts"]) {
    ok(!readFileSync(file, "utf8").includes("Vorschlag – bitte prüfen"), file + " has no old marker");
  }
  console.log("check:draft-load-guard OK");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
