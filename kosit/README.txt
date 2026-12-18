Inhalt (unverändert aus den öffentlichen GitHub-Releases):
  validator.jar   KoSIT-Prüftool 1.6.3, Standalone (github.com/itplr-kosit/validator)
  config/         XRechnung-Prüfkonfiguration 3.0.2 (github.com/itplr-kosit/validator-configuration-xrechnung)
  jre/            schlanke Java-Laufzeit (jlink), wird von der Pipeline im Job "installer" erzeugt
Fehlen validator.jar oder config/, lädt die Pipeline sie aus den GitHub-Releases nach. Lizenzdateien liegen in den Paketen.
