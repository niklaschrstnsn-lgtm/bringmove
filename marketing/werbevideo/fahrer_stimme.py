#!/usr/bin/env python3
"""Fahrer-Spot mit Sprecherstimme (9:16, ca. 25 s) – gleiche Technik wie spot2.py, Schnitt auf die Stimme gelegt.
Start: python3 marketing/werbevideo/fahrer_stimme.py <clip.mp4> <stimme.mp3>   → export/bringmove-fahrer-stimme.mp4

Die Zeiten passen zur ElevenLabs-Aufnahme vom 11.12.2026 (Stimme „Marcus“), Text:
  Du hast ein Auto und möchtest damit Geld verdienen? | Dann fahr für BringMove in Darmstadt. |
  Finde Transportaufträge in deiner Nähe, gib dein eigenes Angebot ab und entscheide selbst, welche Aufträge du annimmst. |
  Du bestimmst deinen Preis. | BringMove verbindet Kunden, Fahrer und Transportunternehmen. |
  Jetzt als Fahrer oder Unternehmen vormerken lassen auf bringmove.de. | BringMove – bald in Darmstadt.
Bei einer neuen Aufnahme PLAN/APP an die Sprechpausen anpassen (Stimme beginnt bei OFFSET Sekunden).

Bundesweite Fassung (ohne „Darmstadt“, gleiche Aufnahme): drittes Argument `bundesweit`
→ export/bringmove-fahrer-bundesweit.mp4. Herausgenommen werden „Dann fahr für BringMove in Darmstadt.“ und
das Schluss-„BringMove – bald in Darmstadt.“ – die Stimme endet mit „… vormerken lassen auf bringmove.de“."""
import sys
import spot2 as s
import stimme

OFFSET = 0.3

s.NAME = 'bringmove-fahrer-stimme'
s.NOTE = 'Beispielansicht'
s.END = ('Fahrer & Firmen gesucht.', 'Bald in Darmstadt – jetzt vormerken:', 'bringmove.de/fahrer')
s.PLAN = [
    ('clip', 2.9, 13.4, [(['Mit deinem Auto', 'Geld verdienen?'], 1, 0.1, 2.9)]),
    ('clip', 2.7, 18.0, [(['Fahr für BringMove', 'in Darmstadt'], 1, 0.1, 2.7)]),
    ('app', 8.55, None, []),
    ('clip', 3.75, 21.0, [(['BringMove verbindet', 'Kunden & Fahrer'], 1, 0.1, 3.75)]),
    ('end', 7.4, 15.5, []),
]
s.APP = [
    ('11-fahrer-auftraege.png', '1', ['Aufträge in', 'deiner Nähe'], 0.0, (0.5, 0.48, 2.0)),
    ('12-fahrer-angebot.png', '2', ['Gib dein eigenes', 'Angebot ab'], 2.4, None),
    ('13-verdienst.png', '3', ['Du bestimmst', 'deinen Preis'], 6.9, None),
]

# 17,63–17,9 s in der Aufnahme: kurzes Störgeräusch zwischen zwei Sätzen
MUTE, CUT = [(17.58, 17.98)], ()
if sys.argv[3:] == ['bundesweit']:
    # Zeiten in der Aufnahme: zweiter Satz 2,85–5,32 s (wird geschnitten), Schluss ab 22,3 s (stumm)
    MUTE, CUT = MUTE + [(22.3, 30.0)], [(2.85, 5.32)]
    s.NAME = 'bringmove-fahrer-bundesweit'
    s.END = ('Fahrer & Firmen gesucht.', 'Bald in deiner Region – jetzt vormerken:', 'bringmove.de/fahrer')
    s.PLAN = [
        ('clip', 3.13, 13.4, [(['Mit deinem Auto', 'Geld verdienen?'], 1, 0.1, 3.13)]),
        s.PLAN[2], s.PLAN[3],
        ('end', 6.4, 15.5, []),
    ]

stimme.use_voice(sys.argv[2], OFFSET, mute=MUTE, cut=CUT)
s.build(sys.argv[1])
