# Phytops ERP – Einrichtung

B2B-ERP für Import und Vertrieb von Medizinalcannabis. Eigenständig, ohne Verbindung zu anderen Anwendungen.

## 1. Auf GitHub bringen
1. Neues Repository anlegen (z. B. `phytops`).
2. Den **Inhalt** dieses Ordners hochladen (`app/`, `electron/`, `tests/`, `build/`, `.github/`, `package.json`).
   *Vom Tablet aus:* Lade `phytops.zip` ins Repository und lege `.github/workflows/build.yml` über „Add file → Create new file“ an. Entpacken musst du dann lokal oder per Codespaces.
3. **Settings → Pages → Source: GitHub Actions** wählen.
4. Unter **Actions → Build & Deploy → Run workflow** starten (oder einen Commit auf `main` pushen).

Ergebnis:
- **Web-App:** `https://<benutzer>.github.io/<repo>/` (installierbar als PWA, Service Worker aktiv).
- **Windows-Setup:** Run öffnen → Artifacts → `Phytops-Setup` (enthält `Phytops-Setup-1.11.0.exe`). Bei einem veröffentlichten *Release* wird die Datei zusätzlich daran angehängt.

## 2. Installation unter Windows (nur durch Administrator)
- Der Installer verlangt Administratorrechte (UAC) und installiert **für alle Benutzer** (`C:\Program Files\Phytops ERP`, Verknüpfungen auf allen Desktops/Startmenüs). So kann der Admin den Client für Anwender bereitstellen.
- Stille Installation (Software-Verteilung, GPO): `Phytops-Setup-1.11.0.exe /S` (optional `/D=C:\Pfad`).
- **Verschlüsselung:** Die Daten jedes Windows-Benutzers liegen in `%APPDATA%\Phytops ERP\data` und werden mit Windows DPAPI verschlüsselt. Sie sind nur unter dem jeweiligen Windows-Konto lesbar. Zusätzlich sind Passwörter gesalzen gehasht und das Audit-Protokoll per Hashkette gesichert.
- Der Installer ist **nicht signiert**. SmartScreen meldet „Unbekannter Herausgeber“ → „Weitere Informationen → Trotzdem ausführen“. Für den Produktivbetrieb empfiehlt sich ein Code-Signing-Zertifikat.
- Deinstallation entfernt die Daten nicht (bewusst).

## 3. Erster Start
- **Das System startet vollständig leer:** keine Beispieldaten, keine vorgefertigten Lagerorte. Es existiert nur der Benutzer `admin` mit `Admin123!` (Änderung beim ersten Login erzwungen).
- **Einrichtung in dieser Reihenfolge:** Firmendaten und Benutzer/Rollen (Administration) → **Lagerorte & -plätze** anlegen (z. B. Quarantänelager, Hauptlager, Sperrlager; optional Lagerplätze) → optional **Standardlagerorte** festlegen → Artikel, Lieferanten, Kunden anlegen (oder per Rapid Start importieren). Ohne Lagerort ist kein Wareneingang buchbar.
- Der Admin hat bewusst **keine Geschäftsrechte** (Funktionstrennung). Konflikte (z. B. Bestellen + Freigeben) zeigt die Rechtematrix an.
- **BtM-/Erlaubnisnummer:** optional in Firmen-, Kunden- und Lieferantenstamm. Ohne Nummer wird nichts blockiert; es erscheint nur eine Erinnerung unter „Aufgaben“. Ist eine Gültigkeit hinterlegt und abgelaufen, ist der Partner gesperrt.
- **Sicherung:** Admin → Daten & Sicherung → JSON-Export/Import. Regelmäßig durchführen.
- **KI-Assistent:** Funktioniert offline als Anleitung. Für den Chat einen Anthropic-API-Schlüssel unter Admin → KI-Assistent eintragen. Es werden nur deine Fragen und der Seitenkontext gesendet, keine Stammdaten.

## 3a. Optionale Freigaben (ab v1.1.0)
Administration → System → Einstellungen: Die Freigabe-Workflows für Bestellungen, Eingangsrechnungen, Kundenaufträge, Fertigungsaufträge und Partner-Qualifizierung lassen sich einzeln abschalten. Dann werden Vorgänge beim Einreichen automatisch freigegeben (Vermerk im Audit Trail). Die QS-Freigabe von Chargen bleibt Pflicht.

## 3b. Mailversand
Administration → **Mailversand**: SMTP-Server, Port, Verschlüsselung (STARTTLS 587 / SSL 465), Benutzer, Kennwort, Absender. Das Kennwort liegt nicht im Datenbestand oder Backup, sondern getrennt (in der Windows-App per DPAPI verschlüsselt). „Test-Mail senden“ prüft die Verbindung.
- **Windows-App:** direkter Versand per SMTP (eigener Client, ohne Fremdpakete; mit Mock-Servern für unverschlüsselt, SSL und STARTTLS getestet, aber nicht gegen Ihren echten Mailserver).
- **Browser/GitHub Pages:** Eine Webseite kann nicht per SMTP senden. Dort wird die Mail als `.eml`-Datei mit Anhängen erzeugt, die Sie in Outlook öffnen und absenden.
- Jeder Versand wird im Postausgang protokolliert (ohne Inhalt) und im Audit Trail vermerkt.

