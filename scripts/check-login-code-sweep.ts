/**
 * GB-81: Anmeldecode-Sweep im Löschlauf-Cron ist vom Retention-Schalter entkoppelt.
 * 1. RETENTION_EXECUTE_ENABLED aus, kein Trockenlauf -> Sweep mit execute: true, runRetention läuft nicht.
 * 2. Beide Löschlauf-Schalter aus, ?modus=trockenlauf -> runRetention läuft als Trockenlauf (mode dry-run),
 *    Sweep mit execute: false, nichts wird gelöscht.
 * 3. RETENTION_EXECUTE_ENABLED an -> bisheriges Verhalten (Sweep wie der Löschlauf, Trockenlauf zählt nur).
 * Synthetisch: kein Netz, kein Blob, kein Sheet.
 *
 *   npx tsx scripts/check-login-code-sweep.ts
 */
import assert from "node:assert/strict";

for (const name of [
  "RETENTION_EXECUTE_ENABLED", "RETENTION_DRY_RUN_ENABLED", "CRON_SECRET", "BLOB_READ_WRITE_TOKEN",
  "RESEND_API_KEY", "STRIPE_SECRET_KEY", "VERCEL_ENV",
]) delete process.env[name];

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-17T03:00:00.000Z");

async function main() {
  const http = await import("@/lib/retention-http");
  type RetentionIo = import("@/lib/retention-run").RetentionIo;

  let passed = 0;
  const check = async (name: string, run: () => Promise<void>) => {
    await run();
    passed += 1;
    console.log(`ok: ${name}`);
  };

  /** Retention-IO, das jeden Zugriff zählt: so ist sichtbar, ob runRetention lief. */
  const retentionSpy = () => {
    const calls: string[] = [];
    const io = new Proxy({} as RetentionIo, {
      get: (_target, prop) => prop === "then" ? undefined : async () => {
        calls.push(String(prop));
        if (prop === "listDrafts") return { drafts: [], truncated: false };
        if (prop === "ds24Known") return false;
        if (String(prop).startsWith("list")) return [];
        return undefined;
      },
    });
    return { calls, io: () => io };
  };

  /** Anmeldecode-IO: ein Eintrag älter als 24 h, einer neu. */
  const codeSpy = () => {
    const removed: string[][] = [];
    const io = {
      list: async () => [
        { key: "alt", at: NOW.getTime() - 25 * HOUR },
        { key: "neu", at: NOW.getTime() - 1 * HOUR },
      ],
      remove: async (keys: string[]) => void removed.push(keys),
    };
    return { removed, io };
  };

  const req = (q = "") =>
    new Request(`https://x/api/cron/loeschlauf${q}`, { headers: { authorization: "Bearer s3cret" } });

  const setEnv = (values: { execute?: boolean; dryRun?: boolean }) => {
    if (values.execute) process.env.RETENTION_EXECUTE_ENABLED = "true";
    else delete process.env.RETENTION_EXECUTE_ENABLED;
    if (values.dryRun) process.env.RETENTION_DRY_RUN_ENABLED = "true";
    else delete process.env.RETENTION_DRY_RUN_ENABLED;
  };

  await check("ohne CRON_SECRET 401, kein Sweep", async () => {
    setEnv({});
    const codes = codeSpy();
    const res = await http.handleRetentionCron(new Request("https://x/api/cron/loeschlauf"), {
      secret: "s3cret", loginCodes: codes.io, now: NOW,
    });
    assert.equal(res.status, 401);
    assert.equal(codes.removed.length, 0);
  });

  await check("EXECUTE aus, kein Trockenlauf: Sweep löscht, runRetention läuft nicht, mode off", async () => {
    setEnv({});
    const retention = retentionSpy();
    const codes = codeSpy();
    const res = await http.handleRetentionCron(req(), { secret: "s3cret", io: retention.io, loginCodes: codes.io, now: NOW });
    assert.equal(res.status, 200);
    const body = res.body as { mode: string; loginCodes?: { seen: number; due: number; deleted: number } };
    assert.equal(body.mode, "off");
    assert.deepEqual(retention.calls, [], "runRetention darf nicht laufen");
    assert.deepEqual(codes.removed, [["alt"]], "Sweep mit execute: true löscht Einträge > 24 h");
    assert.deepEqual(body.loginCodes, { seen: 2, due: 1, deleted: 1 });
  });

  await check("Beide Schalter aus, ?modus=trockenlauf: runRetention als Trockenlauf, Sweep zählt nur, nichts gelöscht", async () => {
    setEnv({});
    const retention = retentionSpy();
    const codes = codeSpy();
    const res = await http.handleRetentionCron(req("?modus=trockenlauf"), {
      secret: "s3cret", io: retention.io, loginCodes: codes.io, now: NOW,
    });
    assert.equal(res.status, 200);
    const body = res.body as { mode: string; loginCodes?: { seen: number; due: number; deleted: number } };
    assert.equal(body.mode, "dry-run");
    assert.ok(retention.calls.includes("listPlans"), "runRetention läuft als Vorschau");
    assert.deepEqual(retention.calls.filter((c) => !c.startsWith("list") && c !== "ds24Known"), [], "Trockenlauf schreibt nichts");
    assert.deepEqual(codes.removed, [], "Sweep mit execute: false löscht nichts");
    assert.deepEqual(body.loginCodes, { seen: 2, due: 1, deleted: 0 });
  });

  await check("EXECUTE an: Löschlauf und Sweep führen aus (wie bisher)", async () => {
    setEnv({ execute: true });
    const retention = retentionSpy();
    const codes = codeSpy();
    const res = await http.handleRetentionCron(req(), { secret: "s3cret", io: retention.io, loginCodes: codes.io, now: NOW });
    assert.equal(res.status, 200);
    const body = res.body as { mode: string; loginCodes?: { deleted: number } };
    assert.equal(body.mode, "execute");
    assert.ok(retention.calls.includes("listPlans"), "runRetention läuft");
    assert.deepEqual(codes.removed, [["alt"]]);
    assert.equal(body.loginCodes?.deleted, 1);
  });

  await check("EXECUTE an, ?modus=trockenlauf: Löschlauf und Sweep zählen nur (wie bisher)", async () => {
    setEnv({ execute: true });
    const retention = retentionSpy();
    const codes = codeSpy();
    const res = await http.handleRetentionCron(req("?modus=trockenlauf"), {
      secret: "s3cret", io: retention.io, loginCodes: codes.io, now: NOW,
    });
    const body = res.body as { mode: string; loginCodes?: { due: number; deleted: number } };
    assert.equal(body.mode, "dry-run");
    assert.ok(retention.calls.includes("listPlans"), "runRetention zählt");
    assert.deepEqual(codes.removed, []);
    assert.equal(body.loginCodes?.deleted, 0);
  });

  await check("RETENTION_DRY_RUN_ENABLED gewinnt: Löschlauf und Sweep zählen nur (wie bisher)", async () => {
    for (const execute of [false, true]) {
      setEnv({ execute, dryRun: true });
      const retention = retentionSpy();
      const codes = codeSpy();
      const res = await http.handleRetentionCron(req(), { secret: "s3cret", io: retention.io, loginCodes: codes.io, now: NOW });
      assert.equal((res.body as { mode: string }).mode, "dry-run");
      assert.ok(retention.calls.includes("listPlans"));
      assert.deepEqual(codes.removed, []);
    }
  });

  await check("Sweep-Fehler bei EXECUTE aus: 200, mode off, loginCodes error", async () => {
    setEnv({});
    const retention = retentionSpy();
    const res = await http.handleRetentionCron(req(), {
      secret: "s3cret",
      io: retention.io,
      loginCodes: { list: async () => { throw new Error("kaputt"); }, remove: async () => undefined },
      now: NOW,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { mode: "off", switches: { dryRun: false, execute: false }, loginCodes: { error: "unavailable" } });
    assert.deepEqual(retention.calls, []);
  });

  setEnv({});
  console.log(`check:login-code-sweep ${passed} Prüfungen ok`);
}

main().catch((error) => {
  console.error("check:login-code-sweep FAIL", error instanceof Error ? error.message : "error");
  process.exit(1);
});
