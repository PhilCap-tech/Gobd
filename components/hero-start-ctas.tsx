import home from "@/app/home.module.css";
import { CampaignLink } from "@/components/campaign-link";
import { HomeCtaLink } from "@/components/home-cta-link";
import {
  L3_HERO_AMPEL_BUTTON,
  L3_HERO_MUSTER_LINK,
  L3_HERO_START_BUTTON,
  L3_HERO_TRUST_SUFFIX,
} from "@/lib/landing-3stufen-copy";

/**
 * Hero-Buttons der Startseite (Conversion Woche 1): direkter Einstieg in die
 * Dokumentation als Haupt-CTA, GoBD-Ampel als sekundärer CTA, darunter
 * Orientierungszeile mit Link zum Muster.
 */
export function HeroStartCtas() {
  return (
    <>
      <div className={home.l3HeroBtns}>
        <CampaignLink className="btn" cta="hero_fragebogen" href="/fragebogen">
          {L3_HERO_START_BUTTON}
        </CampaignLink>
        <HomeCtaLink className={`btn ${home.btnSec}`} cta="hero_ampel" href="/ampel-check">
          {L3_HERO_AMPEL_BUTTON}
        </HomeCtaLink>
      </div>
      <p className={home.l3HeroSubline}>
        <HomeCtaLink className={home.l3HeroMusterLink} cta="hero_muster" href="#muster">
          {L3_HERO_MUSTER_LINK}
        </HomeCtaLink>
        {" · "}
        {L3_HERO_TRUST_SUFFIX}
      </p>
    </>
  );
}
