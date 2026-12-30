# Fahrtenbuch EV — Mercedes-Benz GLC 400 4MATIC EQ (X540)

Ein schlankes, komplett client-seitiges **EV-Fahrtenbuch & Leasing-Dashboard** (Desktop & Mobile), das Fahrten automatisch aus **Home Assistant** (`mbapi2020`) über ein privates GitHub-Repository einliest und um Karten, Höhenprofile, standortgenaues GPS-Wetter, Kategorie-Exporte (`CSV` / `Excel .xlsx`) sowie optionale **Zaptec-Ladekosten** ergänzt.

- **Interaktive Live-Demo (fiktive Daten):** https://pasci01-cpu.github.io/driverlog-demo/

---

## Architektur

```mermaid
flowchart LR
    CAR["Mercedes GLC EQ (X540)"] -->|"mbapi2020"| HA["Home Assistant (z. B. Synology NAS)"]
    HA -->|"Sensordaten"| PRIV["GitHub (CSV & Aliase)"]

    ZAP["Zaptec Wallboxen (optional)"] -->|"Täglicher Job"| ZAPP["GitHub (Ladekosten)"]

    MAIN["GitHub (App-Code)"] --> APP["Fahrtenbuch (Mobile & Desktop)"]
    PRIV --> APP
    ZAPP --> APP
    APIS["Open-Data (Karten, Route, Höhe, GPS-Wetter)"] <--> APP
```

---

## Eigenes Fahrzeug einrichten (Schritt für Schritt)

Forke dieses Repository auf deinen eigenen GitHub-Account und aktiviere unter **Settings → Pages** das Hosting über GitHub Actions — danach läuft deine eigene Fahrtenbuch-App kostenlos unter `https://DEIN_USER.github.io/driverlog/`.

### Schritt 1: Home Assistant & `mbapi2020` einrichten

1. Installiere in Home Assistant über **HACS** die Integration **MercedesME 2020 (`mbapi2020`)** und melde dich dort mit einem **separaten Mercedes-me-Konto** an.

   > [!IMPORTANT]
   > **Separates Mercedes-me-Konto & Websocket-Pause aktivieren:**
   > - Lege für Home Assistant unbedingt ein eigenes, separates Mercedes-me-Konto an und gib diesem Konto im Mercedes-me-Portal als **Mitbenutzer** Zugriff auf dein Fahrzeug. So bleibt dein Hauptkonto in der Mercedes-App unberührt.
   > - Aktiviere in den Optionen von `mbapi2020` (**Geräte & Dienste → MercedesME 2020 → Konfigurieren**) unbedingt die **„Tägliche Websocket-Pause“** für eine Nachtstunde (z. B. `22:00` oder `23:00`). Mercedes sperrt sonst den WebSocket nach 18 Stunden Dauerbetrieb mit `HTTP 429`, wodurch Sensoren still einfrieren.

2. Notiere dir den Entity-Präfix deines Fahrzeugs in Home Assistant (z. B. `mein_glc_eq` aus `sensor.mein_glc_eq_odometer`).
3. Kopiere die Vorlage [docs/fahrtenbuch_ev.example.yaml](docs/fahrtenbuch_ev.example.yaml) nach `/config/packages/fahrtenbuch_ev.yaml` und ersetze `mein_glc_eq` durch deinen Entity-Präfix.
   - Achte darauf, dass in deiner `configuration.yaml` Packages aktiviert sind:
     ```yaml
     homeassistant:
       packages: !include_dir_named packages
     ```
4. Lege auf deinem Home-Assistant-Host das Push-Skript `/config/push_fahrtenbuch.sh` an (ausführbar mit `chmod +x`), das `/config/www/fahrtenbuch.csv` nach jeder Fahrt in dein privates GitHub-Repository hochlädt:

   ```bash
   #!/usr/bin/env bash
   set -euo pipefail

   REPO="DEIN_GITHUB_USER/fahrtenbuch-data"
   FILE_PATH="fahrtenbuch.csv"
   LOCAL_FILE="/config/www/fahrtenbuch.csv"
   TOKEN="DEIN_GITHUB_WRITE_TOKEN"

   API_URL="https://api.github.com/repos/${REPO}/contents/${FILE_PATH}"
   SHA=$(curl -fsSL -H "Authorization: Bearer ${TOKEN}" -H "Accept: application/vnd.github+json" "${API_URL}" \
     | python3 -c "import sys,json; print(json.load(sys.stdin).get('sha',''))" 2>/dev/null || true)

   PAYLOAD=$(python3 -c "import base64,json,sys; raw=open('${LOCAL_FILE}','rb').read(); d={'message':'chore: update fahrtenbuch.csv','content':base64.b64encode(raw).decode()}; sha=sys.argv[1]; sha and d.update({'sha':sha}); print(json.dumps(d))" "${SHA}")

   curl -fsSL -X PUT \
     -H "Authorization: Bearer ${TOKEN}" \
     -H "Accept: application/vnd.github+json" \
     -d "${PAYLOAD}" \
     "${API_URL}" > /dev/null
   ```

