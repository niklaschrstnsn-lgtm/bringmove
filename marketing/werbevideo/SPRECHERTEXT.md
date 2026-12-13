# Sprechertexte für die Meta-Werbung (Stand 13.12.2026)

Ziel: Leute auf **bringmove.de** auf die **Warteliste** bringen (App startet bald, nicht „jetzt“).

> **Seit 13.12.2026 bundesweite Warteliste** (Entscheidung Eigentümer): BringMove startet zuerst dort, wo sich die meisten
> eintragen. Neue Anzeigen nennen **keine Stadt** („bald in deiner Stadt/Region“). Fertige bundesweite Videos aus den
> vorhandenen Aufnahmen (ohne Neuaufnahme): `sofa_stimme.py … bundesweit` → `export/bringmove-sofa-bundesweit.mp4` (25,8 s),
> `fahrer_stimme.py … bundesweit` → `export/bringmove-fahrer-bundesweit.mp4` (21,8 s). Die Darmstadt-Fassungen darunter
> bleiben nur für Anzeigen, die auf Darmstadt zielen.
Die Texte sind auf die Schnitte der fertigen Videos abgestimmt (Zeiten in Sekunden). Leerzeile = kurze Pause.

## Kunden-Video `bringmove-sofa.mp4` (24 s)

| Zeit | Bild | Stimme |
|---|---|---|
| 0,0–4,5 | Sofa gefunden, Frage | Neues Sofa gefunden? Aber wie kommt es nach Hause? |
| 4,5–10,0 | App: Anfrage, Angebote, Buchen | Mach ein Foto, stell deine Anfrage – Fahrer schicken dir Angebote, und du wählst. |
| 10,0–11,5 | Fahrer | Geprüfte Fahrer aus Darmstadt. |
| 11,5–18,5 | Abgeholt / Gebracht / Fertig | Abgeholt. Gebracht. Fertig. |
| 18,5–24,0 | Schlussbild | BringMove – bald in Darmstadt. Trag dich jetzt ein: bringmove Punkt D E. |

Zum Einsprechen am Stück:
```
Neues Sofa gefunden? Aber wie kommt es nach Hause?

Mach ein Foto, stell deine Anfrage – Fahrer schicken dir Angebote, und du wählst.

Geprüfte Fahrer aus Darmstadt.

Abgeholt. <break time="1.2s" /> Gebracht. <break time="1.2s" /> Fertig.

BringMove – bald in Darmstadt. Trag dich jetzt ein: bringmove Punkt D E.
```

> **Aufnahme vom 11.12.2026 (ElevenLabs „Marcus“, v4)** hat einen etwas längeren Text (u. a. „Ganz einfach mit BringMove.“, „Du entscheidest, wer deinen Auftrag übernimmt.“, „Jetzt auf die Warteliste eintragen.“). Dafür gibt es den eigenen Schnitt `sofa_stimme.py` (28 s): `python3 marketing/werbevideo/sofa_stimme.py <clip.mp4> <stimme.mp3>` → `export/bringmove-sofa-stimme.mp4` (+ `-ohne-musik`).

## Fahrer-Video `bringmove-fahrer.mp4` (15 s)

| Zeit | Bild | Stimme |
|---|---|---|
| 0,0–2,0 | Fahrer mit Auto | Du hast ein großes Auto? |
| 2,0–3,5 | Fahrer | Fahr für BringMove in Darmstadt. |
| 3,5–9,5 | App: Aufträge, Preis, Verdienst | Aufträge in deiner Nähe, deinen Preis bestimmst du selbst – und das Geld kommt aufs Konto. |
| 9,5–15,0 | Schlussbild | Fahrer und Firmen gesucht. Jetzt vormerken: bringmove Punkt D E Schrägstrich Fahrer. |

Zum Einsprechen am Stück:
```
Du hast ein großes Auto? Fahr für BringMove in Darmstadt.

Aufträge in deiner Nähe, deinen Preis bestimmst du selbst – und das Geld kommt aufs Konto.

Fahrer und Firmen gesucht. Jetzt vormerken: bringmove Punkt D E Schrägstrich Fahrer.
```

