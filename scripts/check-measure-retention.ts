/**
 * #321 retention: 30-day markers, 24-month rows, 7-day test rows.
 * starts/ stays. Dry-run does not delete. The switch defaults off.
 * A test cohort does not create a marker. Without MEASURE_HMAC_SECRET
 * the count is written and no marker file is created.
 */
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { claimMeasureOnce, setMeasureClaimRootForTest } from "@/lib/measure-claim";
import { recordIntakeStart, setMeasureNowForTest } from "@/lib/measure-record";
import { installMeasureSheetClientForTest, type MeasureSheetClient } from "@/lib/measure-store";
import { setMeasureVercelEnvForTest } from "@/lib/measure-test";
import { readFileSync } from "node:fs";
import {
  acquireLoeschlaufLock,
  LOESCHLAUF_LOCK_TTL_MS,
  setLoeschlaufLockIoForTest,
} from "@/lib/loeschlauf-lock";
import {
  confirmRowsToDelete,
  countRowsToDelete,
  markerAction,
  markerUnreadable,
  MEASURE_COUNT_TABS,
  measureRetentionMode,
  shiftDays,
  shiftMonths,
} from "@/lib/measure-retention";
import {
  MEASURE_COUNT_ONLY_TABS,
  measureRetentionLogLine,
  runMeasureRetention,
  type MeasureRetentionIo,
} from "@/lib/measure-retention-run";

const TODAY = "2026-11-23";

function MEASURE_COUNT_TABS_HAS_COHORT(tab: "home_cta" | "ampel_steps" | "messluecken"): boolean {
  const rule = MEASURE_COUNT_TABS[tab] as { cohortIndex?: number | null };
  return typeof rule.cohortIndex === "number";
}

assert.equal(shiftDays(TODAY, -30), "2026-10-24");
assert.equal(shiftDays(TODAY, -7), "2026-11-16");
assert.equal(shiftMonths(TODAY, -24), "2024-11-23");
assert.equal(measureRetentionMode({} as NodeJS.ProcessEnv), "off");
assert.equal(
  measureRetentionMode({
    MEASURE_RETENTION_DRY_RUN_ENABLED: "true",
    MEASURE_RETENTION_EXECUTE_ENABLED: "true",
  } as unknown as NodeJS.ProcessEnv),
  "dry-run",
);

const mess = countRowsToDelete({
  tab: "messluecken",
  today: TODAY,
  values: [
    ["date", "metric", "n", "channel", "cohort"],
    ["2024-11-22", "intake_start", "", "direct", "standard"],
    ["2026-11-20", "intake_start", "", "direct", "standard"],
    ["2026-11-15", "intake_start", "", "direct", "test"],
    ["2026-11-20", "intake_start", "", "direct", "test"],
    ["kein-datum", "intake_start", "", "direct", "standard"],
    ["2020-01-01", "intake_start", "", "direct", "other"],
  ],
});
assert.deepEqual(mess.rows, [2, 4]);
assert.equal(mess.testRows, 1);

const authCounts = countRowsToDelete({
  tab: "messluecken",
  today: TODAY,
  values: [
    ["date", "metric", "n", "channel", "cohort"],
    ["2024-11-22", "link_requested", "", "unknown", "standard"],
    ["2024-11-22", "verify_human", "", "direct", "standard"],
    ["2024-11-22", "verify_scanner", "", "unknown", "standard"],
    ["2026-11-22", "link_requested", "", "unknown", "standard"],
    ["2026-11-22", "verify_human", "", "unknown", "test"],
    ["2026-11-10", "verify_scanner", "", "unknown", "test"],
  ],
});
assert.deepEqual(authCounts.rows, [2, 3, 4, 7], "auth day counts follow the 24-month and 7-day rules");
assert.equal(authCounts.testRows, 1);

