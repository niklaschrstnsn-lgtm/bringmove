# Eigene Adressen für App und Geschäfte

Website `bringmove.de`, App `app.bringmove.de`, Bereich für Geschäfte `laden.bringmove.de`. Ein Server, ein Konto, dieselben Daten. Technik: `backend/src/hosts.ts`.

**Grund:** Eine installierte Web-App übernimmt alle Links ihrer Adresse. Mit eigener Adresse öffnet sie nur noch `app.bringmove.de`; Website und Geschäfte bleiben im Browser.

## Einschalten (Reihenfolge wichtig)
1. Stand mit `hosts.ts` ist deployt. Ohne die Einstellungen aus Schritt 4 ändert er nichts.
2. Render → Dienst → Settings → Custom Domains: `app.bringmove.de` und `laden.bringmove.de` hinzufügen.
3. one.com → DNS-Einstellungen → DNS-Einträge: zwei CNAME-Einträge, Hostname `app` und `laden`, Ziel `bringmove.onrender.com`. Auf Render warten, bis beide geprüft sind und ein Zertifikat haben. Probe: `https://app.bringmove.de` zeigt dann noch die Website.
4. Render → Environment: `APP_HOST=app.bringmove.de` und `SHOP_HOST=laden.bringmove.de`, speichern **mit neuem Bau** („Save, rebuild, and deploy“). Die App wird dafür anders gebaut. Ohne neuen Bau bleiben die Adressen aus (Hinweis im Log).

Nie Schritt 4 vor Schritt 3: Der Server leitet `bringmove.de/app` und `/laden` sofort auf die neuen Adressen weiter.

## Danach
- Alte Links (`/app/…`, `/laden/…`, auch mit Zugangscode) leiten weiter (302).
- Wer die App installiert hat: alte App deinstallieren, `app.bringmove.de` neu installieren, neu anmelden, Mitteilungen neu einschalten.
- Google- und Apple-Anmeldung (noch nicht eingerichtet): dort `https://app.bringmove.de` und `https://laden.bringmove.de` eintragen, Apple-Rückkehradresse `https://app.bringmove.de/login`.
- Support-Konsole und Fingerabdruck bleiben unter `bringmove.de/console/`.

## Ausschalten
Beide Einstellungen löschen und **neu bauen lassen**. Danach gilt wieder `bringmove.de/app` und `/laden`.
