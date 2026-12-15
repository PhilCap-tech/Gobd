import type { Metadata } from "next";
import Link from "next/link";
import { CrumbJsonLd } from "@/components/json-ld";
import { MusterAnsicht } from "@/components/muster-ansicht";
import { MusterUpsell } from "@/components/muster-upsell";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { MV_EYEBROW, MV_HEADING, MV_LEAD } from "@/lib/muster-viewer-copy";
import { gesamtMusterPath, getGesamtMuster, MUSTER_VORLAGEN } from "@/lib/module-muster";
import { canonicalUrl, withOgImage } from "@/lib/seo";
import { MUSTER_INDEX_PATH } from "@/lib/bereich-muster";

const PAGE_TITLE = "Muster ansehen: Gesamtdokument im Browser (fiktiv) | GoBD Verfahrensdoku";
const PAGE_DESCRIPTION =
  "Muster-Verfahrensdokumentation im Browser ansehen, Seite für Seite, für Dienstleister, Handel, E-Commerce, Gastronomie und Handwerk/Bau. Fiktive Beispiele, kein Download, keine Steuerberatung.";
const DEFAULT_VORLAGE = "dienstleister";

export const metadata: Metadata = {
  title: { absolute: PAGE_TITLE },
  description: PAGE_DESCRIPTION,
  alternates: { canonical: canonicalUrl(MUSTER_INDEX_PATH) },
  openGraph: withOgImage({
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: canonicalUrl(MUSTER_INDEX_PATH),
    locale: "de_DE",
    type: "website",
  }),
};

export default function MusterIndexPage() {
  const muster = getGesamtMuster(DEFAULT_VORLAGE)!;
  return (
    <>
      <CrumbJsonLd
        items={[
          { name: "Startseite", path: "/" },
          { name: "Muster", path: "/muster" },
        ]}
      />
      <SiteHeader backHref="/#muster" backLabel="Startseite" menu />
      <main className="wrap partner-copy">
        <section className="hero">
          <p className="kicker">{MV_EYEBROW} · fiktiv</p>
          <h1>{MV_HEADING}</h1>
          <p className="lead">{MV_LEAD}</p>
          <p className="prose">{muster.steckbrief}</p>
          <p className="muster-links" id="vorlagen">
            {MUSTER_VORLAGEN.map((vorlage) => {
              const item = getGesamtMuster(vorlage)!;
              return vorlage === DEFAULT_VORLAGE ? (
                <strong key={vorlage}>{item.label}</strong>
              ) : (
                <span key={vorlage}>
                  {" · "}
                  <Link href={gesamtMusterPath(vorlage)}>{item.label}</Link>
                </span>
              );
            })}
          </p>
        </section>

        <section className="block" id="ansicht">
          <MusterAnsicht vorlage={DEFAULT_VORLAGE} />
        </section>

        <MusterUpsell />

        <p className="disclaimer">
          Muster der IKAT GmbH, gobd-doku-erstellen.de. Alle Unternehmen sind erfunden. Keine Steuer-, Rechts- oder
          Prüfungsberatung.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
