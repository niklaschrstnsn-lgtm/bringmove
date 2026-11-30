# BringMove App

React Native / Expo SDK 58 mit Expo Router (Routen in `src/app/`).

```bash
npm install
npx expo start          # Expo Go, Simulator oder Browser ("w")
npm run lint && npm run typecheck
```

Das Backend muss laufen (siehe [README im Hauptordner](../README.md)). Die API-Adresse kommt aus `EXPO_PUBLIC_API_URL`, sonst aus `app.json → extra.apiUrl` (im Dev-Server automatisch die IP des Rechners).

| Ordner | Inhalt |
|---|---|
| `src/app/customer/` | Kundenbereich: Start (alle Auftragszustände), Anfrage-Assistent, Angebote, Auftrag, Übergabecode, Live-Standort, Verspätung, Bewertung, Registrierung abschließen |
| `src/app/driver/` | Fahrerbereich: Start (Prüfung, Online/Offline, Aufträge), Aufträge, Meine Fahrt, Angebot abgeben, Abholung/Übergabe mit Code + Fotos, Verspätung, Navigation, Fahrer werden, Live-Selfie |
| `src/app/*.tsx` | Gemeinsam: Login, Registrierung, Benachrichtigungen, Chat, Hilfe, Problem melden, Fall, Bewertungen, Einstellungen |
| `src/components/` | Design-System (Farben/Typo aus den Screens), Tab-Leiste, Karte |
| `src/lib/` | API-Client, Anmeldung & Push, Standort, Formatierung |
