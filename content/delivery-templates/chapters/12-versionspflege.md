# 12 Versionspflege und Änderungen

## 12.1 Änderungsanlässe

- neues oder ersetztes System
- neuer Belegkanal oder neues Dateiformat
- geänderte Zuständigkeit oder Vertretung
- Umstellung des Scan- oder Archivverfahrens
- Änderung von Aufbewahrungs- oder Löschregeln
- festgestellte Abweichung mit Auswirkung auf den Sollprozess
- rechtliche Änderung mit Bedeutung für die beschriebenen Verfahren

## 12.2 Vorgehen

{{answers.buchhaltung | or bereich.verantwortlich | or "Die Dokumentationsverantwortung (zu benennen)"}} erfasst Anlass, betroffene Kapitel und geplantes Wirksamkeitsdatum. {{answers.gf | or "Die Geschäftsführung"}} prüft die neue Fassung gegen die tatsächliche Praxis. Die abgelöste Fassung erhält ein Gültig-bis-Datum und bleibt zusammen mit der Änderungshistorie erhalten.
{{#if answers.seitWann}}
Der beschriebene Ablauf ist seit {{answers.seitWann}} so bestätigt. Dieses Datum setzt nicht das Gültig-ab der Fassung.
{{/if}}

## 12.3 Änderungshistorie

| Version | Gültig ab | Gültig bis | Änderung | Bestätigt durch |
| --- | --- | --- | --- | --- |
{{historyRows}}| {{version | or "1.0"}} | {{validFrom | or "(von GF festzulegen)"}} | offen | {{changeSummary | or "Erstfassung aus dem Fragebogen"}} | ausstehend |

## 12.4 Keine Rückdatierung

Eine neu dokumentierte Praxis gilt ab dem bestätigten Zeitpunkt. Das Dokument behauptet nicht rückwirkend, dass ein neu eingeführter Ablauf bereits zuvor umgesetzt wurde.
