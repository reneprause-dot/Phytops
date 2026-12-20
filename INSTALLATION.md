# Phytops ERP – Installationsanleitung (Version 1.12.0)

Diese Anleitung führt Schritt für Schritt von der Datei `phytops.zip` bis zum ersten Login. Es gibt zwei Betriebsarten:

| | Web-App (GitHub Pages) | Windows-App (Setup-Exe) |
|---|---|---|
| Installation | keine, Aufruf im Browser | Setup durch Administrator |
| Daten | im Browser des Benutzers (ca. 5 MB Grenze) | verschlüsselt im Benutzerprofil, keine Grenze |
| Mailversand | `.eml`-Datei zum Öffnen in Outlook | direkt per SMTP |
| Webhooks, KoSIT-Validator | nicht verfügbar | verfügbar |

Für den Produktivbetrieb wird die **Windows-App** empfohlen.

---

## Teil A – Von der ZIP-Datei zum fertigen Installationsprogramm (einmalig)

Die Setup-Datei wird nicht auf Ihrem Rechner gebaut, sondern automatisch von GitHub Actions.

### A1. Voraussetzungen
- Ein GitHub-Konto.
- Zum Entpacken: ein PC, Mac oder ein Codespace. Auf einem Tablet lässt sich ein Codespace im Browser nutzen.

### A2. Repository anlegen und Dateien hochladen
1. Auf github.com **New repository** wählen, Name z. B. `phytops`, Sichtbarkeit **Private**, anlegen.
2. `phytops.zip` entpacken. Es entsteht ein Ordner `phytops` mit `app/`, `electron/`, `tests/`, `build/`, `kosit/`, `.github/`, `package.json` und weiteren Dateien.
3. Den **Inhalt** des Ordners (nicht den Ordner selbst) ins Repository hochladen:
   - Über die Weboberfläche: **Add file → Upload files**, alles hineinziehen, **Commit changes**. Der versteckte Ordner `.github` wird beim Ziehen manchmal ausgelassen. Prüfen Sie nach dem Upload, ob `.github/workflows/build.yml` im Repository liegt. Falls nicht: **Add file → Create new file**, als Name `.github/workflows/build.yml` eintragen, den Inhalt der mitgelieferten `build.yml` einfügen.
   - Oder mit Git: `git init`, `git add .`, `git commit -m "Phytops 1.7.0"`, `git remote add origin <Adresse>`, `git push -u origin main`.
4. Der Zweig muss `main` heißen.

### A3. GitHub Pages aktivieren (für die Web-App)
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

### A4. Build starten
1. Reiter **Actions → Build & Deploy → Run workflow** (oder ein Commit auf `main`).
2. Die Pipeline führt zuerst alle Tests aus (Geschäftslogik, Buchhaltung, Migration, Webhook, Mail, E-Rechnung, KoSIT). Schlägt ein Test fehl, wird nichts veröffentlicht.
3. Danach laufen parallel:
   - **pages**: veröffentlicht die Web-App unter `https://<Benutzername>.github.io/phytops/`
   - **installer**: baut die Windows-Setup-Datei (dauert einige Minuten).

### A5. Setup-Datei herunterladen
Im abgeschlossenen Lauf unter **Artifacts** das Paket **Phytops-Setup** herunterladen, ZIP entpacken. Darin liegt `Phytops-Setup-1.12.0.exe`.
Alternativ: ein **Release** anlegen (Releases → Draft a new release); die Exe wird dann automatisch angehängt.

> **Hinweis:** Der Windows-Installer wurde bisher noch nie in der Pipeline gebaut. Falls der Job `installer` fehlschlägt, öffnen Sie das Protokoll des Schritts und schicken Sie mir die Fehlermeldung; die Web-App ist davon unabhängig.

---

## Teil B – Installation unter Windows (durch den Administrator)

### B1. Voraussetzungen
- Windows 10/11 oder Windows Server 2022, 64 Bit.
- Administratorrechte. Es wird kein SQL Server und kein Java benötigt.
- Ca. 600 MB freier Platz.

### B2. Interaktive Installation
1. `Phytops-Setup-1.12.0.exe` mit Doppelklick starten. Die Abfrage der Benutzerkontensteuerung (UAC) mit Administratorkonto bestätigen.
2. Falls SmartScreen „Unbekannter Herausgeber“ meldet: **Weitere Informationen → Trotzdem ausführen**. Der Installer ist nicht signiert (siehe B5).
3. Installationsordner wählen (Standard `C:\Program Files\Phytops ERP`) und installieren.
4. Es wird **für alle Benutzer** installiert; Verknüpfungen entstehen auf dem Desktop und im Startmenü.