## 3c. E-Rechnung (EN 16931)
1. Administration → **E-Rechnung** einrichten: Verkäufer-Kontakt (Pflicht bei XRechnung), elektronische Adresse (BT-34), Peppol-ID, Standardformat/-übertragung, Steuerbefreiungsgründe, Mailvorlage. Firmenname, Anschrift, USt-IdNr., Steuernummer und IBAN/BIC kommen aus den Firmendaten.
2. Kundenstamm → Abschnitt **E-Rechnung (Empfänger)**: Leitweg-ID/Käuferreferenz, Format, Übertragung, Rechnungs-E-Mail, Adress-Schema und Endpunkt-ID (z. B. Peppol), Bestellreferenz-Pflicht. Zusätzlich im Kunden- und Lieferantenstamm: IBAN, BIC, Steuernummer, Handelsregister, Telefon.
3. Ausgangsrechnung öffnen → **E-Rechnung erzeugen / versenden**. Die App prüft vorab die Pflichtangaben und nennt fehlende Felder.
- **Formate:** XRechnung 3.0 (CII), XRechnung 3.0 (UBL), ZUGFeRD/Factur-X (Profil EN 16931, PDF mit eingebettetem XML), Peppol BIS Billing 3.0 (UBL).
- **Übertragung:** E-Mail nur XML, E-Mail XML + PDF-Sichtbeleg, E-Mail ZUGFeRD-PDF, oder Datei herunterladen (z. B. für den Upload beim Peppol-Access-Point). Der Versand im Peppol-Netzwerk (AS4) selbst ist nicht enthalten.
- **Grenzen:** Das ZUGFeRD-PDF wird ohne eingebettete Schriften erzeugt und ist nicht als PDF/A-3 zertifiziert. Eingehende E-Rechnungen werden geprüft, aber noch nicht automatisch als Eingangsrechnung importiert.

## 3d. E-Rechnung prüfen und Leitweg-ID
Finanzen → **E-Rechnung prüfen**: XML (CII/UBL) oder ZUGFeRD-PDF hochladen. Zwei Stufen:
1. **Eigene Schnellprüfung** (läuft überall, auch im Browser): Syntax, Pflichtfelder, Rechenregeln (BR-CO-10 bis -17), USt-Kategorien, IBAN, BR-DE, Peppol-Kernregeln. Das ist eine eigene Implementierung, keine Kopie des KoSIT-Validators.
2. **Offizieller KoSIT-Validator** (nur in der Windows-App): Button „Zusätzlich mit KoSIT-Validator prüfen“. Originaldateien aus den öffentlichen GitHub-Releases: `itplr-kosit/validator` v1.6.3 (Standalone) und die XRechnung-Prüfkonfiguration 3.0.2 (Release 2026-08-31), unverändert im Ordner `kosit/` (`validator.jar`, `config/`). Die Pipeline ergänzt eine schlanke Java-Laufzeit, auf dem Client ist kein Java nötig. Ergebnis: Szenario, Fehler/Warnungen mit Regel-ID und HTML-Prüfbericht.
   Hinweis: Peppol-BIS-Dateien (eigene Spezifikationskennung) kennt die XRechnung-Konfiguration nicht, sie werden dort mit „kein passendes Prüfszenario“ abgelehnt. Für Peppol gilt die eigene Prüfung bzw. die Peppol-Regeln des Access Points.
Getestet: `node tests/kosit.test.js` (echter Validator): XRechnung-CII, XRechnung-UBL und eingebettetes ZUGFeRD-XML werden akzeptiert, eine absichtlich fehlerhafte Rechnung wird mit BR-CO-15 und BR-DE-15 abgelehnt.
Reiter **Leitweg-ID**: Prüfung (Aufbau + Prüfziffer nach ISO 7064) und Generator. Die Grob-/Feinadressierung vergibt die empfangende Behörde.

## 4. Windows Server 2022 und SQL Server / SSMS
Wichtig: **Die aktuelle Version speichert die Daten lokal pro Client und braucht keinen SQL Server.** Ein gemeinsamer Datenbestand für mehrere Benutzer über SQL Server ist ein eigener Ausbauschritt (Serverdienst + Datenbank) und noch nicht enthalten. Die SQL-Einrichtung unten ist die Vorbereitung dafür.

**SQL Server und SSMS sind getrennte Programme.** SSMS ist nur die Oberfläche. Läuft der *Dienst* nicht, verbindet SSMS nicht.

Checkliste in dieser Reihenfolge:
1. **Dienst prüfen:** `services.msc` → „SQL Server (MSSQLSERVER)“ bzw. „SQL Server (SQLEXPRESS)“ muss *Wird ausgeführt* sein, Starttyp Automatisch. Sonst starten. Bei Fehler: Ereignisanzeige → Anwendung, und `C:\Program Files\Microsoft SQL Server\MSSQL16.*\MSSQL\Log\ERRORLOG` lesen.
2. **Servername in SSMS:** Standardinstanz `localhost` oder `.`; benannte Instanz `.\SQLEXPRESS` bzw. `localhost\SQLEXPRESS`. Authentifizierung „Windows“ als Administrator, der bei der Installation als SQL-Admin eingetragen wurde.
3. **Zertifikatfehler** („Die Zertifikatskette wurde von einer nicht vertrauenswürdigen Zertifizierungsstelle ausgestellt“, ab SSMS 19): Im Verbindungsdialog *Optionen → Verbindungseigenschaften → „Serverzertifikat vertrauen“* anhaken.
4. **Verbindung von anderen Rechnern:** *SQL Server-Konfigurations-Manager* → Netzwerkkonfiguration → Protokolle → **TCP/IP aktivieren**, Dienst neu starten. Firewall: eingehend TCP **1433** erlauben (bei benannter Instanz zusätzlich UDP 1434 für SQL Browser und den Browser-Dienst starten).
5. **Anmeldung mit `sa`:** Nur nach Wechsel auf *gemischten Modus* (SSMS → Server → Eigenschaften → Sicherheit), Passwort setzen, Dienst neu starten.
6. **SSMS startet nicht oder stürzt ab:** Aktuelle SSMS-Version neu installieren, Windows-Updates einspielen, Visual C++ Redistributable (x64) und .NET Framework 4.8 installieren, Server neu starten.
7. **Installation hängt oder scheitert:** Reparatur über das SQL-Server-Setup (*Wartung → Reparatur*). Evtl. Rest einer früheren Installation: `C:\Program Files\Microsoft SQL Server\160\Setup Bootstrap\Log\Summary.txt` zeigt die Ursache.
8. **VM / Hyper-V:** Netzwerk der VM auf „Extern“ oder „Bridged“ stellen, sonst ist der Server nicht erreichbar.

Schicke mir bei Bedarf den genauen Fehlertext aus SSMS oder aus `ERRORLOG`, dann grenze ich es ein.

