# Remember

Installierbare Web-App (PWA): Aufgaben, Termine und Notizen per Sprache, deutscher Regel-Parser mit Claude-Fallback.

Test: `node test/parse.test.mjs`

## Erinnerungen bei geschlossener App (Server01)

`server/` ist ein kleiner Push-Server (Node 18+, eine Abhängigkeit: web-push).

```bash
cd server && npm install && npm start
```

Beim ersten Start legt er `data.json` mit Schlüsseln an (nicht ins Repo, steht in .gitignore) und zeigt den **Schlüssel für die App** im Log. Der Server muss per HTTPS vom Handy erreichbar sein (z. B. Cloudflare Tunnel oder Tailscale Funnel). Adresse und Schlüssel trägst du in der App unter Mehr → Erinnerungen ein.
