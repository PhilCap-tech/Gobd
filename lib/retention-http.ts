/**
 * GET /api/cron/loeschlauf (Vercel Cron, täglich). Bearer CRON_SECRET.
 * - `?modus=trockenlauf`: immer nur zählen (auf Abruf); ist kein Löschlauf-Schalter an, läuft der allgemeine
 *   Löschlauf dabei nicht (Antwort mode "off").
 * - sonst: RETENTION_DRY_RUN_ENABLED -> nur zählen (gewinnt immer, auch wenn EXECUTE gesetzt ist);
 *   nur RETENTION_EXECUTE_ENABLED -> ausführen; beides aus -> nichts.
 * Anmeldecodes (GB-81): Der Sweep abgelaufener Anmeldecodes (gobd/login-code/, >24 h) hängt nicht an
 * RETENTION_EXECUTE_ENABLED. Er löscht täglich, außer bei `?modus=trockenlauf` oder RETENTION_DRY_RUN_ENABLED
 * (dann nur zählen). Sind beide Löschlauf-Schalter aus, läuft nur der Sweep (auch bei `?modus=trockenlauf`).
 * Antwort und Log: nur Zähler, keine IDs, keine Adressen.
 */
import { cronAuthorized } from "@/lib/cron-auth";
import { logError } from "@/lib/log-error";
import { defaultLoginCodeSweepIo, sweepLoginCodes, type LoginCodeSweepIo, type LoginCodeSweepReport } from "@/lib/login-code-sweep";
import { retentionDryRunEnabled, retentionExecuteEnabled } from "@/lib/pricing-model";
import { retentionLogLine, runRetention, type RetentionIo } from "@/lib/retention-run";

export const RETENTION_HEADERS = { "Cache-Control": "private, no-store" } as const;

export async function handleRetentionCron(
  request: Request,
  deps: {
    secret?: string;
    io?: () => RetentionIo | Promise<RetentionIo>;
    now?: Date;
    loginCodes?: LoginCodeSweepIo;
  } = {},
): Promise<{ status: number; body: unknown }> {
  const secret = (deps.secret ?? process.env.CRON_SECRET ?? "").trim();
  if (!cronAuthorized(request, secret)) {
    return { status: 401, body: { error: "unauthorized" } };
  }
  const url = new URL(request.url);
  const forcedDry = url.searchParams.get("modus") === "trockenlauf";
  const switches = { dryRun: retentionDryRunEnabled(), execute: retentionExecuteEnabled() };
  // Trockenlauf gewinnt immer: auch bei Fehlkonfiguration (beide Schalter an) wird nie gelöscht.
  const execute = !forcedDry && !switches.dryRun && switches.execute;
  // Anmeldecodes (GB-81): unabhängig von RETENTION_EXECUTE_ENABLED; nur ein Trockenlauf zählt.
  const sweepExecute = !forcedDry && !switches.dryRun;
  // Anmeldecodes und Zähler (GB-76): älter als 24 Stunden. Ein Fehler hier bricht den Lauf nicht ab.
  const sweepCodes = async (): Promise<LoginCodeSweepReport | { error: string } | undefined> => {
    const codeIo = deps.loginCodes ?? (deps.io ? null : defaultLoginCodeSweepIo());
    if (!codeIo) return undefined;
    try {
      const loginCodes = await sweepLoginCodes(codeIo, { execute: sweepExecute, now: deps.now?.getTime() });
      console.info("[loeschlauf] login-code", JSON.stringify(loginCodes));
      return loginCodes;
    } catch (error) {
      logError("[loeschlauf] login-code nicht bereinigt", error);
      return { error: "unavailable" };
    }
  };
  // Allgemeiner Löschlauf nur, wenn einer seiner Schalter an ist (RETENTION_EXECUTE_ENABLED oder
  // RETENTION_DRY_RUN_ENABLED). Sind beide aus, bleiben Kunden- und Entwurfsdaten unberührt, auch bei
  // `?modus=trockenlauf`; dann läuft nur der Anmeldecode-Sweep.
  if (!switches.execute && !switches.dryRun) {
    // Allgemeiner Löschlauf aus: nur Anmeldecodes bereinigen.
    const loginCodes = await sweepCodes();
    return { status: 200, body: { mode: "off", switches, ...(loginCodes ? { loginCodes } : {}) } };
  }
  try {
    const io = deps.io ? await deps.io() : (await import("@/lib/retention-io")).defaultRetentionIo();
    const report = await runRetention(io, { execute, now: deps.now });
    console.info("[loeschlauf]", retentionLogLine(report));
    const loginCodes = await sweepCodes();
    return { status: 200, body: { ...report, ...(loginCodes ? { loginCodes } : {}), switches } };
  } catch (error) {
    logError("[loeschlauf] Lauf abgebrochen", error);
    return { status: 503, body: { error: "unavailable", switches } };
  }
}
