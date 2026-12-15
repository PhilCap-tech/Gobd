import type { ReactNode } from "react";
import home from "@/app/home.module.css";
import { CampaignLink } from "@/components/campaign-link";
import { HomeCtaLink } from "@/components/home-cta-link";
import { A1_HERO_AMPEL_BUTTON } from "@/lib/a1-copy";
import { CTA_SAMPLE, CTA_START } from "@/lib/offer-copy";

/**
 * Hero-CTAs der Startseite (A1). Reihenfolge: GoBD-Ampel (erster Button),
 * Fragebogen (zweiter, Outline), Muster als Textlink.
 */
export function HeroStartCtas({ extra }: { extra?: ReactNode }) {
  return (
    <div className={home.heroCtaStack}>
      <div className={home.ctas}>
        <HomeCtaLink className="btn" cta="hero_ampel" href="/ampel-check">
          {A1_HERO_AMPEL_BUTTON}
        </HomeCtaLink>
        <CampaignLink className={`btn ${home.btnSec}`} cta="hero_fragebogen" href="/fragebogen">
          {CTA_START}
        </CampaignLink>
      </div>
      <div className={`${home.ctas} ${home.heroCtaRest}`}>
        {extra}
        <HomeCtaLink className={home.textLink} cta="hero_muster" href="#muster">
          {CTA_SAMPLE}
        </HomeCtaLink>
      </div>
    </div>
  );
}
