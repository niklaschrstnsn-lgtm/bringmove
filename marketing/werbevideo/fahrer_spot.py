#!/usr/bin/env python3
"""Werbespot für Fahrer und Transportunternehmen (9:16, ca. 15 s) – gleiche Technik wie spot2.py.
Start: python3 marketing/werbevideo/fahrer_spot.py <clip.mp4>   → export/bringmove-fahrer.mp4"""
import sys
import spot2 as s

s.NAME = 'bringmove-fahrer'
s.NOTE = 'Beispielansicht'
s.END = ('Fahrer & Firmen gesucht.', 'Bald in Darmstadt – jetzt vormerken:', 'bringmove.de/fahrer')
s.PLAN = [
    ('clip', 2.0, 13.4, [(['Du hast ein', 'großes Auto?'], 1, 0.1, 2.0)]),
    ('clip', 1.5, 15.4, [(['Fahr für BringMove', 'in Darmstadt'], 1, 0.0, 1.5)]),
    ('app', 6.0, None, []),
    ('end', 5.5, 15.5, []),
]
s.APP = [
    ('11-fahrer-auftraege.png', '1', ['Aufträge in', 'deiner Nähe'], 0.0, (0.5, 0.48, 1.3)),
    ('12-fahrer-angebot.png', '2', ['Du bestimmst', 'deinen Preis'], 1.6, None),
    ('13-verdienst.png', '3', ['Auszahlung', 'aufs Konto'], 4.0, None),
]
s.build(sys.argv[1])
