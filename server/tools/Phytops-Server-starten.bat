@echo off
rem Startet den Phytops-Server mit der mitgelieferten Laufzeit (kein Node.js nötig).
rem Konfiguration: server-config.json neben dieser Datei (Vorlage: server-config.example.json)
set ELECTRON_RUN_AS_NODE=1
"%~dp0..\..\Phytops ERP.exe" "%~dp0..\app.asar\server\server.js" "%~dp0server-config.json"
pause
