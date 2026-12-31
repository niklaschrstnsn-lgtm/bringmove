---
name: bringmove-app
description: Regeln und Bausteine für die BringMove-App (Expo SDK 58, app/). Vor jeder Arbeit an Seiten, Design, Navigation, Formularen, Animationen, Push, Standort oder Kamera in app/ laden, ebenso bei Expo, EAS, Handy-App, App Store, Google Play, Testversion oder Screenshots der App. Ergänzt die offiziellen Expo-Skills und geht ihnen vor. Nicht für website/, backend/ oder die Support-Konsole.
---

# BringMove-App bauen

Eine Codebasis, drei Ausgaben: Web-App unter `/app` (läuft live), Browser-Demo (Backend im Browser), später iPhone- und Android-App. Jede Änderung muss in allen drei funktionieren.

**Vorrang:** Nachricht des Eigentümers → `CLAUDE.md` → dieser Skill → offizielle Expo-Skills. Dieser Skill erlaubt nichts Zusätzliches: kein Merge, kein Deploy, kein kostenpflichtiger Dienst und kein Store-Upload ohne sein ausdrückliches Ja.

## 1. Expo-Wissen richtig nutzen

SDK 58 ist neuer als das Trainingswissen, also nachsehen statt raten:

1. Expo-Verbindung, falls vorhanden: `search_documentation`, dann `read_documentation`.
2. Sonst die Typen in `app/node_modules/<paket>/build/*.d.ts`.
3. Pakete nur mit `cd app && EXPO_OFFLINE=1 npx expo install <paket>`. Vorher prüfen, ob es Web unterstützt.

Offizielle Skills (Plugin „expo“, falls aktiv):

| Aufgabe | Skill |
|---|---|
| Bewegung, Gesten | `expo-animation` |
| Laden, Fehler, Zwischenspeicher | `expo-data-fetching` |
| Routen, Fenster, Links | `expo-router` |
| Testversion, Stores | `eas-app-stores`, `eas-update` |
| SDK-Wechsel | `expo-upgrade` |

**Diese offiziellen Ratschläge gelten hier nicht:**

| Dort empfohlen | Bei BringMove |
|---|---|
| `@expo/ui`, NativeTabs, große native Titel | eigene Bausteine aus `ui.tsx` und eigene `TabBar.tsx`, sonst sehen Web und Handy verschieden aus |
| Systemfarben, Dunkelmodus | feste Farben `C`, nur heller Modus |
| neuer Ordner `src/theme/`, Tailwind | es gibt genau ein Theme: `src/lib/theme.ts` |
| Dateinamen in kebab-case, Umbau der Ordner | vorhandene Namen und Ordner behalten |
| SF Symbols | `Glyph`/`Icon` aus `components/Icon.tsx` |
| `expo-dom`, App neu aufsetzen | die App ist schon React Native, nichts davon nötig |

## 2. Bausteine

Alles aus `app/src/components/ui.tsx`, bevor etwas Neues entsteht:

- **Seite:** `Screen` (Kopf, Inhalt, Fußknopf, sichere Ränder, Tastatur, höchstens 720 breit), `HeaderSub`, `HeaderMain`, `StepTitle`, `SectionHeader`
- **Inhalt:** `T`, `H1`, `Card`, `Row`, `List`, `Lines`, `Info`, `Chip`, `Avatar`, `Empty`, `Loading`, `ErrorText`
- **Eingabe:** `Button`, `LinkBtn`, `Field`, `Select`, `Check`, `RadioList`, `TileChoice`, `ChoiceChips`, `Segmented`, `Toggle`, `CodeInput`, `Sheet`
- **Eigene Dateien:** PLZ `ZipField.tsx`, Fotos `lib/photos.ts` + `PhotoEditor.tsx`, Verlauf `Fade.tsx`, offline/laden `LoadState.tsx`, Karten `RadiusMap.tsx`/`LiveMap.tsx`

Farben `C`, Schriften `F`, Rundungen `R` aus `lib/theme.ts`. Keine neuen Hex-Werte in Seiten.

## 3. So sieht eine gute Seite aus

- **Eine Aufgabe je Seite**, ein Hauptknopf im `footer`. Zweitwichtiges als `LinkBtn`.
- **Ruhig:** Titel 20–24, keine Schatten, keine Illustrationen, wenige Kästen. Nicht alles in eine Karte packen, `Lines` oder `List` reicht oft.
- **Vier Zustände:** lädt, Fehler mit „Erneut versuchen“, leer mit nächstem Schritt, Inhalt. „Leer“ nie zeigen, solange noch geladen wird.
- **Formulare:** Der Knopf bleibt aktiv und nennt fehlende Angaben. Eingaben gehen bei Fehlern nie verloren. Passende Tastatur setzen (`keyboardType`, `autoComplete`, `textContentType`).
- **Antippen:** mindestens 44 × 44, `accessibilityRole="button"`, bei reinen Symbolen `accessibilityLabel`, Auswahl mit `aria-checked`.
- **Text:** Deutsch, „du“, „Kurier“, kurze Sätze. Lange Namen, große Schrift und 360 px Breite dürfen nichts abschneiden.
- **Preise** nur über `useFees()`, nie eigene Beträge oder Prozente in Texte schreiben.

