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
    help: "Gemeint ist ein kurzer Hinweis zu weiteren Vorsystemen oder Besonderheiten, der in die Dokumentation aufgenommen werden soll.",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE02.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AE03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AE05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AE92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AF01.ablauf": {
    placeholder: "z. B. Die Buchhaltung führt eine Fristenliste je Unterlagenart. Im Archiv des Buchhaltungsprogramms ist das Aufbewahrungsende hinterlegt. Gelöscht wird erst nach Freigabe durch die Geschäftsleitung.",
    help: "Gemeint ist Ihr betrieblicher Ablauf: Wer ordnet eine Unterlage einer Frist zu, womit das festgehalten wird und wer vor dem Löschen prüft. Die gesetzlichen Fristen setzt das Tool selbst ein.", aligned: true,
  },
  "AF02.pruefung": {
    placeholder: "z. B. technische Prüfung im Programm und Sichtprüfung durch die Buchhaltung",
    help: "Gemeint ist, wie geprüft wird.",
  },
  "AF03.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AF04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AF05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "AN01.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AN02.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AN03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN04.standort": {
    placeholder: "z. B. Musterstraße 1, 10115 Berlin",
    help: "Gemeint ist der Sitz oder die Betriebsstätte.",
  },
  "AN05.methode": {
    placeholder: "z. B. eine kurze Angabe zu „Methode (z. B. linear)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "AN05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "AN06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN07.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. eine kurze Angabe zu „Verträge und Ablage“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "AN10.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AN10.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "AN90.ausgenommen": {
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "AN90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "AN91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "AN91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "AN92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AN93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AR02.bezeichnung": {
    placeholder: "z. B. die Angabe „Gutschrift“ auf dem Beleg",
    help: "Gemeint ist, wie der Vorgang auf dem Beleg bezeichnet wird.",
  },
  "AR03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "AR92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AU01.dienstleister": {
    placeholder: "z. B. eine kurze Angabe zu „Dienstleister und Aufgaben“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "AU02.dienstleister": {
    placeholder: "z. B. eine kurze Angabe zu „Anbieter, Leistung, Speicherort“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "AU03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AU04.kontrolle": {
    placeholder: "z. B. eine kurze Angabe zu „Kontrolle“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "AU05.grenzen": {
    placeholder: "z. B. eine kurze Angabe zu „Abgrenzung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "AU06.zugriff": {
    placeholder: "z. B. eine kurze Angabe zu „Regelung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AW04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AW05.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "AW06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "AW92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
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
    placeholder: "z. B. E-Mail an rechnung@ihre-firma.de",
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
    placeholder: "z. B. eine kurze Angabe zu „Kreditkarten“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "BA01.konten": {
    placeholder: "z. B. eine kurze Angabe zu „Konten (Bank, Zweck)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "BA02.sperre": {
    placeholder: "z. B. eine kurze Angabe zu „Sperre bei Austritt“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "BA02.vollmachten": {
    placeholder: "z. B. eine kurze Angabe zu „Vollmachten (Einzel- oder Gemeinschaftsvollmacht)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "BA03.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "BA04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BA04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA05.limit": {
    placeholder: "z. B. eine kurze Angabe zu „Limits“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "BA05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA06.ueberwachung": {
    placeholder: "z. B. eine kurze Angabe zu „Überwachung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BA10.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BA10.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BA90.ausgenommen": {
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "BA90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "BA91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "BA91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "BA92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "BA93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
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
    help: "Gemeint ist gemeint sind die typischen Vorgänge dieses Bereichs in Ihrem Betrieb.",
  },
  "BS02.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "BS03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BS04.nachweise": {
    placeholder: "z. B. Lieferschein im Archiv und Eintrag in der Warenwirtschaft",
    help: "Gemeint ist, welcher Nachweis entsteht und wo er liegt.",
  },
  "BS05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    help: "Gemeint ist gemeint sind die Abschlussarbeiten, die in Ihrem Betrieb oder durch die Kanzlei erledigt werden.",
  },
  "BU06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "BU07.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "BU07.nachweis": {
    placeholder: "z. B. E-Mail an die Kanzlei oder abgehakter Monatsbericht",
    help: "Gemeint ist, woran der Vorgang später erkennbar ist.",
  },
  "BU92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "C02.ausnahmen": {
    placeholder: "z. B. eine Urlaubsvertretung durch Herrn Muster",
    help: "Gemeint ist, welche Abweichungen vom üblichen Ablauf es gibt, etwa eine Vertretung oder besondere Eingänge.", aligned: true,
  },
  "C02.ort": {
    placeholder: "z. B. gemeinsames Postfach rechnung@ihre-firma.de",
    help: "Gemeint ist, wo Eingänge angenommen und gesichtet werden.",
  },
  "C02.postfachOderPortal": {
    placeholder: "z. B. das Postfach rechnung@ihre-firma.de",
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
    help: "Gemeint ist, wie eine Ausgangsrechnung berichtigt oder storniert wird, ohne die ursprüngliche Rechnung zu löschen.", aligned: true,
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
    placeholder: "z. B. eine kurze Angabe zu „Shops und Marktplätze“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC02.plugins": {
    placeholder: "z. B. eine kurze Angabe zu „Plugins und Apps“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC02.system": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "EC03.anbieter": {
    placeholder: "z. B. PayPal, wöchentliche Auszahlung auf das Geschäftskonto",
    help: "Gemeint ist gemeint sind Anbieter, Zahlungsarten und der Rhythmus der Auszahlung.",
  },
  "EC04.export": {
    placeholder: "z. B. eine kurze Angabe zu „Export und Turnus“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC04.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "EC05.pflege": {
    placeholder: "z. B. eine kurze Angabe zu „Wer pflegt Steuersätze“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC06.nummernkreis": {
    placeholder: "z. B. eine kurze Angabe zu „Nummernkreis je Kanal“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC06.rechnung": {
    placeholder: "z. B. eine kurze Angabe zu „Rechnungserstellung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC07.abruf": {
    placeholder: "z. B. eine kurze Angabe zu „Abruf“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC07.turnus": {
    placeholder: "z. B. wöchentlich, jeweils montags",
    help: "Gemeint ist, in welchem Abstand das in Ihrem Betrieb geschieht.",
  },
  "EC08.konto": {
    placeholder: "z. B. eine kurze Angabe zu „Verrechnungskonto in der FiBu“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "EC10.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "EC10.anbieterfrist": {
    placeholder: "z. B. eine kurze Angabe zu „Wie lange hält der Anbieter die Daten vor“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EC90.ausgenommen": {
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "EC90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "EC91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "EC91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "EC92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "EC93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. eine kurze Angabe zu „Freigabegrenzen“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. eine kurze Angabe zu „Umgang mit Abweichungen“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EK04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "EK05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. eine kurze Angabe zu „Verträge und Überwachung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "EK08.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "EK09.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "EK90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "EK91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "EK91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "EK92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "EK93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. rechnung@ihre-firma.de",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ER05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ER06.original": {
    placeholder: "z. B. zusätzlich ein PDF-Bild der Rechnung",
    help: "Gemeint ist, was neben dem Original zusätzlich gespeichert wird.",
  },
  "ER92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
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
    placeholder: "z. B. im Kundenkonto auf gobd-doku-erstellen.de und als PDF im Firmenordner",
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
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "KA02.tse": {
    placeholder: "z. B. Cloud-TSE des Kassenanbieters",
    help: "Gemeint ist die Art der technischen Sicherheitseinrichtung, die an der Kasse genutzt wird.",
  },
  "KA04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "KA05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. eine kurze Angabe zu „Datenzugriff / Export“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "KA90.ausgenommen": {
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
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
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "KA92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "KA93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "KF01.kontrollen": {
    placeholder: "z. B. Abgleich der offenen Posten und Stichprobe der Belege",
    help: "Gemeint ist gemeint sind die Kontrollen, die in Ihrem Betrieb tatsächlich durchgeführt werden.",
  },
  "KF02.kontrollen": {
    placeholder: "z. B. Abgleich der offenen Posten und Stichprobe der Belege",
    help: "Gemeint ist gemeint sind die Kontrollen, die in Ihrem Betrieb tatsächlich durchgeführt werden.",
  },
  "KF03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LE04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LE05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LE05.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "LE92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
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
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "LO01.termin": {
    placeholder: "z. B. eine kurze Angabe zu „Abrechnungstermin“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "LO02.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "LO03.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "LO03.meldet": {
    placeholder: "z. B. eine kurze Angabe zu „Wer meldet“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "LO03.weg": {
    placeholder: "z. B. täglicher Export per Schnittstelle in die Finanzbuchhaltung",
    help: "Gemeint ist, auf welchem Weg die Daten weitergegeben werden.",
  },
  "LO04.frist": {
    placeholder: "z. B. eine kurze Angabe zu „Frist“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "LO04.weg": {
    placeholder: "z. B. täglicher Export per Schnittstelle in die Finanzbuchhaltung",
    help: "Gemeint ist, auf welchem Weg die Daten weitergegeben werden.",
  },
  "LO05.ablage": {
    placeholder: "z. B. DATEV Unternehmen online, Register Belege 2026",
    help: "Gemeint ist, wo die Unterlagen abgelegt werden.",
  },
  "LO05.form": {
    placeholder: "z. B. Originaldatei im Archiv und Papierordner für wenige Ausnahmen",
    help: "Gemeint ist, in welcher Form die Unterlagen aufbewahrt werden.",
  },
  "LO06.kontrolle": {
    placeholder: "z. B. eine kurze Angabe zu „Kontrolle der Übermittlung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. eine kurze Angabe zu „Schutz (z. B. eigene Rolle, Passwort)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "LO11.ansprechpartner": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist die Person oder Rolle, die als Ansprechpartnerin oder Ansprechpartner genannt wird.",
  },
  "LO90.ausgenommen": {
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "LO90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "LO91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "LO91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "LO92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "LO93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PB04.dauer": {
    placeholder: "z. B. bis zum Jahresabschluss, längstens sechs Monate",
    help: "Gemeint ist, wie lange der beschriebene Zustand andauert.",
  },
  "PB04.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "PB05.regel": {
    placeholder: "z. B. Papier wird nach dem erfolgreichen Scan und einer Sichtprüfung vernichtet, Verträge bleiben im Original",
    help: "Gemeint ist die Regelung, die in Ihrem Betrieb tatsächlich gilt.",
  },
  "PB06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PB92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "PF01.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "PF02.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PF03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "PZ02.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "PZ03.exporte": {
    placeholder: "z. B. DATEV-Format aus der Finanzbuchhaltung, CSV aus der Kasse, DSFinV-K bei Bedarf",
    help: "Gemeint ist gemeint sind die Exportformate, die Sie tatsächlich bereitstellen können.",
  },
  "PZ04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PZ05.ergebnis": {
    placeholder: "z. B. Test erfolgreich, Protokoll liegt im gemeinsamen Ordner",
    help: "Gemeint ist das Ergebnis der letzten praktischen Prüfung.",
  },
  "PZ06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "PZ07.auswertungen": {
    placeholder: "z. B. Journal, Kontenblätter und Summen- und Saldenliste aus DATEV",
    help: "Gemeint ist gemeint sind die Standardauswertungen, die Sie bereitstellen können.",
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
    placeholder: "z. B. eine kurze Angabe zu „Wege und Erfassung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "RT01.system": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "RT02.quelle": {
    placeholder: "z. B. eine kurze Angabe zu „Wo geregelt (z. B. AGB, Arbeitsanweisung)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "RT02.regeln": {
    placeholder: "z. B. automatische Kontenvorschläge im Buchhaltungsprogramm, Prüfung durch die Buchhaltung",
    help: "Gemeint ist, welche Regeln oder Vorschläge genutzt werden und wer sie prüft.",
  },
  "RT03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "RT03.zuordnung": {
    placeholder: "z. B. eine kurze Angabe zu „Zuordnung über (z. B. Bestell- oder Rechnungsnummer)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "RT04.dokumentation": {
    placeholder: "z. B. eine kurze Angabe zu „Wie wird die Entscheidung festgehalten“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "RT04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "RT05.bezug": {
    placeholder: "z. B. eine kurze Angabe zu „Bezug auf die Ursprungsrechnung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "RT06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. eine kurze Angabe zu „Wertgrenze für zusätzliche Freigabe“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "RT07.weg": {
    placeholder: "z. B. täglicher Export per Schnittstelle in die Finanzbuchhaltung",
    help: "Gemeint ist, auf welchem Weg die Daten weitergegeben werden.",
  },
  "RT08.bestand": {
    placeholder: "z. B. eine kurze Angabe zu „Bestandsbuchung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "RT09.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "RT90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "RT91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "RT91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "RT92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "RT93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "SN01.konzept": {
    placeholder: "z. B. eine kurze Angabe zu „Daten, Turnus, Ziel, Aufbewahrung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "SN03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SN04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SN05.kontakte": {
    placeholder: "z. B. eine kurze Angabe zu „Rolle oder Stelle (keine privaten Telefonnummern)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "SN92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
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
    placeholder: "z. B. PayPal, wöchentliche Auszahlung auf das Geschäftskonto",
    help: "Gemeint ist gemeint sind Anbieter, Zahlungsarten und der Rhythmus der Auszahlung.",
  },
  "SV01.name": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist der Name des Systems, der Unterlage oder der Person.",
  },
  "SV01.zweck": {
    placeholder: "z. B. eine kurze Angabe zu „Zweck“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "SV02.rollen": {
    placeholder: "z. B. eine kurze Angabe zu „Nutzer und Rollen“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "SV03.daten": {
    placeholder: "z. B. eine kurze Angabe zu „Daten“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "SV04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SV04.pruefung": {
    placeholder: "z. B. technische Prüfung im Programm und Sichtprüfung durch die Buchhaltung",
    help: "Gemeint ist, wie geprüft wird.",
  },
  "SV05.stammdaten": {
    placeholder: "z. B. eine kurze Angabe zu „Stammdaten“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SV90.ausgenommen": {
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "SV90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "SV91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "SV91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "SV92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "SV93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "SY01.umgebung": {
    placeholder: "z. B. eine kurze Angabe zu „Umgebung“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "SY02.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "SY03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SY04.beschreibung": {
    placeholder: "z. B. eine kurze Angabe zu „Beschreibung (Zweck, Ersteller, Änderung)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "SY05.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "SY06.ort": {
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "SY92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "UO01.gesellschaften": {
    placeholder: "z. B. Muster GmbH, Amtsgericht Berlin, HRB 12345",
    help: "Gemeint ist, welche Gesellschaften diese Dokumentation umfasst. Name und Rechtsform genügen.",
  },
  "UO01.standorte": {
    placeholder: "z. B. Hauptsitz Musterstraße 1, 10115 Berlin, und eine Betriebsstätte in Leipzig",
    help: "Gemeint ist, welche Sitze und Betriebsstätten diese Dokumentation umfasst.",
  },
  "UO02.taetigkeiten": {
    placeholder: "z. B. Handwerksleistungen und Verkauf von Material an Endkunden",
    help: "Gemeint ist gemeint sind die Tätigkeiten und Umsatzarten Ihres Betriebs.",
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
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "VK01.system": {
    placeholder: "z. B. DATEV Unternehmen online",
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
    placeholder: "z. B. eine kurze Angabe zu „Nummernkreise“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "VK05.vergabe": {
    placeholder: "z. B. eine kurze Angabe zu „Vergabe“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "VK06.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "VK06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "VK08.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "VK90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "VK91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "VK91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "VK92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "VK93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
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
    placeholder: "z. B. Name Ihres Warenwirtschaftsprogramms",
    help: "Gemeint ist das Programm, in dem Sie Artikel und Bestände führen. Wenn Sie keines haben, nennen Sie, wo Bestände geführt werden.", aligned: true,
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
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "WW03.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "WW04.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW05.bewertung": {
    placeholder: "z. B. eine kurze Angabe zu „Bewertungsverfahren (z. B. Durchschnitt, Einzelbewertung)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "WW06.lagerorte": {
    placeholder: "z. B. eine kurze Angabe zu „Lagerorte“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "WW06.umlagerung": {
    placeholder: "z. B. eine kurze Angabe zu „Buchung von Umlagerungen“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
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
    placeholder: "z. B. eine kurze Angabe zu „Stichtag oder Zeitraum“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "WW08.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "WW08.zaehllisten": {
    placeholder: "z. B. eine kurze Angabe zu „Ablage der Zähllisten“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "WW09.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "WW90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "WW91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "WW91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "WW92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "WW93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "ZD01.anbieter": {
    placeholder: "z. B. PayPal, wöchentliche Auszahlung auf das Geschäftskonto",
    help: "Gemeint ist gemeint sind Anbieter, Zahlungsarten und der Rhythmus der Auszahlung.",
  },
  "ZD02.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZD03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZD03.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "ZD04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "ZE02.kreis": {
    placeholder: "z. B. eine kurze Angabe zu „Gruppen (z. B. alle, Minijobs, Aushilfen)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "ZE03.frist": {
    placeholder: "z. B. eine kurze Angabe zu „Bis wann (z. B. täglich)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "ZE03.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "ZE04.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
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
    placeholder: "z. B. eine kurze Angabe zu „Termin (z. B. 3. Werktag)“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "ZE06.wer": {
    placeholder: "z. B. Frau Muster, Buchhaltung",
    help: "Gemeint ist die Person oder Rolle, die das in Ihrem Betrieb übernimmt.",
  },
  "ZE07.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZE07.freigabe": {
    placeholder: "z. B. Frau Muster, Geschäftsleitung",
    help: "Gemeint ist, wer die Freigabe erteilt.",
  },
  "ZE08.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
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
    placeholder: "z. B. der Onlineshop, beschrieben in einer eigenen Dokumentation",
    help: "Gemeint ist, was nicht zu diesem Bereich gehört und wo das beschrieben ist.",
  },
  "ZE90.umfang": {
    placeholder: "z. B. beide Standorte, ohne den Online-Shop, der gesondert dokumentiert ist",
    help: "Gemeint ist, was dieser Bereich in Ihrem Betrieb umfasst.",
  },
  "ZE91.schnittstellen": {
    placeholder: "z. B. täglich von der Kasse in die Warenwirtschaft als CSV, anschließend in DATEV",
    help: "Gemeint ist, von wo nach wo Daten fließen, in welchem Format und in welchem Abstand.",
  },
  "ZE91.systeme": {
    placeholder: "z. B. DATEV Unternehmen online und das Kassensystem",
    help: "Gemeint ist gemeint sind die Programme oder Geräte, die für diesen Ablauf genutzt werden.",
  },
  "ZE92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "ZE93.format": {
    placeholder: "z. B. PDF und XRechnung (XML)",
    help: "Gemeint ist das Dateiformat, in dem die Unterlage vorliegt oder übergeben wird.",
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
    placeholder: "z. B. Nachtrag am nächsten Werktag mit Hinweis „Nachfassung nach Ausfall“",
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
    placeholder: "z. B. DATEV Unternehmen online, Ordner Eingangsrechnungen 2026",
    help: "Gemeint ist der konkrete Ablageort oder das System.",
  },
  "ZR01.rollen": {
    placeholder: "z. B. DATEV Unternehmen online",
    help: "Gemeint ist das Programm oder System, das Sie tatsächlich nutzen.",
  },
  "ZR02.antrag": {
    placeholder: "z. B. eine kurze Angabe zu „Antrag durch“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "ZR02.genehmigung": {
    placeholder: "z. B. eine kurze Angabe zu „Genehmigung durch“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "ZR03.ablauf": {
    placeholder: "z. B. Rechnungen kommen per E-Mail an rechnung@ihre-firma.de, Ablage in DATEV Unternehmen online",
    help: "Gemeint ist der tatsächliche Ablauf in Ihrem Betrieb, Schritt für Schritt.",
  },
  "ZR05.auswertung": {
    placeholder: "z. B. eine kurze Angabe zu „Auswertung durch“",
    help: "Gemeint ist, was in Ihrem Betrieb zu dieser Angabe tatsächlich zutrifft.",
  },
  "ZR92.details": {
    placeholder: "z. B. monatlich durch die Buchhaltung, Vermerk im gemeinsamen Ordner",
    help: "Gemeint ist gemeint sind Turnus, zuständige Person und der Nachweis je Kontrolle.",
  },
  "meta.reason": {
    placeholder: "z. B. Dieser Vorgang kommt in unserem Betrieb nicht vor, weil wir keine Bargeldeinnahmen haben.",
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
    placeholder: "z. B. Frau Muster oder buchhaltung@ihre-firma.de",
    help: "Gemeint ist, wer diese Änderung vorgenommen oder bestätigt hat.", aligned: true,
  },
};