## 5. Tests
`node tests/run-core.js` (Geschäftslogik), `node tests/run-fibu.js` (Buchungsmatrix, USt-Voranmeldung, Inventur, Bank, Mahnwesen, Anlagen, DATEV, DMS), `node tests/migration.test.js` (Umstellung eines Altbestands auf SKR03), `node tests/hook.test.js` (Webhook-Versand), `node tests/smtp.test.js` (Mailversand gegen Mock-Server), `node tests/einv.test.js` (E-Rechnung). Laufen auch in der Pipeline vor jedem Build.


## Bestandsliste und Chargenstatus (ab Version 1.2.0)

Menü **Lager & Qualität → Bestand & Chargenstatus** mit drei Reitern:

- **Bestandsliste (Chargen):** jede Charge mit Artikel, Herstellercharge, Status, Verfall und Restlaufzeit, Menge, Einstand je Einheit, Wert und Herkunft (Wareneingang/Fertigung). Sortiert je Artikel nach FEFO (kürzestes Verfallsdatum zuerst). Filter: Artikel, Status (Quarantäne, Freigegeben, Gesperrt, Abgelaufen, Verbraucht, Vernichtet), Suche, „auch Chargen ohne Bestand“. Mit **Stichtag** wird der Bestand zu einem früheren Datum gezeigt (Mengen und Werte aus den Artikelposten, QS-Status aus dem Audit Trail). Export als **CSV** und Druckansicht. Ein Klick auf eine Zeile öffnet die Charge mit Bewegungen und Historie.
- **Chargenstatus:** Kacheln je Status mit Anzahl, Menge und Wert (Klick springt in die gefilterte Liste), Matrix Menge je Artikel und Status, Erklärung des Statusablaufs und die letzten QS-Entscheidungen.
- **Je Artikel:** wie bisher, Bestand je Artikel nach Status.

Statuslogik: Quarantäne → Freigegeben oder Gesperrt (nur durch die QS mit CoA, THC/CBD und E-Signatur, Vier-Augen-Prinzip). „Abgelaufen“ ergibt sich automatisch aus dem Verfallsdatum, „Verbraucht“ bei Menge 0, „Vernichtet“ nach dokumentierter Vernichtung. Hinweis zum Stichtag: Der Status zum Stichtag wird aus den protokollierten QS-Entscheidungen abgeleitet, eine Vernichtung wird anhand der letzten Artikelposten erkannt.

## Lagerorte und Lagerplätze (ab Version 1.3.0)

Menü **Lager & Qualität → Lagerorte & -plätze**. Jede Charge liegt in einem oder mehreren Lagerorten, optional auf Lagerplätzen (z. B. Regal A-01).

- **Es gibt keine vorgefertigten Lagerorte.** Alle Lagerorte legen Sie selbst an (Kürzel, Bezeichnung, Typ Lager/Quarantäne/Gesperrt/Versand/Sonstiges; nur Lager und Versand können lieferfähig sein). Unter **Standardlagerorte** legen Sie optional fest, wohin Wareneingang/Fertigware gebucht und wohin nach QS-Freigabe bzw. -Sperre automatisch umgelagert wird.
- **Lagerplätze sind optional.** Je Lagerort lässt sich „mit Lagerplätzen führen“ einschalten, dann ist der Platz bei jeder Buchung auf diesen Lagerort Pflicht. Plätze einzeln oder als Serie (z. B. A-01 bis A-20) anlegen.
- **Wareneingang und Fertigung** buchen in den Standardlagerort für den Wareneingang oder den gewählten Lagerort/Platz. Nach der **QS-Freigabe** wird automatisch in den hinterlegten Freigabe-Lagerort umgelagert (sofern festgelegt), nach einer **Sperre** in den Sperrlager (abschaltbar unter Lagerorte → „Automatische Umlagerung“; bei Platzführung gilt der Standardplatz bzw. der erste aktive Platz des Zielorts).
- **Lieferung und Fertigungsverbrauch** entnehmen nur aus **lieferfähigen** Lagerorten (FEFO bleibt erhalten). Der Lieferschein zeigt, woraus entnommen wurde. **Vernichtung** entnimmt zuerst aus nicht lieferfähigen Lagerorten.
- **Umlagerung** (Menü *Umlagerungen* oder Button in Bestand/Charge): beliebig viele Positionen, Menge und Wert der Charge bleiben unverändert, keine Sachkontenbuchung, Beleg **UL-…** mit Audit Trail. Nicht freigegebene oder abgelaufene Ware darf nicht in einen lieferfähigen Lagerort gelegt werden. Recht: „Umlagerung buchen“ (Lager, QS).
- **Bestandsliste:** neue Spalte *Lagerort*, Filter nach Lagerort, Reiter **Je Lagerort / Lagerplatz** (Kacheln je Lagerort, Positionsliste, CSV). Der **Stichtagsbestand** wird auch je Lagerort aus den Artikelposten berechnet.
- **Integritätsprüfung** (Auswertungen) prüft zusätzlich: Lagerplatzbestand = Chargenbestand, Artikelposten je Lagerposition = Lagerplatzbestand.
- **Bestehende Daten** (vor 1.3.0) bleiben „ohne Lagerort“ (gelten als lieferfähig) und können per Umlagerung einem Ihrer Lagerorte zugeordnet werden. Rollen bekommen die neuen Rechte (Lager: Umlagerung und Lagerorte pflegen; alle Lesenden: Export).

## Rapid Start – Stapelimport und -export (ab Version 1.3.0)

Menü **Kontrolle → Rapid Start (Import/Export)**, Rechte „Stapelimport nutzen“ und „Stapelexport nutzen“ (zusätzlich gelten die Fachrechte je Tabelle).

**Import** (CSV mit Semikolon/Komma/Tab, UTF-8 oder Windows-1252, oder Excel .xlsx): Tabelle wählen → **Vorlage** laden (CSV oder Excel) → ausfüllen → Datei wählen. Die **Vorschau** prüft jede Zeile (Pflichtfelder, Formate, Fachregeln) und ändert nichts. **Übernehmen** ist atomar: bei Fehlern wird nichts gebucht, außer Sie wählen „Fehlerzeilen überspringen“. Jeder Import steht im Audit Trail (Datei, Anzahl neu/geändert/übersprungen), dazu die üblichen Einzelprotokolle.

