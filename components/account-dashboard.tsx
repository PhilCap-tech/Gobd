import { DASH_ABSENDEN_LABEL, DASH_ABSENDEN_VORSCHAU } from "@/lib/abschluss-schritt";
import { AccountModulListe } from "@/components/account-modul-liste";
import type { DashActivity, Dashboard, DashNext } from "@/lib/account-dashboard";
import { dashLead } from "@/lib/account-dashboard";
import { DAUERHAFT_KARTE, MITWIRKENDE_KARTE, type MitwirkendeKarteItem } from "@/lib/dauerhaft-karte";
import { INVITE_BLOCKED } from "@/lib/invite-copy";
import { moduleSummary } from "@/lib/membership-summary";
import { lastLoginText } from "@/lib/login-verlauf";
import { vorschlaegeOffenText } from "@/lib/vorschlag-status";
import { EARLY_DRAFT_HINT, OPEN_ITEM_PRIORITIES, OPEN_ITEM_PRIORITY_META } from "@/lib/intake-offene-punkte";
import { AccountVersionen } from "@/components/account-versionen";
import type { DashboardVersionen } from "@/lib/account-versionen";

function initials(text: string): string {
  const base = text.split("@")[0] ?? "";
  const parts = base.split(/[.\s_-]+/).filter(Boolean);
  const letters = (parts.length > 1 ? parts[0][0] + parts[1][0] : base.slice(0, 2)) || "?";
  return letters.toUpperCase();
}

function activityLine(activity: DashActivity | undefined): string {
  return activity ? `Zuletzt: Modul ${activity.modulNr} ${activity.modulTitel}, ${activity.when} Uhr` : "";
}

export type DashMitwirkende = {
  ownerEmail: string;
  ownerName: string;
  /** null: Liste nicht lesbar. */
  members: readonly MitwirkendeKarteItem[] | null;
  activity: ReadonlyMap<string, DashActivity>;
  /** Letzte Anmeldung je Person (Mail klein), „TT.MM.JJJJ HH:MM“. Fehlt: keine Angabe. */
  lastLogin?: ReadonlyMap<string, string>;
  /** Bestehender Einladungsweg (/account/firma/<id>). Leer: kein Knopf. */
  inviteHref: string;
  /**
   * Einladen vor der Buchung gesperrt: statt des Knopfs eine Erklärung mit dem
   * Weg zur Buchung (bookingHref leer: nur die Erklärung).
   */
  inviteBlocked?: { bookingHref: string } | null;
};

/**
 * Konto-Übersicht einer Firma (Design A): nächster Schritt, Kennzahlen,
 * alle 24 Bereiche nach Teilen, Mitwirkende und Buchung. Reine Anzeige.
 */
