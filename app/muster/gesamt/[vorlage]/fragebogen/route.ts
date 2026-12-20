import { NextResponse } from "next/server";

/** Muster gibt es nur noch als Ansicht im Browser (CoS 15.12.): die frühere Datei-Adresse leitet auf /muster. */
export function GET(request: Request) {
  return NextResponse.redirect(new URL("/muster", request.url), 308);
}