## 4. Technische Fallen

- React Compiler: keine Komponenten im Render, kein `Date.now()` im Render (`useNow()`), Animationswerte per `useState(() => new Animated.Value(0))[0]`.
- `window`, `document`, `navigator`, `localStorage` nur hinter `Platform.OS === 'web'` und mit Weg fürs Handy. Speichern über `storage` in `lib/api.ts`. Für ganz andere Umsetzungen `Datei.web.tsx` neben `Datei.tsx` (Beispiel `StartVideo`).
- Fenster mit Abdunklung nur mit `Sheet`, nie `animationType="slide"`. Keine neuen Fenster, die von selbst aufgehen.
- Bestehende Bewegung nutzt `Animated` und `anim.tsx`. Reanimated nur für Gesten, die damit nicht sauber gehen. Bewegung kurz (150–300 ms), „Bewegung reduzieren“ beachten.
- Lange, wachsende Listen mit `FlatList` statt `ScrollView` mit `map`. Dann `Screen scroll={false}`, nie zwei Scroller ineinander.
- Vibration (`expo-haptics`) nur bei echten Ereignissen wie Übergabe oder Erfolg, immer mit `.catch(() => {})`.
- Rechte (Kamera, Standort, Mitteilungen) erst nach einem Tipp abfragen und erklären. Ablehnen darf keinen Auftrag blockieren.
- **Standort:** nur je Auftrag, nur unterwegs, nur mit Einwilligung (`lib/location.ts`). Standort im Hintergrund braucht eine Entscheidung des Eigentümers, eine neue Fassung von `SHARE_CONSENT` und angepassten Datenschutz. Nicht nebenbei einschalten.

## 5. Prüfen

```bash
cd app && npm run lint && npm run typecheck
cd app && EXPO_OFFLINE=1 npx expo export -p ios -p android --output-dir <temporärer Ordner>  # etwa 1 Minute
node demo/build.mjs                                                       # im Hauptordner
cd e2e && E2E_SKIP_BUILD=1 npx playwright test --trace off --workers=3    # Klicktests
```

Danach Screenshots der geänderten Seiten bei 360 und 390 px ansehen, dazu Computerbreite: abgeschnittener Text, Knopf hinter der Leiste, Abstand zur Gestenleiste, Tastatur, leere und fehlerhafte Zustände.

Der Handy-Export beweist nur, dass die App sich bauen lässt. „Läuft auf dem Handy“ erst sagen, wenn sie auf einem Gerät oder Simulator bedient wurde.

## 6. Weg zur Handy-App

Stand 24.12.2026: Der Export für iPhone und Android baut ohne Fehler. Die App lief noch nie auf einem echten Gerät, es gibt kein `eas.json`, `extra.eas.projectId` ist leer.

Bekannte Lücken vor der ersten Testversion:

- `extra.apiUrl` zeigt auf `localhost`: im Build-Profil `EXPO_PUBLIC_API_URL=https://bringmove.de` setzen.
- Kopieren geht nur im Browser: `customer/requested.tsx`, `local/index.tsx`, Ersatzweg in `customer/order/[id].tsx` → `expo-clipboard`.
- Google- und Apple-Anmeldung gibt es nur im Web (`GoogleButton.tsx`, `AppleButton.tsx`).
- Push braucht die Projekt-ID, auf Android zusätzlich Firebase-Zugangsdaten. Fotos in iPhone-Mitteilungen brauchen eine Erweiterung.
- Datenauskunft (`privacy.tsx`) wird auf dem Handy nur als Text geteilt, nicht als Datei.
- `LAUNCH_MODE=waitlist` sperrt nur `/app` im Web. Vor einer Weitergabe klären, wer die Handy-App nutzen darf.

Reihenfolge: Lücken schließen → Android-Testversion (`distribution: internal`, APK per Link) → Test auf dem Handy des Eigentümers → iPhone über TestFlight → Stores. Konten legt der Eigentümer selbst an (`HUMAN_TASKS.md` H-05). Vor jedem EAS-Build und jedem Cloud-Simulator nennen, was es verbraucht, und sein Ja abwarten. Schlüssel nie in Chat oder Repo.
