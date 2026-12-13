/**
 * Platzhalter und Feldhilfe für den Fragebogen.
 * Nur UI-Metadaten. Nicht in Antworten oder in den Generator übernehmen.
 */

export type IntakeFieldCopy = {
  placeholder: string;
  help: string;
  /** Das Feld hatte bereits ein Beispiel und wurde nur angeglichen. */
  aligned?: boolean;
};

export const INTAKE_FIELD_COPY: Record<string, IntakeFieldCopy> = {
  "A01.branchenFreitext": {
    placeholder: "z. B. Beratung für Handwerksbetriebe",
    help: "Gemeint ist die Tätigkeit, wenn keine der genannten Auswahlmöglichkeiten passt.", aligned: true,
  },
  "A01.company": {
    placeholder: "z. B. Muster GmbH",
    help: "Gemeint ist der Name Ihres Unternehmens, so wie er auf den Rechnungen steht.",
  },
  "A01.gastroKasse": {
    placeholder: "z. B. orderbird oder ein anderes Kassensystem",
    help: "Gemeint ist der Hersteller und der Produktname der Kasse, die Sie einsetzen.", aligned: true,
  },
  "A01.gastroTagesabschluss": {
    placeholder: "z. B. Z-Bon am Abend, Zählung durch die Schichtleitung, Ablage im Büro",
    help: "Gemeint ist, wie der Tagesabschluss in Ihrem Betrieb entsteht.",
  },
  "A01.gastroZahlung": {
    placeholder: "z. B. bar, EC-Karte und ein Zahlungsdienstleister",
    help: "Gemeint ist, welche Zahlungswege an der Kasse vorkommen.",
  },
  "A01.gf": {
    placeholder: "z. B. Frau Muster",
    help: "Gemeint ist die Person, die die Geschäftsleitung wahrnimmt. Name oder Rolle genügt.",
  },
  "A01.onlinePlattformen": {
    placeholder: "z. B. Amazon und eBay",
    help: "Gemeint ist, über welche Marktplätze oder Plattformen Sie verkaufen.",
  },
  "A01.onlineRetouren": {
    placeholder: "z. B. Rücksendung an das Lager, Prüfung und Erstattung in den Shop",
    help: "Gemeint ist, wie Rücksendungen angenommen, geprüft und abgeschlossen werden.",
  },
  "A01.onlineShop": {
    placeholder: "z. B. Shopware oder ein eigener Shop",
    help: "Gemeint ist das Shopsystem, über das Bestellungen eingehen.", aligned: true,
  },
  "A01.onlineWawi": {
    placeholder: "z. B. JTL oder eine Excel-Liste der Bestände",
    help: "Gemeint ist, wo Bestände und Aufträge zum Shop geführt werden.",
  },
  "A01.onlineZahlung": {
    placeholder: "z. B. PayPal, Klarna und Kreditkarte über den Shop",
    help: "Gemeint ist, über welche Zahlungsanbieter Kundinnen und Kunden bezahlen.",
  },
  "A01.rechtsformFreitext": {
    placeholder: "z. B. eingetragener Kaufmann (e. K.)",
    help: "Gemeint ist die genaue Rechtsform, wenn Sie „Sonstiges“ gewählt haben.", aligned: true,
  },
  "A01.standort": {
    placeholder: "z. B. Musterstraße 1, 10115 Berlin",
    help: "Gemeint ist der Sitz oder die Betriebsstätte, für die diese Dokumentation gilt.",
  },
  "A02.ausgeschlossenSonstiges": {
    placeholder: "z. B. ein zweites Unternehmen mit eigener Dokumentation",
    help: "Gemeint ist, was diese Fassung nicht umfasst und gesondert dokumentiert wird.",
  },
  "A02.ausgeschlossenWo": {
    placeholder: "z. B. eigene Shop-Dokumentation im Kundenkonto",
    help: "Gemeint ist, in welcher Dokumentation die ausgenommenen Vorgänge beschrieben sind.", aligned: true,
  },
  "A03.hinweis": {
    placeholder: "z. B. saisonaler Marktstand von April bis Oktober",
    help: "Gemeint ist ein kurzer Hinweis zu weiteren Vorsystemen oder Besonderheiten.",
  },
  "AE00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "AE00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "AE01.ablauf": {
    placeholder: "z. B. Testphase mit Beispieldaten, Freigabe durch die Geschäftsleitung, Eintrag im Änderungsverzeichnis",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE02.ablauf": {
    placeholder: "z. B. Updates installiert der Anbieter, Prüfung der Funktionen durch die Buchhaltung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AE03.ablauf": {
    placeholder: "z. B. Übernahme der Stammdaten und offenen Posten, Abgleich der Summen alt gegen neu",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AE05.ablauf": {
    placeholder: "z. B. Meldung an die zuständige Person, Übernahme in die nächste Fassung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE06.ablauf": {
    placeholder: "z. B. Änderungsverzeichnis mit Datum und Version, frühere Fassungen bleiben im Archiv",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AF01.ablauf": {
    placeholder: "z. B. Fristenliste je Unterlagenart, Aufbewahrungsende im Archiv, Löschung nach Freigabe",
    help: "Gemeint ist, wie Sie Fristen zuordnen, wo das vermerkt ist und wer vor der Löschung freigibt.", aligned: true,
  },
  "AF02.pruefung": {
    placeholder: "z. B. technische Prüfung im Programm und Sichtprüfung durch die Buchhaltung",
    help: "Gemeint ist, wie geprüft wird.",
  },
  "AF03.wer": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AF04.ablauf": {
    placeholder: "z. B. Löschung nach Freigabe im Archivprogramm, Löschprotokoll in der Fristenliste",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AF05.ablauf": {
    placeholder: "z. B. Sperrung der Daten statt Löschung bis zum Fristablauf, Hinweis an die betroffene Person",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "AN00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "AN01.system": {
    placeholder: "z. B. Anlagenbuchführung der Kanzlei oder eine Anlagenliste",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "AN01.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AN02.ablauf": {
    placeholder: "z. B. Entscheidung über Aktivierung oder Sofortabzug durch die Kanzlei nach Vorlage der Rechnung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AN03.ablauf": {
    placeholder: "z. B. Kaufpreis zuzüglich Lieferung und Montage, abzüglich Skonto, Ermittlung durch die Kanzlei",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN04.standort": {
    placeholder: "z. B. Musterstraße 1, 10115 Berlin",
    help: "Gemeint ist der Sitz oder die Betriebsstätte.",
  },
  "AN05.methode": {
    placeholder: "z. B. linear",
    help: "Gemeint ist, nach welcher Methode Anlagen abgeschrieben werden.",
  },
  "AN05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AN06.ablauf": {
    placeholder: "z. B. Anzahlung auf ein eigenes Konto, Umbuchung bei Inbetriebnahme der Anlage",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN07.ablauf": {
    placeholder: "z. B. Verkauf oder Verschrottung mit Vermerk im Anlagenverzeichnis und Freigabe durch die Geschäftsleitung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN07.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "AN08.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AN09.vertraege": {
    placeholder: "z. B. Leasingvertrag Firmenwagen, Ablage im Vertragsordner",
    help: "Gemeint ist, welche Leasing- oder Mietverträge es gibt und wo sie liegen.",
  },
  "AN10.ablauf": {
    placeholder: "z. B. Abschreibungen aus dem Anlagenprogramm der Kanzlei, Übernahme in die Buchhaltung zum Jahresabschluss",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN10.turnus": {
    placeholder: "z. B. zum Jahresabschluss",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "AN90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "AN90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "AN91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "AN91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und die Anlagenbuchführung",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "AN92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AN93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "AN94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "AN94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "AN95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "AN95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "AN96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "AN96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "AN96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Anlagen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "AR00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "AR00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "AR01.ablauf": {
    placeholder: "z. B. Abschlagsrechnungen nach Baufortschritt, Verrechnung in der Schlussrechnung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AR02.bezeichnung": {
    placeholder: "z. B. die Angabe „Gutschrift“ auf dem Beleg",
    help: "Gemeint ist, wie der Vorgang auf dem Beleg bezeichnet wird.",
  },
  "AR03.ablauf": {
    placeholder: "z. B. Stornorechnung mit Bezug auf die Ursprungsrechnung, Freigabe durch die Geschäftsleitung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AR03.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "AR04.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
  },
  "AR04.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Ausgangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "AR92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AU01.dienstleister": {
    placeholder: "z. B. Lohnbüro für die Lohnabrechnung, Scan-Dienstleister für Papierbelege",
    help: "Gemeint ist, welche Dienstleister welche Aufgaben für Sie übernehmen.",
  },
  "AU02.dienstleister": {
    placeholder: "z. B. Cloud-Anbieter des Buchhaltungsprogramms, Speicherort Deutschland",
    help: "Gemeint ist, welcher Anbieter welche Leistung erbringt und wo die Daten liegen.",
  },
  "AU03.ablauf": {
    placeholder: "z. B. Belege monatlich über das Kanzleiportal, Rückgabe der Auswertungen per E-Mail",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AU04.kontrolle": {
    placeholder: "z. B. monatliche Durchsicht der Auswertungen der Kanzlei",
    help: "Gemeint ist, wie Sie die Arbeit der Dienstleister kontrollieren.",
  },
  "AU05.grenzen": {
    placeholder: "z. B. Kanzlei bucht, Belegprüfung und Freigabe bleiben im Unternehmen",
    help: "Gemeint ist, welche Aufgaben beim Dienstleister und welche im Unternehmen bleiben.",
  },
  "AU06.zugriff": {
    placeholder: "z. B. Export aller Daten bei Vertragsende, Lesezugang bis zum Ende der Aufbewahrungsfrist",
    help: "Gemeint ist, wie der Datenzugriff während des Vertrags und danach geregelt ist.",
  },
  "AW01.elektronisch": {
    placeholder: "z. B. das Archiv in DATEV Unternehmen online",
    help: "Gemeint ist das elektronische Archiv, das Sie tatsächlich nutzen.",
  },
  "AW01.papier": {
    placeholder: "z. B. Jahresordner im Büro, verschließbarer Schrank",
    help: "Gemeint ist, wo Papierunterlagen aufbewahrt werden.",
  },
  "AW03.ablauf": {
    placeholder: "z. B. Belegbild hängt an der Buchung, Verknüpfung über die Beleg-ID",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AW04.ablauf": {
    placeholder: "z. B. Ablage als PDF/A und XML, Lesbarkeit wird bei jedem Programmwechsel geprüft",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AW05.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AW06.ablauf": {
    placeholder: "z. B. E-Mails mit Belegcharakter werden mit Anhang ins Archiv übernommen",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AW92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "B01.hosting": {
    placeholder: "z. B. Anbieter-Cloud bei DATEV oder eigener Server im Büro",
    help: "Gemeint ist, wo die Daten technisch gespeichert werden.", aligned: true,
  },
  "B01.it": {
    placeholder: "z. B. Frau Muster, interne IT, oder der Softwareanbieter",
    help: "Gemeint ist, wer Betrieb, Zugang und Störungen der Systeme betreut.",
  },
  "B01.systeme.funktion": {
    placeholder: "z. B. Finanzbuchhaltung und Belegablage",
    help: "Gemeint ist, wozu das System in Ihrem Betrieb genutzt wird.",
  },
  "B01.systeme.name": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist der Name des Programms oder der Anwendung.",
  },
  "B01.systeme.nutzer": {
    placeholder: "z. B. Buchhaltung und Geschäftsleitung",
    help: "Gemeint ist, welche Personen oder Rollen mit dem System arbeiten.",
  },
  "B01.systeme.originalOrt": {
    placeholder: "z. B. unveränderte Datei in DATEV Unternehmen online",
    help: "Gemeint ist, wo das Original des Belegs liegt.",
  },
  "B01.systeme.uebergabe": {
    placeholder: "z. B. Export in DATEV und Versand an die Kanzlei",
    help: "Gemeint ist, wohin Daten oder Belege aus diesem System weitergegeben werden.",
  },
  "B01.weitereFreitext": {
    placeholder: "z. B. Reisekosten-App und ein digitales Archiv",
    help: "Gemeint ist, welche weiteren Programme oder Anwendungen Belege erzeugen, empfangen oder ablegen.", aligned: true,
  },
  "B04.originalBeschreibung": {
    placeholder: "z. B. die empfangene PDF-Datei",
    help: "Gemeint ist, welche Datei oder welcher Beleg als Original gilt.", aligned: true,
  },
  "B04.originalJeWeg.belegweg": {
    placeholder: "z. B. E-Mail an rechnung@muster-gmbh.example",
    help: "Gemeint ist der Weg, auf dem der Beleg eingeht.",
  },
  "B04.originalJeWeg.originalBeschreibung": {
    placeholder: "z. B. die empfangene PDF-Datei",
    help: "Gemeint ist, welche Datei oder welcher Beleg als Original gilt.",
  },
  "B05.externeSysteme.name": {
    placeholder: "z. B. das Buchhaltungsprogramm der Steuerkanzlei",
    help: "Gemeint ist der Name eines Systems, das außerhalb Ihres Betriebs geführt wird.",
  },
  "BA00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "BA00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "BA01.karten": {
    placeholder: "z. B. eine Firmenkreditkarte der Geschäftsleitung",
    help: "Gemeint ist, welche Firmenkreditkarten im Einsatz sind.",
  },
  "BA01.konten": {
    placeholder: "z. B. Geschäftskonto bei der Hausbank, Tagesgeldkonto für Rücklagen",
    help: "Gemeint ist, welche Bankkonten Sie geschäftlich führen und wofür.",
  },
  "BA02.sperre": {
    placeholder: "z. B. Sperre des Onlinebanking-Zugangs am letzten Arbeitstag",
    help: "Gemeint ist, wie Zugänge bei einem Austritt gesperrt werden.",
  },
  "BA02.vollmachten": {
    placeholder: "z. B. Geschäftsleitung Einzelvollmacht, Buchhaltung nur gemeinsam mit der Geschäftsleitung",
    help: "Gemeint ist, wer einzeln oder nur gemeinsam über die Konten verfügen darf.",
  },
  "BA03.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "BA04.ablauf": {
    placeholder: "z. B. Zahlungsvorschlag im Buchhaltungsprogramm, Übergabe als SEPA-Datei an das Onlinebanking",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BA04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA05.limit": {
    placeholder: "z. B. Vier-Augen-Prinzip ab 1.000 Euro",
    help: "Gemeint ist, ab welchem Betrag eine Zahlung zusätzlich freigegeben werden muss.",
  },
  "BA05.wer": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA06.ueberwachung": {
    placeholder: "z. B. Liste der Lastschriftmandate, monatliche Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wie Lastschriften und Mandate überwacht werden.",
  },
  "BA06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA07.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "BA07.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA08.uebergabe": {
    placeholder: "z. B. Export an die Kanzlei und Ablage im gemeinsamen Ordner",
    help: "Gemeint ist, wie und wohin Daten oder Belege übergeben werden.",
  },
  "BA09.ablauf": {
    placeholder: "z. B. Kreditkartenabrechnung monatlich, zu jeder Position wird der Beleg zugeordnet",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BA10.ablauf": {
    placeholder: "z. B. ungeklärte Zahlung auf ein Klärungskonto, Klärung innerhalb einer Woche durch die Buchhaltung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BA10.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "BA90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "BA91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "BA91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Onlinebanking",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "BA92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "BA93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "BA94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "BA94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "BA95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "BA95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "BA96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "BA96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "BA96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Bank 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "BS00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "BS00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "BS01.vorgaenge": {
    placeholder: "z. B. Projekte, Mietverträge oder Fertigungsaufträge",
    help: "Gemeint sind die typischen Vorgänge dieses Bereichs in Ihrem Betrieb.",
  },
  "BS02.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Fachprogramm dieses Bereichs",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "BS03.ablauf": {
    placeholder: "z. B. Aufmaß und Stunden auf der Baustelle per App, Übernahme in die Abrechnung am Wochenende",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BS04.nachweise": {
    placeholder: "z. B. Lieferschein im Archiv und Eintrag in der Warenwirtschaft",
    help: "Gemeint ist, welcher Nachweis entsteht und wo er liegt.",
  },
  "BS05.ablauf": {
    placeholder: "z. B. Abschlagsrechnungen je Bauabschnitt, Schlussrechnung nach Abnahme",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BS06.regeln": {
    placeholder: "z. B. automatische Kontenvorschläge im Buchhaltungsprogramm, Prüfung durch die Buchhaltung",
    help: "Gemeint ist, welche Regeln oder Vorschläge genutzt werden und wer sie prüft.",
  },
  "BS07.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "BS07.weg": {
    placeholder: "z. B. täglicher Export per Schnittstelle in die Finanzbuchhaltung",
    help: "Gemeint ist, auf welchem Weg die Daten weitergegeben werden.",
  },
  "BS08.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "BS92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "BU00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "BU00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "BU01.regeln": {
    placeholder: "z. B. automatische Kontenvorschläge im Buchhaltungsprogramm, Prüfung durch die Buchhaltung",
    help: "Gemeint ist, welche Regeln oder Vorschläge genutzt werden und wer sie prüft.",
  },
  "BU01.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BU02.festschreibung": {
    placeholder: "z. B. monatlich durch die Kanzlei nach Abschluss der Buchungsperiode",
    help: "Gemeint ist, wann und durch wen Buchungen festgeschrieben werden.",
  },
  "BU02.rhythmus": {
    placeholder: "z. B. monatlich, jeweils in der ersten Woche",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "BU03.ablauf": {
    placeholder: "z. B. Storno- und Korrekturbuchung mit Hinweis auf die ursprüngliche Buchung, Freigabe durch die Kanzlei",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BU03.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "BU04.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "BU05.erstellt": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist, wer die Unterlage oder den Abschluss erstellt.",
  },
  "BU05.prueft": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer das Ergebnis prüft.",
  },
  "BU06.arbeiten": {
    placeholder: "z. B. Abgrenzungen, Inventurübernahme und Rückstellungen durch die Kanzlei",
    help: "Gemeint sind die Abschlussarbeiten, die in Ihrem Betrieb oder durch die Kanzlei erledigt werden.",
  },
  "BU06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BU07.ablauf": {
    placeholder: "z. B. Belege und Kontoauszüge bis zum 10. des Folgemonats über das Kanzleiportal",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BU07.nachweis": {
    placeholder: "z. B. E-Mail an die Kanzlei oder abgehakter Monatsbericht",
    help: "Gemeint ist, woran der Vorgang später erkennbar ist.",
  },
  "BU92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "C02.ausnahmen": {
    placeholder: "z. B. eine Urlaubsvertretung durch Herrn Muster",
    help: "Gemeint ist, welche Abweichungen vom üblichen Ablauf es gibt, etwa eine Vertretung oder besondere Eingänge.", aligned: true,
  },
  "C02.ort": {
    placeholder: "z. B. gemeinsames Postfach rechnung@muster-gmbh.example",
    help: "Gemeint ist, wo Eingänge angenommen und gesichtet werden.",
  },
  "C02.postfachOderPortal": {
    placeholder: "z. B. das Postfach rechnung@muster-gmbh.example",
    help: "Gemeint ist das Postfach oder Portal, das regelmäßig auf Eingänge geprüft wird.",
  },
  "C02.turnus": {
    placeholder: "z. B. täglich am Vormittag",
    help: "Gemeint ist, in welchem Abstand das Postfach oder Portal geprüft wird.",
  },
  "C02.turnusFrei": {
    placeholder: "z. B. jeweils dienstags und donnerstags",
    help: "Gemeint ist der Abstand, wenn keiner der genannten Zeiträume passt.",
  },
  "C02.uebergabe": {
    placeholder: "z. B. Ablage in DATEV und Hinweis an die Buchhaltung",
    help: "Gemeint ist, wohin gesichtete Belege zur weiteren Bearbeitung gehen.",
  },
  "C02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die Eingänge sichtet.",
  },
  "C03.schritte": {
    placeholder: "z. B. Eingang an der Theke, Eingangsstempel, Ablage im Postkorb der Buchhaltung",
    help: "Gemeint ist der Weg von der Entgegennahme des Papiers bis zur weiteren Bearbeitung.",
  },
  "D01.eingang": {
    placeholder: "z. B. Briefkasten am Eingang, bis zur Bearbeitung im Postkorb der Buchhaltung",
    help: "Gemeint ist, wo Papierbelege ankommen und wo sie bis zur weiteren Bearbeitung liegen.", aligned: true,
  },
  "D01.originalVerbleib": {
    placeholder: "z. B. Papier bleibt im Jahresordner, Scan liegt in DATEV",
    help: "Gemeint ist, was nach dem Scannen mit dem Papieroriginal geschieht.",
  },
  "D01.scanZeitpunkt": {
    placeholder: "z. B. am Tag des Eingangs",
    help: "Gemeint ist, wann in Ihrem Betrieb gescannt wird.", aligned: true,
  },
  "D01.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die für Annahme und Scan zuständig ist.",
  },
  "D01.vollstaendigkeit": {
    placeholder: "z. B. Seitenzahl und Lesbarkeit",
    help: "Gemeint ist, woran Sie erkennen, dass der Scan vollständig und brauchbar ist.", aligned: true,
  },
  "E02.ablauf": {
    placeholder: "z. B. Empfang im Buchhaltungsprogramm, Prüfung, unveränderte Ablage der XML-Datei",
    help: "Gemeint ist der Weg der E-Rechnung vom Empfang bis zur unveränderten Aufbewahrung.",
  },
  "E02.aufbewahrung": {
    placeholder: "z. B. unveränderte XML-Datei im Archiv von DATEV Unternehmen online",
    help: "Gemeint ist, wo das Originalformat gespeichert bleibt.",
  },
  "E02.empfang": {
    placeholder: "z. B. im E-Rechnungs-Postfach des Buchhaltungsprogramms",
    help: "Gemeint ist, auf welchem Weg die strukturierte Rechnung bei Ihnen ankommt.",
  },
  "E02.lesbar": {
    placeholder: "z. B. Anzeige im Viewer des Buchhaltungsprogramms",
    help: "Gemeint ist, womit der Inhalt der E-Rechnung gelesen wird.",
  },
  "E02.pruefung": {
    placeholder: "z. B. technische Prüfung im Programm, danach sachliche Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wie Sie prüfen, ob die E-Rechnung verarbeitet werden kann.",
  },
  "E03.kriterien": {
    placeholder: "z. B. Leistungsbezug, vollständige Angaben, Betrag und Empfänger",
    help: "Gemeint ist, worauf bei der Prüfung der Rechnung geachtet wird.",
  },
  "E03.kriterienFrei": {
    placeholder: "z. B. Abgleich mit der Bestellung",
    help: "Gemeint ist, welche weiteren Prüfpunkte über die genannten Kriterien hinausgehen.",
  },
  "E03.pruefer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist, wer Leistungsbezug, Angaben und Unstimmigkeiten prüft.",
  },
  "E05.freigabe": {
    placeholder: "z. B. Frau Muster vor dem Versand, bei Beträgen über 5.000 Euro die Geschäftsleitung",
    help: "Gemeint ist, wer eine Ausgangsrechnung vor dem Versand freigibt.", aligned: true,
  },
  "E05.nummernvergabe": {
    placeholder: "z. B. fortlaufend je Jahr, beginnend mit 2026-0001",
    help: "Gemeint ist, wie Rechnungsnummern vergeben werden.",
  },
  "E05.storno": {
    placeholder: "z. B. Stornorechnung mit eigener Nummer, die Ursprungsrechnung bleibt erhalten",
    help: "Gemeint ist, wie eine Ausgangsrechnung berichtigt oder storniert wird.", aligned: true,
  },
  "E05.systeme": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm, in dem Ausgangsrechnungen erstellt werden.",
  },
  "E05.versand": {
    placeholder: "z. B. per E-Mail als PDF und als XRechnung",
    help: "Gemeint ist, auf welchem Weg die Rechnung an die Kundin oder den Kunden geht.", aligned: true,
  },
  "E05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist, wer Ausgangsrechnungen erstellt.",
  },
  "EC00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "EC00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "EC01.kanaele": {
    placeholder: "z. B. eigener Onlineshop und ein Marktplatz",
    help: "Gemeint ist, über welche Shops und Marktplätze Sie verkaufen.",
  },
  "EC02.plugins": {
    placeholder: "z. B. Plugin für Rechnungen und Plugin für die Zahlungsabwicklung",
    help: "Gemeint ist, welche Plugins oder Apps im Shop genutzt werden.",
  },
  "EC02.system": {
    placeholder: "z. B. Shopware, Shopify oder WooCommerce",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "EC03.anbieter": {
    placeholder: "z. B. PayPal, wöchentliche Auszahlung auf das Geschäftskonto",
    help: "Gemeint sind Anbieter, Zahlungsarten und der Rhythmus der Auszahlung.",
  },
  "EC04.export": {
    placeholder: "z. B. Bestellungen im Shop, monatlicher CSV-Export an die Kanzlei",
    help: "Gemeint ist, wie und in welchem Turnus Bestelldaten exportiert werden.",
  },
  "EC04.ort": {
    placeholder: "z. B. im Shop-Backend, monatlicher Export im Archiv",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "EC05.pflege": {
    placeholder: "z. B. Geschäftsleitung, Steuersätze je Land im Shop hinterlegt",
    help: "Gemeint ist, wer die Steuersätze im Shop pflegt.",
  },
  "EC06.nummernkreis": {
    placeholder: "z. B. eigener Nummernkreis für den Shop und für den Marktplatz",
    help: "Gemeint ist, welcher Nummernkreis je Verkaufskanal gilt.",
  },
  "EC06.rechnung": {
    placeholder: "z. B. automatische Rechnung aus dem Shop bei Versand",
    help: "Gemeint ist, wie Rechnungen zu den Bestellungen erstellt werden.",
  },
  "EC07.abruf": {
    placeholder: "z. B. monatlicher Download der Abrechnungen im Händlerportal",
    help: "Gemeint ist, wie Abrechnungen der Plattform abgerufen werden.",
  },
  "EC07.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "EC08.konto": {
    placeholder: "z. B. eigenes Verrechnungskonto je Plattform",
    help: "Gemeint ist, über welches Verrechnungskonto die Plattform in der Buchhaltung geführt wird.",
  },
  "EC08.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "EC08.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EC09.ablauf": {
    placeholder: "z. B. Gutscheinverkauf im Shop als eigener Vorgang, Einlösung mit Bezug auf die Gutscheinnummer",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "EC10.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "EC10.anbieterfrist": {
    placeholder: "z. B. laut Anbieter 24 Monate, deshalb monatlicher eigener Export",
    help: "Gemeint ist, wie lange der Anbieter die Daten vorhält und wie Sie selbst exportieren.",
  },
  "EC90.ausgenommen": {
    placeholder: "z. B. die Ladenkasse, beschrieben im Bereich Kasse",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "EC90.umfang": {
    placeholder: "z. B. eigener Shop und Marktplatz, ohne Ladenkasse",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "EC91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "EC91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Shop- oder Marktplatzsystem",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "EC92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "EC93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "EC94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "EC94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "EC95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "EC95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "EC96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "EC96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "EC96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Onlineshop 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "EK00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "EK00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "EK01.ablauf": {
    placeholder: "z. B. Bedarf wird im Lager auf einer Bestellliste notiert und an den Einkauf gemeldet",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "EK01.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK02.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "EK02.grenzen": {
    placeholder: "z. B. bis 500 Euro ohne Freigabe, darüber Freigabe durch die Geschäftsleitung",
    help: "Gemeint ist, ab welchem Betrag eine Bestellung freigegeben werden muss.",
  },
  "EK02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK03.system": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "EK04.abweichungen": {
    placeholder: "z. B. Rückfrage beim Lieferanten, Vermerk auf der Auftragsbestätigung",
    help: "Gemeint ist, wie Sie mit Abweichungen zur Bestellung umgehen.",
  },
  "EK04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK05.ablauf": {
    placeholder: "z. B. Lieferschein wird bei Annahme abgezeichnet und der Bestellung zugeordnet",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "EK05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK06.ablauf": {
    placeholder: "z. B. Abgleich von Bestellung, Lieferschein und Rechnung durch den Einkauf vor der Freigabe",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "EK06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK07.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK08.vertraege": {
    placeholder: "z. B. Vertragsliste mit Laufzeit und Kündigungsfrist, Überwachung durch die Buchhaltung",
    help: "Gemeint ist, welche Verträge Sie führen und wie Sie Fristen überwachen.",
  },
  "EK08.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK09.ablauf": {
    placeholder: "z. B. Anzahlung nach Freigabe durch die Geschäftsleitung, Verrechnung in der Schlussrechnung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "EK09.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "EK10.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "EK10.ordnung": {
    placeholder: "z. B. nach Jahr und Belegnummer",
    help: "Gemeint ist, nach welcher Ordnung Belege gefunden werden.",
  },
  "EK90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "EK90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "EK91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "EK91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Einkaufs- oder Bestellprogramm",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "EK92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "EK93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "EK94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "EK94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "EK95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "EK95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "EK96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "EK96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "EK96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "ER00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "ER00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "ER01.postfach": {
    placeholder: "z. B. rechnung@muster-gmbh.example",
    help: "Gemeint ist das Postfach oder Portal, das Sie dafür nutzen.",
  },
  "ER02.viewer": {
    placeholder: "z. B. der Viewer im Buchhaltungsprogramm",
    help: "Gemeint ist die Software, mit der strukturierte Rechnungen gelesen werden.",
  },
  "ER03.system": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "ER04.ablauf": {
    placeholder: "z. B. XML-Datei unverändert im Archiv, Verknüpfung über die Beleg-ID an der Buchung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ER05.ablauf": {
    placeholder: "z. B. PDF-Rechnungen aus dem Postfach ins Archiv, E-Mail nur bei eigenem Belegcharakter aufbewahrt",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ER06.original": {
    placeholder: "z. B. zusätzlich ein PDF-Bild der Rechnung",
    help: "Gemeint ist, was neben dem Original zusätzlich gespeichert wird.",
  },
  "ER92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "F01.buchhaltung": {
    placeholder: "z. B. interne Buchhaltung, monatliche Übergabe an die Kanzlei",
    help: "Gemeint ist, wer die laufende Buchhaltung führt.",
  },
  "F01.buchung": {
    placeholder: "z. B. Buchhaltung oder die Steuerkanzlei",
    help: "Gemeint ist, wer den Vorgang bucht.",
  },
  "F01.freigabe": {
    placeholder: "z. B. Geschäftsleitung bei Beträgen über 1.000 Euro",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "F01.sachlich": {
    placeholder: "z. B. Frau Muster, zuständige Abteilung",
    help: "Gemeint ist, wer den Vorgang sachlich prüft.",
  },
  "F01.schrittNachweis": {
    placeholder: "z. B. Freigabevermerk oder E-Mail an die Kanzlei",
    help: "Gemeint ist, woran der Schritt später erkennbar ist.",
  },
  "F01.schrittSystem": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das System, in dem dieser Schritt festgehalten wird.",
  },
  "F02.belegIdBeschreibung": {
    placeholder: "z. B. VD-BELEG-2026-0142, eine Nummer aus der Ablage",
    help: "Gemeint ist, woran Original, Freigabe und Buchungssatz einander zugeordnet werden.", aligned: true,
  },
  "F05.aufgabenFrei": {
    placeholder: "z. B. Lohnabrechnung",
    help: "Gemeint ist eine weitere Aufgabe der Kanzlei, die nicht in der Auswahl steht.",
  },
  "F05.kanzleiName": {
    placeholder: "z. B. Steuerkanzlei Muster, Berlin",
    help: "Gemeint ist die Kanzlei oder der Dienstleister, der Aufgaben für Sie übernimmt.",
  },
  "F05.leistungsumfang": {
    placeholder: "z. B. laufende Buchhaltung, Lohn und Jahresabschluss",
    help: "Gemeint ist, welche Tätigkeiten die Kanzlei laut Vereinbarung übernimmt.",
  },
  "G01.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Eingangsrechnungen",
    help: "Gemeint ist, wo das Original je Belegart abgelegt wird.",
  },
  "G01.art": {
    placeholder: "z. B. Eingangsrechnungen per E-Mail",
    help: "Gemeint ist die Belegart oder der Eingangsweg, für den diese Ablage gilt.",
  },
  "G01.ordnung": {
    placeholder: "z. B. nach Jahr und Belegnummer",
    help: "Gemeint ist, nach welcher Ordnung Belege wiedergefunden werden.",
  },
  "G01.suche": {
    placeholder: "z. B. Datum und Lieferant",
    help: "Gemeint ist, woran ein Beleg in der Ablage gefunden wird.", aligned: true,
  },
  "G02.zugriffKurz": {
    placeholder: "z. B. Geschäftsführung liest, Buchhaltung ändert, Löschen nur nach Freigabe",
    help: "Gemeint ist, wer in den betreffenden Systemen einsehen, ändern, exportieren oder löschen darf.", aligned: true,
  },
  "G05.rolleFristen": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist, wer Unterlagen einer Aufbewahrungsfrist zuordnet.",
  },
  "G05.verfahren": {
    placeholder: "z. B. Kennzeichen im Archivprogramm und Freigabe durch die Geschäftsleitung vor dem Löschen",
    help: "Gemeint ist, wie Fristen festgehalten und vor einer Löschung geprüft werden.",
  },
  "G06.backupArten": {
    placeholder: "z. B. tägliche Sicherung durch den Anbieter und eine monatliche Kopie auf einem externen Datenträger",
    help: "Gemeint ist, welche Sicherungen tatsächlich eingerichtet und dokumentiert sind.",
  },
  "H01.kontrollen.nachweis": {
    placeholder: "z. B. abgehakter Monatsbericht im gemeinsamen Ordner",
    help: "Gemeint ist, woran die Durchführung später erkennbar ist.",
  },
  "H01.kontrollen.name": {
    placeholder: "z. B. Abgleich der offenen Posten",
    help: "Gemeint ist die Kontrolle, die in Ihrem Betrieb regelmäßig durchgeführt wird.",
  },
  "H01.kontrollen.turnus": {
    placeholder: "z. B. monatlich",
    help: "Gemeint ist, in welchem Abstand die Kontrolle stattfindet.",
  },
  "H01.kontrollen.turnusFrei": {
    placeholder: "z. B. jeweils zum Quartalsende",
    help: "Gemeint ist der Abstand, wenn keiner der genannten Zeiträume passt.",
  },
  "H01.kontrollen.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist, wer die Kontrolle durchführt.",
  },
  "H04.ergebnis": {
    placeholder: "z. B. Wiederherstellung einer Testdatei war erfolgreich, Protokoll vom 15.03.2026",
    help: "Gemeint ist, was bei der letzten praktischen Prüfung herausgekommen ist.",
  },
  "I01.ausloeser": {
    placeholder: "z. B. Wechsel der Buchhaltungssoftware, neue Kasse, Wechsel der Kanzlei",
    help: "Gemeint ist, bei welchen Anlässen eine neue Fassung erstellt wird.",
  },
  "I01.ausloeserFrei": {
    placeholder: "z. B. Umzug an einen neuen Standort",
    help: "Gemeint ist ein weiterer Anlass, der nicht in der Auswahl steht.",
  },
  "I01.pfleger": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Verfahrensdokumentation aktuell hält.",
  },
  "I02.anlagen.name": {
    placeholder: "z. B. Arbeitsanweisung Scannen, Vereinbarung mit der Kanzlei",
    help: "Gemeint ist eine mitgeltende Unterlage, die neben dieser Dokumentation gilt.",
  },
  "I04.name": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die beschriebenen Abläufe geprüft hat.",
  },
  "I05.speicherortHistorie": {
    placeholder: "z. B. als PDF im Firmenordner und zusätzlich im Kundenkonto",
    help: "Gemeint ist, wo frühere Fassungen aufbewahrt bleiben.",
  },
  "KA00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "KA00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "KA01.anzahl": {
    placeholder: "z. B. zwei Kassen im Laden in Berlin",
    help: "Gemeint ist, wie viele Kassen an welchen Standorten im Einsatz sind.",
  },
  "KA01.system": {
    placeholder: "z. B. orderbird, Vectron oder ein anderes Kassensystem",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "KA02.tse": {
    placeholder: "z. B. Cloud-TSE des Kassenanbieters",
    help: "Gemeint ist die Art der technischen Sicherheitseinrichtung, die an der Kasse genutzt wird.",
  },
  "KA04.ablauf": {
    placeholder: "z. B. Kassenöffnung mit gezähltem Wechselgeld von 150 Euro, Anmeldung jeder Bedienung mit eigener Nummer",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "KA05.ablauf": {
    placeholder: "z. B. Z-Bon nach Ladenschluss, Zählung durch die Schichtleitung, Differenz im Kassenbericht vermerkt",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "KA05.differenzen": {
    placeholder: "z. B. Differenz wird im Abschluss vermerkt und von der Geschäftsleitung gegengelesen",
    help: "Gemeint ist, wie mit Abweichungen zwischen Zählung und System umgegangen wird.",
  },
  "KA05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "KA06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "KA07.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "KA07.sonderfaelle": {
    placeholder: "z. B. Storno nur mit Begründung im System, Trinkgeld als eigener Vorgang",
    help: "Gemeint ist, wie besondere Kassenereignisse erfasst werden.",
  },
  "KA08.ablauf": {
    placeholder: "z. B. Abschöpfung mit Quittung im Kassensystem, Einzahlung bei der Bank am nächsten Werktag",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "KA08.beleg": {
    placeholder: "z. B. Einzahlungsquittung der Bank",
    help: "Gemeint ist der Beleg, der den Vorgang nachweist.",
  },
  "KA09.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "KA09.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "KA10.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "KA10.uebergabe": {
    placeholder: "z. B. Export an die Kanzlei und Ablage im gemeinsamen Ordner",
    help: "Gemeint ist, wie und wohin Daten oder Belege übergeben werden.",
  },
  "KA11.ansprechpartner": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist die Person oder Rolle, die als Ansprechpartnerin oder Ansprechpartner genannt wird.",
  },
  "KA11.zugriff": {
    placeholder: "z. B. Export der Kassendaten (DSFinV-K) durch die Geschäftsleitung, Lesezugang am Kassenrechner",
    help: "Gemeint ist, wer Kassendaten exportieren oder am Kassenrechner lesen darf.",
  },
  "KA90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "KA90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "KA91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "KA91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "KA92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "KA93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm (bei Kassen DSFinV-K)",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "KA94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "KA94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "KA95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "KA95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "KA96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "KA96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "KA96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Kasse 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "KF01.kontrollen": {
    placeholder: "z. B. Abgleich der offenen Posten und Stichprobe der Belege",
    help: "Gemeint sind die Kontrollen, die in Ihrem Betrieb tatsächlich durchgeführt werden.",
  },
  "KF02.kontrollen": {
    placeholder: "z. B. Abgleich der offenen Posten und Stichprobe der Belege",
    help: "Gemeint sind die Kontrollen, die in Ihrem Betrieb tatsächlich durchgeführt werden.",
  },
  "KF03.ablauf": {
    placeholder: "z. B. Abweichung in der Klärungsliste, Korrektur durch die Buchhaltung, bei größeren Beträgen Meldung an die Geschäftsleitung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "KF03.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "KF04.nachweis": {
    placeholder: "z. B. E-Mail an die Kanzlei oder abgehakter Monatsbericht",
    help: "Gemeint ist, woran der Vorgang später erkennbar ist.",
  },
  "KF05.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "KF05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "LE01.ablauf": {
    placeholder: "z. B. Änderung wird als Nachtrag zum Auftrag erfasst und vom Kunden per E-Mail bestätigt",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LE01.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "LE02.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "LE03.ablauf": {
    placeholder: "z. B. Abnahmeprotokoll mit Unterschrift des Kunden, Ablage beim Auftrag",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LE04.ablauf": {
    placeholder: "z. B. Wartungsverträge mit monatlicher Abrechnung, Rechnungslauf am Monatsersten",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LE05.ablauf": {
    placeholder: "z. B. Abgleich der Stundenzettel mit den gestellten Rechnungen am Monatsende",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LE05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "LE92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "LO00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "LO00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "LO01.system": {
    placeholder: "z. B. DATEV Lohn und Gehalt oder das Lohnprogramm der Kanzlei",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "LO01.termin": {
    placeholder: "z. B. Abrechnung bis zum 25. des Monats",
    help: "Gemeint ist, bis wann die Lohnabrechnung erstellt wird.",
  },
  "LO02.ort": {
    placeholder: "z. B. Postfach der Lohnbuchhaltung, Ordner Personal 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "LO03.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "LO03.meldet": {
    placeholder: "z. B. Geschäftsleitung meldet an die Lohnabrechnung",
    help: "Gemeint ist, wer Personaländerungen an die Lohnabrechnung meldet.",
  },
  "LO03.weg": {
    placeholder: "z. B. Formular per E-Mail an das Lohnbüro",
    help: "Gemeint ist, auf welchem Weg die Daten weitergegeben werden.",
  },
  "LO04.frist": {
    placeholder: "z. B. Stunden und Zuschläge bis zum 5. des Folgemonats",
    help: "Gemeint ist, bis wann variable Lohnbestandteile übermittelt werden.",
  },
  "LO04.weg": {
    placeholder: "z. B. Stundenliste aus der Zeiterfassung per Kanzleiportal",
    help: "Gemeint ist, auf welchem Weg die Daten weitergegeben werden.",
  },
  "LO05.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "LO05.form": {
    placeholder: "z. B. im Lohnprogramm der Kanzlei und als PDF im Archiv",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "LO06.kontrolle": {
    placeholder: "z. B. Übermittlungsprotokoll wird von der Kanzlei gesendet und abgelegt",
    help: "Gemeint ist, wie Sie die Übermittlung der Lohndaten kontrollieren.",
  },
  "LO06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "LO07.uebergabe": {
    placeholder: "z. B. Export an die Kanzlei und Ablage im gemeinsamen Ordner",
    help: "Gemeint ist, wie und wohin Daten oder Belege übergeben werden.",
  },
  "LO08.schutz": {
    placeholder: "z. B. eigene Rolle im Lohnprogramm, Zugang nur für Geschäftsleitung und Lohnbüro",
    help: "Gemeint ist, wie der Zugang zu den Lohndaten beschränkt wird.",
  },
  "LO08.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "LO09.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "LO10.ablauf": {
    placeholder: "z. B. Reisekosten über eine Abrechnungs-App mit Belegen, Prüfung und Übergabe an die Lohnabrechnung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LO11.ansprechpartner": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist die Person oder Rolle, die als Ansprechpartnerin oder Ansprechpartner genannt wird.",
  },
  "LO90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "LO90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "LO91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "LO91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Lohnprogramm der Kanzlei",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "LO92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "LO93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "LO94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "LO94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "LO95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "LO95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "LO96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "LO96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "LO96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Lohn 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "PB00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "PB00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "PB01.ablauf": {
    placeholder: "z. B. Scan am Tag des Eingangs mit dem Büroscanner, farbig, 300 dpi, Vorder- und Rückseite",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PB01.geraet": {
    placeholder: "z. B. ein Büroscanner oder die Scan-App des Archivs",
    help: "Gemeint ist das Gerät oder die Anwendung, mit der gescannt wird.",
  },
  "PB02.kriterien": {
    placeholder: "z. B. Lesbarkeit, Vollständigkeit und richtiger Empfänger",
    help: "Gemeint ist, worauf bei der Prüfung geachtet wird.",
  },
  "PB02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "PB03.ablauf": {
    placeholder: "z. B. Scan wird automatisch ins Archiv übertragen und mit Datum, Lieferant und Belegnummer abgelegt",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PB04.dauer": {
    placeholder: "z. B. bis zum Jahresabschluss, längstens sechs Monate",
    help: "Gemeint ist, wie lange der beschriebene Zustand andauert.",
  },
  "PB04.ort": {
    placeholder: "z. B. Ordner Papieroriginale 2026 im Büroarchiv",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "PB05.regel": {
    placeholder: "z. B. Papier wird nach dem erfolgreichen Scan und einer Sichtprüfung vernichtet, Verträge bleiben im Original",
    help: "Gemeint ist die Regelung, die in Ihrem Betrieb tatsächlich gilt.",
  },
  "PB06.ablauf": {
    placeholder: "z. B. Foto mit der Scan-App am selben Tag, Papierbeleg wird im Büro abgegeben",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PB92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "PF01.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "PF02.ablauf": {
    placeholder: "z. B. Meldung per E-Mail an die für die Dokumentation zuständige Person",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PF03.ablauf": {
    placeholder: "z. B. Freigabevermerk mit Datum und Unterschrift der Geschäftsleitung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PZ00.ansprechpartner": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist die Person oder Rolle, die als Ansprechpartnerin oder Ansprechpartner genannt wird.",
  },
  "PZ00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "PZ01.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Fachprogramm dieses Bereichs",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "PZ02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "PZ03.exporte": {
    placeholder: "z. B. DATEV-Format aus der Finanzbuchhaltung, CSV aus der Kasse, DSFinV-K bei Bedarf",
    help: "Gemeint sind die Exportformate, die Sie tatsächlich bereitstellen können.",
  },
  "PZ04.ablauf": {
    placeholder: "z. B. Belege werden im Archiv über die Belegnummer gesucht und als PDF bereitgestellt",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PZ05.ergebnis": {
    placeholder: "z. B. Test erfolgreich, Protokoll liegt im gemeinsamen Ordner",
    help: "Gemeint ist das Ergebnis der letzten praktischen Prüfung.",
  },
  "PZ06.ablauf": {
    placeholder: "z. B. Lesezugang zum Altsystem bleibt erhalten, zusätzlich vollständiger Export im Archiv",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PZ07.auswertungen": {
    placeholder: "z. B. Journal, Kontenblätter und Summen- und Saldenliste aus DATEV",
    help: "Gemeint sind die Standardauswertungen, die Sie bereitstellen können.",
  },
  "RT00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "RT00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "RT01.kanaele": {
    placeholder: "z. B. Rücksendung per Paket oder Rückgabe im Laden, Erfassung im Shop",
    help: "Gemeint ist, auf welchen Wegen Retouren bei Ihnen eingehen und erfasst werden.",
  },
  "RT01.system": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "RT02.quelle": {
    placeholder: "z. B. Allgemeine Geschäftsbedingungen und Arbeitsanweisung Retouren",
    help: "Gemeint ist, wo der Umgang mit Retouren geregelt ist.",
  },
  "RT02.regeln": {
    placeholder: "z. B. automatische Kontenvorschläge im Buchhaltungsprogramm, Prüfung durch die Buchhaltung",
    help: "Gemeint ist, welche Regeln oder Vorschläge genutzt werden und wer sie prüft.",
  },
  "RT03.ablauf": {
    placeholder: "z. B. Annahme im Lager, Zuordnung über die Bestellnummer, Vermerk im Shop",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "RT03.zuordnung": {
    placeholder: "z. B. über die Bestellnummer auf dem Retourenschein",
    help: "Gemeint ist, worüber eine Retoure dem Ursprungsauftrag zugeordnet wird.",
  },
  "RT04.dokumentation": {
    placeholder: "z. B. Vermerk im Shop mit Datum und Entscheidung",
    help: "Gemeint ist, wie die Entscheidung zur Retoure festgehalten wird.",
  },
  "RT04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "RT05.bezug": {
    placeholder: "z. B. Gutschrift nennt die Nummer der ursprünglichen Rechnung",
    help: "Gemeint ist, wie die Gutschrift auf die ursprüngliche Rechnung verweist.",
  },
  "RT06.ablauf": {
    placeholder: "z. B. Korrekturbeleg mit Bezug zur Ursprungsrechnung, Prüfung durch die Buchhaltung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "RT06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "RT07.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "RT07.grenze": {
    placeholder: "z. B. ab 200 Euro Freigabe durch die Geschäftsleitung",
    help: "Gemeint ist, ab welchem Wert eine zusätzliche Freigabe nötig ist.",
  },
  "RT07.weg": {
    placeholder: "z. B. Rückzahlung über den Zahlungsdienstleister der Bestellung",
    help: "Gemeint ist, auf welchem Weg der Betrag erstattet wird.",
  },
  "RT08.bestand": {
    placeholder: "z. B. Rückbuchung in den Bestand nach Prüfung der Ware",
    help: "Gemeint ist, wie die zurückgenommene Ware im Bestand gebucht wird.",
  },
  "RT09.ablauf": {
    placeholder: "z. B. Rücksendung mit Rücklieferschein, Gutschrift des Lieferanten wird der Rücksendung zugeordnet",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "RT09.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "RT10.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "RT10.ordnung": {
    placeholder: "z. B. nach Jahr und Belegnummer",
    help: "Gemeint ist, nach welcher Ordnung Belege gefunden werden.",
  },
  "RT90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "RT90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "RT91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "RT91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Shop- oder Warenwirtschaftsprogramm",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "RT92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "RT93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "RT94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "RT94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "RT95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "RT95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "RT96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "RT96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "RT96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Retouren 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "SN01.konzept": {
    placeholder: "z. B. Buchhaltungsdaten täglich beim Anbieter, monatlich Kopie auf externen Datenträger, Aufbewahrung zwölf Monate",
    help: "Gemeint ist, welche Daten Sie sichern, wie oft, wohin und wie lange die Sicherung aufbewahrt wird.",
  },
  "SN03.ablauf": {
    placeholder: "z. B. Belege und Kasseneinnahmen werden während des Ausfalls in einer Papierliste erfasst",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SN04.ablauf": {
    placeholder: "z. B. Nacherfassung am nächsten Werktag mit Vermerk, Papierliste wird aufbewahrt",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SN05.kontakte": {
    placeholder: "z. B. Geschäftsleitung, IT-Dienstleister, Hotline des Softwareanbieters",
    help: "Gemeint ist, wen Sie im Notfall erreichen, ohne private Telefonnummern zu nennen.",
  },
  "SN92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "SV.firma": {
    placeholder: "z. B. Muster GmbH",
    help: "Gemeint ist der Name Ihres Unternehmens, so wie er auf den Rechnungen steht.",
  },
  "SV.softwareFrei": {
    placeholder: "z. B. Addison oder ein anderes Buchhaltungsprogramm",
    help: "Gemeint ist der Name des Programms, mit dem die Buchhaltung tatsächlich geführt wird.",
  },
  "SV00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "SV00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "SV01.anbieter": {
    placeholder: "z. B. der Hersteller des Programms oder ein Cloud-Anbieter",
    help: "Gemeint ist der Hersteller oder Anbieter des Vorsystems.",
  },
  "SV01.name": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist der Name des Systems, der Unterlage oder der Person.",
  },
  "SV01.zweck": {
    placeholder: "z. B. Zeiterfassung als Grundlage der Abrechnung",
    help: "Gemeint ist, wofür das Vorsystem in Ihrem Betrieb genutzt wird.",
  },
  "SV02.rollen": {
    placeholder: "z. B. Mitarbeitende erfassen, Teamleitung gibt frei, Buchhaltung liest",
    help: "Gemeint ist, wer das Vorsystem mit welchen Rechten nutzt.",
  },
  "SV03.daten": {
    placeholder: "z. B. Stunden je Auftrag und Abrechnungsbeträge",
    help: "Gemeint ist, welche Daten in dem Vorsystem entstehen.",
  },
  "SV04.ablauf": {
    placeholder: "z. B. manuelle Eingabe mit Pflichtfeldern, nächtlicher Import aus dem Shop",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SV04.pruefung": {
    placeholder: "z. B. technische Prüfung im Programm und Sichtprüfung durch die Buchhaltung",
    help: "Gemeint ist, wie geprüft wird.",
  },
  "SV05.stammdaten": {
    placeholder: "z. B. Preise und Steuerschlüssel, Pflege durch die Buchhaltung",
    help: "Gemeint ist, welche Stammdaten gepflegt werden und durch wen.",
  },
  "SV05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "SV06.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "SV06.uebergabe": {
    placeholder: "z. B. Export an die Kanzlei und Ablage im gemeinsamen Ordner",
    help: "Gemeint ist, wie und wohin Daten oder Belege übergeben werden.",
  },
  "SV07.ablauf": {
    placeholder: "z. B. monatlicher Abgleich der Summen im System mit den Konten in der Buchhaltung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SV07.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "SV08.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "SV09.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "SV10.ablauf": {
    placeholder: "z. B. Altdaten des Vorgängerprogramms als Export im Archiv, Lesezugang bis zum Ende der Aufbewahrungsfrist",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SV90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "SV90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "SV91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "SV91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Fachprogramm dieses Bereichs",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "SV92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "SV93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "SV94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "SV94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "SV95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "SV95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "SV96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "SV96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "SV96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Vorsystem 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "SY01.umgebung": {
    placeholder: "z. B. Arbeitsplätze im Büro, Programme beim Anbieter in der Cloud",
    help: "Gemeint ist, wo die Systeme betrieben werden, im Betrieb oder beim Anbieter.",
  },
  "SY02.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "SY03.ablauf": {
    placeholder: "z. B. Import der Kassendaten als CSV, Abgleich der Summen nach jedem Import",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SY04.beschreibung": {
    placeholder: "z. B. Excel-Tabelle zur Provisionsberechnung, erstellt von der Buchhaltung, Änderungen mit Datum vermerkt",
    help: "Gemeint ist, wozu die Auswertung dient, wer sie erstellt und wie Änderungen festgehalten werden.",
  },
  "SY05.ablauf": {
    placeholder: "z. B. Liste der Programmversionen mit Datum des Updates im gemeinsamen Ordner",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SY06.ort": {
    placeholder: "z. B. PDF der Datenflussübersicht im Firmenordner 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "SY92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "UO01.gesellschaften": {
    placeholder: "z. B. Muster GmbH, Berlin",
    help: "Gemeint ist, welche Gesellschaften diese Dokumentation umfasst. Name und Rechtsform genügen.",
  },
  "UO01.standorte": {
    placeholder: "z. B. Hauptsitz Musterstraße 1, 10115 Berlin, und eine Betriebsstätte in Leipzig",
    help: "Gemeint ist, welche Sitze und Betriebsstätten diese Dokumentation umfasst.",
  },
  "UO02.taetigkeiten": {
    placeholder: "z. B. Handwerksleistungen und Verkauf von Material an Endkunden",
    help: "Gemeint sind die Tätigkeiten und Umsatzarten Ihres Betriebs.",
  },
  "UO03.zustaendigkeiten": {
    placeholder: "z. B. Geschäftsleitung: Frau Muster; Buchhaltung: Herr Muster",
    help: "Gemeint ist, welche Person oder Rolle welche Aufgabe im Beleg- und Buchungsablauf hat.",
  },
  "UO04.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "UO05.befugnisse": {
    placeholder: "z. B. Buchhaltung bis 1.000 Euro, darüber die Geschäftsleitung",
    help: "Gemeint ist, wer welche Befugnis hat und ob es eine Betragsgrenze gibt.",
  },
  "UO06.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "UO06.geltung": {
    placeholder: "z. B. alle Gesellschaften der Muster GmbH am Standort Berlin",
    help: "Gemeint ist, für welchen Bereich diese Regelung gilt.",
  },
  "VK00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "VK00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "VK01.ablauf": {
    placeholder: "z. B. Angebot und Auftrag im Auftragsprogramm, Rechnung nach Lieferung aus demselben Programm",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "VK01.system": {
    placeholder: "z. B. ein Auftrags- oder Warenwirtschaftsprogramm",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "VK02.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "VK02.system": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "VK03.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "VK03.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "VK04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "VK05.kreise": {
    placeholder: "z. B. ein Nummernkreis für Rechnungen und einer für Gutschriften",
    help: "Gemeint ist, welche Nummernkreise für Rechnungen und Korrekturen gelten.",
  },
  "VK05.vergabe": {
    placeholder: "z. B. automatisch und fortlaufend im Rechnungsprogramm",
    help: "Gemeint ist, wie Rechnungsnummern vergeben werden.",
  },
  "VK06.ablauf": {
    placeholder: "z. B. Rechnungsvorlage im Programm mit allen Pflichtangaben, Stichprobe durch die Buchhaltung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "VK06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "VK08.ablauf": {
    placeholder: "z. B. Stornorechnung mit eigener Nummer und Bezug auf die Ursprungsrechnung, danach neue Rechnung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "VK08.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "VK09.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "VK09.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "VK10.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "VK10.uebergabe": {
    placeholder: "z. B. Export an die Kanzlei und Ablage im gemeinsamen Ordner",
    help: "Gemeint ist, wie und wohin Daten oder Belege übergeben werden.",
  },
  "VK90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "VK90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "VK91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "VK91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Auftrags- oder Rechnungsprogramm",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "VK92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "VK93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "VK94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "VK94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "VK95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "VK95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "VK96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "VK96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "VK96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Verkauf 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "WW00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "WW00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "WW01.system": {
    placeholder: "z. B. JTL-Wawi oder eine Bestandsliste in Excel",
    help: "Gemeint ist das Programm oder die Liste, in der Sie Artikel und Bestände führen.", aligned: true,
  },
  "WW01.vorgaenge": {
    placeholder: "z. B. Wareneingang, Umlagerung, Verkauf über die Kasse, Inventur einmal jährlich",
    help: "Gemeint ist, welche Vorgänge Sie in diesem System oder in dieser Liste tatsächlich erfassen.", aligned: true,
  },
  "WW02.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "WW02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW03.ablauf": {
    placeholder: "z. B. Wareneingang im Lager gegen Lieferschein und Bestellung geprüft und in der Warenwirtschaft gebucht",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "WW03.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW04.ablauf": {
    placeholder: "z. B. Verkauf bucht den Bestand über die Kasse ab, Eigenverbrauch wird monatlich in einer Liste erfasst",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "WW04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW05.bewertung": {
    placeholder: "z. B. gewogener Durchschnitt",
    help: "Gemeint ist, nach welchem Verfahren die Bestände bewertet werden.",
  },
  "WW06.lagerorte": {
    placeholder: "z. B. Hauptlager und Verkaufsraum",
    help: "Gemeint ist, an welchen Orten Sie Ware lagern.",
  },
  "WW06.umlagerung": {
    placeholder: "z. B. Umlagerungsbuchung in der Warenwirtschaft mit Datum und Menge",
    help: "Gemeint ist, wie Umlagerungen zwischen Lagerorten gebucht werden.",
  },
  "WW07.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "WW07.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW08.stichtag": {
    placeholder: "z. B. Stichtagsinventur zum 31.12.",
    help: "Gemeint ist, zu welchem Stichtag oder in welchem Zeitraum inventarisiert wird.",
  },
  "WW08.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW08.zaehllisten": {
    placeholder: "z. B. unterschriebene Zähllisten im Jahresordner, Scan im Archiv",
    help: "Gemeint ist, wo die Zähllisten der Inventur abgelegt werden.",
  },
  "WW09.ablauf": {
    placeholder: "z. B. Nachzählung durch eine zweite Person, Freigabe der Differenz durch die Geschäftsleitung, Buchung durch die Kanzlei",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "WW09.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "WW10.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "WW10.uebergabe": {
    placeholder: "z. B. Export an die Kanzlei und Ablage im gemeinsamen Ordner",
    help: "Gemeint ist, wie und wohin Daten oder Belege übergeben werden.",
  },
  "WW90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "WW90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "WW91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "WW91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Warenwirtschaftsprogramm",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "WW92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "WW93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "WW94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "WW94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "WW95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "WW95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "WW96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "WW96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "WW96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Warenwirtschaft 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "ZD01.anbieter": {
    placeholder: "z. B. PayPal, wöchentliche Auszahlung auf das Geschäftskonto",
    help: "Gemeint sind Anbieter, Zahlungsarten und der Rhythmus der Auszahlung.",
  },
  "ZD02.ablauf": {
    placeholder: "z. B. monatlicher Abruf der Abrechnung im Händlerportal, Ablage im Archiv, Buchung durch die Kanzlei",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZD03.ablauf": {
    placeholder: "z. B. Erstattung über den Zahlungsdienstleister mit Bezug zur Bestellung, Rücklastschrift wird der Rechnung zugeordnet",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZD03.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "ZD04.ablauf": {
    placeholder: "z. B. wöchentlicher Abgleich der offenen Posten mit dem Kontoauszug, Klärung durch die Buchhaltung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZD04.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "ZE00.verantwortlich": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die dafür zuständig ist.",
  },
  "ZE00.vertretung": {
    placeholder: "z. B. Herr Muster, stellvertretende Buchhaltung",
    help: "Gemeint ist, wer bei Abwesenheit übernimmt.",
  },
  "ZE01.system": {
    placeholder: "z. B. eine Zeiterfassungs-App oder Stundenzettel in Excel",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "ZE02.kreis": {
    placeholder: "z. B. alle Beschäftigten einschließlich Minijobs",
    help: "Gemeint ist, für welche Beschäftigten Arbeitszeit erfasst wird.",
  },
  "ZE03.frist": {
    placeholder: "z. B. täglich bis Arbeitsende",
    help: "Gemeint ist, bis wann die Arbeitszeit spätestens erfasst sein muss.",
  },
  "ZE03.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "ZE04.ablauf": {
    placeholder: "z. B. Urlaubsantrag im Zeiterfassungsprogramm, Freigabe durch die Teamleitung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZE04.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "ZE05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "ZE06.termin": {
    placeholder: "z. B. 3. Werktag des Folgemonats",
    help: "Gemeint ist, bis zu welchem Termin die Zeiten übergeben werden.",
  },
  "ZE06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "ZE07.ablauf": {
    placeholder: "z. B. Überstunden aus der Zeiterfassung, monatliche Auswertung durch die Personalabteilung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZE07.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "ZE08.format": {
    placeholder: "z. B. CSV-Export aus der Zeiterfassung",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
  },
  "ZE08.uebergabe": {
    placeholder: "z. B. Export an die Kanzlei und Ablage im gemeinsamen Ordner",
    help: "Gemeint ist, wie und wohin Daten oder Belege übergeben werden.",
  },
  "ZE09.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "ZE90.ausgenommen": {
    placeholder: "z. B. ein Standort oder Geschäftsbereich, der in einer eigenen Dokumentation beschrieben ist",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "ZE90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "ZE91.schnittstellen": {
    placeholder: "z. B. monatlicher Export als DATEV-Format an die Kanzlei",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "ZE91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Zeiterfassungsprogramm",
    help: "Gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "ZE92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "ZE93.format": {
    placeholder: "z. B. DATEV-Format oder CSV aus dem Programm",
    help: "Gemeint ist das maschinell auswertbare Format, in dem Daten bei einer Prüfung bereitgestellt werden.",
  },
  "ZE94.doku": {
    placeholder: "z. B. Eintrag im Änderungsverzeichnis mit Datum, Person und Kurzbeschreibung",
    help: "Gemeint ist, wie Änderungen dokumentiert werden.",
  },
  "ZE94.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "ZE95.nacherfassung": {
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nacherfassung nach Ausfall“",
    help: "Gemeint ist, wie nach einem Ausfall nacherfasst und das festgehalten wird.",
  },
  "ZE95.notbetrieb": {
    placeholder: "z. B. Erfassung in einer Liste, Nachbuchung nach Wiederanlauf, Vermerk im Tagesbericht",
    help: "Gemeint ist, wie Sie weiterarbeiten, wenn das System ausfällt.",
  },
  "ZE96.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "ZE96.loeschung": {
    placeholder: "z. B. Geschäftsleitung nach Prüfung durch die Buchhaltung",
    help: "Gemeint ist, wer eine Löschung freigibt.",
  },
  "ZE96.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Zeiterfassung 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "ZR01.rollen": {
    placeholder: "z. B. Buchhaltungsprogramm: Buchhaltung bucht, Geschäftsleitung liest",
    help: "Gemeint ist, welche Rolle in welchem System welche Rechte hat.",
  },
  "ZR02.antrag": {
    placeholder: "z. B. Teamleitung",
    help: "Gemeint ist, wer einen Zugang beantragt.",
  },
  "ZR02.genehmigung": {
    placeholder: "z. B. Geschäftsleitung",
    help: "Gemeint ist, wer einen Zugang genehmigt.",
  },
  "ZR03.ablauf": {
    placeholder: "z. B. Entzug aller Zugänge am letzten Arbeitstag nach Checkliste der Geschäftsleitung",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZR05.auswertung": {
    placeholder: "z. B. Geschäftsleitung, quartalsweise",
    help: "Gemeint ist, wer die Zugriffsrechte prüft und in welchem Turnus.",
  },
  "ZR92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "meta.reason": {
    placeholder: "z. B. Dieser Vorgang kommt in unserem Betrieb nicht vor, weil … (kurz begründen)",
    help: "Gemeint ist eine kurze Begründung, warum die Angabe entfällt oder noch offen ist.",
  },
  "meta.responsible": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist, wer die noch offene oder geplante Angabe klären oder umsetzen soll.",
  },
  "version.changeSummary": {
    placeholder: "z. B. neue Buchhaltungskraft, Umstieg auf DATEV",
    help: "Gemeint ist, was sich gegenüber der vorherigen Fassung geändert hat.", aligned: true,
  },
  "version.changedBy": {
    placeholder: "z. B. Frau Muster oder buchhaltung@muster-gmbh.example",
    help: "Gemeint ist, wer diese Änderung vorgenommen oder bestätigt hat.", aligned: true,
  },
};