const home = countRowsToDelete({
  tab: "home_cta",
  today: TODAY,
  values: [
    ["date", "cta", "device"],
    ["2024-11-22", "hero_muster", "desktop"],
    ["2026-11-01", "home_view", "mobile"],
  ],
});
assert.deepEqual(home.rows, [2]);
assert.equal(home.testRows, 0);

const svVisit = countRowsToDelete({
  tab: "schnellversion_49",
  today: TODAY,
  values: [
    ["name", "arm", "variante", "branche_vorlage", "value", "step", "ziel", "day"],
    ["sv_visit", "test", "b", "", "0", "0", "", "2026-11-15"],
    ["sv_home_view", "test", "b", "", "0", "0", "", "2020-01-01"],
    ["sv_visit", "", "b", "", "0", "0", "", "2024-11-22"],
    ["sv_visit", "", "b", "", "0", "0", "", ""],
  ],
});
assert.deepEqual(svVisit.rows, [4], "sv_visit uses column H and 24 months, not the 7-day test rule");
assert.equal(svVisit.testRows, 0);
assert.equal(svVisit.unparseable, 1);

const verweil = countRowsToDelete({
  tab: "verweildauer",
  today: TODAY,
  values: [
    ["date", "source", "path_group", "dwell", "scroll"],
    ["2024-11-22", "ads", "/", "<10s", "<25%"],
    ["2026-05-22", "direct", "/", ">2min", ">75%"],
    ["2026-05-23", "direct", "/", ">2min", ">75%"],
  ],
});
assert.deepEqual(verweil.rows, [2, 3], "verweildauer uses the 6-month cutoff");
assert.equal(verweil.testRows, 0);

const hmac = "gobd/measure-claim/" + "a".repeat(64) + ".json";
assert.equal(markerAction(hmac, JSON.stringify({ at: "2026-10-23" }), TODAY), "delete");
assert.equal(markerAction(hmac, JSON.stringify({ at: "2026-11-01" }), TODAY), "keep");
assert.equal(markerAction(hmac, "{", TODAY), "keep");
assert.equal(markerUnreadable(hmac, "{"), true);
assert.equal(markerUnreadable("gobd/measure-claim/starts/test/ampel_result.json", "{"), false);
assert.equal(markerAction("gobd/measure-claim/starts/standard/intake_start.json", JSON.stringify({ date: "2026-11-07" }), TODAY), "skip");
assert.equal(markerAction("gobd/measure-claim/starts/test/ampel_result.json", JSON.stringify({ date: "2026-11-01" }), TODAY), "skip");
assert.equal(markerAction("gobd/intakes/row.json", "{}", TODAY), "skip");

let reads = 0;
let deletes = 0;
const io: MeasureRetentionIo = {
  async sheets() {
    reads += 1;
    return [
      {
        title: "messluecken",
        sheetId: 3,
        values: [
          ["date", "metric", "n", "channel", "cohort"],
          ["2020-01-01", "intake_start", "", "direct", "standard"],
          ["2026-11-01", "intake_start", "", "direct", "test"],
        ],
      },
      {
        title: "home_cta",
        sheetId: 4,
        values: [
          ["date", "cta", "device"],
          ["2026-11-20", "home_view", "desktop"],
        ],
      },
    ];
  },
  async deleteRows() {
    deletes += 1;
    return { deleted: 0, mismatched: 0 };
  },
  async markers() {
    return [
      { pathname: hmac, body: JSON.stringify({ at: "2026-10-01" }) },
      { pathname: "gobd/measure-claim/starts/standard/intake_start.json", body: JSON.stringify({ date: "2026-11-07" }) },
      { pathname: "gobd/measure-claim/broken.json", body: "{" },
    ];
  },
  async deleteMarkers() {
    deletes += 1;
  },
};