> **Aufnahme vom 11.12.2026 (Fahrer, „Marcus“)**: eigener Schnitt `fahrer_stimme.py` (25 s) → `export/bringmove-fahrer-stimme.mp4`. Gemeinsame Mischung (Ducking, Stummschalten von Störgeräuschen) in `stimme.py`.

## Stimme
- Warm, freundlich, eher jung, Deutsch, „conversational“ – kein Marktschreier. Eine Stimme für beide Videos (Wiedererkennung).
- ElevenLabs: Modell Multilingual v2 (oder neuer), Stabilität ca. 50 %, Ähnlichkeit ca. 75 %, Stil 0–20 %, Tempo normal.
- „bringmove Punkt D E“ so schreiben, sonst liest die KI die Domain falsch. Klingt „BringMove“ deutsch („Bring-Mo-we“), als „Bring Muuv“ schreiben.
- Die Stimme wird ins Video gemischt, die Musik dabei leiser gezogen (Ducking).

## Anzeigentexte (Meta) – bundesweit (ab 13.12.2026)
**Kunden**
- Primärer Text: „Gekauft – aber kein Auto, das groß genug ist? 🛋️ Mit BringMove holen geprüfte Fahrer aus deiner Region dein Sofa, deinen Schrank oder deine Waschmaschine ab und bringen sie zu dir. Du bekommst Angebote und wählst selbst. Wir starten zuerst da, wo sich die meisten eintragen – trag dich jetzt unverbindlich mit deiner PLZ ein.“
- Überschrift: „Bald in deiner Stadt: BringMove“
- Beschreibung: „Unverbindlich auf die Warteliste“
- Knopf: „Registrieren“

**Fahrer & Firmen**
- Primärer Text: „Du hast einen Kombi oder Transporter? 🚐 Fahr mit BringMove: Aufträge in deiner Nähe, deinen Preis bestimmst du selbst, Auszahlung aufs Konto. Auch Transportunternehmen sind willkommen. Wir starten zuerst in den Regionen mit den meisten Eintragungen – jetzt unverbindlich vormerken.“
- Überschrift: „Fahrer & Firmen gesucht“
- Beschreibung: „Nebenverdienst mit deinem Auto“
- Knopf: „Registrieren“

**Zielgebiet:** Lieber 3–5 große Städte (jeweils + 20 km) als „ganz Deutschland“ – bei kleinem Budget verteilt sich sonst alles zu dünn. Je Stadt eigenen Link-Wert `utm_campaign`, dann zeigt die Konsole (Werbung, Gebiete & Nachfrage), wo es zieht.

## Anzeigentexte (Meta) – Darmstadt (bis 12.12.2026)
**Kunden**
- Primärer Text: „Gekauft – aber kein Auto, das groß genug ist? 🛋️ Mit BringMove holen geprüfte Fahrer aus Darmstadt dein Sofa, deinen Schrank oder deine Waschmaschine ab und bringen sie zu dir. Du bekommst Angebote und wählst selbst. Bald geht's los – trag dich jetzt unverbindlich auf die Warteliste ein.“
- Überschrift: „Bald in Darmstadt: BringMove“
- Beschreibung: „Unverbindlich auf die Warteliste“
- Knopf: „Registrieren“ (oder „Mehr dazu“)

**Fahrer & Firmen**
- Primärer Text: „Du hast einen Kombi oder Transporter? 🚐 Fahr für BringMove in Darmstadt: Aufträge in deiner Nähe, deinen Preis bestimmst du selbst, Auszahlung aufs Konto. Auch Transportunternehmen sind willkommen. Jetzt unverbindlich vormerken.“
- Überschrift: „Fahrer & Firmen in Darmstadt gesucht“
- Beschreibung: „Nebenverdienst mit deinem Auto“
- Knopf: „Registrieren“

## Kennzeichnung
Die Videos enthalten KI-Bilder (und ggf. eine KI-Stimme): bei Meta „KI-Info“ einschalten.
