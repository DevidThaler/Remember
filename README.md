# Remember

Installierbare Web-App (PWA): Aufgaben, Termine und Notizen per Sprache, deutscher Regel-Parser mit Claude-Fallback.

Test: `node test/parse.test.mjs`

## Erinnerungen bei geschlossener App (Server01)

`server/` ist ein kleiner Push-Server (Node 18+, eine Abhängigkeit: web-push).

```bash
cd server && npm install && npm start
```

Beim ersten Start legt er `data.json` mit Schlüsseln an (nicht ins Repo, steht in .gitignore) und zeigt den **Schlüssel für die App** im Log. Der Server muss per HTTPS vom Handy erreichbar sein (z. B. Cloudflare Tunnel oder Tailscale Funnel). Adresse und Schlüssel trägst du in der App unter Mehr → Erinnerungen ein.

## Abgleich zwischen Geräten
`sync.js` (App) und `server/sync.mjs` (Server01, `POST /data`, gleicher Schlüssel wie Push). Jeder Eintrag, Ordner, Wecker und jedes Label wird einzeln abgeglichen. Ändern zwei Geräte denselben Eintrag, gilt der spätere Abgleich; eine Änderung schlägt ein Löschen. Die Daten liegen in `server/shared.json` (nicht im Repo). Test: `node test/sync.test.mjs`.

## Nexi-Zahlungen (Android ab 1.4)
`Nexi.java` liest Meldungen der Nexi-App mit einem Betrag und schickt sie an `POST /nexi`. Der Server hängt sie an die Datei aus `NEXI_FILE` an (ohne die Variable ist der Weg aus). Gedeutet wird in der Finanz-App.