| Tabelle | Schlüssel | Fachrecht | Hinweise |
|---|---|---|---|
| Artikel | Artikel-Nr. (leer = neu) | Artikel pflegen | Stückliste: `A-1001:2;A-1101:1` |
| Lieferanten / Kunden | Nummer (leer = neu) | Partner pflegen | neue Partner kommen als **Entwurf** und müssen wie gewohnt qualifiziert werden |
| Lagerorte | Kürzel | Lagerorte pflegen | |
| Lagerplätze | Lagerort + Platz | Lagerorte pflegen | |
| Anfangsbestand | – (immer neu) | Manuelle Buchung | legt Chargen mit Menge, Wert, Status, Lagerort/-platz an |

- Vorhandene Datensätze werden aktualisiert; **leere Zellen lassen den Wert unverändert**. Pflichtfelder gelten nur bei Neuanlage.
- Zahlen mit Dezimalkomma (`1.234,50`). Der Wert `1.000` ist mehrdeutig (Tausenderpunkt oder Dezimalpunkt) und wird abgewiesen. Datum als TT.MM.JJJJ oder JJJJ-MM-TT; in Excel-Dateien auch echte Datumszellen.
- **Anfangsbestand:** Eröffnungsdatum wählen. Gebucht wird *Soll Lagerkonto an Haben 9000 Saldenvorträge/Eröffnungsbilanz*, die Artikelposten (Art „Anfangsbestand“) tragen Lagerort/Platz. Ohne Angabe liegt die Ware nach Status in QL/HL/SL. Doppelte Chargen (gleicher Artikel und gleiche Herstellercharge) werden abgewiesen. Mit aktivierter E-Signatur ist das Passwort einzugeben. **Freigegeben/Gesperrt** dürfen nur Benutzer mit dem Recht „Chargen prüfen“ übernehmen; dafür gibt es die Rolle **Datenmigration (Einrichtung, befristet)** (Funktionstrennung: nach der Einrichtung Benutzer wieder auf die normale Rolle setzen). Fehlt das Recht, kann die Ware als **Quarantäne** übernommen und regulär durch die QS freigegeben werden.
- Bis zu 20.000 Zeilen je Import. In der Browser-Version begrenzt der lokale Speicher (ca. 5 MB) die Datenmenge, die Windows-App hat diese Grenze nicht.

**Export:** je Tabelle als CSV oder Excel. Stammdaten und Lagerorte/-plätze im **Importformat** (Round-Trip: exportieren, in Excel ändern, wieder importieren), außerdem Bestandsliste je Lagerplatz, Chargenstamm, Artikelposten, Sachposten, Umlagerungen und Audit Trail. Exportiert wird nur, wofür die Rolle Leserechte hat; jeder Export wird protokolliert.

Tests: `node tests/rapid.test.js` (CSV/XLSX lesen und schreiben, optional Gegenprüfung mit openpyxl), `node tests/e2e4.js` (Browser: Lagerorte, Umlagerung, Import/Export).


## Prozessprüfung und Ergänzungen (ab Version 1.4.0)

- **Kundenauftrag erfassen:** Die Kundenliste zeigt alle Kunden; nicht qualifizierte sind mit ihrem Status markiert und nicht bestellbar. Nach der Auswahl erscheinen Status, Zahlungsziel, Kreditlimit, offene Posten und Erlaubnisnummer. Je Zeile sehen Sie *frei* und *verfügbar* (frei abzüglich offener Aufträge) und können optional eine **Charge vorgeben**. Eine Chargenvorgabe reserviert die Menge: Sie muss QS-freigegeben, nicht abgelaufen und nach Abzug anderer Aufträge noch frei sein. Ohne Vorgabe wird bei der Lieferung nach FEFO zugeteilt; ist die Menge ohne Chargenvorgabe aktuell nicht gedeckt, vermerkt der Audit Trail einen Hinweis (der Auftrag bleibt möglich).
- **Lieferung:** Die Zuteilung ist mit der Auftragscharge vorbelegt, der Rest nach FEFO. Weicht die gelieferte Charge ab, steht im Audit Trail „ABWEICHUNG Chargenvorgabe“.
- **Datumsprüfungen:** Wareneingang, Lieferung, Rechnungen, Fertigung und Zahlung dürfen nicht in der Zukunft und nicht vor ihrem Vorbeleg liegen (Bestell-/Auftragsdatum, Eingangsdatum der Charge, letztes Lieferdatum, Belegdatum). Eine Ausgangsrechnung setzt eine Lieferung voraus.
- **Buchungsperiode sperren:** Administration → Einstellungen → „Buchungen bis einschließlich Datum sperren“. Buchungen in der gesperrten Periode werden abgewiesen.
- **Restmenge schließen:** Bei teilgelieferten Bestellungen und Aufträgen kann die offene Restmenge geschlossen werden (Unterlieferung akzeptiert); die ursprüngliche Menge bleibt sichtbar, der Vorgang wird protokolliert.
- **Bestand „frei“** zählt nur noch Ware in lieferfähigen Lagerorten.

## Korrekturprozesse (ab Version 1.5.0)

Grundregel: **erst die Rechnungsseite, dann die Ware.** Die Mengenführung (3-Wege-Abgleich) bleibt dadurch immer konsistent.

