import Link from "next/link";
import home from "@/app/home.module.css";
import {
  MV_BUTTON,
  MV_EYEBROW,
  MV_HEADING,
  MV_LEAD,
  MV_LOCK,
  MV_NEXT,
  MV_PREV,
  MV_SIDE_TITLE,
  MV_TEASER,
  MV_URLBAR,
  mvPageLine,
} from "@/lib/muster-viewer-copy";
import {
  MUSTER_GLIEDERUNG_HOME_LEAD,
  MUSTER_GLIEDERUNG_HOME_LINK_LABEL,
  MUSTER_GLIEDERUNG_PATH,
} from "@/lib/muster-gliederung-copy";

/** Abschnitt #muster der Startseite (Mockup v1): Text links, Vorschau des Viewers rechts. Die Vorschau ist nur Ansicht, der Button führt auf /muster. */
export function MusterVorschauHome() {
  return (
    <section className={home.section} id="muster">
      <div className={`shell ${home.mvGrid}`}>
        <div>
          <p className={home.eyebrow}>{MV_EYEBROW}</p>
          <h2>{MV_HEADING}</h2>
          <p className={home.l3Lead} style={{ margin: "0 0 16px" }}>
            {MV_LEAD}
          </p>
          <p>
            <Link className={`btn ${home.btnSec}`} href="/muster">
              {MV_BUTTON}
            </Link>
          </p>
          <p style={{ marginTop: "12px", fontSize: "0.94rem" }}>
            {MUSTER_GLIEDERUNG_HOME_LEAD}{" "}
            <Link className={home.inlineLink} href={MUSTER_GLIEDERUNG_PATH}>
              {MUSTER_GLIEDERUNG_HOME_LINK_LABEL}
            </Link>
          </p>
        </div>
        <div className={home.mvViewer} aria-hidden="true">
          <div className={home.mvBar}>
            <i className={home.mvDot} />
            <i className={home.mvDot} />
            <i className={home.mvDot} />
            <span className={home.mvUrl}>{MV_URLBAR}</span>
          </div>
          <div className={home.mvBody}>
            <div className={home.mvSide}>
              <b>{MV_SIDE_TITLE}</b>
              {MV_TEASER.chapters.map((chapter, i) => (
                <span key={chapter} className={i === MV_TEASER.activeIndex ? `${home.mvSideItem} ${home.mvSideOn}` : home.mvSideItem}>
                  {chapter}
                </span>
              ))}
            </div>
            <div className={home.mvPageWrap}>
              <div className={home.mvScroll}>
                <div className={home.mvPage}>
                  <h4>{MV_TEASER.title}</h4>
                  <p className={home.mvMeta}>{MV_TEASER.meta}</p>
                  {MV_TEASER.paragraphs.map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                  {[94, 88, 92, 60, 90, 76].map((width) => (
                    <div key={width} className={home.mvSkeleton} style={{ width: `${width}%` }} />
                  ))}
                </div>
              </div>
              <div className={home.mvMark} />
            </div>
          </div>
          <div className={home.mvNav}>
            <span>{MV_PREV}</span>
            <span className={home.mvPg}>{mvPageLine(MV_TEASER.page)}</span>
            <span>{MV_NEXT}</span>
            <span className={home.mvLock}>{MV_LOCK}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
