/* Phytops ERP – Kontenrahmen SKR03 (Auszug für den Handels-/Produktionsbetrieb)
   Typ: A = Aktiv (Vermögen), P = Passiv (Kapital/Verbindlichkeiten), E = Erlös/Ertrag, X = Aufwand.
   Eigene Konten können unter Finanzen → Kontenplan & Buchungsmatrix ergänzt werden.
   Hinweis: Auszug und Zuordnung sind eine Arbeitsgrundlage – die endgültige Kontenzuordnung stimmt der Steuerberater ab. */
const SKR03 = [
  /* Klasse 0 – Anlage- und Kapitalkonten */
  ['0027', 'EDV-Software', 'A'], ['0200', 'Technische Anlagen und Maschinen', 'A'], ['0300', 'Andere Anlagen, Betriebs- und Geschäftsausstattung', 'A'], ['0320', 'Pkw', 'A'],
  ['0400', 'Betriebsausstattung', 'A'], ['0410', 'Geschäftsausstattung', 'A'], ['0420', 'Büroeinrichtung', 'A'], ['0480', 'Geringwertige Wirtschaftsgüter', 'A'], ['0485', 'Wirtschaftsgüter (Sammelposten)', 'A'], ['0490', 'Sonstige Betriebs- und Geschäftsausstattung', 'A'],
  ['0800', 'Gezeichnetes Kapital', 'P'], ['0860', 'Gewinnvortrag vor Verwendung', 'P'], ['0957', 'Gewerbesteuerrückstellung', 'P'],
  /* Klasse 1 – Finanz- und Privatkonten */
  ['1000', 'Kasse', 'A'], ['1200', 'Bank', 'A'], ['1360', 'Geldtransit', 'A'],
  ['1400', 'Forderungen aus Lieferungen und Leistungen', 'A'], ['1571', 'Abziehbare Vorsteuer 7 %', 'A'], ['1576', 'Abziehbare Vorsteuer 19 %', 'A'], ['1590', 'Durchlaufende Posten', 'A'],
  ['1600', 'Verbindlichkeiten aus Lieferungen und Leistungen', 'P'], ['1700', 'Sonstige Verbindlichkeiten (u. a. Wareneingang nicht fakturiert)', 'P'], ['1710', 'Erhaltene Anzahlungen (Verbindlichkeiten)', 'P'],
  ['1771', 'Umsatzsteuer 7 %', 'P'], ['1776', 'Umsatzsteuer 19 %', 'P'], ['1780', 'Umsatzsteuer-Vorauszahlungen', 'P'], ['1789', 'Umsatzsteuer laufendes Jahr', 'P'], ['1790', 'Umsatzsteuer Vorjahr', 'P'],
  ['1800', 'Privatentnahmen allgemein', 'P'], ['1890', 'Privateinlagen', 'P'],
  /* Klasse 2 – neutrale Konten */
  ['2310', 'Anlagenabgänge Sachanlagen (Restbuchwert bei Buchverlust)', 'X'], ['2700', 'Sonstige Erträge (neutral)', 'E'], ['2705', 'Sonstige betriebliche Erträge (regelmäßig)', 'E'],
  /* Klasse 3 – Wareneingang und Bestände */
  ['3000', 'Roh-, Hilfs- und Betriebsstoffe', 'X'], ['3200', 'Wareneingang (ohne Vorsteuer)', 'X'], ['3300', 'Wareneingang 7 % Vorsteuer', 'X'], ['3400', 'Wareneingang 19 % Vorsteuer (Wareneinsatz)', 'X'],
  ['3700', 'Nachlässe / Einkaufspreisdifferenzen', 'X'], ['3730', 'Erhaltene Skonti', 'X'], ['3731', 'Erhaltene Skonti 7 % Vorsteuer', 'X'], ['3736', 'Erhaltene Skonti 19 % Vorsteuer', 'X'],
  ['3750', 'Erhaltene Boni 7 % Vorsteuer', 'X'], ['3760', 'Erhaltene Boni 19 % Vorsteuer', 'X'], ['3800', 'Bezugsnebenkosten (Fracht, Zoll)', 'X'],
  ['3950', 'Bestandsveränderung Waren / Inventurdifferenzen', 'X'], ['3970', 'Roh-, Hilfs- und Betriebsstoffe (Bestand)', 'A'], ['3980', 'Waren (Bestand)', 'A'],
  /* Klasse 4 – betriebliche Aufwendungen */
  ['4100', 'Löhne und Gehälter', 'X'], ['4200', 'Raumkosten', 'X'], ['4210', 'Miete', 'X'], ['4360', 'Versicherungen', 'X'], ['4530', 'Laufende Kfz-Betriebskosten', 'X'],
  ['4600', 'Werbekosten', 'X'], ['4650', 'Bewirtungskosten', 'X'], ['4660', 'Reisekosten Arbeitnehmer', 'X'], ['4800', 'Reparaturen und Instandhaltung', 'X'],
  ['4822', 'Abschreibungen auf immaterielle Vermögensgegenstände', 'X'], ['4830', 'Abschreibungen auf Sachanlagen', 'X'], ['4855', 'Sofortabschreibung geringwertiger Wirtschaftsgüter', 'X'],
  ['4900', 'Sonstige betriebliche Aufwendungen (u. a. Vernichtung, Schwund)', 'X'], ['4910', 'Porto', 'X'], ['4920', 'Telefon', 'X'], ['4930', 'Bürobedarf', 'X'], ['4950', 'Rechts- und Beratungskosten', 'X'], ['4970', 'Nebenkosten des Geldverkehrs', 'X'], ['4980', 'Betriebsbedarf', 'X'],
  /* Klasse 7 – Bestände an Erzeugnissen */
  ['7000', 'Unfertige Erzeugnisse, unfertige Leistungen (Bestand)', 'A'], ['7050', 'Unfertige Erzeugnisse (Bestand)', 'A'], ['7110', 'Fertige Erzeugnisse (Bestand)', 'A'], ['7140', 'Waren (Bestand, Bestandsführung Klasse 7)', 'A'],
  /* Klasse 8 – Erlöse */
  ['8100', 'Steuerfreie Umsätze § 4 Nr. 8 ff. UStG', 'E'], ['8120', 'Steuerfreie Umsätze § 4 Nr. 1a UStG (Ausfuhr)', 'E'], ['8125', 'Steuerfreie innergemeinschaftliche Lieferungen § 4 Nr. 1b UStG', 'E'],
  ['8200', 'Erlöse (ohne Umsatzsteuer)', 'E'], ['8300', 'Erlöse 7 % USt', 'E'], ['8400', 'Erlöse 19 % USt', 'E'],
  ['8730', 'Gewährte Skonti', 'E'], ['8731', 'Gewährte Skonti 7 % USt', 'E'], ['8736', 'Gewährte Skonti 19 % USt', 'E'],
  ['8960', 'Bestandsveränderungen – unfertige Erzeugnisse', 'E'], ['8980', 'Bestandsveränderungen – fertige Erzeugnisse', 'E'], ['8990', 'Andere aktivierte Eigenleistungen (Fertigungsumlage)', 'E'],
  /* Klasse 9 – Vortragskonten */
  ['9000', 'Saldenvorträge, Sachkonten (Eröffnungsbilanz)', 'P']
];
if (typeof module !== 'undefined') module.exports = { SKR03 };
