import { L3_SEAL_ARIA } from "@/lib/landing-3stufen-copy";

/** Siegel „Ihr Experte für Ihre Verfahrensdokumentation“ als Inline-SVG (Mockup v1). Die Pfad-Id muss je Siegel auf der Seite eindeutig sein. */
export function ExpertenSiegel({ size, pathId }: { size: number; pathId: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={L3_SEAL_ARIA}>
      <defs>
        <path id={pathId} d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0" />
      </defs>
      <circle cx="100" cy="100" r="96" fill="#1f3a33" />
      <circle cx="100" cy="100" r="88" fill="none" stroke="#d4b06a" strokeWidth="2" />
      <circle cx="100" cy="100" r="54" fill="none" stroke="#d4b06a" strokeWidth="1.5" />
      <text
        fontFamily="Inter,Arial,sans-serif"
        fontSize="11.6"
        fontWeight="700"
        letterSpacing="1.3"
        textLength="440"
        lengthAdjust="spacingAndGlyphs"
        fill="#d4b06a"
      >
        <textPath href={`#${pathId}`}>IHR EXPERTE FÜR IHRE VERFAHRENSDOKUMENTATION ·</textPath>
      </text>
      <text x="100" y="92" textAnchor="middle" fontFamily="Georgia,serif" fontSize="22" fill="#fff">
        GoBD
      </text>
      <text x="100" y="112" textAnchor="middle" fontFamily="Inter,Arial,sans-serif" fontSize="9.5" fill="#fff" letterSpacing="1">
        VOM AUTOR DES
      </text>
      <text x="100" y="125" textAnchor="middle" fontFamily="Inter,Arial,sans-serif" fontSize="9.5" fill="#fff" letterSpacing="1">
        PRAXISLEITFADENS
      </text>
    </svg>
  );
}