- **Gutschrift (Kunde)** – an der Ausgangsrechnung: *Gutschrift erstellen* (Teilmengen) oder *Rechnung stornieren* (Vollgutschrift). Buchung: Erlöse und USt an Forderungen. Die Gutschrift wird zuerst auf den offenen Betrag angerechnet; ein darüber hinausgehendes Guthaben (Rechnung war schon bezahlt) wird als *Erstattung* an den Kunden ausgezahlt. Die gutgeschriebene Menge wird im Auftrag wieder frei und kann neu berechnet werden. **E-Gutschrift:** XRechnung (CII und UBL-CreditNote) und ZUGFeRD mit Typ 381 und Bezug auf die Ursprungsrechnung, vom echten KoSIT-Validator geprüft. Peppol-Gutschriften sind nicht enthalten.
- **Lieferantengutschrift** – an der Eingangsrechnung, inkl. Fracht; Buchung gegen Wareneingang nicht fakturiert, Preisdifferenz und Vorsteuer. Erstattung vom Lieferanten analog.
- **Retoure vom Kunden** – am Lieferschein (nach der Gutschrift, falls schon berechnet). Die Rückware wird als **neue Charge in Quarantäne** gebucht (mit Verweis auf die Ursprungscharge, Lagerort wählbar) und muss von der QS neu entschieden werden. Wareneinsatz wird zurückgebucht.
- **Rücklieferung an den Lieferanten** – am Wareneingang (nach der Lieferantengutschrift, falls schon berechnet). Die Ware wird aus der Charge ausgebucht.
- **Storno Wareneingang** – nur für unberührte Chargen in Quarantäne ohne QS-Bearbeitung; sonst Rücklieferung. **Storno Lieferung** – bucht die Ware in die ursprünglichen Lagerpositionen zurück (nur wenn nichts mehr berechnet ist und keine Retoure existiert). Beide bei Rolle Lager, mit Pflicht-Stornogrund.
- **Zahlungsstorno** – an der Zahlung im Beleg (Recht *Zahlungen stornieren*, standardmäßig Geschäftsleitung). Gegenbuchung, Posten wird wieder offen.
- **Skonto** – bei Zahlung und Zahlungseingang im Feld *Skonto €*: Erlös- bzw. Aufwandskorrektur (Konten 4730/5730) und Umsatz-/Vorsteuerkorrektur werden anteilig automatisch gebucht.
- **Teilfreigabe von Chargen** – in der QS-Entscheidung das Feld *Teilmenge*: Die Teilmenge wird zu einer eigenen Charge (Verweis auf die Mutter-Charge, Wert anteilig, Beleg CT-…) und freigegeben oder gesperrt; der Rest bleibt in Quarantäne.
- Neue Menüpunkte: *Gutschriften / Storno* (Verkauf), *Retouren / Rücklieferungen* (Lager & Qualität). Neue Rechte: *Gutschriften / Rechnungsstorno buchen* (Fibu), *Retoure / Rücklieferung / Beleg-Storno* (Lager), *Zahlungen stornieren* (Geschäftsleitung). Die Integritätsprüfung berücksichtigt offene Gutschriftsguthaben.
- **Weiterhin nicht enthalten:** Fertigungsstorno, Peppol-Gutschrift (CreditNote), Druckbeleg für Gutschrift/Retoure (die Daten stehen in der Belegansicht und im Audit Trail).

## Design (ab Version 1.6.0)
Dunkles Phytops-Design mit Hintergrundbild (`app/img/bg.jpg`), Glas-Karten, neuem Logo (`app/icons/logo.svg`) und neuem Anmeldebildschirm. Belege (Vorschau/Druck/PDF) bleiben bewusst weiß. Auf dem Anmeldebildschirm stehen nur Funktionen, die das System tatsächlich bietet (Audit-Trail, Rollen/SoD, Chargen/QS, E-Rechnung); es gibt dort keine Zertifizierungs- oder Serverangaben.


## Kontenrahmen SKR03 und Buchungsmatrix (ab Version 1.8.0)
Phytops bucht jetzt nach **SKR03** (Auszug mit rund 80 Konten; eigene Konten lassen sich ergänzen). Welche Konten die automatischen Buchungen verwenden, steht in der **Buchungsmatrix** (Finanzen → Kontenplan & Buchungsmatrix):
- **Aufgaben-Konten:** Debitoren/Kreditoren-Sammelkonto, Wareneingang nicht fakturiert, Bank, Kasse, Fracht, Preisdifferenzen, Vernichtung, Fertigungsumlage, Inventurdifferenzen, USt-Zahllast, Kapital, Saldenvorträge, Abschreibung, GWG, Anlagenabgang.
- **Je Artikelart:** Bestandskonto und Wareneinsatzkonto (Standard: Rohware/Verpackung 3970, Handelsware 3980, Fertigerzeugnis 7110, Wareneinsatz 3400).
- **Steuerschlüssel je Satz:** Erlöse (8400/8300/8200), Umsatzsteuer (1776/1771), Vorsteuer (1576/1571), gewährte und erhaltene Skonti (8736/8731/8730 und 3736/3731/3730). Weitere Steuersätze lassen sich anlegen.
- Die Maske prüft die Kontoart (z. B. Bank muss ein Aktivkonto sein). Sammelkonten lassen sich nach der ersten Buchung nicht mehr umstellen. Jede Änderung steht im Audit Trail.
- **Bestehende Daten:** Beim ersten Start der neuen Version werden bereits gebuchte Sachposten automatisch auf SKR03 umgeschlüsselt (z. B. 4000 → 8400, 5000 → 3400, 1610 → 1700). Salden und Prüfsummen bleiben gleich. Sichern Sie vorher den Datenbestand (Administration → Daten).
- **Wichtig:** Die Kontenzuordnung ist ein Arbeitsstand. Der Standard-Auszug wurde gegen öffentliche SKR03-Listen geprüft; einzelne Konten (z. B. 4900 für Vernichtung/Schwund, 1700 für Wareneingang nicht fakturiert, 2310 für Anlagenabgang) sind Annahmen. **Bitte mit Ihrem Steuerberater abstimmen.**
- Die Umsatzsteuer wird je Steuersatz gebucht, Skonti werden je Satz netto und als Steuerkorrektur gebucht.

## Kostenstellen
Finanzen → Kostenstellen. Zuordnung je Bestellung, Kundenauftrag, Anlage, Bankbuchung und manueller Buchung; sie wirkt auf Erlös- und Aufwandskonten. Auswertung je Zeitraum (Erlöse, Aufwand, Ergebnis).

## Umsatzsteuer-Voranmeldung
Finanzen → USt-Voranmeldung. Monat, Quartal oder Jahr wählen: Kennzahlen 81 (19 %), 86 (7 %), 66 (Vorsteuer) und 83 (Zahllast) aus den Sachposten, Export als CSV oder Druck. „Zahllast verbuchen“ gleicht Umsatz- und Vorsteuerkonten über das Konto 1780 aus (nur einmal je Zeitraum). **Es gibt keine Übermittlung an das Finanzamt** (dafür ELSTER oder der Steuerberater). Nicht enthalten: innergemeinschaftliche Erwerbe, § 13b, Dauerfristverlängerung.

