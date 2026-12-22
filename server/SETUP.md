# Push-Server auf einem Linux-Rechner einrichten (Anleitung für Claude)

Ziel: Der Push-Server läuft dauerhaft und ist per HTTPS vom Handy erreichbar. Antworte auf Deutsch und kurz. Mach alles selbst. Nur wenn ein sudo-Passwort oder ein Browser-Login nötig ist, nenne genau einen Schritt.

1. **Node.js 18 oder neuer** prüfen. Fehlt es, über den Paketmanager installieren, notfalls per nvm im Home-Verzeichnis.
2. **Code**: Dieses Repo klonen, falls noch nicht geschehen (Branch `claude/confident-babbage-1psxp5`), dann in `server/` `npm ci` und `node test.mjs` ausführen.
3. **Port** prüfen: Standard ist 8787. Ist er belegt, einen freien nehmen und unten überall ersetzen.
4. **Dienst**: systemd-User-Dienst `remember-push.service` anlegen (WorkingDirectory = dieser Ordner, ExecStart = absoluter Pfad zu `node` und `index.mjs`, `Environment=PORT=8787`, `Restart=always`), mit `systemctl --user enable --now` starten. `loginctl enable-linger` setzen, damit er nach einem Neustart ohne Login läuft. Prüfen: `curl -s localhost:8787/vapid` liefert JSON mit `key`.
5. **HTTPS** über das vorhandene Tailscale: erst `tailscale serve status` und `tailscale funnel status` ansehen und nichts Bestehendes überschreiben (freien Funnel-Port 443, 8443 oder 10000 wählen). Dem Nutzer sagen, dass die Adresse damit öffentlich im Internet erreichbar ist (der Abgleich ist durch den Schlüssel geschützt), und sein Ja abwarten. Dann `tailscale funnel --bg` für den Port einrichten und mit `curl` auf `https://…/vapid` prüfen.
6. **Ergebnis** dem Nutzer nennen: Server-Adresse und App-Schlüssel (Feld `token` in `data.json`). Beides trägt er in der App unter Mehr → Erinnerungen ein. Den privaten VAPID-Schlüssel nie ausgeben und `data.json` nie committen.

Andere Dienste, Projekte, Firewall und Router nicht verändern.