async function main() {
const off = await runMeasureRetention({ now: new Date("2026-11-23T12:00:00.000Z"), mode: "off", io });
assert.equal(off.mode, "off");
assert.equal(off.unreadable, 0);
assert.equal(reads, 0);
assert.equal(deletes, 0);

const dry = await runMeasureRetention({ now: new Date("2026-11-23T12:00:00.000Z"), mode: "dry-run", io });
assert.equal(dry.rows, 2);
assert.equal(dry.testRows, 1);
assert.equal(dry.markers, 1);
assert.equal(dry.unreadable, 1);
assert.equal(dry.deleted, false);
assert.equal(deletes, 0);
const line = measureRetentionLogLine(dry);
assert.match(
  line,
  /^date=2026-11-23 mode=dry-run markers=1 rows=2 test_rows=1 unreadable=1 deleted=0 rows_deleted=0 mismatched=0 tabs=messluecken:2\/0,home_cta:0\/0$/,
);
assert.equal(line.includes(hmac), false);
assert.equal(/[0-9a-f]{16,}/.test(line), false);

const savedEvent = process.env.npm_lifecycle_event;
process.env.npm_lifecycle_event = "check:measure-retention";
const blocked = await runMeasureRetention({ now: new Date("2026-11-23T12:00:00.000Z"), mode: "execute", io });
assert.equal(blocked.deleted, false);
assert.equal(deletes, 0);
if (savedEvent === undefined) delete process.env.npm_lifecycle_event;
else process.env.npm_lifecycle_event = savedEvent;

// --- verweildauer: eigener Schalter, gleicher Abgleich vor dem Löschen (#390) ---
const deletedTabs: string[] = [];
const executeIo: MeasureRetentionIo = {
  async sheets() {
    return [
      {
        title: "messluecken",
        sheetId: 3,
        values: [
          ["date", "metric", "n", "channel", "cohort"],
          ["2020-01-01", "intake_start", "", "direct", "standard"],
        ],
      },
      {
        title: "verweildauer",
        sheetId: 9,
        values: [
          ["date", "source", "path_group", "dwell", "scroll"],
          ["2024-11-22", "ads", "/", "<10s", "<25%"],
        ],
      },
    ];
  },
  async deleteRows(input) {
    deletedTabs.push(input.title);
    assert.ok(input.planned.length > 1, "Plan-Stand wird zum Abgleich übergeben");
    return { deleted: input.rows.length, mismatched: 0 };
  },
  async markers() {
    return [];
  },
  async deleteMarkers() {},
};
const savedEventExecute = process.env.npm_lifecycle_event;
delete process.env.npm_lifecycle_event;
delete process.env.VERWEILDAUER_RETENTION_EXECUTE_ENABLED;
const executeWithoutSwitch = await runMeasureRetention({
  now: new Date("2026-11-23T12:00:00.000Z"),
  mode: "execute",
  io: executeIo,
});
assert.deepEqual(deletedTabs, ["messluecken"], "execute mode without the verweildauer switch leaves that tab in place");
assert.equal(executeWithoutSwitch.rows, 2, "due verweildauer rows are still counted");
assert.deepEqual(executeWithoutSwitch.tabs.verweildauer, { due: 1, deleted: 0 });
assert.equal(executeWithoutSwitch.deleted, true);
deletedTabs.length = 0;
process.env.VERWEILDAUER_RETENTION_EXECUTE_ENABLED = "true";
const executeWithSwitch = await runMeasureRetention({
  now: new Date("2026-11-23T12:00:00.000Z"),
  mode: "execute",
  io: executeIo,
});
assert.deepEqual(deletedTabs, ["messluecken", "verweildauer"], "the verweildauer switch allows deletion after Philip decides");
assert.deepEqual(executeWithSwitch.tabs.verweildauer, { due: 1, deleted: 1 });
assert.equal(executeWithSwitch.deleted, true);
delete process.env.VERWEILDAUER_RETENTION_EXECUTE_ENABLED;
if (savedEventExecute === undefined) delete process.env.npm_lifecycle_event;
else process.env.npm_lifecycle_event = savedEventExecute;

// --- Inhaltsabgleich direkt vor dem Löschen ---
const planned = [["date", "metric"], ["2020-01-01", "a"], ["2020-01-02", "b"], ["2020-01-03", "c"]];
assert.deepEqual(
  confirmRowsToDelete({ rows: [2, 3, 4], planned, fresh: planned.map((row) => [...row]) }),
  { rows: [4, 3, 2], mismatched: 0 },
  "unveränderte Zeilen bleiben im Plan, von hinten",
);
// Fremdlauf hat Zeile 2 gelöscht: alles rutscht eine Zeile nach oben.
const shifted = [planned[0], planned[2], planned[3], ["2026-11-20", "neu"]];
assert.deepEqual(confirmRowsToDelete({ rows: [2, 3, 4], planned, fresh: shifted }), { rows: [], mismatched: 3 }, "verschobene Zeilen werden nicht gelöscht");
assert.deepEqual(confirmRowsToDelete({ rows: [2, 4], planned, fresh: planned.slice(0, 3) }), { rows: [2], mismatched: 1 }, "fehlende Zeile zählt als Abweichung");
assert.deepEqual(confirmRowsToDelete({ rows: [1], planned, fresh: planned }), { rows: [], mismatched: 1 }, "Kopfzeile nie");
assert.deepEqual(
  confirmRowsToDelete({ rows: [2], planned: [["h"], [" 2020-01-01 ", "a", ""]], fresh: [["h"], ["2020-01-01", "a"]] }),
  { rows: [2], mismatched: 0 },
  "Leerzeichen und leere Endzellen ändern den Abgleich nicht",
);

// --- sv_visit nur Zählung, Tab-Aufteilung, Abweichung im scharfen Lauf ---
assert.equal(MEASURE_COUNT_ONLY_TABS.has("schnellversion_49"), true);
const deleteCalls: Array<{ title: string; rows: number[] }> = [];
const execIo: MeasureRetentionIo = {
  async sheets() {
    return [
      {
        title: "messluecken",
        sheetId: 3,
        values: [
          ["date", "metric", "n", "channel", "cohort"],
          ["2020-01-01", "intake_start", "", "direct", "standard"],
          ["2026-11-01", "intake_start", "", "direct", "test"],
          ["2026-11-20", "intake_start", "", "direct", "test"],
        ],
      },
      {
        title: "home_cta",
        sheetId: 4,
        values: [["date", "cta", "device"], ["2024-11-01", "home_view", "desktop"]],
      },
      {
        title: "schnellversion_49",
        sheetId: 5,
        values: [
          ["name", "arm", "variante", "branche_vorlage", "value", "step", "ziel", "day"],
          ["sv_visit", "", "b", "", "0", "0", "", "2024-11-01"],
        ],
      },
    ];
  },
  async deleteRows(input) {
    deleteCalls.push({ title: input.title, rows: input.rows });
    // home_cta: Zeile hat sich seit dem Plan geändert.
    if (input.title === "home_cta") return { deleted: 0, mismatched: input.rows.length };
    return { deleted: input.rows.length, mismatched: 0 };
  },
  async markers() {
    return [];
  },
  async deleteMarkers() {
    throw new Error("keine Marker fällig");
  },
};
const lifecycle = process.env.npm_lifecycle_event;
process.env.npm_lifecycle_event = "";
const exec = await runMeasureRetention({ now: new Date("2026-11-23T12:00:00.000Z"), mode: "execute", io: execIo });
if (lifecycle === undefined) delete process.env.npm_lifecycle_event;
else process.env.npm_lifecycle_event = lifecycle;
assert.deepEqual(
  deleteCalls,
  [
    { title: "messluecken", rows: [3, 2] },
    { title: "home_cta", rows: [2] },
  ],
  "schnellversion_49 wird vom allgemeinen Lauf nie gelöscht",
);
assert.deepEqual(exec.tabs, {
  messluecken: { due: 2, deleted: 2 },
  home_cta: { due: 1, deleted: 0 },
  schnellversion_49: { due: 1, deleted: 0 },
});
assert.equal(exec.rowsDeleted, 2);
assert.equal(exec.mismatched, 1);
assert.equal(exec.deleted, true);
const execLine = measureRetentionLogLine(exec);
assert.match(execLine, / rows_deleted=2 mismatched=1 tabs=messluecken:2\/2,home_cta:1\/0,schnellversion_49:1\/0$/);
assert.equal(execLine.includes("2024-11-01") || execLine.includes("home_view") || execLine.includes("sv_visit"), false, "Log ohne Zeileninhalt");

// --- 7-Tage-Regel: nur wo Testzeilen erkennbar sind ---
// home_cta und ampel_steps: Testverkehr wird gar nicht geschrieben (suppressesOldStat), keine Kohortenspalte.
const homeOld = countRowsToDelete({ tab: "home_cta", today: TODAY, values: [["date", "cta", "device"], ["2026-11-01", "home_view", "desktop"]] });
assert.deepEqual(homeOld.rows, [], "home_cta: kein erfundenes Testmerkmal, 24 Monate");
const ampelOld = countRowsToDelete({
  tab: "ampel_steps",
  today: TODAY,
  values: [["date", "event", "n", "status", "choice", "valid", "v", "device"], ["2026-11-01", "ampel_start", "", "", "", "", "", "desktop"]],
});
assert.deepEqual(ampelOld.rows, [], "ampel_steps: kein erfundenes Testmerkmal, 24 Monate");
const homeRoute = readFileSync("app/api/home/cta/route.ts", "utf8");
assert.match(homeRoute, /if \(test\) return empty\(204\);/, "home_cta schreibt keinen Testverkehr");
const ampelRoute = readFileSync("app/api/ampel/step/route.ts", "utf8");
assert.match(ampelRoute, /if \(!test\) await recordAmpelStep\(/, "ampel_steps schreibt keinen Testverkehr");
assert.equal(MEASURE_COUNT_TABS_HAS_COHORT("home_cta"), false);
assert.equal(MEASURE_COUNT_TABS_HAS_COHORT("ampel_steps"), false);
assert.equal(MEASURE_COUNT_TABS_HAS_COHORT("messluecken"), true);

// --- Sperre ---
setLoeschlaufLockIoForTest(null);
const t0 = new Date(Math.floor(Date.UTC(2026, 10, 29, 3, 15) / LOESCHLAUF_LOCK_TTL_MS) * LOESCHLAUF_LOCK_TTL_MS + 60_000);
assert.equal(await acquireLoeschlaufLock(t0), "acquired");
assert.equal(await acquireLoeschlaufLock(new Date(t0.getTime() + 1000)), "busy", "zweiter Aufruf im selben Fenster");
const nextSlot = new Date(t0.getTime() + LOESCHLAUF_LOCK_TTL_MS - 30_000);
assert.equal(await acquireLoeschlaufLock(nextSlot), "busy", "nächstes Fenster, Vorgänger jünger als TTL");
assert.equal(await acquireLoeschlaufLock(new Date(t0.getTime() + 3 * LOESCHLAUF_LOCK_TTL_MS)), "acquired", "nach Ablauf der TTL wieder frei");
setLoeschlaufLockIoForTest(null);
const raced = await Promise.all([acquireLoeschlaufLock(t0), acquireLoeschlaufLock(t0), acquireLoeschlaufLock(t0)]);
assert.equal(raced.filter((state) => state === "acquired").length, 1, "gleichzeitige Aufrufe: genau einer erhält die Sperre");
setLoeschlaufLockIoForTest({
  async create() {
    return "created";
  },
  async read() {
    return "{kaputt";
  },
});
assert.equal(await acquireLoeschlaufLock(t0), "busy", "unlesbarer Vorgänger gilt als belegt");
setLoeschlaufLockIoForTest(null);

// --- SV-Purge: Abgleich vor dem Löschen, Abweichungen gezählt ---
{
  const { runScheduledSvPurge } = await import("@/lib/schnellversion-purge");
  const svValues = [
    ["name", "arm", "variante", "branche_vorlage", "value", "step", "ziel", "day"],
    ["sv_visit", "", "b", "", "0", "0", "", "2024-01-01"],
    ["sv_visit", "", "b", "", "0", "0", "", "2024-01-02"],
  ];
  const seen: Array<{ rows: number[]; planned: string[][] }> = [];
  const sv = await runScheduledSvPurge(new Date("2026-11-23T12:00:00.000Z"), { SCHNELLVERSION_49_PURGE: "1" }, async () => [], {
    visits: {
      list: async () => svValues,
      remove: async (rows, plannedValues) => {
        seen.push({ rows, planned: plannedValues });
        return { deleted: 1, mismatched: 1 };
      },
    },
  });
  assert.ok(sv);
  assert.deepEqual(seen, [{ rows: [3, 2], planned: svValues }], "SV-Purge übergibt den Plan-Stand zum Abgleich");
  assert.equal(sv.visitsDue, 2);
  assert.equal(sv.visitsDeleted, 1);
  assert.equal(sv.visitsMismatched, 1);
}

// --- Route: Doppelaufruf, Trockenlauf löscht auch die Zählung nicht ---
const savedEnv = { ...process.env };
process.env.CRON_SECRET = "check-measure-retention";
process.env.MEASURE_RETENTION_EXECUTE_ENABLED = "true";
delete process.env.MEASURE_RETENTION_DRY_RUN_ENABLED;
delete process.env.RETENTION_DRY_RUN_ENABLED;
delete process.env.RETENTION_EXECUTE_ENABLED;
delete process.env.SCHNELLVERSION_49_PURGE;
const logs: string[] = [];
const info = console.info;
console.info = (...args: unknown[]) => {
  logs.push(args.map(String).join(" "));
};
try {
  const { GET } = await import("@/app/api/cron/loeschlauf/route");
  const call = (query = "") =>
    GET(new Request(`http://localhost/api/cron/loeschlauf${query}`, { headers: { authorization: "Bearer check-measure-retention" } }));
  const unauthorized = await GET(new Request("http://localhost/api/cron/loeschlauf"));
  assert.equal(unauthorized.status, 401);
  assert.equal(logs.length, 0, "ohne Bearer keine Sperre und kein Lauf");
  const [first, second] = await Promise.all([call(), call()]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(logs.filter((entry) => entry.includes("Sperre aktiv")).length, 1, "zweiter gleichzeitiger Aufruf bricht ab");
  assert.equal(logs.filter((entry) => entry.startsWith("[zaehlung-loeschung]")).length, 1, "nur ein Zählungs-Lauf");
  logs.length = 0;
  const dryResponse = await call("?modus=trockenlauf");
  // Der Kundenlauf kann im Build ohne Sheet 503 liefern; dann läuft die Zählung nicht.
  const dryLine = logs.find((entry) => entry.startsWith("[zaehlung-loeschung]")) ?? "";
  if (dryResponse.status === 200) assert.match(dryLine, /mode=dry-run/, "?modus=trockenlauf zählt auch die Zählung nur");
  assert.equal(/mode=execute/.test(dryLine), false, "Trockenlauf führt nie aus");
  assert.equal(logs.some((entry) => entry.includes("Sperre aktiv")), false, "Trockenlauf braucht keine Sperre");
  const { measureRetentionModeForCron } = await import("@/lib/measure-retention-run");
  const executeEnv = { MEASURE_RETENTION_EXECUTE_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
  assert.equal(measureRetentionModeForCron(true, executeEnv), "dry-run", "?modus=trockenlauf: Zählung nur zählen");
  assert.equal(measureRetentionModeForCron(false, executeEnv), "execute");
  assert.equal(measureRetentionModeForCron(true, {} as NodeJS.ProcessEnv), "off");
} finally {
  console.info = info;
  for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
  Object.assign(process.env, savedEnv);
}

delete process.env.MEASURE_HMAC_SECRET;
const root = mkdtempSync(path.join(tmpdir(), "measure-hmac-"));
setMeasureClaimRootForTest(root);
setMeasureVercelEnvForTest("production");
setMeasureNowForTest(() => new Date("2026-11-23T11:00:00.000Z"));
const written: string[][] = [];
const titles: string[] = [];
const client: MeasureSheetClient = {
  async get() {
    return { data: { sheets: titles.map((title, index) => ({ properties: { title, sheetId: index + 1 } })) } };
  },
  async batchUpdate(args) {
    const title = args.requestBody.requests[0]?.addSheet?.properties.title ?? "";
    if (!title || titles.includes(title)) throw new Error("exists");
    titles.push(title);
    return { data: { replies: [{ addSheet: { properties: { sheetId: titles.length } } }] } };
  },
  async valuesGet(args) {
    if (String(args.range).endsWith("!A:E")) return { data: { values: written.map((row) => [...row]) } };
    return { data: { values: written[0] ? [[...written[0]]] : [] } };
  },
  async valuesAppend(args) {
    for (const row of args.requestBody.values) written.push([...row]);
    return { data: {} };
  },
};
installMeasureSheetClientForTest({ client, configured: true });
assert.equal(await claimMeasureOnce("intake", "email:buyer@example.com:default"), "unkeyed");
await recordIntakeStart({ draftKey: "email:buyer@example.com:default", email: "buyer@example.com" });
await recordIntakeStart({ draftKey: "email:buyer@example.com:default", email: "buyer@example.com" });
assert.equal(written.filter((row) => row[1] === "intake_start").length, 2);
await recordIntakeStart({
  draftKey: "email:delivered@resend.dev:default",
  email: "delivered@resend.dev",
});
assert.equal(readdirSync(root).length, 0);

const privacy = await import("node:fs").then((fs) => fs.readFileSync("content/legal/datenschutz-v3.md", "utf8"));
assert.ok(privacy.includes("löschen ihn 30 Tage nach seiner Anlage."));
assert.ok(privacy.includes("Die Zählwerte löschen wir 24 Monate nach dem jeweiligen Zähltag"));
assert.ok(
  privacy.includes(
    "Die Zeilen der Verweildauer-Messung (Abschnitt 6) löschen wir sechs Monate nach dem jeweiligen Zähltag.",
  ),
);
assert.ok(privacy.includes("als interne Tests gekennzeichnete Zählwerte 7 Tage nach dem jeweiligen Zähltag (Abschnitt 21)."));
assert.ok(privacy.includes("die wir als interne Tests kennzeichnen (Abschnitt 6), löschen wir 7 Tage nach dem jeweiligen Zähltag."));
assert.equal(privacy.includes("spätestens nach 7 Tagen"), false);
assert.ok(privacy.includes("Ihren Widerspruch prüfen wir und teilen Ihnen das Ergebnis mit. Unabhängig davon löschen wir jeden Messmarker 30 Tage nach seiner Anlage."));
assert.equal(privacy.includes("zählen Ihre weiteren Schritte nicht mehr personenbezogen"), false);
const cookies = await import("node:fs").then((fs) => fs.readFileSync("content/legal/cookies-v3.md", "utf8"));
assert.ok(cookies.includes("## Eigene Schrittzählung"));
assert.ok(cookies.includes("Ohne Einwilligung übermitteln wir über diese Marketing-Dienste keine Daten an Google."));

console.log("check-measure-retention: ok");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
