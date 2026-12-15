import Link from "next/link";
import { MUSTER_INDEX_PATH } from "@/lib/bereich-muster";
import { A1_BLOG_CHECKLISTE, A1_BLOG_MUSTER, type AmpelBrueckeArt } from "@/lib/a1-copy";

/**
 * Baustein oben auf Blog-Seiten zu Checkliste und Muster (A1, Zusatz Organik).
 * Plain Links ohne Zähler und ohne Parameter.
 */
export function AmpelBruecke({ art }: { art: AmpelBrueckeArt }) {
  const checkliste = art === "checkliste";
  return (
    <aside className="ampel-bruecke" data-ampel-bruecke={art}>
      <p>{checkliste ? A1_BLOG_CHECKLISTE.text : A1_BLOG_MUSTER.text}</p>
      <p className="ampel-bruecke-actions">
        <Link className="btn" href="/ampel-check">
          {checkliste ? A1_BLOG_CHECKLISTE.button : A1_BLOG_MUSTER.button}
        </Link>
        {checkliste ? null : (
          <Link className="btn ghost" href={MUSTER_INDEX_PATH}>
            {A1_BLOG_MUSTER.buttonMuster}
          </Link>
        )}
      </p>
    </aside>
  );
}