### B3. Stille Installation (Softwareverteilung, Gruppenrichtlinie)
```
Phytops-Setup-1.12.0.exe /S
Phytops-Setup-1.12.0.exe /S /D=D:\Apps\Phytops
```
(`/D=` muss der letzte Parameter sein und darf keine Anführungszeichen enthalten.)

### B4. Update auf eine neue Version
**Ablauf Windows-Programm**
1. **Sichern:** Administration → Daten & Sicherung → JSON-Export. Dokumente (DMS) und Artikelbilder sind nicht Teil dieser Sicherung; dafür den ZIP-Export unter Dokumente nutzen.
2. Die neue Datei `Phytops-Setup-<Version>.exe` aus GitHub herunterladen (Actions → Lauf → Artifacts → `Phytops-Setup`) und mit Administratorrechten (UAC) **über die bestehende Installation** installieren. Stille Installation: `Phytops-Setup-<Version>.exe /S`. Das Programm muss dabei geschlossen sein.
3. Phytops starten. Die Daten liegen getrennt vom Programm im Benutzerprofil (`%APPDATA%\Phytops ERP\data`), die Installation überschreibt sie nicht und die Deinstallation löscht sie nicht.
4. **Automatische Datenumstellung (ab 1.9.0):** Erkennt Phytops beim Start, dass der Datenbestand von einer älteren Programmversion stammt, legt es zuerst eine Kopie des unveränderten Standes an (Schlüssel `phytops.standalone.v1.vor-update`, es bleibt die jeweils letzte Kopie), stellt dann die Daten um (neue Tabellen, neue Felder, neue Rechte) und schreibt im Audit Trail den Eintrag „Programmversion aktualisiert“. Bestehende Buchungen, Chargen und der Audit Trail bleiben unverändert und die Hash-Kette bleibt gültig.
5. **Nach dem Update** in Kontrolle → Testautomation einmal alle Tests ausführen und in Administration die Systemprüfung ansehen.

**Ablauf Web-App (GitHub Pages)**: geänderte Dateien in den Zweig `main` hochladen; GitHub baut und veröffentlicht automatisch. Im Browser einmal **Strg+F5** drücken (der Service Worker lädt danach den neuen Stand); die Version steht oben in der App. Die Daten bleiben im Browser erhalten.

**Wichtig:** Die Setup-Datei ist nicht signiert (siehe B5). Windows Smart App Control oder SmartScreen können daher bei jedem Update erneut blockieren. Eine automatische Update-Funktion gibt es noch nicht; sie wäre erst mit einem signierten Installer sinnvoll.
Ein Zurückspielen auf eine ältere Version wird nicht unterstützt: ältere Programmversionen kennen die neuen Felder nicht. Im Notfall die JSON-Sicherung in der alten Version einspielen.

### B5. Hinweise zur Sicherheit
- Die Daten jedes Windows-Benutzers werden mit Windows DPAPI verschlüsselt und sind nur unter diesem Windows-Konto lesbar. Wechselt der Benutzer oder wird sein Konto neu angelegt, sind die Daten nicht mehr lesbar – daher regelmäßig sichern.
- Dokumente und Bilder (DMS) liegen lokal im Programmprofil und sind nicht zusätzlich verschlüsselt.
- Für den Produktivbetrieb empfiehlt sich ein Code-Signing-Zertifikat, damit SmartScreen nicht warnt.

### B6. Deinstallation
Über **Apps & Features**. Die Daten bleiben bewusst erhalten; zum vollständigen Löschen den Ordner `%APPDATA%\Phytops ERP` entfernen.

---

## Teil C – Nutzung als Web-App (ohne Installation)

1. Adresse `https://<Benutzername>.github.io/phytops/` im Browser öffnen (Chrome oder Edge empfohlen).
2. Optional installieren: in der Adressleiste das Symbol **App installieren** wählen. Danach startet Phytops wie ein Programm und funktioniert auch offline.
3. Die Daten liegen nur in diesem Browser und auf diesem Gerät. Browserdaten löschen = Daten weg. Regelmäßig per JSON-Export sichern.
4. Bei Update einer Web-App ggf. einmal **Strg+F5** drücken, damit der neue Stand geladen wird (die Version steht oben in der App).

