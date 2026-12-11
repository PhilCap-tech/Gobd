import { NextResponse } from "next/server";
import { CZICHOS_ADMIN_HEADERS, handleCzichosAdmin } from "@/lib/czichos-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Einmalige Datenkorrektur einer Firma. Wird nach Abschluss wieder entfernt. */
export async function POST(request: Request) {
  const result = await handleCzichosAdmin(request);
  return NextResponse.json(result.body, { status: result.status, headers: CZICHOS_ADMIN_HEADERS });
}
