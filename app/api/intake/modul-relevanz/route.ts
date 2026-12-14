import { NextResponse } from "next/server";
import { verifyPostIsSameOrigin } from "@/lib/auth-same-origin";
import { draftRevision, type IntakeDraft } from "@/lib/intake-draft-shared";
import { modulById } from "@/lib/module/katalog";
import {
  NICHT_RELEVANT_GRUNDMODUL,
  NICHT_RELEVANT_GRUND_FEHLT,
  grundGueltig,
  istGrundmodul,
  nichtRelevantSperreText,
  nimmNichtRelevantZurueck,
  setzeNichtRelevant,
} from "@/lib/module/nicht-relevant";
import { ensureGesamt, isGesamt } from "@/lib/module/status";
import { putIntakeDraft, readIntakeDraft, type DraftWriteIo } from "@/app/api/intake/draft/route";

/**
 * „Nicht relevant“ setzen oder zurücknehmen (Modulübersicht im Dashboard).
 * Liest und schreibt über GET/PUT /api/intake/draft mit derselben Anfrage
 * (Cookies): dieselbe Berechtigung wie beim Speichern eines Entwurfs, also
 * Inhaber:in oder Mitwirkende mit Freigabe für das Modul. Die Vorschau-Sitzung
 * sperrt den POST schon im Proxy (403).
 */
type Body = { draftKey?: unknown; entityId?: unknown; modulId?: unknown; aktion?: unknown; grund?: unknown };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });
}

function inner(request: Request, url: URL, init: RequestInit): Request {
  const headers = new Headers();
  for (const name of ["cookie", "host", "user-agent", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (init.body) headers.set("content-type", "application/json");
  return new Request(url, { ...init, headers });
}

export async function postModulRelevanz(request: Request, io?: DraftWriteIo): Promise<Response> {
  if (!verifyPostIsSameOrigin(request)) return jsonError("Ungültige Anfrage.", 403);
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return jsonError("Ungültige Anfrage.", 400);
  }
  const draftKey = typeof body.draftKey === "string" ? body.draftKey.trim() : "";
  const entityId = typeof body.entityId === "string" ? body.entityId.trim() : "";
  const modulId = typeof body.modulId === "string" ? body.modulId.trim() : "";
  const aktion = body.aktion === "setzen" || body.aktion === "zuruecknehmen" ? body.aktion : "";
  if (!draftKey || !aktion || !modulById(modulId)) return jsonError("Ungültige Anfrage.", 400);
  if (aktion === "setzen" && istGrundmodul(modulId)) return jsonError(NICHT_RELEVANT_GRUNDMODUL, 400);

  const base = new URL(request.url);
  const readUrl = new URL("/api/intake/draft", base);
  readUrl.searchParams.set("draftKey", draftKey);
  if (entityId) readUrl.searchParams.set("entityId", entityId);
  const read = await readIntakeDraft(inner(request, readUrl, { method: "GET" }), io);
  if (!read.ok) return read;
  const data = (await read.json()) as { draft?: IntakeDraft | null };
  const draft = data.draft;
  if (!draft?.answers) return jsonError("Kein Entwurf gefunden.", 404);

  const answers = isGesamt(draft.answers) ? draft.answers : ensureGesamt(draft.answers);
  if (aktion === "setzen") {
    // 1–200 Zeichen nach Bereinigung; zu lange Texte werden abgelehnt, nicht still gekürzt (N-7).
    if (!grundGueltig(body.grund)) return jsonError(NICHT_RELEVANT_GRUND_FEHLT, 400);
    const sperre = nichtRelevantSperreText(answers, modulId);
    if (sperre) return jsonError(sperre, 400);
  }
  const next =
    aktion === "setzen" ? setzeNichtRelevant(answers, modulId, body.grund) : nimmNichtRelevantZurueck(answers, modulId);
  if (JSON.stringify(next) === JSON.stringify(draft.answers)) return NextResponse.json({ ok: true, unchanged: true });

  const put = await putIntakeDraft(
    inner(request, new URL("/api/intake/draft", base), {
      method: "PUT",
      body: JSON.stringify({
        draftKey,
        entityId: entityId || draft.entityId || undefined,
        email: draft.email || undefined,
        step: draft.step,
        stepId: draft.stepId,
        answers: next,
        revision: draftRevision(draft) + 1,
        clientUpdatedAt: draft.updatedAt,
      }),
    }),
    io,
  );
  if (!put.ok) return put;
  const saved = (await put.json()) as { draft?: IntakeDraft };
  return NextResponse.json({
    ok: true,
    status: saved.draft?.answers?.module?.status?.[modulId] ?? null,
  });
}

export function POST(request: Request) {
  return postModulRelevanz(request);
}