## Inventur
Lager & Qualität → Inventur. Start je Lagerort oder für das gesamte Lager (Sollmengen werden eingefroren, optional Blindzählung), Zählung erfassen (Recht „Inventur zählen“), Differenzen buchen (Recht „Inventurdifferenzen buchen“, E-Signatur, Vier-Augen-Prinzip: der Buchende darf nicht der Zähler sein, wenn Vier-Augen aktiv ist). Fehlmengen gehen zum Chargenwert aus dem Bestand, Mehrmengen kommen zum Durchschnittswert der Charge dazu; Gegenkonto ist das Inventurdifferenzen-Konto der Matrix. Wurde eine Charge nach Zählbeginn bewegt, wird die Buchung abgelehnt – neu starten.

## Bankabgleich
Finanzen → Bankabgleich. Import von Kontoauszügen als **CSV** (Spalten Buchungstag/Datum, Betrag, Name, IBAN, Verwendungszweck), **CAMT.053** (XML) oder **MT940**. Bereits importierte Zeilen werden erkannt. Das System schlägt offene Rechnungen vor (Belegnummer im Verwendungszweck, Betrag, Name, IBAN). „Automatisch zuordnen“ bucht nur eindeutige Treffer mit exaktem Betrag; alles andere prüfen Sie einzeln (zuordnen mit optionalem Skonto, direkt auf ein Sachkonto buchen oder ignorieren). Abstimmung: Saldo laut Buchhaltung gegen importierte Umsätze.

## Mahnwesen
Finanzen → Mahnwesen. Vorschlag aus fälligen Ausgangsrechnungen, bis zu fünf Stufen (Tage, Gebühr) und optionalem Verzugszins in den Einstellungen. Mahnung als Beleg (Druck/PDF). Mahnsperre je Rechnung mit Grund. **Gebühren und Zinsen stehen nur auf dem Schreiben und werden nicht als Forderung gebucht.** Der Verzugszinssatz ist nicht voreingestellt.

## Anlagenbuchhaltung
Finanzen → Anlagenbuchhaltung. Zugang mit Anschaffungskosten (netto), Vorsteuer und Gegenkonto, lineare Abschreibung monatsgenau (Monatslauf, nur einmal je Monat, fehlende Monate werden nachgeholt) oder Sofortabschreibung GWG bis 800 € netto, Abgang mit Restbuchwert, Anlagenspiegel als CSV. Nicht enthalten: degressive Abschreibung, Sammelposten, Rechnungsabgrenzung, Jahresabschluss.

## Schnittstellen
Kontrolle → Schnittstellen.
- **DATEV-Buchungsstapel (EXTF 700, Formatversion 12):** Konto/Gegenkonto-Paare im Windows-Zeichensatz. Für Konten mit DATEV-Automatik setzt Phytops den Schlüssel 40 (Automatik aufgehoben), weil Steuern als eigene Zeilen gebucht sind. **Bitte den ersten Import mit Ihrem Steuerberater testen – ein Live-Test gegen DATEV wurde nicht durchgeführt.**
- **Datenexport:** JSON (Stamm- und Bewegungsdaten), Kontenplan mit Salden als CSV; Stamm-/Bewegungsdaten als CSV/Excel weiterhin im Rapid Start.
- **Webhooks:** Ereignisse (Rechnung gebucht, Lieferung, Wareneingang, Zahlung, Gutschrift, Chargenentscheidung, Inventur) werden zusammen mit der Buchung in einen Ausgang gestellt. Der Versand per HTTPS (signiert mit HMAC-SHA-256 im Header `X-Phytops-Signature`, ohne Weiterleitungen, 15 s Zeitlimit) funktioniert **nur in der Windows-App**; im Browser lässt sich der Ausgang als Datei exportieren.

## Dokumente (DMS) und Artikelbilder
Stammdaten → Dokumente. Ablage beliebiger Dokumente (PDF, Bilder, Office, XML u. a., bis 15 MB) mit Art (CoA, Erlaubnis, GMP-/GDP-Zertifikat, Vertrag …), Zuordnung zu Artikel, Lieferant/Kunde oder Charge, Gültig-bis-Datum (Warnung 60 Tage vorher, Aufgabe 30 Tage vorher), Versionen, Löschen mit Grund (Eintrag bleibt im Audit Trail) und ZIP-Export mit Index. Beim Öffnen wird die SHA-256-Prüfsumme kontrolliert. Die Dateien liegen **lokal auf dem Gerät** (Browser: IndexedDB; Windows-App: im Programmprofil des Benutzers, nicht verschlüsselt) und sind nicht Teil der Datensicherung des Datenbestands – bitte den ZIP-Export zur Archivierung nutzen.
**Artikelbilder:** am Artikel hochladen (Miniatur in der Artikelliste) oder per **Stapelimport** (mehrere Dateien, Dateiname = Artikelnummer, z. B. `A-1001.jpg` oder `A-1001_2.png`; Vorschau der Zuordnung vor dem Import).

