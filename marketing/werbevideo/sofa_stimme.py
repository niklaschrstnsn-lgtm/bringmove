#!/usr/bin/env python3
"""Kunden-Spot mit Sprecherstimme (9:16, ca. 28 s) – gleiche Technik wie spot2.py, Schnitt auf die Stimme gelegt.
Start: python3 marketing/werbevideo/sofa_stimme.py <clip.mp4> <stimme.mp3>   → export/bringmove-sofa-stimme.mp4

Die Zeiten passen zur ElevenLabs-Aufnahme vom 11.12.2026 (Stimme „Marcus“), Text:
  Neues Sofa gefunden? | Aber wie kommt es jetzt nach Hause? | Ganz einfach mit BringMove. |
  Mach ein Foto, stell deine Transportanfrage und erhalte Angebote von Fahrern aus deiner Nähe. |
  Du entscheidest, wer deinen Auftrag übernimmt. | Geprüfte Fahrer aus Darmstadt bringen deine Sachen zu dir. |
  Abgeholt. Gebracht. Fertig! | BringMove – bald in Darmstadt. Jetzt auf die Warteliste eintragen. bringmove Punkt D E.
Bei einer neuen Aufnahme PLAN/APP an die Sprechpausen anpassen (Stimme beginnt bei OFFSET Sekunden)."""
import sys
import spot2 as s
import stimme

OFFSET = 0.3  # Stimme setzt kurz nach dem ersten Bild ein

s.NAME = 'bringmove-sofa-stimme'
s.PLAN = [
    ('clip', 2.4, 0.2, [(['Neues Sofa', 'gefunden?'], 1, 0.15, 2.4)]),
    ('clip', 2.4, 4.5, [(['Aber wie kommt es', 'nach Hause?'], 1, 0.05, 2.4)]),
    ('clip', 2.15, 2.0, [(['Ganz einfach', 'mit BringMove'], 1, 0.1, 2.15)]),
    ('app', 8.35, None, []),
    ('clip', 3.45, 13.4, [(['Geprüfte Fahrer', 'aus Darmstadt'], 1, 0.1, 3.45)]),
    ('clip', 1.0, 16.85, [(['Abgeholt.'], 0, 0.05, 1.0)]),
    ('clip', 0.75, 21.2, [(['Gebracht.'], 0, 0.05, 0.75)]),
    ('clip', 0.85, 23.4, [(['Fertig.'], 0, 0.05, 0.85)]),
    ('end', 6.65, 25.0, []),
]
s.APP = [
    ('02-anfrage.png', '1', ['Foto machen,', 'Anfrage stellen'], 0.0, None),
    ('03-angebote.png', '2', ['Angebote von Fahrern', 'aus deiner Nähe'], 2.8, (0.5, 0.525, 5.6)),
    ('04-buchen.png', '3', ['Du entscheidest,', 'wer fährt'], 6.1, (0.5, 0.878, 7.4)),
]


stimme.use_voice(sys.argv[2], OFFSET)
s.build(sys.argv[1])
