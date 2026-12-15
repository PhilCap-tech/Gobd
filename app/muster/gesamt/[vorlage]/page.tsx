import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CrumbJsonLd } from "@/components/json-ld";
import { MusterAnsicht } from "@/app/muster/muster-ansicht";
import { MusterUpsell } from "@/components/muster-upsell";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { gesamtMusterPath, getGesamtMuster, isMusterVorlage, MUSTER_VORLAGEN } from "@/lib/module-muster";
import { MV_LEAD } from "@/lib/muster-viewer-copy";
import { canonicalUrl } from "@/lib/seo";

type Params = { params: Promise<{ vorlage: string }> };

export function generateStaticParams() {
  return MUSTER_VORLAGEN.map((vorlage) => ({ vorlage }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { vorlage } = await params;
  const muster = getGesamtMuster(vorlage);
  if (!muster) return { title: "Muster" };
  const title = `Muster-Gesamtdokument: ${muster.label} (fiktiv) | GoBD Verfahrensdoku`;
  const description = `Fiktives Gesamtdokument mit 24 Modulen für die Vorlage ${muster.label}, im Browser ansehen. Kein Download, keine Steuerberatung.`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: canonicalUrl(`/muster/gesamt/${vorlage}`) },
  };
}

export default async function GesamtMusterPage({ params }: Params) {
  const { vorlage } = await params;
  if (!isMusterVorlage(vorlage)) notFound();
  const muster = getGesamtMuster(vorlage)!;

  return (
    <>
      <CrumbJsonLd
        items={[
          { name: "Startseite", path: "/" },
          { name: "Muster", path: "/muster" },
          { name: muster.label, path: `/muster/gesamt/${vorlage}` },
        ]}
      />
      <SiteHeader backHref="/muster" backLabel="← Alle Muster" />
      <main className="wrap partner-copy">
        <section className="hero">
          <p className="kicker">Muster-Gesamtdokument · fiktiv</p>
          <h1>{muster.label}</h1>
          <p className="lead">{muster.steckbrief}</p>
          <p className="prose">{MV_LEAD}</p>
          <p className="muster-links">
            {MUSTER_VORLAGEN.map((item) => {
              const other = getGesamtMuster(item)!;
              return item === vorlage ? (
                <strong key={item}>{other.label}</strong>
              ) : (
                <span key={item}>
                  {" · "}
                  <Link href={gesamtMusterPath(item)}>{other.label}</Link>
                </span>
              );
            })}
          </p>
        </section>

        <section className="block" id="ansicht">
          <MusterAnsicht vorlage={vorlage} />
        </section>

        <MusterUpsell />

        <p className="disclaimer">
          Muster der IKAT GmbH. Alle Angaben sind fiktiv. Keine Steuer-, Rechts- oder Prüfungsberatung.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
