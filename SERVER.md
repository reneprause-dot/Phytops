# Phytops ERP – Serverbetrieb (ab Version 1.11.0)

Phytops kann auf zwei Arten betrieben werden:

| Betriebsart | Datenhaltung | Anwender |
|---|---|---|
| **Einzelplatz** (wie bisher) | lokal auf dem Rechner, verschlüsselt pro Windows-Benutzer | ein Anwender |
| **Server** | zentral in **Microsoft SQL Server** | mehrere Anwender gleichzeitig, per Browser oder Desktop-App |

Die Betriebsart wird auf der Anmeldemaske angezeigt („Betriebsart … ändern“). Einzelplatz bleibt unverändert nutzbar.

## Aufbau

```
 Browser / Desktop-App  ──HTTPS──►  Phytops-Server (Dienst)  ──►  SQL Server (Datenbank „Phytops“)
```

* Der Server führt **dieselbe Geschäftslogik** aus wie die App (Buchungsmatrix, Freigaben, Vier-Augen-Prinzip, E-Signatur, Rechte). Geprüft wird ausschließlich am Server – ein manipulierter Client kann nichts umgehen.
* Befehle der Anwender werden **nacheinander** verarbeitet (keine verlorenen Aktualisierungen). Änderungen anderer Anwender erscheinen nach spätestens 3 Sekunden.
* Kennwort-Hashes verlassen den Server nie. Sitzungen laufen serverseitig ab (Einstellung „Sitzungs-Timeout“).
* Es darf **genau ein** Server-Prozess pro Datenbank laufen.

## Datenbank (relational)

Je Datenart eine Tabelle mit Spalten, Primär- und **Fremdschlüsseln**: `ph_items`, `ph_partners`, `ph_po` + `ph_po_lines`, `ph_gr` + `ph_gr_lines`, `ph_pi`, `ph_so`, `ph_dn`, `ph_si`, `ph_batches`, `ph_gl` (Sachposten), `ph_audit` (Audit Trail) u. a.; Stammdatentabellen (`ph_uoms`, `ph_countries` …). Damit sind Auswertungen direkt per SQL (z. B. in SSMS) möglich, z. B.:

```sql
SELECT p.no, v.name, l.qty FROM ph_po p JOIN ph_partners v ON v.id = p.vendorId JOIN ph_po_lines l ON l._pid = p.id;
```

Hinweis: Jede Tabelle enthält zusätzlich die Spalte `doc` (vollständiger Datensatz als JSON). Sie ist beim Laden **maßgeblich**; die übrigen Spalten sind Projektionen. Daten daher nicht direkt per SQL ändern – immer über die Anwendung.
Tabellen und Spalten legt der Server beim Start selbst an (auch nach Updates).

## Einrichtung SQL Server

1. In SSMS eine leere Datenbank anlegen, z. B. `Phytops` (Sortierung egal; Standard reicht).
2. Anmeldung + Benutzer anlegen, z. B. `phytops_app`, in der Datenbank Rollen **db_owner** (oder mindestens `db_ddladmin`, `db_datareader`, `db_datawriter`) vergeben.
3. TCP/IP für SQL Server aktivieren (SQL Server-Konfigurations-Manager), Port 1433.

## Einrichtung Server

1. Phytops ERP (Windows-Installer) auf dem Server installieren. Im Installationsordner liegt `resources\server\` mit `Phytops-Server-starten.bat` und `server-config.example.json`.
2. `server-config.example.json` nach `server-config.json` kopieren und anpassen (Datenbankserver, Benutzer, Kennwort, Port). Die Datei enthält das Datenbank-Kennwort → nur für den Dienstkonto/Administratoren lesbar machen.
3. **HTTPS (dringend empfohlen):** Zertifikat als `.pfx` bereitstellen (Firmenzertifikat oder selbstsigniert) und unter `tls` eintragen. Ohne TLS werden Kennwörter unverschlüsselt übertragen; Browser auf `https://`-Seiten (z. B. GitHub Pages) verbinden sich ohne TLS gar nicht.
4. `Phytops-Server-starten.bat` ausführen. Beim ersten Start legt der Server alle Tabellen an. Erste Anmeldung: `admin` / `Admin123!` – Kennwort wird sofort geändert (der Server verlangt das, bevor irgendetwas anderes möglich ist).
5. Windows-Firewall: eingehend TCP-Port (Standard 8443) erlauben.
6. **Als Dienst** (startet automatisch): z. B. mit NSSM (`nssm install PhytopsServer "C:\Program Files\Phytops ERP\resources\server\Phytops-Server-starten.bat"`) oder per Aufgabenplanung „Beim Systemstart“.

## Clients

* **Browser:** `https://<Servername>:8443` aufrufen – keine Installation am Arbeitsplatz nötig.
* **Desktop-App:** Anmeldemaske → „Betriebsart … ändern“ → Serveradresse eintragen (leer = Einzelplatz). Client und Server müssen dieselbe Programmversion haben; andernfalls meldet die App das bei der Anmeldung.

## Update

1. Datenbanksicherung (SQL Server) erstellen.
2. Neue Version auf dem **Server** installieren und Dienst neu starten (Datenmigration läuft automatisch).
3. Danach Clients aktualisieren (Browser: Seite neu laden).

## Datensicherung

Die Datenbank mit den SQL-Server-Bordmitteln sichern (Wartungsplan, Vollsicherung täglich + Protokollsicherung). Zusätzlich bleibt Administration → Daten & Sicherung → „Exportieren“ verfügbar.

## Bekannte Grenzen dieser Version

* **Mailversand, Webhook-Versand, KoSIT-Prüfung, KI-Assistent** laufen weiterhin lokal im jeweiligen Desktop-Client (nur Windows-App), nicht auf dem Server; SMTP-/KI-Zugangsdaten werden dort lokal vorgehalten.
* **Der SQL-Server-Treiber konnte in der Entwicklungsumgebung nicht gegen eine echte SQL-Server-Instanz getestet werden.** Alle Tests liefen mit SQLite als Ersatz (gleiche Tabellen, Schlüssel, Fremdschlüssel, Transaktionen). Bitte beim ersten Start prüfen: Tabellen vorhanden, Anmeldung, ein Probe-Prozess (z. B. Prozess-Automat). Fehler beim Anlegen/Schreiben erscheinen in der Server-Konsole.
* Die Oberfläche nutzt synchrone Serveraufrufe; bei langsamer Verbindung (VPN/WAN) kann sie kurz „hängen“. Im LAN unauffällig.
* Ein Server-Prozess, keine Lastverteilung. Bei sehr großen Datenbeständen (> ca. 100.000 Sachposten) wird die Verarbeitung je Befehl spürbar langsamer.
* Der Prozess-Automat und „Testdaten löschen“ wirken im Serverbetrieb auf die zentrale Datenbank.
