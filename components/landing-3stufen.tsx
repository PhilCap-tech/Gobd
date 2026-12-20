import Link from "next/link";
import home from "@/app/home.module.css";
import { ExpertenSiegel } from "@/components/experten-siegel";
import { HeroStartCtas } from "@/components/hero-start-ctas";
import {
  L3_AMPEL_CARD,
  L3_HERO_EYEBROW,
  L3_HERO_HEADLINE,
  L3_HERO_HINT,
  L3_HERO_LEAD,
  L3_SEAL_CAPTION_TEXT,
  L3_SEAL_CAPTION_TITLE,
  L3_STEPS,
  L3_STEPS_EYEBROW,
  L3_STEPS_HEADING,
  L3_TRUST,
} from "@/lib/landing-3stufen-copy";

/** Hero nach Mockup v1: Eyebrow, H1, Lead, zwei Buttons, Hinweis, Siegel; rechts die Ampel-Karte. */
export function Landing3Hero() {
  return (
    <section className={`${home.hero} ${home.l3Hero}`}>
      <div className={`shell ${home.l3HeroGrid}`}>
        <div>
          <p className={home.eyebrow}>{L3_HERO_EYEBROW}</p>
          <h1>{L3_HERO_HEADLINE}</h1>
          <p className={home.l3HeroLead}>{L3_HERO_LEAD}</p>
          <HeroStartCtas />
          <p className={home.l3Hint}>{L3_HERO_HINT}</p>
          <div className={home.l3SealRow}>
            <ExpertenSiegel size={110} pathId="siegel-hero" />
            <p>
              <strong>{L3_SEAL_CAPTION_TITLE}</strong>
              <br />
              {L3_SEAL_CAPTION_TEXT}
            </p>
          </div>
        </div>
        <Link className={home.l3AmpelCard} href="/ampel-check" tabIndex={-1} aria-hidden="true">
          <span className={home.l3Lights}>
            <i className={home.l3Red} />
            <i className={home.l3Yellow} />
            <i className={home.l3Green} />
          </span>
          <span className={home.l3Q}>{L3_AMPEL_CARD.count}</span>
          <span className={home.l3Qt}>{L3_AMPEL_CARD.question}</span>
          <span className={home.l3Yn}>
            <span className={home.l3YnOn}>{L3_AMPEL_CARD.yes}</span>
            <span>{L3_AMPEL_CARD.no}</span>
          </span>
          <span className={home.l3Bar}>
            <i />
          </span>
          <span className={home.l3CardNote}>{L3_AMPEL_CARD.note}</span>
        </Link>
      </div>
    </section>
  );
}

/** „So funktioniert’s“, drei Schritte nach Mockup v1. */
export function Landing3Schritte() {
  return (
    <section className={`${home.section} ${home.l3Steps}`} id="ablauf">
      <div className="shell">
        <div className={home.l3Center}>
          <p className={home.eyebrow}>{L3_STEPS_EYEBROW}</p>
          <h2>{L3_STEPS_HEADING}</h2>
        </div>
        <ol className={home.l3StepGrid} role="list">
          {L3_STEPS.map((step, index) => (
            <li className={home.l3Step} key={step.title}>
              <span className={home.l3StepNum}>{index + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Leiste über der Fußzeile (Mockup v1). */
export function Landing3Trust() {
  return (
    <div className={home.l3Trust}>
      <div className="shell">
        <ul className={home.l3TrustRow}>
          {L3_TRUST.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