## Stammdatentabellen, Artikelkarte und Partnerkarten (ab Version 1.9.0)
*Ab 1.9.1:* Auch die Optionsfelder sind pflegbare Tabellen: BtM-/Rechtsstatus, Anbauarten, Qualitätsstufen und Erlaubnisarten (bei Kunden/Lieferanten). Zusätzlich sind Artikelkategorien, Darreichungsformen, Sorten, Zolltarifnummern, Versandarten und Zahlungsbedingungen mit gängigen Einträgen vorbelegt. Die Vorbelegung ist ein Vorschlag zum Anpassen: Sortentypen (Sativa/Indica/Hybrid) sind übliche Marktbezeichnungen ohne Wirkstoffspanne, Zolltarifnummern (u. a. 12119086, 130219, 293295, 29329500) bitte vor Verwendung mit Zoll bzw. Steuerberater abstimmen. Der Artikeltyp (Rohware, Verpackung, Handelsware, Fertigerzeugnis) bleibt bewusst fest, weil Stückliste, Fertigung und Buchungsmatrix daran hängen. Bei Auswahllisten ist die Bezeichnung zugleich der gespeicherte Wert: Wird sie verwendet, lässt sie sich nicht umbenennen, nur deaktivieren.
**Tabellen** (Stammdaten → Tabellen): Einheiten (mit UN/ECE-Code), Länder (ISO, EU-Kennzeichen), Artikelkategorien, MwSt.-Produktbuchungsgruppen, Lagerbuchungsgruppen, Zahlungsbedingungen, Zahlungsformen (UNTDID 4461), Lieferbedingungen (Incoterms), Versandarten, Zolltarifnummern, Sorten, Darreichungsformen und Adress-Schemata der E-Rechnung. Neue Datensätze legt man mit „+“ an; die Standard-Codelisten (Einheiten, EU-Länder, Incoterms, Zahlungsformen, Adress-Schemata) sind vorbelegt und ergänzbar. Alle Karten greifen per Auswahlfeld auf diese Tabellen zu und prüfen, dass der Eintrag existiert und aktiv ist.
- Ein Code, der verwendet wird, lässt sich weder ändern noch löschen, nur deaktivieren (Spalte „Verwendet“). Jede Änderung steht im Audit Trail. Recht: **Stammdatentabellen pflegen** (Administrator, Einkauf).
- **Artikelkarte** im Aufbau von Dynamics 365 Business Central mit Registern (FastTabs): Allgemein, Lager, Kosten & Buchung, Preise, Einheiten, Außenhandel & E-Beleg, Fertigung, Cannabis/Arzneimittel (BtM-Status, Sorte, Darreichungsform, THC/CBD-Deklaration und -Spezifikation, Anbauart, Qualität, PZN, Genehmigung). GTIN und PZN werden auf die Prüfziffer kontrolliert. Ist eine THC-/CBD-Spezifikation hinterlegt, kann die QS eine Charge mit Messwerten außerhalb nicht freigeben. Alternative Einheiten dienen der Umrechnung; gebucht wird in der Basiseinheit.
- **Lagerbuchungsgruppe**: optionale Abweichung von der Buchungsmatrix (eigene Bestands-/Wareneinsatzkonten); gesperrt, sobald Chargen existieren.
- **Partnerkarte** (Kunde/Lieferant): Allgemein, Steuern, Zahlung & Lieferung, Bankverbindungen (mehrere, eine Standard), Ansprechpartner, Erlaubnisse & Qualität (inkl. Audit-Intervall), E-Rechnung.
- **E-Rechnung**: Der UN/ECE-Mengencode kommt aus der Einheitentabelle, die EU-Zugehörigkeit aus der Ländertabelle, der Zahlungsart-Code aus der Zahlungsform des Kunden, der Zahlungstext aus der Zahlungsbedingung, die Steuerkategorie bei 0 % aus der MwSt.-Gruppe. GTIN, Zolltarifnummer und Ursprungsland des Artikels werden mit ausgegeben. Der KoSIT-Validator akzeptiert die erzeugten Dateien.
- **Rapid Start** kennt jede Tabelle (Import und Export) sowie die neuen Artikel- und Partnerspalten (Referenzen immer über den Code).
- Bestehende Daten werden beim Update automatisch auf die Tabellen abgebildet (fehlende Codes werden angelegt).

## Testdaten löschen – Start in den Echtbetrieb (ab Version 1.9.2)
Administration → Daten & Sicherung → **Testdaten löschen – Einrichtung behalten** (Recht „Datensicherung/Zurücksetzen“). Ablauf: Meldung bestätigen, wählen ob Lagerorte/-plätze mitgelöscht werden, zur Bestätigung **LEEREN** eintippen.
- **Gelöscht:** Artikel, Kunden, Lieferanten, Bestellungen, Aufträge, Rechnungen, Chargen, Bestände, Sachposten, Bank, Anlagen, Inventuren, Dokumente samt Dateien, Testprotokolle und der Audit Trail. Nummernkreise beginnen wieder bei 1 (erster Artikel A-1001).
- **Erhalten:** Benutzer samt Passwörtern, Rollen, Einstellungen (Firma, Mail, E-Rechnung, Freigaben), alle Stammdatentabellen, Kostenstellen, Webhooks und – wenn gewünscht – Lagerorte und Lagerplätze.
- Der Audit Trail beginnt neu mit dem Eintrag „Testdaten gelöscht“ (mit Anzahl der entfernten Datensätze); die Hash-Kette ist wieder lückenlos gültig.
- Vor dem Löschen legt Phytops automatisch eine Kopie des gesamten Stands an (lokaler Schlüssel `phytops.standalone.v1.vor-leeren`, nur die jeweils letzte). Zusätzlich vorher den JSON-Export nutzen, wenn die Testdaten noch gebraucht werden könnten.
- **Wichtig:** Das ist nur für die Einrichtungs- und Testphase gedacht. Im Echtbetrieb ist ein gelöschter Audit Trail nicht zulässig; die Funktion sollte dann per Recht nur dem Administrator zugewiesen bleiben und nicht benutzt werden.
- „Komplett zurücksetzen“ (daneben) setzt dagegen alles zurück, auch Benutzer, Einstellungen und Tabellen.

