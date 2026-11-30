import {
  VERWEILDAUER_DWELL_BANDS,
  VERWEILDAUER_DWELL_LABELS,
  VERWEILDAUER_RETENTION_MONTHS,
  VERWEILDAUER_SCROLL_BANDS,
  VERWEILDAUER_SCROLL_LABELS,
  VERWEILDAUER_SOURCE_LABELS,
  type VerweildauerReport,
  type VerweildauerWeekStat,
} from "@/lib/verweildauer";

function WeekTables({ week }: { week: VerweildauerWeekStat }) {
  const rows = [...week.sources, week.total];
  return (
    <section className="ampel-steps">
      <h3>{week.label}</h3>
      <div className="ampel-admin-table-wrap">
        <table className="ampel-admin-table">
          <caption>Verweildauer nach Quelle</caption>
          <thead>
            <tr>
              <th>Quelle</th>
              {VERWEILDAUER_DWELL_BANDS.map((band) => (
                <th key={band}>{VERWEILDAUER_DWELL_LABELS[band]}</th>
              ))}
              <th>Summe</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`dwell:${week.week}:${row.source}:${index}`}>
                <td>{index === rows.length - 1 ? "Summe" : VERWEILDAUER_SOURCE_LABELS[row.source]}</td>
                {VERWEILDAUER_DWELL_BANDS.map((band) => (
                  <td key={band}>{row.dwell[band]}</td>
                ))}
                <td>{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ampel-admin-table-wrap">
        <table className="ampel-admin-table">
          <caption>Scrolltiefe nach Quelle</caption>
          <thead>
            <tr>
              <th>Quelle</th>
              {VERWEILDAUER_SCROLL_BANDS.map((band) => (
                <th key={band}>{VERWEILDAUER_SCROLL_LABELS[band]}</th>
              ))}
              <th>Summe</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`scroll:${week.week}:${row.source}:${index}`}>
                <td>{index === rows.length - 1 ? "Summe" : VERWEILDAUER_SOURCE_LABELS[row.source]}</td>
                {VERWEILDAUER_SCROLL_BANDS.map((band) => (
                  <td key={band}>{row.scroll[band]}</td>
                ))}
                <td>{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function VerweildauerAdminSection({
  report,
  configured,
  failed,
}: {
  report: VerweildauerReport | null;
  configured: boolean;
  failed: boolean;
}) {
  return (
    <>
      <p className="lead">
        Sie sehen die Aufrufe der letzten 12 Kalenderwochen in Europe/Berlin, getrennt nach Quelle.
        Jede Zahl ist eine Seitenaufruf-Zeile. Es werden keine IP-Adressen, Nutzerkennungen oder
        Referrer-Adressen angezeigt. Die vorgeschlagene Aufbewahrung beträgt {VERWEILDAUER_RETENTION_MONTHS}{" "}
        Monate und steht unter Philips Entscheidung.
      </p>
      {failed ? (
        <p className="error">
          Die Verweildauer-Zahlen konnten nicht geladen werden. Bitte laden Sie die Seite später erneut.
        </p>
      ) : !configured ? (
        <p>Die Verweildauer-Statistik ist in dieser Umgebung nicht eingerichtet.</p>
      ) : report ? (
        <>
          {report.hasRows ? null : <p>In den letzten 12 Kalenderwochen ist noch kein Eintrag gespeichert.</p>}
          {report.weeks.map((week) => (
            <WeekTables key={week.week} week={week} />
          ))}
        </>
      ) : null}
    </>
  );
}
