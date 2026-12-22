import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { LegalPage } from "@/components/legal-page";
import { notFound } from "next/navigation";
import { faqAvailable, faqEntries, readFaqMarkdown } from "@/lib/faq-entries";
import { faqPageJsonLd } from "@/lib/jsonld";
import { LegalMarkdown } from "@/lib/legal-markdown";
import { canonicalUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: "Verfahrensdokumentation FAQ: Ablauf, Preise & Updates" },
  description:
    "Verfahrensdokumentation FAQ: Antworten zu Ablauf, 99 € einmalig zzgl. USt, optional 49 €/Jahr und PDF-Entwurf. Keine Steuerberatung. Jetzt lesen.",
  alternates: { canonical: canonicalUrl("/faq") },
};

export default function FaqPage() {
  // Neues Modell ohne faq-v3.md: keine FAQ (auch kein FAQ-JSON-LD).
  if (!faqAvailable()) notFound();
  const source = readFaqMarkdown();
  return (
    <>
      <JsonLd data={faqPageJsonLd(faqEntries(source))} />
      <LegalPage title="FAQ" crumbPath="/faq" menu>
        <LegalMarkdown source={source} />
      </LegalPage>
    </>
  );
}