## Testautomation (ab Version 1.8.0)
Kontrolle → **Testautomation** (Recht „Systemeinstellungen“, also Administrator). Die Seite führt 45 automatische Prüfszenarien per Klick aus: Anmeldung/Sperre, Rechte und Vier-Augen-Prinzip, E-Signatur, Einkauf → Wareneingang → Rechnung, QS-Freigabe und Vernichtung, Order-to-Cash, Gutschrift/Retoure/Storno, Buchungslogik und Bilanz, SKR03/Buchungsmatrix, Umsatzsteuer-Voranmeldung, Bankabgleich, Inventur, Anlagen, Mahnwesen, DATEV, Webhooks, Rapid-Start-Import, Umlagerung.
- **Sicher für Ihre Daten:** Jeder Test erzeugt eigene Testdaten in einer abgetrennten Testumgebung. Der echte Datenbestand wird nicht gelesen, verändert oder gespeichert. Nach dem Lauf gibt es nur einen Audit-Eintrag „Testlauf“ und einen Protokollsatz (Zeitpunkt, Version, Benutzer, Ergebnis, Prüfsumme).
- **Bedienung:** Prüfumfang per Häkchen oder Bereichsknopf wählen → „Ausgewählte Tests ausführen“ (ca. 10 Sekunden für alle). Fehler stehen mit Meldung in der Tabelle.
- **Nachweis:** „Prüfbericht (Druck/PDF)“ mit Programmversion, Ergebnis, Prüfsumme und Unterschriftenfeld; „Ergebnis (CSV)“.
- **Systemprüfung am echten Bestand** (nur lesend): Audit-Kette, Integrität, Bilanz, Soll = Haben, Lagerwert = Bestandskonten.
- **Grenzen:** Die Testautomation ersetzt keine formale Validierung (IQ/OQ/PQ), sie liefert einen automatisierten Nachweis, dass die Geschäftslogik wie spezifiziert arbeitet. Sie prüft die Logik, nicht jede Bildschirmmaske. Dokumentenablage (DMS) und Bilder sind darin nicht enthalten. Für Entwickler laufen dieselben Szenarien als `node tests/testauto.test.js` in der Pipeline; die Browser-Prüfung der Oberflächen steht in `tests/e2e*.js` (benötigt Playwright, nicht Teil des Windows-Programms).

## Belegarchiv (ab Version 1.10.0)

Wie in Microsoft Dynamics BC zeigen die Listen **Bestellungen, Wareneingänge, Eingangsrechnungen, Kundenaufträge, Lieferungen, Ausgangsrechnungen, Gutschriften, Retouren und Fertigungsaufträge** nur noch **offene** Belege. Erledigte Belege liegen je Belegart in einem eigenen Bereich unter **Belegarchiv** (links in der Navigation). Es wird nichts kopiert – die Zuordnung ergibt sich aus dem Belegstatus; Archivseiten sind reine Anzeige (Beleg öffnen, Audit, Druck wie gewohnt).

Standardregel („Sofort nach Buchung“): Wareneingang, Lieferung, Gutschrift, Retoure und gebuchte Rechnungen sind sofort im Archiv; Bestellungen und Kundenaufträge, sobald sie abgeschlossen (geliefert **und** berechnet) oder storniert sind; Fertigungsaufträge nach Abschluss. Rechnungen, die noch auf Freigabe warten, bleiben offen.
Alternative Regel („Erst nach vollständiger Folgebearbeitung“, Administration → System → Belegarchiv): Wareneingang/Lieferung wandern erst ins Archiv, wenn Bestellung/Auftrag abgeschlossen sind; Rechnungen erst, wenn vollständig bezahlt.

## Prozess-Automat (ab Version 1.10.0)

Kontrolle → **Prozess-Automat** (nur Administrator, Recht „Prozess-Automat ausführen“). Hier klicken Sie eine Prozessfolge zusammen und spielen sie **echt** durch – die Datensätze bleiben danach sichtbar:

1. Vorlage „kompletter Durchlauf“ laden oder Schritte einzeln hinzufügen/verschieben/löschen: Artikel → Lieferant → Bestellung (+Freigabe) → Wareneingang → QS-Freigabe → Eingangsrechnung → Zahlung → Kunde → Kundenauftrag (+Freigabe) → Lieferung (FEFO) → Ausgangsrechnung → Zahlungseingang.
2. **Variable Daten:** Artikel, Lieferant und Kunde lassen sich *neu anlegen* (Name leer = automatisch „[AUTO] …“), *vorhandene wählen* oder *zufällig vorhandene* nehmen; Mengen und Preise sind je Schritt einstellbar.
3. **Kontrollen überspringen** (Schalter): Freigaben, Vier-Augen-Prinzip, E-Signatur und Rechteprüfung werden nur für diesen Durchlauf umgangen. Jede Aktion steht im Audit Trail mit „[Prozess-Automat]“. Ohne den Schalter gelten alle Kontrollen – Schritte, die eine Freigabe brauchen, melden dann den Fehler im Log.
4. Ergebnis: Protokoll je Schritt (✓/✗) mit Links auf die erzeugten Datensätze. Szenarien lassen sich speichern und wieder laden.
5. Sind noch keine Standardlagerorte hinterlegt, legt der Wareneingang-Schritt „AUTO-QUA“ und „AUTO-LAG“ an.
6. Aufräumen nach dem Test: Administration → Daten & Sicherung → **Testdaten löschen – Einrichtung behalten**.

**Testautomation (Systemtests)** ist etwas anderes: 45 Prüfszenarien laufen in einer abgetrennten Testumgebung mit Demodaten und hinterlassen keine Datensätze (Buchungslogik, Rechte, Integrität, E-Rechnung, Migration).

## Einzelplatz oder Server (ab Version 1.11.0)

Phytops läuft wahlweise lokal (Einzelplatz) oder im Mehrbenutzerbetrieb gegen einen zentralen Phytops-Server mit SQL Server. Einrichtung, Betrieb und Grenzen: siehe **SERVER.md**. Auf der Anmeldemaske zeigt „Betriebsart“ an, wohin die App verbunden ist; dort lässt sich die Serveradresse eintragen oder wieder auf Einzelplatz umstellen.

## Navigation: einklappbare Kategorien (ab Version 1.12.0)

Ein Klick auf eine Kategorie in der linken Navigation (z. B. „Einkauf“) klappt sie zu bzw. auf; zugeklappt bleibt nur die gerade geöffnete Seite sichtbar. Der Zustand wird mit jedem Klick **je Benutzer** auf dem verwendeten Gerät/Browser gespeichert. Zusätzlich zeigt die Navigation für die Standardrollen (Einkauf, Lager, QS, Vertrieb, Finanzbuchhaltung) nur die **für die Abteilung relevanten Bereiche**; über „Weitere Bereiche“ am Ende lassen sich die übrigen (im Rahmen der eigenen Rechte) einblenden bzw. wieder ausblenden. Administrator, Geschäftsleitung, Datenmigration und eigene Rollen sehen alle Bereiche, auf die sie Rechte haben.