*(Hinweis: Für einen GLC 400 4MATIC EQ passt die hinterlegte Netto-Batteriekapazität von `94.0 kWh` in [data.js](data.js) direkt. Bei einem anderen Mercedes-EQ-Modell kannst du bei einem eigenen Fork einfach `BATTERY_NET_KWH` anpassen.)*

---

### Schritt 2: Privates GitHub-Daten-Repository anlegen

1. Erstelle auf GitHub ein **privates** Repository (z. B. `DEIN_USER/fahrtenbuch-data`).
2. Erzeuge unter **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens** zwei schlanke Tokens, jeweils nur für dieses eine private Repository:
   - **Schreib-Token** *(Contents: Read and write)* → für `push_fahrtenbuch.sh` in Home Assistant.
   - **Lese-Token** *(Contents: Read-only)* → für die Fahrtenbuch-App auf deinem Smartphone/Desktop.
3. Optional kannst du im selben privaten Repository zwei JSON-Dateien ablegen (die App liest sie beim Sync automatisch mit):
   - **`aliases.json`** *(persönliche GPS-Ortsnamen, alternativ direkt in der App erstellbar)*:
     ```json
     [
       { "id": "home", "name": "Zuhause", "lat": 47.3769, "lon": 8.5417, "radiusM": 250 },
       { "id": "office", "name": "Büro", "lat": 47.3902, "lon": 8.5158, "radiusM": 250 }
     ]
     ```
   - **`driverslog-config.json`** *(nur nötig, falls du Zaptec-Ladekosten automatisch entschlüsseln möchtest)*:
     ```json
     {
       "zaptecUrl": "https://DEIN_USER.github.io/zaptec-laden/data.enc.json",
       "zaptecPassword": "DEIN_ZAPTEC_SEITENPASSWORT",
       "zaptecUserFilter": ""
     }
     ```

---

### Schritt 3: Fahrtenbuch-App verbinden

1. Öffne deine eigene gehostete App-URL (`https://DEIN_USER.github.io/driverlog/`).
2. Öffne **⚙ Setup**:
   - Trage unter **Home Assistant & GitHub Sync** dein privates Repository (`DEIN_USER/fahrtenbuch-data`), den Pfad (`fahrtenbuch.csv`), Branch (`main`) und dein **Lese-Token** ein.
   - Klicke auf **Jetzt synchronisieren**.
3. Wechsle in den Tab **Leasing** → **Vertragsdaten anpassen** und hinterlege dein Vertragsdatum, Start-Kilometerstand, Jahreskontingent und Laufzeit.
4. **Smartphone als App speichern (optional):**
   - **iPhone (Safari):** *Teilen → Zum Home-Bildschirm*
   - **Android (Chrome):** *Menü → App installieren / Zum Startbildschirm hinzufügen*

---

### Schritt 4: Ladekosten (Optional: Zaptec oder manuell)

- **Ohne Zaptec:** Automatisch erkannte Ladevorgänge (SoC-Anstieg zwischen zwei Fahrten) lassen sich mit einem Klick auf **`+ Kosten`** direkt mit Anbieter, kWh und CHF ergänzen.
- **Mit Zaptec-Wallbox:** Über ein tägliches GitHub-Actions-Skript (z. B. ein eigenes `zaptec-laden`-Repo) können verschlüsselte Zaptec-Ladesitzungen (`data.enc.json`, AES-256-GCM) bereitgestellt und von der App automatisch den Ladevorgängen zugeordnet werden.

---

## Exporte & Datenschutz

- **Export alle Daten (Setup-Menü):** Exportiert sämtliche Fahrten mit allen EV-Sensordaten als `CSV` oder natives `Excel (.xlsx)`.
- **Kategorie-Export (Tab Statistiken → Aufteilung nach Kategorie):** Exportiert jede Kategorie einzeln (`Geschäftlich`, `Arbeitsweg`, `Privat`, `Offen`) oder alle Fahrten im Zeitraum mit den schlanken Spalten *Start, Ende, Start-km, Ende-km, Distanz (km), Kategorie, Geschäftspartner* als `CSV` oder `Excel (.xlsx)`.
- **Datenschutz:** Die App läuft vollständig im Browser (ohne Backend-Server). Die CSV im privaten Repository bleibt unverändert *read-only*; Klassifizierungen, Geschäftspartner, Notizen, Aliase und manuelle Ladekosten liegen lokal im Browser und lassen sich im Setup als JSON-Backup sichern.
