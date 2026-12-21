import { NextResponse } from "next/server";
import { MUSTER_GLIEDERUNG_FILENAME } from "@/lib/muster-gliederung-copy";
import { buildMusterGliederungDocx } from "@/lib/muster-gliederung-docx";

export const runtime = "nodejs";

/**
 * Direktabruf der kostenlosen GoBD-Muster-Gliederung als .docx (ohne E-Mail-Eingabe, ohne Anmeldung).
 */
export function GET(): NextResponse {
  const docx = buildMusterGliederungDocx();
  return new NextResponse(new Uint8Array(docx), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": 'attachment; filename="' + MUSTER_GLIEDERUNG_FILENAME + '"',
      "Content-Length": String(docx.length),
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
