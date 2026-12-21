import type { Metadata } from "next";
import Link from "next/link";
import { CrumbJsonLd } from "@/components/json-ld";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import {
  MG_DISCLAIMER,
  MG_DOCX_CTA,
  MG_EYEBROW,
  MG_FRAGEBOGEN_CTA,
  MG_HEADING,
  MG_LEAD,
  MG_MUSTER_CROSSLINK_LABEL,
  MG_MUSTER_CROSSLINK_PREFIX,
  MG_NO_GATE_NOTE,
  MG_OVERVIEW_HEADING,
  MG_OVERVIEW_INTRO,
  MG_PACKAGES,
  MG_TRANSITION_HEADING,
  MG_TRANSITION_HINT,
  MG_TRANSITION_INTRO,
  MUSTER_GLIEDERUNG_DESCRIPTION,
  MUSTER_GLIEDERUNG_DOCX_PATH,
  MUSTER_GLIEDERUNG_FILENAME,
  MUSTER_GLIEDERUNG_PATH,
  MUSTER_GLIEDERUNG_TITLE,
} from "@/lib/muster-gliederung-copy";
import { getGliederungSections } from "@/lib/muster-gliederung-docx";
import { canonicalUrl, withOgImage } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: MUSTER_GLIEDERUNG_TITLE },
  description: MUSTER_GLIEDERUNG_DESCRIPTION,
  robots: { index: true, follow: true },
  alternates: { canonical: canonicalUrl(MUSTER_GLIEDERUNG_PATH) },
  openGraph: withOgImage({
    title: MUSTER_GLIEDERUNG_TITLE,
    description: MUSTER_GLIEDERUNG_DESCRIPTION,
    url: canonicalUrl(MUSTER_GLIEDERUNG_PATH),
    locale: "de_DE",
    type: "website",
  }),
};

export default function MusterGliederungPage() {
  const sections = getGliederungSections();

  return (
    <>
      <CrumbJsonLd
        items={[
          { name: "Startseite", path: "/" },
          { name: "Muster", path: "/muster" },
          { name: "Muster-Gliederung", path: MUSTER_GLIEDERUNG_PATH },
        ]}
      />
      <SiteHeader backHref="/#muster" backLabel="Startseite" menu />
      <main className="wrap partner-copy">
        <section className="hero">
          <p className="kicker">{MG_EYEBROW}</p>
          <h1>{MG_HEADING}</h1>
          <p className="lead">{MG_LEAD}</p>
          <div className="actions">
            <a
              className="btn"
              href={MUSTER_GLIEDERUNG_DOCX_PATH}
              download={MUSTER_GLIEDERUNG_FILENAME}
            >
              {MG_DOCX_CTA}
            </a>
            <Link className="btn ghost" href="/fragebogen">
              {MG_FRAGEBOGEN_CTA}
            </Link>
          </div>
          <p className="hint">{MG_NO_GATE_NOTE}</p>
        </section>

        <section className="block" id="gliederung">
          <h2>{MG_OVERVIEW_HEADING}</h2>
          <p className="prose">{MG_OVERVIEW_INTRO}</p>

          {sections.map((section) => (
            <div key={section.teil} style={{ marginTop: "28px" }}>
              <h3>{section.titel}</h3>
              <p className="prose">{section.kurz}</p>
              <ol
                className="prose-list"
                start={section.module[0]?.nr ?? 1}
              >
                {section.module.map((modul) => (
                  <li key={modul.id} style={{ marginBottom: "10px" }}>
                    <strong>
                      Kapitel {modul.nr}: {modul.titel}
                    </strong>{" "}
                    — {modul.kurz}
                  </li>
                ))}
              </ol>
            </div>
          ))}

          <div className="actions" style={{ marginTop: "24px" }}>
            <a
              className="btn"
              href={MUSTER_GLIEDERUNG_DOCX_PATH}
              download={MUSTER_GLIEDERUNG_FILENAME}
            >
              {MG_DOCX_CTA}
            </a>
          </div>
        </section>

        <section className="upsell" id="fragebogen-uebergang" aria-labelledby="transition-heading">
          <h2 id="transition-heading">{MG_TRANSITION_HEADING}</h2>
          <p className="prose">{MG_TRANSITION_INTRO}</p>
          <ul className="prose-list">
            {MG_PACKAGES.map((pkg) => (
              <li key={pkg.name}>
                <strong>
                  {pkg.name} ({pkg.price}):
                </strong>{" "}
                {pkg.summary}
              </li>
            ))}
          </ul>
          <div className="actions">
            <Link className="btn" href="/fragebogen">
              {MG_FRAGEBOGEN_CTA}
            </Link>
          </div>
          <p className="hint">{MG_TRANSITION_HINT}</p>
          <p className="prose" style={{ marginTop: "16px" }}>
            {MG_MUSTER_CROSSLINK_PREFIX}{" "}
            <Link href="/muster">{MG_MUSTER_CROSSLINK_LABEL}</Link>
          </p>
        </section>

        <p className="disclaimer">{MG_DISCLAIMER}</p>
      </main>
      <SiteFooter />
    </>
  );
}