---

## Teil D – Erster Start und Grundeinrichtung

1. Anmelden mit Benutzer `admin` und dem Startkennwort `Admin123!`. Beim ersten Login wird eine Kennwortänderung erzwungen.
2. Das System ist **vollständig leer**: keine Beispieldaten, keine Lagerorte.
3. Empfohlene Reihenfolge:
   1. **Administration → Firmendaten** (Name, Anschrift, USt-IdNr., Steuernummer, IBAN/BIC; Erlaubnisnummer optional).
   2. **Benutzer und Rollen** anlegen. Der Admin hat bewusst keine Geschäftsrechte (Funktionstrennung); für die Arbeit eigene Benutzer mit Rollen wie Einkauf, Vertrieb, Lager, QS, Buchhaltung, Leitung anlegen. Die Rechtematrix zeigt Konflikte.
   3. **Lagerorte** (und optional Lagerplätze) anlegen, z. B. Quarantäne, Hauptlager, Sperrlager; Standardlagerorte festlegen. Ohne Lagerort ist kein Wareneingang buchbar.
   4. **Finanzen → Kontenplan & Buchungsmatrix**: Standardbelegung prüfen und mit dem Steuerberater abstimmen (SKR03). Bei Bedarf weitere Konten und Steuersätze anlegen.
   5. Artikel, Lieferanten und Kunden anlegen oder per **Rapid Start** importieren; optional Kostenstellen, Anlagen, Dokumente.
4. Optionale Freigabe-Workflows: Administration → System → Einstellungen.

---

## Teil E – Optionale Einrichtung

**Mailversand** (Administration → Mailversand): SMTP-Server, Port (587 STARTTLS oder 465 SSL), Benutzer, Kennwort, Absender; „Test-Mail senden“. Das Kennwort liegt getrennt vom Datenbestand.

**E-Rechnung** (Administration → E-Rechnung): Verkäuferkontakt, elektronische Adresse, Peppol-ID, Standardformat; beim Kunden Leitweg-ID oder Endpunkt-ID eintragen.

**Webhooks** (Kontrolle → Schnittstellen): Ziel-URL (nur `https://`) und Geheimnis eintragen. Der Empfänger prüft die Signatur im Header `X-Phytops-Signature` (HMAC-SHA-256 über den Nachrichtentext). Versand nur in der Windows-App.

**KI-Assistent** (Administration → KI-Assistent): läuft offline als Anleitung; für den Chat einen Anthropic-API-Schlüssel eintragen. Gesendet werden nur Fragen und Seitenkontext, keine Stammdaten.

**Testautomation** (Kontrolle → Testautomation, nur Administrator): nach jeder Installation oder jedem Update einmal „Ausgewählte Tests ausführen“ drücken. Alle Tests müssen grün sein; der Prüfbericht dient als Nachweis. Der echte Datenbestand wird dabei nicht verändert.

**Mehrere Benutzer an einem Datenbestand:** Die aktuelle Version speichert pro Client lokal. Ein gemeinsamer Datenbestand über SQL Server ist noch nicht enthalten (siehe `ANLEITUNG.md`, Abschnitt 4).

---

## Teil F – Fehlerbehebung

| Problem | Lösung |
|---|---|
| Pipeline: Test rot | Protokoll des Schritts öffnen, Meldung mitschicken; es wird bewusst nichts veröffentlicht. |
| Pages-Adresse zeigt 404 | Settings → Pages → Source auf **GitHub Actions**; Lauf `pages` muss grün sein. |
| `.github` fehlt nach dem Upload | Siehe A2, Datei von Hand anlegen. |
| Web-App zeigt alten Stand | Strg+F5; ggf. in den Browser-Einstellungen die Website-Daten (nur Cache, nicht Speicher!) löschen. |
| SmartScreen blockiert Setup | Weitere Informationen → Trotzdem ausführen. |
| „Daten nicht lesbar“ in der Windows-App | Anderes Windows-Konto als bei der Erstanlage; unter dem ursprünglichen Konto anmelden oder aus JSON-Sicherung wiederherstellen. |
| Anmeldung vergessen | Der Admin kann Kennwörter zurücksetzen; für das Admin-Konto selbst hilft nur eine JSON-Sicherung. |
| Mail wird nicht gesendet (Browser) | Im Browser nicht möglich; es wird eine `.eml`-Datei erzeugt. Für SMTP die Windows-App nutzen. |
