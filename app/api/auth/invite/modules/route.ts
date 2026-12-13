import { NextResponse } from "next/server";
import { sessionEmailFromRequest } from "@/lib/auth";
import type { Entity } from "@/lib/entities";
import { changeMitwirkendeModules } from "@/lib/membership-invite";
import { parseModuleIds } from "@/lib/memberships";
import { sheetsOutageResponse } from "@/lib/sheets-http";
import { getOwnedEntity } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ModulesIo = {
  sessionEmail: (request: Request) => Promise<string | null>;
  ownedEntity: (entityId: string, email: string) => Promise<Entity | null>;
  change: typeof changeMitwirkendeModules;
};

const defaults: ModulesIo = {
  sessionEmail: sessionEmailFromRequest,
  ownedEntity: getOwnedEntity,
  change: changeMitwirkendeModules,
};

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * Modulzuweisung einer aktiven Mitwirkenden ändern, nur durch den Inhaber.
 */
export async function POST(request: Request) {
  return postModules(request);
}

export async function postModules(request: Request, io: ModulesIo = defaults) {
  const email = await io.sessionEmail(request);
  if (!email) return jsonError("Bitte anmelden.", 401);

  let body: { entityId?: string; membershipId?: string; moduleIds?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonError("Ungültige Anfrage.", 400);
  }

  const entityId = body.entityId?.trim() ?? "";
  const membershipId = body.membershipId?.trim() ?? "";
  if (!entityId || !membershipId) return jsonError("Angaben fehlen.", 400);
  // moduleIds muss mitkommen: ein fehlendes Feld darf nicht stillschweigend „alle“ bedeuten.
  const moduleIds = Array.isArray(body.moduleIds) ? parseModuleIds(body.moduleIds) : null;
  if (!moduleIds) return jsonError("Bitte wählen Sie gültige Module.", 400);

  try {
    const entity = await io.ownedEntity(entityId, email);
    if (!entity) return jsonError("Kein Zugriff.", 403);
    const result = await io.change({
      ownerEmail: email,
      entity,
      membershipId,
      moduleIds,
    });
    if (!result.ok) {
      const status = result.code === "entity" ? 403 : result.code === "modules" ? 400 : 404;
      return jsonError(result.error, status);
    }
    return NextResponse.json(
      { ok: true, membershipId: result.membershipId, moduleIds: result.moduleIds },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    const outage = sheetsOutageResponse(error);
    if (outage) return outage;
    console.error("[invite] Module ändern fehlgeschlagen", error instanceof Error ? error.name : "error");
    return jsonError(
      "Die Module konnten nicht gespeichert werden. Bitte versuchen Sie es erneut.",
      500,
    );
  }
}
