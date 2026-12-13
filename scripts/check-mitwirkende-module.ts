/**
 * Module einer aktiven Mitwirkenden nachträglich ändern (CoS 13.12.2026).
 * Keine echten Adressen, kein Versand, nur Datei-Speicher.
 *
 *   npx tsx scripts/check-mitwirkende-module.ts
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { postModules } from "../app/api/auth/invite/modules/route";
import { listAuditStored, setAuditStoreTestHooks } from "../lib/audit-store";
import type { Entity } from "../lib/entities";
import { allowedModuleIds } from "../lib/membership-draft";
import { changeMitwirkendeModules } from "../lib/membership-invite";
import {
  findActiveMembership,
  insertMembership,
  getMembership,
  setMembershipStoreTestHooks,
} from "../lib/membership-store";
import type { Membership } from "../lib/memberships";
import { ensureGesamt } from "../lib/module/status";
import { emptyAnswers } from "../lib/types";

function ok(condition: unknown, message: string) {
  assert.ok(condition, message);
  console.log("ok:", message);
}

const OWNER = "inhaber@example.com";
const OTHER_OWNER = "andere-inhaberin@example.com";
const MEMBER = "mitwirkende@example.com";

function firm(entityId: string, userEmail: string, name: string): Entity {
  return {
    entityId,
    userEmail,
    name,
    street: "Hafenstraße 4",
    zip: "20457",
    city: "Hamburg",
    stnr: "",
    ustId: "",
    createdAt: "2026-12-13T08:00:00.000Z",
    updatedAt: "2026-12-13T08:00:00.000Z",
    checkoutPrefill: "",
  };
}

const nordlicht = firm("ent-nordlicht", OWNER, "Nordlicht GmbH");
const suedlicht = firm("ent-suedlicht", OTHER_OWNER, "Südlicht KG");

function row(entity: Entity, status: Membership["status"], moduleIds: string, memberEmail = MEMBER): Membership {
  const now = "2026-12-13T09:00:00.000Z";
  return {
    membershipId: randomUUID(),
    ownerEmail: entity.userEmail,
    memberEmail,
    entityId: entity.entityId,
    status,
    moduleIds,
    tokenHash: "",
    invitedAt: now,
    acceptedAt: status === "active" ? now : "",
    revokedAt: "",
    invitedBy: entity.userEmail,
    updatedAt: now,
  };
}

const entities = new Map<string, Entity>([
  [nordlicht.entityId, nordlicht],
  [suedlicht.entityId, suedlicht],
]);

/** Wie getOwnedEntity: nur die eigene Firma. */
async function call(session: string | null, body: Record<string, unknown>) {
  const response = await postModules(
    new Request("http://localhost/api/auth/invite/modules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    {
      sessionEmail: async () => session,
      ownedEntity: async (entityId, email) => {
        const entity = entities.get(entityId);
        return entity && entity.userEmail === email ? entity : null;
      },
      change: changeMitwirkendeModules,
    },
  );
  return { status: response.status, body: (await response.json()) as { ok?: boolean; moduleIds?: string[] } };
}

async function main() {
  setMembershipStoreTestHooks({ dir: mkdtempSync(path.join(tmpdir(), "mitwirkende-module-store-")) });
  setAuditStoreTestHooks({ dir: mkdtempSync(path.join(tmpdir(), "mitwirkende-module-audit-")) });
  try {
    const active = row(nordlicht, "active", "m03");
    const pending = row(nordlicht, "pending", "m03", "eingeladen@example.com");
    const foreign = row(suedlicht, "active", "m03");
    await insertMembership(active);
    await insertMembership(pending);
    await insertMembership(foreign);

    const answers = ensureGesamt(emptyAnswers());
    const accessBefore = allowedModuleIds(
      (await findActiveMembership(MEMBER, nordlicht.entityId))!.moduleIds,
      answers,
    );
    ok(accessBefore.includes("m03") && !accessBefore.includes("m09"), "before: member may edit m03, not m09");

    const changed = await call(OWNER, {
      entityId: nordlicht.entityId,
      membershipId: active.membershipId,
      moduleIds: ["m09", "m10"],
    });
    ok(changed.status === 200 && changed.body.ok, "owner can change the modules of an active member");
    ok((await getMembership(active.membershipId))?.moduleIds === "m09,m10", "the new list is stored");

    const accessAfter = allowedModuleIds(
      (await findActiveMembership(MEMBER, nordlicht.entityId))!.moduleIds,
      answers,
    );
    ok(
      accessAfter.includes("m09") && accessAfter.includes("m10") && !accessAfter.includes("m03"),
      "access follows the change: m09 and m10 allowed, m03 no longer",
    );

    const audit = await listAuditStored(nordlicht.entityId);
    ok(
      audit.some((event) => event.action === "membership.modules_changed" && event.moduleIds === "m09,m10"),
      "the change writes a membership.modules_changed audit entry",
    );

    const all = await call(OWNER, { entityId: nordlicht.entityId, membershipId: active.membershipId, moduleIds: [] });
    ok(all.status === 200 && (await getMembership(active.membershipId))?.moduleIds === "", "owner can switch back to all active modules");
    const accessAll = allowedModuleIds((await findActiveMembership(MEMBER, nordlicht.entityId))!.moduleIds, answers);
    ok(accessAll.includes("m03"), "all active modules include m03 again");

    const member = await call(MEMBER, { entityId: nordlicht.entityId, membershipId: active.membershipId, moduleIds: ["m03"] });
    ok(member.status === 403, "a non-owner (the member) gets 403");
    const stranger = await call(OTHER_OWNER, { entityId: nordlicht.entityId, membershipId: active.membershipId, moduleIds: ["m03"] });
    ok(stranger.status === 403, "another owner on a foreign firm gets 403");
    const anon = await call(null, { entityId: nordlicht.entityId, membershipId: active.membershipId, moduleIds: ["m03"] });
    ok(anon.status === 401, "without a session the call is rejected");

    const foreignRow = await call(OWNER, { entityId: nordlicht.entityId, membershipId: foreign.membershipId, moduleIds: ["m05"] });
    ok(foreignRow.status === 404, "a membership of another firm cannot be changed through the own firm");
    const foreignFirm = await call(OWNER, { entityId: suedlicht.entityId, membershipId: foreign.membershipId, moduleIds: ["m05"] });
    ok(foreignFirm.status === 403, "changing through the foreign firm gets 403");
    ok((await getMembership(foreign.membershipId))?.moduleIds === "m03", "the foreign membership is untouched");

    const unknown = await call(OWNER, { entityId: nordlicht.entityId, membershipId: active.membershipId, moduleIds: ["m25"] });
    const unknown2 = await call(OWNER, { entityId: nordlicht.entityId, membershipId: active.membershipId, moduleIds: ["kasse"] });
    ok(unknown.status === 400 && unknown2.status === 400, "an unknown module is rejected");
    const missing = await call(OWNER, { entityId: nordlicht.entityId, membershipId: active.membershipId });
    ok(missing.status === 400, "a missing module list is rejected instead of meaning all");
    const notActive = await call(OWNER, { entityId: nordlicht.entityId, membershipId: pending.membershipId, moduleIds: ["m05"] });
    ok(notActive.status === 404 && (await getMembership(pending.membershipId))?.moduleIds === "m03", "a pending invitation is not changed here");
    ok((await getMembership(active.membershipId))?.moduleIds === "", "rejected calls leave the stored modules unchanged");

    console.log("check-mitwirkende-module: ok");
  } finally {
    setMembershipStoreTestHooks(null);
    setAuditStoreTestHooks(null);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
