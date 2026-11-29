import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VerweildauerAdminSection } from "@/components/verweildauer-admin";
import { isAmpelAdminEmail } from "@/lib/ampel-admin";
import { getSessionEmail } from "@/lib/auth";
import { buildVerweildauerReport, type VerweildauerReport } from "@/lib/verweildauer";
import { readVerweildauerRows } from "@/lib/verweildauer-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verweildauer nach Quelle",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
};

export default async function VerweildauerAdminPage() {
  const email = await getSessionEmail();
  if (!isAmpelAdminEmail(email)) notFound();

  let report: VerweildauerReport | null = null;
  let configured = false;
  let failed = false;
  try {
    const loaded = await readVerweildauerRows();
    configured = loaded.configured;
    if (loaded.configured) {
      report = buildVerweildauerReport(loaded.rows, { now: new Date() });
    }
  } catch {
    failed = true;
  }

  return (
    <main className="wrap page ampel-admin">
      <h1>Verweildauer nach Quelle</h1>
      <VerweildauerAdminSection report={report} configured={configured} failed={failed} />
    </main>
  );
}