export function AccountDashboard({
  entityId,
  firmName,
  board,
  next,
  writesOpen,
  mitwirkende,
  bookingHref,
  versionen,
  relevanzDraftKey = "",
  previewReadOnly = false,
  absendenHref = "",
}: {
  /** „Angaben prüfen und absenden“ (nur Owner). Leer: kein Knopf. */
  absendenHref?: string;
  /** Entwurf der Firma für „Nicht relevant“. Leer: Aktion nicht anbieten. */
  relevanzDraftKey?: string;
  previewReadOnly?: boolean;
  entityId: string;
  firmName: string;
  board: Dashboard;
  next: DashNext | null;
  writesOpen: boolean;
  /** null: Mitwirkende nicht zeigen (nicht Inhaber:in). */
  mitwirkende: DashMitwirkende | null;
  /** Bestehende Paketwahl „Dauerhaft“. Leer: keine Buchungskarte. */
  bookingHref: string;
  /** Versionen der Verfahrensdokumentation. undefined: Bereich nicht zeigen. */
  versionen?: DashboardVersionen;
}) {
  const m = board.metrics;
  const listId = `bereiche-${entityId}`;
  const pct = (n: number) => `${m.gesamt ? (n / m.gesamt) * 100 : 0}%`;
  const barLabel = `${m.abgeschlossen} abgeschlossen, ${m.mitAngaben} mit Angaben, ${m.extern} extern geliefert, ${m.offen} noch offen`;
  const members = mitwirkende?.members ?? [];
  const vorschlaegeTotal = board.module.reduce((sum, item) => sum + item.vorschlaege, 0);
  return (
    <section className="dash" aria-labelledby={`dash-${entityId}`} data-dashboard={entityId}>
      <div className="dash-head">
        <p className="dash-kicker">Firma</p>
        <h2 id={`dash-${entityId}`}>{firmName || "Ihre Firma"}</h2>
        <p className="dash-lead">{dashLead(m)}</p>
        {vorschlaegeTotal > 0 ? (
          <p className="dash-lead dash-vorschlaege" data-vorschlaege-offen={vorschlaegeTotal}>
            {vorschlaegeOffenText(vorschlaegeTotal)}
          </p>
        ) : null}
      </div>

      {absendenHref ? (
        <div className="dash-absenden" data-absenden>
          {previewReadOnly ? (
            <>
              <button type="button" className="btn dash-brass" disabled data-absenden-knopf>
                {DASH_ABSENDEN_LABEL}
              </button>
              {previewReadOnly ? <span className="hint dash-small">{DASH_ABSENDEN_VORSCHAU}</span> : null}
            </>
          ) : (
            <a className="btn dash-brass" href={absendenHref} data-absenden-knopf>
              {DASH_ABSENDEN_LABEL}
            </a>
          )}
        </div>
      ) : null}

      {bookingHref ? (
        <section className="dash-buy dash-buy-top" aria-labelledby={`dash-buy-${entityId}`} data-buchung>
          <h3 id={`dash-buy-${entityId}`}>{DAUERHAFT_KARTE.paketeTitle}</h3>
          <p data-pakete-text>{DAUERHAFT_KARTE.paketeText}</p>
          <div className="dash-buy-row">
            <a className="btn dash-brass" href={bookingHref} data-dauerhaft-checkout>
              {DAUERHAFT_KARTE.paketeButton}
            </a>
          </div>
        </section>
      ) : null}

      {next ? (
        <div className="dash-next">
          <div>
            <p className="dash-kicker">Ihr nächster Schritt</p>
            <h3>{next.title}</h3>
            <p>{next.text}</p>
          </div>
          <div className="dash-next-acts">
            {writesOpen && next.href ? (
              <a className="btn dash-brass" href={next.href}>
                {next.action}
              </a>
            ) : null}
            <a className="btn ghost dash-on-dark" href={`#${listId}`}>
              Alle Bereiche ansehen
            </a>
          </div>
        </div>
      ) : null}

      <div className="dash-stats" aria-label="Stand in Zahlen">
        <div className="dash-stat" data-metric="begonnen">
          <b>
            {m.begonnen} von {m.gesamt}
          </b>
          <span>Bereiche begonnen</span>
        </div>
        <div className="dash-stat" data-metric="angaben">
          <b>{m.angaben}</b>
          <span>Angaben erfasst</span>
        </div>
        <div className="dash-stat" data-metric="abgeschlossen">
          <b>{m.abgeschlossen}</b>
          <span>{m.abgeschlossen === 1 ? "Bereich abgeschlossen" : "Bereiche abgeschlossen"}</span>
        </div>
        <div className="dash-stat" data-metric="extern">
          <b>{m.extern}</b>
          <span>{m.extern === 1 ? "Bereich extern geliefert" : "Bereiche extern geliefert"}</span>
        </div>
      </div>
      <div className="dash-card dash-prog">
        <strong>Stand aller {m.gesamt} Bereiche</strong>
        <div className="dash-bar" role="img" aria-label={barLabel}>
          <i className="ab" style={{ width: pct(m.abgeschlossen) }} />
          <i className="an" style={{ width: pct(m.mitAngaben) }} />
          <i className="ex" style={{ width: pct(m.extern) }} />
        </div>
        <ul className="dash-legend">
          <li>
            <span className="sw ab" />
            {m.abgeschlossen} abgeschlossen
          </li>
          <li>
            <span className="sw an" />
            {m.mitAngaben} mit Angaben
          </li>
          <li>
            <span className="sw ex" />
            {m.extern} extern geliefert
          </li>
          <li>
            <span className="sw of" />
            {m.offen} noch offen
          </li>
        </ul>
      </div>

      {board.fuehrung && board.fuehrung.totalQuestions > 0 ? (
        <section
          className="dash-card dash-fuehrung"
          aria-labelledby={`dash-fuehrung-${entityId}`}
          data-offene-punkte-fuehrung
          data-offene-punkte-total={board.fuehrung.openTotal}
        >
          <div className="dash-fuehrung-head">
            <div>
              <h3 id={`dash-fuehrung-${entityId}`}>
                Offene Punkte nach Priorität &amp; Zuständigkeit ({board.fuehrung.openTotal} offen)
              </h3>
              <p className="hint dash-small" data-early-draft-hint>
                {EARLY_DRAFT_HINT}
              </p>
            </div>
            {absendenHref && !previewReadOnly ? (
              <a className="btn ghost btn-sm" href={absendenHref} data-fuehrung-entwurf-link>
                Ersten Entwurf prüfen
              </a>
            ) : null}
          </div>
          <div className="dash-fuehrung-grid">
            {OPEN_ITEM_PRIORITIES.map((priority) => {
              const bucket = board.fuehrung.byPriority[priority];
              const meta = OPEN_ITEM_PRIORITY_META[priority];
              return (
                <div
                  key={priority}
                  className="dash-fuehrung-item"
                  data-dash-priority={priority}
                  data-dash-priority-open={bucket.open}
                >
                  <strong>{meta.title}</strong>
                  <span className="dash-fuehrung-counts">
                    {bucket.done} von {bucket.total} erledigt · {bucket.open} offen
                  </span>
                  <span className="hint dash-small">{meta.subtitle}</span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="dash-layout">
        <div id={listId}>
          <AccountModulListe
            teile={board.teile}
            filterCounts={board.filterCounts}
            writesOpen={writesOpen}
            relevanz={relevanzDraftKey ? { draftKey: relevanzDraftKey, entityId } : null}
            previewReadOnly={previewReadOnly}
          />
        </div>
        <aside className="dash-side" aria-label="Mitwirkende und Buchung">
          {mitwirkende ? (
            <section className="dash-card" aria-labelledby={`dash-team-${entityId}`} data-mitwirkende>
              <h3 id={`dash-team-${entityId}`}>{MITWIRKENDE_KARTE.title}</h3>
              <p className="hint dash-small">{MITWIRKENDE_KARTE.intro}</p>
              <div className="dash-person">
                <span className="dash-avatar" aria-hidden="true">
                  {initials(mitwirkende.ownerName || mitwirkende.ownerEmail)}
                </span>
                <div className="dash-who">
                  <strong>{mitwirkende.ownerName || mitwirkende.ownerEmail}</strong>
                  <span className="dash-mail">
                    {mitwirkende.ownerName ? `${mitwirkende.ownerEmail} · ` : ""}
                    {MITWIRKENDE_KARTE.owner}
                  </span>
                  {activityLine(mitwirkende.activity.get(mitwirkende.ownerEmail.trim().toLowerCase())) ? (
                    <span className="dash-last">
                      {activityLine(mitwirkende.activity.get(mitwirkende.ownerEmail.trim().toLowerCase()))}
                    </span>
                  ) : null}
                  {mitwirkende.lastLogin ? (
                    <span className="dash-last" data-last-login>
                      {lastLoginText(mitwirkende.lastLogin.get(mitwirkende.ownerEmail.trim().toLowerCase()))}
                    </span>
                  ) : null}
                </div>
              </div>
              {mitwirkende.members === null ? (
                <p className="error">{MITWIRKENDE_KARTE.unavailable}</p>
              ) : (
                members.map((item) => {
                  const active = item.status === "active";
                  const last = activityLine(mitwirkende.activity.get(item.memberEmail.trim().toLowerCase()));
                  return (
                    <div className="dash-person" key={item.membershipId} data-member-status={item.status}>
                      <span className={active ? "dash-avatar" : "dash-avatar inv"} aria-hidden="true">
                        {initials(item.memberEmail)}
                      </span>
                      <div className="dash-who">
                        <strong>
                          {item.memberEmail}{" "}
                          <span className={active ? "dash-badge angaben" : "dash-badge offen"}>
                            {active ? MITWIRKENDE_KARTE.statusActive : MITWIRKENDE_KARTE.statusInvited}
                          </span>
                        </strong>
                        <span className="dash-mail">{moduleSummary(item.moduleIds)}</span>
                        {last ? <span className="dash-last">{last}</span> : null}
                        {mitwirkende.lastLogin ? (
                          <span className="dash-last" data-last-login>
                            {lastLoginText(mitwirkende.lastLogin.get(item.memberEmail.trim().toLowerCase()))}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
              {mitwirkende.members !== null && members.length === 0 ? (
                <p className="hint dash-small" data-nobody-else>
                  {INVITE_BLOCKED.nobodyElse}
                </p>
              ) : null}
              {mitwirkende.inviteBlocked ? (
                <div className="dash-invite-blocked" data-invite-blocked>
                  <strong>{INVITE_BLOCKED.title}</strong>
                  <p className="dash-small">{INVITE_BLOCKED.text}</p>
                  {mitwirkende.inviteBlocked.bookingHref ? (
                    <a className="btn dash-brass btn-sm" href={mitwirkende.inviteBlocked.bookingHref} data-invite-booking>
                      {DAUERHAFT_KARTE.button}
                    </a>
                  ) : (
                    <p className="dash-small">{INVITE_BLOCKED.noBooking}</p>
                  )}
                </div>
              ) : mitwirkende.inviteHref ? (
                <a className="btn ghost btn-sm" href={mitwirkende.inviteHref}>
                  {MITWIRKENDE_KARTE.invite}
                </a>
              ) : null}
            </section>
          ) : null}
          {versionen ? <AccountVersionen entityId={entityId} versionen={versionen} /> : null}
          <p className="dash-notice">
            Hinweis: Diese Übersicht zeigt den Stand Ihrer Eingaben. Sie ersetzt keine Beratung; wir erbringen keine
            Steuerberatung.
          </p>
        </aside>
      </div>
    </section>
  );
}
