# BringMove-KI: Anfragen an die Anbieter (D-8)

**Stand:** 19.12.2026, Fassung 6. Entwurf zur Prüfung durch den Eigentümer, abgestimmt mit `KI_TESTKATALOG.md`.

**Was hier nicht passiert:**
- Nichts davon ist versendet.
- Kein Anbieter wurde kontaktiert, es gibt keine Konten und keine Schlüssel.
- Nur der Eigentümer darf über einen Versand entscheiden und ihn freigeben.

**Absender:** die öffentliche Adresse **bringmove@gmail.com**, nie die private E-Mail-Adresse.

**Inhalt:**
- **Abschnitt 1:** gemeinsamer Fragenkatalog auf Deutsch, damit du siehst, was gefragt wird. Fragen 0 bis 35, in allen drei Anfragen gleich nummeriert.
- **Abschnitt 2:** gemeinsamer Text zu BringMove und zum Datenschutz, auf Englisch. Er ist in jede Anfrage wortgleich schon eingefügt.
- **Abschnitte 3 bis 5:** je Anbieter ein Text auf Englisch zum Versenden, an **Mistral**, **OpenAI** und **AWS (Amazon Bedrock mit Claude)**. Die drei Anbieter antworten auf Englisch in der Regel schneller und genauer (E).
- **Abschnitt 6:** Tabelle für die Antworten.

**Hinweise vor dem Versand:**
- **Kontaktwege prüfen.** Keiner der genannten Kontaktwege (Adressen, Formulare) ist verifiziert. Sie stammen aus Suchauszügen; die Herstellerseiten waren aus meiner Arbeitsumgebung gesperrt (❓).
- **Anbieterangaben vor dem Versand selbst gegen die aktuellen Herstellerseiten prüfen.** Das gilt besonders für AWS: Modellkarten, Profil-IDs und Regionen; sie können sich ändern und gelten nicht dauerhaft. Ich konnte die AWS-Dokumentation nicht öffnen. Alle Angaben dazu sind in den Texten als **unser Verständnis** formuliert und werden zur Bestätigung erfragt.
- **Platzhalter ausfüllen:** `[Vor- und Nachname]`, `[Anschrift laut Impressum]`.
- **Mengen sind Schätzungen.** Die Anfragen nennen die Mengen aus dem Kostenvergleich (Annahme A) ausdrücklich als Schätzung. Umsätze oder Nutzerzahlen nennen wir nicht.
- **Ohne Verpflichtung.** Die Anfragen sagen nichts zu (kein Vertrag, kein Mindestumsatz). Sie bitten nur um Auskunft.
- **Konflikt offengelegt:** Die Fragen hat Claude (Anthropic) vorbereitet. Anthropic ist über AWS selbst Kandidat. Die Fragen sind deshalb für alle drei gleich aufgebaut.

---

## 1. Gemeinsamer Fragenkatalog (Deutsch, zur Prüfung)

**A. Zugang**
0. Ist der EU-Zugang für ein kleines deutsches Einzelunternehmen **vor dem Marktstart** verfügbar? Gibt es Mindestumsätze, Enterprise-Verträge oder andere besondere Voraussetzungen? Ist Zero Data Retention bzw. eine eingeschränkte Missbrauchsprüfung Voraussetzung? Können wir mit nutzungsabhängiger Abrechnung (Pay-as-you-go) beginnen?

**B. Verarbeitung in der EU bzw. im EWR**
1. Wo genau (Länder, Rechenzentren bzw. Regionen) werden unsere **Kundeninhalte** (Eingaben und Antworten) **verarbeitet** und **gespeichert**? Das schließt Protokolle, Missbrauchsprüfung, Zwischenspeicher (Cache) und Sicherungen ein.
2. Gibt es Fälle, in denen Kundeninhalte die EU bzw. den EWR trotzdem verlassen? Zum Beispiel Ausfallumschaltung, Missbrauchsprüfung, Support, Telemetrie oder bestimmte Funktionen.
3. Wo werden **Systemdaten** verarbeitet und gespeichert? Gemeint sind Nutzungs- und Abrechnungsdaten, Supportinformationen, Metadaten und Kontodaten.
4. Wo ist die EU-Verarbeitung **vertraglich** zugesagt (Dokument und Abschnitt), und gilt das für die Modelle, die wir nutzen wollen?

**C. AVV (Auftragsverarbeitung nach Art. 28 DSGVO)**
5. Welcher AVV gilt für die Programmierschnittstelle (API), in welcher Fassung, und wie schließen wir ihn ab?
6. Wie werden Übermittlungen in Drittländer abgesichert? Welche Mechanismen gelten **tatsächlich** (z. B. Angemessenheitsbeschluss, soweit einschlägig auch der EU-US-Datenschutzrahmen, Standardvertragsklauseln, andere)? Welche Informationen stellt ihr für eine Bewertung der Übermittlungsrisiken (Transfer Impact Assessment) bereit?
7. Freitexte können **unbeabsichtigt** besondere Kategorien nach Art. 9 DSGVO enthalten, etwa Gesundheitsangaben, auch wenn wir sie vorher herausfiltern wollen. Ist das nach euren Bedingungen zulässig? Welche zusätzlichen Bedingungen oder Empfehlungen gibt es?

**D. Unterauftragnehmer**
8. Liste der Unterauftragnehmer mit Sitz, Verarbeitungsort und Zweck, speziell für die API mit EU-Verarbeitung.
9. Wie werden wir über neue Unterauftragnehmer informiert, und wie können wir widersprechen?

**E. Speicherung und Löschung**
10. Wie lange werden Eingaben, Antworten und Metadaten standardmäßig gespeichert?
11. Unter welchen Bedingungen bekommt ein kleines Unternehmen eine Null-Speicherung (Zero Data Retention) bzw. eine eingeschränkte Missbrauchsprüfung? Welche Funktionen sind ausgenommen?
12. Wie wird auf Anfrage gelöscht, auch aus Sicherungen, und in welcher Frist?

**F. Modelltraining**
13. Werden API-Daten (Eingaben, Antworten, Feedback) zum Training oder zur Verbesserung von Modellen genutzt? Ist das standardmäßig aus? Wo ist das vertraglich geregelt?
14. Prüfen Menschen Inhalte, etwa zur Missbrauchsprüfung? Wenn ja, wer und von wo aus?

**G. Support- und Drittlandzugriffe**
15. Wer (Mitarbeitende, Dienstleister) kann auf **Kundeninhalte** und auf **Systemdaten** zugreifen, aus welchen Ländern, unter welchen Bedingungen, und wird das protokolliert?
16. Wie geht ihr mit Herausgabeverlangen von Behörden außerhalb der EU um (z. B. nach US-Recht)? Wann werden Kunden informiert, und wann verhindern gesetzliche Verbote (z. B. Geheimhaltungsanordnungen) eine Benachrichtigung? Gibt es einen Transparenzbericht?

**H. Preise**
17. Preise je 1 Million Tokens (Eingabe, zwischengespeicherte Eingabe, Ausgabe) **je exakter API-Modell-ID und je Verarbeitungsart**, mit EU-Verarbeitung. Gemeint sind die empfohlenen Modelle (Frage 26) und die aktuell angebotenen kostengünstigen und leistungsfähigeren Kandidaten, so dass sie vergleichbar sind. **Mit allen Aufschlägen und Zusatzkosten:** regionale Aufschläge, Mindestgebühren, Kosten für Datenschutzoptionen (z. B. Null-Speicherung). Bei AWS getrennt für **EU-Einzelregion**, **EU-Geographic-Profil** und **Global-Profil**; das Global-Profil nur als Preisvergleich, nie für personenbezogene Daten oder Testdaten.
18. Gibt es Mindestumsätze, Grundgebühren oder Vertragslaufzeiten für die EU-Verarbeitung?
19. Gibt es Stapelverarbeitung (Batch) und Zwischenspeicherung (Caching) auch mit EU-Verarbeitung, und zu welchem Preis?
20. Ist eine Rechnung in Euro möglich, und wie wird die Umsatzsteuer behandelt (Reverse-Charge)?

**I. Verfügbarkeit**
21. Gibt es eine Verfügbarkeitszusage (SLA) für den EU-Zugang und die genannten Modelle? Falls ja, welche?
22. Welche Nutzungsgrenzen (Anfragen und Tokens pro Minute) gelten für neue Konten im EU-Zugang, und wie werden sie erhöht?
23. Mit welchem Vorlauf werden Modelle abgekündigt?

**J. Technik und Modellauswahl**
24. Welche Funktionen sind mit EU-Verarbeitung **nicht** verfügbar oder heben sie auf? Zum Beispiel Werkzeugaufrufe, strukturierte JSON-Ausgabe, Streaming, Dateien, Websuche, Batch, Caching.
25. Größte Eingabelänge (Kontext) und Ausgabelänge der Modelle im EU-Zugang.
26. Welche Modelle (exakte API-IDs) empfehlt ihr für unseren Fall, je einen **kostengünstigen** und einen **leistungsfähigeren** Kandidaten? Kriterien sind deutsche Dialoge, strukturierte Werkzeugaufrufe, mehrstufige Planung und EU-Verarbeitung.

**K. Sicherheit**
27. Welche Zertifikate gelten für den EU-Zugang (z. B. ISO 27001, SOC 2, BSI C5)? Wie wird im Ruhezustand und bei der Übertragung verschlüsselt?
28. Innerhalb welcher Frist werden Kunden bei Datenschutzvorfällen informiert?

**L. Test**
29. Können wir einen Test **nur mit erfundenen Testdaten** im EU-Zugang **unter den regulären API-Nutzungsbedingungen** durchführen, bevor gegebenenfalls ein zusätzlicher AVV oder ein gesonderter Unternehmensvertrag geschlossen wird? Braucht es für einen solchen Test bereits einen AVV?
30. Lässt sich im Konto ein **hartes Ausgabenlimit** einstellen, das weitere Aufrufe stoppt?

**M. Abgebrochene Aufrufe und Wiederholungen**
31. Werden Modellaufrufe **abgerechnet**, die abgebrochen werden oder in eine Zeitüberschreitung laufen (z. B. Verbindungsabbruch, Abbruch durch uns, Fehler 429 oder 5xx)? Wenn ja: Werden nur die bis zum Abbruch erzeugten Tokens oder die vollständige Antwort berechnet, und wird der Verbrauch solcher Aufrufe in der Antwort oder in der Nutzungsübersicht ausgewiesen?
32. Gibt es für normale Modellaufrufe eine **Idempotenz** (z. B. einen Idempotenzschlüssel im Request), sodass eine Wiederholung derselben Anfrage nach einer Zeitüberschreitung weder doppelt verarbeitet noch doppelt abgerechnet wird? Wenn ja: Wie lange gilt der Schlüssel, und ist das in Dokumentation oder Vertrag zugesagt? Wenn nein: Welches Vorgehen empfehlt ihr für sichere Wiederholungen?

**N. Kostenkontrolle und Modellversionen**
33. Gibt es für den EU-Zugang eine **zuverlässige Möglichkeit, die Eingabe-Tokens vor dem eigentlichen Modellaufruf zu zählen**, etwa einen offiziellen Tokenizer oder eine dokumentierte Schnittstelle? Gilt sie für die empfohlenen Modelle (Frage 26)? Welche Einschränkungen gibt es, und wie stark kann die Vorabzählung von der tatsächlichen Abrechnung abweichen, zum Beispiel durch Systemanweisungen, Werkzeugdefinitionen, Bilder oder intern hinzugefügte Tokens?
34. Lässt sich für **jeden Aufruf eine maximale Zahl an Ausgabe-Tokens** festlegen? Begrenzt diese Einstellung **sämtliche abrechenbaren Ausgabe-Tokens**, und werden nur tatsächlich erzeugte Tokens abgerechnet? Falls ein Modell intern Denk- bzw. Begründungs-Tokens erzeugt (Reasoning, Extended Thinking): Werden diese zusätzlich berechnet, und liegen sie innerhalb oder außerhalb dieser Grenze? Können Werkzeugaufrufe oder Streaming zusätzliche abrechenbare Tokens verursachen? Gibt es technische Ausnahmen, in denen die eingestellte Grenze überschritten werden kann?
35. Bezeichnen die Modell-IDs **feste Modellversionen** oder **veränderliche Aliase**, die auf neuere Versionen zeigen können? Wie und mit welchem Vorlauf werden Änderungen angekündigt? Kann eine bestimmte Version für einen festgelegten Zeitraum beibehalten werden, und wie lange?

---

## 2. Gemeinsamer Einleitungstext (Englisch, in jeder Anfrage wortgleich eingefügt)

> BringMove is a small company based in Germany (sole proprietorship, pre-launch). We are building a platform for transport bookings, a second-hand marketplace and local services such as furniture assembly. We are evaluating language models for an assistant that helps users fill in booking drafts, write listing texts and prepare support replies. In this first phase the assistant only prepares: it does not book, pay, refund, pay out or suspend accounts, and it never sends messages itself. Messages to other people are drafts that the user releases individually. The only planned exception is a small set of fixed standard follow-up questions defined by BringMove (without commitments, prices or payments): our application, not the model, may send such a question only if the user has explicitly allowed that specific template in advance, and the user can revoke this permission at any time. This is not a general permission to send messages. There are no automated decisions with legal effect (Art. 22 GDPR).
>
> **Personal data.** Prompts may contain personal data such as names, postcodes and free-text chat messages. Users may unintentionally include phone numbers, e-mail addresses, full addresses, bank details (IBAN) or sensitive information, including health-related remarks (special categories under Art. 9 GDPR). We plan a local filter that detects such details and removes them or replaces them with neutral placeholders **before** any request is sent to a model provider, as far as they are not needed for the task. This filter is **not yet implemented or validated**, so we cannot currently rule out that such data occasionally reaches the model. Any evaluation before a contract would use **synthetic test data only**.
>
> **Volume.** Our own rough estimate for the first year is 100 to 10,000 assistant conversations per month. This is an estimate only, not a commitment.
>
> We have not made a provider decision. The numbered questions below follow the same numbering in our enquiries to all providers we are evaluating.

---

## 3. Anfrage an Mistral AI

**Kontaktweg (nicht verifiziert, vor dem Versand prüfen):**
- Datenschutzfragen: `privacy@mistral.ai`. Die Adresse stammt aus einem Suchauszug der Mistral-Hilfe (🏷).
- Preis- und Zugangsfragen: Vertriebsformular auf mistral.ai (❓).

**Was wir hier zusätzlich klären wollen:**
1. **EU-Speicherung und Aufschlag:** Die Mistral-Seiten sagen, Daten lägen standardmäßig in der EU, und der EU-Endpunkt koste 10 % Aufschlag. Beides wird **zur Bestätigung** erfragt, nicht als Tatsache vorausgesetzt. Ebenso, was der EU-Endpunkt **zusätzlich** zusichert.
2. **„Anonymous improvement data“:** Bedeutung des Schalters und Verhältnis zu den Feedback-Regeln in den Nutzungsbedingungen.
3. **Null-Speicherung:** Kriterien für kleine Kunden mit nutzungsabhängiger Abrechnung.
4. **Preise:** Für Large 4 nennen Mistral-Seiten zwei verschiedene Preise. Wir bitten um die aktuellen Preise mit exakten API-Modell-IDs, und zwar für die von Mistral empfohlenen Modelle und für die aktuell angebotenen kostengünstigen und leistungsfähigeren Kandidaten, mit allen Aufschlägen und Zusatzkosten.
5. **Zugang:** Frage 0.

**Betreff:** Request for information – EU inference via api.eu.mistral.ai (BringMove, Germany)

> Dear Mistral AI team,
>
> BringMove is a small company based in Germany (sole proprietorship, pre-launch). We are building a platform for transport bookings, a second-hand marketplace and local services such as furniture assembly. We are evaluating language models for an assistant that helps users fill in booking drafts, write listing texts and prepare support replies. In this first phase the assistant only prepares: it does not book, pay, refund, pay out or suspend accounts, and it never sends messages itself. Messages to other people are drafts that the user releases individually. The only planned exception is a small set of fixed standard follow-up questions defined by BringMove (without commitments, prices or payments): our application, not the model, may send such a question only if the user has explicitly allowed that specific template in advance, and the user can revoke this permission at any time. This is not a general permission to send messages. There are no automated decisions with legal effect (Art. 22 GDPR).
>
> **Personal data.** Prompts may contain personal data such as names, postcodes and free-text chat messages. Users may unintentionally include phone numbers, e-mail addresses, full addresses, bank details (IBAN) or sensitive information, including health-related remarks (special categories under Art. 9 GDPR). We plan a local filter that detects such details and removes them or replaces them with neutral placeholders **before** any request is sent to a model provider, as far as they are not needed for the task. This filter is **not yet implemented or validated**, so we cannot currently rule out that such data occasionally reaches the model. Any evaluation before a contract would use **synthetic test data only**.
>
> **Volume.** Our own rough estimate for the first year is 100 to 10,000 assistant conversations per month. This is an estimate only, not a commitment.
>
> We have not made a provider decision. The numbered questions below follow the same numbering in our enquiries to all providers we are evaluating.
>
> We are considering the **API with EU inference (api.eu.mistral.ai)**. Our understanding from your public pages, which we would like you to confirm or correct, is: (a) data is hosted in the EU by default, (b) some features may transfer data outside the EU via sub-processors, and (c) the EU endpoint carries a regional surcharge of about 10%.
>
> **Access**
> 0. Is EU inference available to a small German sole proprietorship before market launch? Are there minimum commitments, enterprise agreements or other prerequisites? Are Zero Data Retention or restricted abuse monitoring prerequisites? Can we start on pay-as-you-go?
>
> **EU processing**
> 1. In which countries and data centres is customer content (prompts and outputs) processed and stored when using the EU endpoint, including abuse-monitoring logs, caches and backups? Your documentation mentions capacity in data centres in **EU and EFTA countries** for the EU endpoint. Please list the specific countries in which inference may take place, and confirm whether processing in **Switzerland** (EFTA, but neither EU nor EEA) is possible. Can processing be limited to the EU/EEA?
> 2. Are there any cases in which customer content leaves the EU/EEA when using the EU endpoint (failover, abuse monitoring, support, telemetry, specific features)? Which features transfer data outside the EU/EEA, and can they be disabled for a pay-as-you-go organisation?
> 3. Where are system data (usage and billing data, support information, metadata, account data) processed and stored?
> 4. What exactly does the EU endpoint guarantee **in addition** to default EU hosting, for example processing location, failover or sub-processors? Where is EU processing committed contractually, and does this apply to the models we would use?
>
> **Data processing agreement**
> 5. Which DPA applies to API customers, in which version, and how is it concluded?
> 6. Which transfer mechanisms actually apply to transfers outside the EU/EEA (for example an adequacy decision, including the EU-U.S. Data Privacy Framework where relevant, Standard Contractual Clauses, or others)? Can you provide information for a transfer impact assessment (TIA)?
> 7. As described above, free text may unintentionally contain special categories of data despite our filtering. Is this permitted under your terms, and are there additional conditions or recommendations?
>
> **Sub-processors**
> 8. Please share the current list of sub-processors (entity, location, purpose) relevant to the API with EU inference.
> 9. How are customers notified of changes, and how can they object?
>
> **Retention and deletion**
> 10. What is the default retention period for prompts, outputs and metadata (our understanding is 30 days for abuse monitoring)?
> 11. What are the criteria for approving Zero Data Retention for a small pay-as-you-go customer, and which endpoints or features are excluded?
> 12. How and within what timeframe is data deleted on request, including backups?
>
> **Model training**
> 13. Your API pages state that API data is not used for training. What exactly does the "Anonymous improvement data" setting (if this setting still exists) cover, what is its default, and how does it relate to the feedback provisions in your Terms of Use? Where is the exclusion from training committed contractually?
> 14. Do humans review content (e.g. for abuse monitoring)? If so, who and from which countries?
>
> **Support and third-country access**
> 15. Who can access customer content and system data (staff, sub-processors), from which countries, under which conditions, and is access logged?
> 16. How do you handle requests from non-EU authorities for customer data? When are customers notified, and when do legal prohibitions (e.g. gag orders) prevent notification? Is there a transparency report?
>
> **Pricing**
> 17. Current prices per 1M tokens (input, cached input, output) on the EU endpoint for each **exact API model ID** you would recommend under question 26, and for the currently offered cost-efficient and more capable models, so that they can be compared. Please include **all surcharges and additional costs** (regional surcharge, minimum fees, any extra cost for data protection options such as Zero Data Retention). We have seen two different published prices for Mistral Large 4 and would like to confirm the current one with its exact API model ID. In particular, what is the price of Mistral Large 4 **on the EU endpoint**? We understand Mistral Large 4 is currently in **public preview**: does the preview end, and if so when, and would prices or availability change at that point?
> 18. Are there minimum commitments or fees for EU inference?
> 19. Are batch processing and prompt caching available on the EU endpoint, and at what price?
> 20. Can invoices be issued in EUR, and how is VAT handled (reverse charge)?
>
> **Availability**
> 21. Is there an SLA for the EU endpoint and these models?
> 22. What rate limits apply to new organisations on the EU endpoint, and how can they be raised?
> 23. What notice period applies to model deprecations?
>
> **Technical aspects and model choice**
> 24. Are any features unavailable on the EU endpoint or do any of them break EU-only processing (tool/function calling, structured JSON output, streaming, files, batch, caching)?
> 25. Maximum context and output length of the recommended models on the EU endpoint.
> 26. Which models (exact API IDs) would you recommend for our use case, one cost-efficient and one more capable candidate, considering German-language dialogue, structured tool calls, multi-step planning and EU processing?
>
> **Security**
> 27. Which certifications cover the EU API (e.g. ISO 27001, SOC 2, BSI C5), and how is data encrypted at rest and in transit?
> 28. Within what timeframe do you notify customers of a personal data breach?
>
> **Evaluation**
> 29. Can we run an evaluation with synthetic test data only on the EU endpoint **under your standard API terms**, before concluding any additional DPA or separate enterprise agreement? Is a DPA required for such an evaluation?
> 30. Can a hard spending limit be set on the account that stops further requests?
>
> **Aborted requests and retries**
> 31. Are model requests **billed** if they are aborted or time out (e.g. dropped connection, cancelled by us, HTTP 429 or 5xx)? If so, are only the tokens generated up to the abort billed, or the full response, and is the usage of such requests reported in the response or in the usage dashboard?
> 32. Is there **idempotency** for normal model requests on the EU endpoint (e.g. an idempotency key in the request), so that retrying the same request after a timeout is neither processed nor billed twice? If so, how long is the key valid, and is this stated in your documentation or contract? If not, what approach do you recommend for safe retries?
>
> **Cost control and model versions**
> 33. Is there a **reliable way to count input tokens before the actual model request** on the EU endpoint, for example an official tokenizer or a documented endpoint? Does it apply to the models you recommend under question 26? What limitations exist, and how far can such a count differ from the billed input tokens, for example because of system prompts, tool definitions, images or tokens added on your side?
> 34. Can a **maximum number of output tokens** be set for every request on the EU endpoint? Does this setting limit **all billable output tokens**, and are only the tokens actually generated billed? If a model generates internal reasoning or extended-thinking tokens, are these billed in addition, and do they count within or outside this limit? Can tool calls or streaming cause additional billable tokens? Are there any technical exceptions in which the configured limit can be exceeded?
> 35. Do the model IDs refer to **fixed model versions** or to **aliases** that may point to newer versions over time? How and with what notice are such changes announced? Can we keep a specific version for a defined period, and for how long?
>
> Thank you very much. A written answer, or links to the relevant documents and clauses, would be ideal.
>
> Kind regards,
> [Vor- und Nachname]
> BringMove · [Anschrift laut Impressum] · bringmove.de · bringmove@gmail.com

---

## 4. Anfrage an OpenAI

**Kontaktweg (nicht verifiziert, vor dem Versand prüfen):**
- Die EU-Datenresidenz wird laut OpenAI über den **Vertrieb** freigeschaltet (🏷), also über das Formular „Contact sales“ auf openai.com (❓).
- Datenschutzfragen: Kontaktweg laut Datenschutzhinweisen von OpenAI (❓).

**Was wir hier zusätzlich klären wollen:**
1. **Modell-IDs:** Der Brief nennt **keine** Modell-IDs. Ich konnte keine ID in der offiziellen OpenAI-Dokumentation prüfen (Seiten gesperrt), und ungeprüfte IDs sollen nicht verwendet werden. OpenAI soll die aktuell verfügbaren exakten API-IDs selbst nennen und je ID bestätigen, ob sie EU-Verarbeitung **und** EU-Speicherung unterstützt, mit welchen Verarbeitungsarten. Gefragt sind weiter zwei Kandidaten: ein kosteneffizienter und ein leistungsfähigerer (Frage 26). Wer vor dem Versand Beispiele ergänzen will, prüft sie vorher in der aktuellen offiziellen Dokumentation und kennzeichnet sie als Beispiele.
2. **Keine eigene Einstufung:** Wir behaupten nicht, ein Modell sei „mittel“. OpenAI soll geeignete Modelle empfehlen (Frage 26).
3. **Kundeninhalte und Systemdaten:** Wo werden Kundeninhalte und wo Systemdaten verarbeitet und gespeichert (Fragen 1 und 3)?
4. **Voraussetzungen:** für die EU-Datenresidenz und für eingeschränkte Missbrauchsprüfung bzw. Null-Speicherung (Fragen 0 und 11).
5. **Cloudflare:** Rolle bei regionaler TLS-Terminierung und Entschlüsselung (Frage 2).
6. **Preise:** je Modell-ID und Verarbeitungsart, mit allen Aufschlägen und Zusatzkosten (Frage 17).

**Betreff:** Request for information – European data residency for the API (BringMove, Germany)

> Dear OpenAI team,
>
> BringMove is a small company based in Germany (sole proprietorship, pre-launch). We are building a platform for transport bookings, a second-hand marketplace and local services such as furniture assembly. We are evaluating language models for an assistant that helps users fill in booking drafts, write listing texts and prepare support replies. In this first phase the assistant only prepares: it does not book, pay, refund, pay out or suspend accounts, and it never sends messages itself. Messages to other people are drafts that the user releases individually. The only planned exception is a small set of fixed standard follow-up questions defined by BringMove (without commitments, prices or payments): our application, not the model, may send such a question only if the user has explicitly allowed that specific template in advance, and the user can revoke this permission at any time. This is not a general permission to send messages. There are no automated decisions with legal effect (Art. 22 GDPR).
>
> **Personal data.** Prompts may contain personal data such as names, postcodes and free-text chat messages. Users may unintentionally include phone numbers, e-mail addresses, full addresses, bank details (IBAN) or sensitive information, including health-related remarks (special categories under Art. 9 GDPR). We plan a local filter that detects such details and removes them or replaces them with neutral placeholders **before** any request is sent to a model provider, as far as they are not needed for the task. This filter is **not yet implemented or validated**, so we cannot currently rule out that such data occasionally reaches the model. Any evaluation before a contract would use **synthetic test data only**.
>
> **Volume.** Our own rough estimate for the first year is 100 to 10,000 assistant conversations per month. This is an estimate only, not a commitment.
>
> We have not made a provider decision. The numbered questions below follow the same numbering in our enquiries to all providers we are evaluating.
>
> We understand from your documentation that European data residency is configured per project, cannot be changed afterwards, distinguishes between storage and processing, and requires contacting sales. We would like to clarify the following:
>
> **Access**
> 0. Is European data residency available to a small German sole proprietorship before market launch? Are there minimum commitments, enterprise agreements or other prerequisites? Are Zero Data Retention or Modified Abuse Monitoring prerequisites? Can we start on pay-as-you-go?
>
> **EU processing**
> 1. For a project with European data residency: in which countries is **customer content** (prompts and outputs) **processed**, and where is it **stored**, including abuse-monitoring logs, caches and backups? Please list the **exact API model IDs** currently available in such a project and, for each, confirm whether it supports **both** EU processing and EU storage, and with which processing types. Your documentation describes the Europe region as **"EEA + Switzerland"**. In which countries may customer content be stored or processed, and can processing and storage be limited to the **EU/EEA**, i.e. excluding Switzerland?
> 2. Are there any cases in which customer content leaves the EU/EEA (failover, abuse monitoring, support, telemetry, specific endpoints or tools)? What role does Cloudflare play for eu.api.openai.com, in particular for regional TLS termination and decryption, and in which locations?
> 3. Where are **system data** (usage and billing data, support information, metadata, account data and other system data) processed and stored for an EU project, as distinct from customer content?
> 4. Where is EU processing committed contractually, and does this apply to the models above?
>
> **Data processing agreement**
> 5. Which DPA applies (we have seen the version dated 1 January 2026), and how is it concluded?
> 6. Which transfer mechanisms actually apply to transfers outside the EU/EEA (for example an adequacy decision, including the EU-U.S. Data Privacy Framework where relevant, Standard Contractual Clauses, or others)? Is OpenAI certified under the Data Privacy Framework? Can you provide information for a transfer impact assessment (TIA)?
> 7. As described above, free text may unintentionally contain special categories of data despite our filtering. Is this permitted under your terms, and are there additional conditions or recommendations?
>
> **Sub-processors**
> 8. Please share the current list of sub-processors (entity, location, purpose) relevant to API projects with European data residency.
> 9. How are customers notified of changes, and how can they object?
>
> **Retention and deletion**
> 10. What is the default retention period for customer content and for system data in an EU project?
> 11. Under which conditions can a small customer obtain Modified Abuse Monitoring or Zero Data Retention, and which endpoints or features are excluded?
> 12. How and within what timeframe is data deleted on request, including backups?
>
> **Model training**
> 13. Is API data (prompts, outputs, feedback) used for training or model improvement? Is this off by default, and where is it committed contractually?
> 14. Do humans review content (e.g. for abuse monitoring)? If so, who and from which countries?
>
> **Support and third-country access**
> 15. Who can access customer content and system data of an EU project (staff, sub-processors), from which countries, under which conditions, and is access logged?
> 16. How do you handle requests from non-EU authorities for customer data? When are customers notified, and when do legal prohibitions (e.g. gag orders) prevent notification? Is there a transparency report?
>
> **Pricing**
> 17. Prices per 1M tokens (input, cached input, output) **with European data residency** for each exact model ID you list under questions 1 and 26 (at least one cost-efficient and one more capable candidate) and for each available processing type. Please include **all surcharges and additional costs** (regional uplift, minimum fees, any extra cost for Modified Abuse Monitoring or Zero Data Retention). Your documentation mentions a **10% uplift** on data residency endpoints for models released on or after 5 March 2026. Please confirm whether and to which model IDs this applies.
> 18. Are there minimum commitments or fees for European data residency?
> 19. Are Batch and prompt caching available with European data residency, and at what price?
> 20. Can invoices be issued in EUR, and how is VAT handled (reverse charge)?
>
> **Availability**
> 21. Is there an SLA for EU projects and these models?
> 22. What rate limits apply to new EU projects, and how can they be raised?
> 23. What notice period applies to model deprecations?
>
> **Technical aspects and model choice**
> 24. Which features are unavailable with European data residency or break it (function calling, structured outputs, streaming, files, web search, Batch, caching, specific endpoints)?
> 25. Maximum context and output length of these models in EU projects.
> 26. Which models (exact API IDs) would you recommend for our use case, one cost-efficient and one more capable candidate, considering German-language dialogue, structured tool calls, multi-step planning and European data residency?
>
> **Security**
> 27. Which certifications cover the API with European data residency (e.g. ISO 27001, ISO 27701, SOC 2, BSI C5), and how is data encrypted at rest and in transit?
> 28. Within what timeframe do you notify customers of a personal data breach?
>
> **Evaluation**
> 29. Can we run an evaluation with synthetic test data only in an EU project **under your standard API terms**, before concluding any additional DPA or separate enterprise agreement? Is a DPA required for such an evaluation, and does European data residency for that project require a separate agreement?
> 30. Can a hard spending limit be set on the project or organisation that stops further requests?
>
> **Aborted requests and retries**
> 31. Are model requests **billed** if they are aborted or time out (e.g. dropped connection, cancelled by us, HTTP 429 or 5xx)? If so, are only the tokens generated up to the abort billed, or the full response, and is the usage of such requests reported in the response or in the usage dashboard?
> 32. Is there **idempotency** for normal model requests with European data residency (e.g. an idempotency key in the request), so that retrying the same request after a timeout is neither processed nor billed twice? If so, how long is the key valid, and is this stated in your documentation or contract? If not, what approach do you recommend for safe retries?
>
> **Cost control and model versions**
> 33. Is there a **reliable way to count input tokens before the actual model request** in a project with European data residency, for example an official tokenizer or a documented endpoint? Does it apply to the models you list under questions 1 and 26? What limitations exist, and how far can such a count differ from the billed input tokens, for example because of system instructions, tool definitions, images or tokens added on your side?
> 34. Can a **maximum number of output tokens** be set for every request in a project with European data residency? Does this setting limit **all billable output tokens**, and are only the tokens actually generated billed? If a model generates internal reasoning or extended-thinking tokens, are these billed in addition, and do they count within or outside this limit? Can tool calls or streaming cause additional billable tokens? Are there any technical exceptions in which the configured limit can be exceeded?
> 35. Do the model IDs refer to **fixed model snapshots** or to **aliases** that may point to newer versions over time? How and with what notice are such changes announced? Can we keep a specific snapshot for a defined period, and for how long?
>
> Thank you very much. A written answer, or links to the relevant documents and clauses, would be ideal.
>
> Kind regards,
> [Vor- und Nachname]
> BringMove · [Anschrift laut Impressum] · bringmove.de · bringmove@gmail.com

---

## 5. Anfrage an AWS (Amazon Bedrock mit Claude)

**Kontaktweg (nicht verifiziert, vor dem Versand prüfen):** Vertriebsformular „Contact AWS Sales“ auf aws.amazon.com (❓). Für Datenschutzfragen verweist AWS üblicherweise auf das AWS-Datenschutzzentrum und den AVV in den Vertragsbedingungen (E, ❓).

**Vor dem Versand bitte die AWS-Modellkarten für Claude Haiku 5.5 und Sonnet 5.5 selbst öffnen und prüfen.** Ich konnte sie nicht lesen.
- Nach deinem Hinweis scheint **Frankfurt (eu-central-1) für diese Modelle keine In-Region-Option** zu sein.
- Die Anfrage formuliert das deshalb als **unser Verständnis zur Bestätigung**, nicht als Tatsache.
- Stimmen die Modellkarten anders, Frage 1 entsprechend anpassen.
- Profil-IDs und Zielregionen können sich ändern. Sie sind **nicht dauerhaft gültig** und werden deshalb im Brief nicht genannt, sondern erfragt.

**Was wir hier zusätzlich klären wollen:**
1. **Einzelne Region oder EU-Profil:** Unterschied zwischen einer einzelnen AWS-Region und dem EU-Geographic-Cross-Region-Profil, mit den aktuellen Profil-IDs und **allen** Zielregionen.
2. **EU und EWR sauber trennen:** EU und EWR sind nicht dasselbe; der EWR umfasst zusätzlich Island, Liechtenstein und Norwegen. London (eu-west-2) liegt im Vereinigten Königreich, Zürich (eu-central-2) in der Schweiz; beide gehören **weder** zur EU **noch** zum EWR. Wir behaupten nicht, dass ein EU-Profil von selbst eine EU-/EWR-Beschränkung garantiert. AWS soll jede Zielregion einordnen und sagen, ob BringMove eine Beschränkung auf EU-Regionen **technisch** und **vertraglich** durchsetzen kann.
3. **Global-Profil:** Es wird **nur als Preisvergleich** erwähnt, ausdrücklich als **nicht EU-/EWR-beschränkt** gekennzeichnet und **nicht** für personenbezogene Daten oder Testdaten vorgesehen.
4. **Rolle von Anthropic:** Kann Anthropic auf Eingaben und Antworten zugreifen? Welche Daten verarbeitet AWS selbst? Welche vertragliche Rolle hat Anthropic? Wir behaupten **nicht** pauschal, dass beim Modellanbieter gar keine Daten anfallen.
5. **AWS Marketplace:** die Abrechnung darüber und mögliche Folgen für Vertrags- und Datenschutzbedingungen.

**Betreff:** Request for information – Anthropic Claude on Amazon Bedrock with EU/EEA-only processing (BringMove, Germany)

> Dear AWS team,
>
> BringMove is a small company based in Germany (sole proprietorship, pre-launch). We are building a platform for transport bookings, a second-hand marketplace and local services such as furniture assembly. We are evaluating language models for an assistant that helps users fill in booking drafts, write listing texts and prepare support replies. In this first phase the assistant only prepares: it does not book, pay, refund, pay out or suspend accounts, and it never sends messages itself. Messages to other people are drafts that the user releases individually. The only planned exception is a small set of fixed standard follow-up questions defined by BringMove (without commitments, prices or payments): our application, not the model, may send such a question only if the user has explicitly allowed that specific template in advance, and the user can revoke this permission at any time. This is not a general permission to send messages. There are no automated decisions with legal effect (Art. 22 GDPR).
>
> **Personal data.** Prompts may contain personal data such as names, postcodes and free-text chat messages. Users may unintentionally include phone numbers, e-mail addresses, full addresses, bank details (IBAN) or sensitive information, including health-related remarks (special categories under Art. 9 GDPR). We plan a local filter that detects such details and removes them or replaces them with neutral placeholders **before** any request is sent to a model provider, as far as they are not needed for the task. This filter is **not yet implemented or validated**, so we cannot currently rule out that such data occasionally reaches the model. Any evaluation before a contract would use **synthetic test data only**.
>
> **Volume.** Our own rough estimate for the first year is 100 to 10,000 assistant conversations per month. This is an estimate only, not a commitment.
>
> We have not made a provider decision. The numbered questions below follow the same numbering in our enquiries to all providers we are evaluating.
>
> We are considering **Anthropic Claude Haiku 5.5** and **Claude Sonnet 5.5** on Amazon Bedrock with processing strictly limited to Regions in the EU/EEA, preferably to EU Regions only. Please note that the EU and the EEA are not identical, and that London (eu-west-2) and Zurich (eu-central-2) are **outside** both the EU and the EEA. We would like to clarify the following:
>
> **Access**
> 0. Is Amazon Bedrock with these models in EU Regions available to a small German sole proprietorship before market launch? Are there minimum commitments, enterprise agreements, model access approvals or other prerequisites? Are any data-retention arrangements prerequisites? Can we start on pay-as-you-go?
>
> **EU/EEA processing**
> 1. Please distinguish between (a) in-region inference in a **single** EU Region and (b) the **EU geographic cross-Region inference profile**. Our current understanding, which we could not fully verify, is that Claude Haiku 5.5 and Claude Sonnet 5.5 may **not** be available for in-region inference in eu-central-1 (Frankfurt). For each model, please confirm: in which EU Regions, if any, single-Region in-region inference is available; the exact current inference profile ID of the EU geographic profile; and the **complete list of destination Regions** of that profile. We do not assume that the EU profile by itself guarantees EU/EEA-only processing: please classify each destination Region as **EU**, **EEA but not EU**, or **outside the EU/EEA**. Can the EU profile route requests to any Region outside the EU/EEA, in particular eu-west-2 (London) or eu-central-2 (Zurich)? Our understanding is that the destination Regions of the EU profile **depend on the source Region** from which it is called. Please list the destination Regions **for each EU source Region**. We understand that in-region inference for these models may be offered in eu-west-2 (London); we treat London as **outside the EU and the EEA** and would not use it. Is **genuine single-Region in-region inference** for Claude Haiku 5.5 and Claude Sonnet 5.5 available in **any EU Region**? Can BringMove enforce a restriction to EU Regions only (a) **technically**, e.g. through account or permission policies, and (b) **contractually**? If so, how?
> 2. Your documentation states that, to the extent data is stored for abuse detection, it is stored in the destination Region. Which customer content is stored, for how long, and can it leave the EU/EEA in any case (failover, support, abuse monitoring, telemetry, specific features)?
> 3. Where are system data (usage and billing data including AWS Marketplace records, support information, metadata, account data) processed and stored?
> 4. Where is EU/EEA processing committed contractually for Bedrock and for third-party models such as Claude? For price comparison only, we would also like to know the global cross-Region profile prices (question 17). We understand that the global profile is **not** restricted to the EU/EEA, and we would not use it for personal data or test data.
>
> **Data processing agreement**
> 5. Does the AWS GDPR Data Processing Addendum cover Amazon Bedrock including Anthropic models, with AWS as processor? Does billing via AWS Marketplace change the applicable contract or data protection terms?
> 6. Which transfer mechanisms actually apply to transfers outside the EU/EEA (for example an adequacy decision, including the EU-U.S. Data Privacy Framework where relevant, Standard Contractual Clauses, or others)? Can you provide information for a transfer impact assessment (TIA)?
> 7. As described above, free text may unintentionally contain special categories of data despite our filtering. Is this permitted under the applicable AWS and model terms, and are there additional conditions or recommendations?
>
> **Sub-processors and role of Anthropic**
> 8. Which sub-processors are involved in Bedrock inference for Claude in EU Regions (entity, location, purpose)? What is Anthropic's contractual role: sub-processor, independent party, or neither? Can Anthropic access prompts and outputs in any case, and which data, if any, does Anthropic receive (for example usage metrics or abuse signals)? Which data does AWS itself process?
> 9. How are customers notified of changes, and how can they object?
>
> **Retention and deletion**
> 10. Are prompts and outputs stored by default, apart from optional invocation logging (which we understand is off by default and stored in our own account)? For how long, and in which Region? Which **data retention mode** applies to Claude Haiku 5.5 and Claude Sonnet 5.5? Does Amazon Bedrock store inputs and outputs of these models for **abuse detection**? If so: for how long, in which Region (source or destination Region), and can this storage be **disabled**?
> 11. Is there anything comparable to zero data retention for Claude on Bedrock, and are there features that require retention?
> 12. How and within what timeframe is data deleted on request, including backups?
>
> **Model training**
> 13. Please confirm whether customer content is used to train or improve AWS or Anthropic models, and where this is committed contractually.
> 14. Do humans review content (e.g. for abuse detection)? If so, who and from which countries?
>
> **Support and third-country access**
> 15. Who can access customer content and system data (AWS staff, sub-processors), from which countries, under which conditions, and is access logged?
> 16. How does AWS handle requests from non-EU authorities for customer data in EU Regions? When are customers notified, and when do legal prohibitions (e.g. gag orders) prevent notification? Is there a transparency report?
>
> **Pricing**
> 17. Prices per 1M tokens (input, cache write, cache read, output) for each **exact model ID** of Claude Haiku 5.5 and Claude Sonnet 5.5: (a) single-Region in-region inference in any EU Region where available, (b) the EU geographic profile, and (c) for comparison only, the global profile, which we understand is **not** restricted to the EU/EEA and which we would **not** use for personal data or test data. Please list these three separately and include **all surcharges and additional costs** (regional surcharges, minimum fees, any extra cost for data protection options).
> 18. Are there minimum commitments or fees? Is usage of these models billed via AWS Marketplace?
> 19. Are batch inference and prompt caching available for these models in EU Regions or with the EU profile, and at what price?
> 20. Can invoices be issued in EUR, and how is VAT handled (reverse charge)?
>
> **Availability**
> 21. Is there an SLA for Amazon Bedrock inference with these models in EU Regions or with the EU profile?
> 22. What default quotas (requests and tokens per minute) apply to new accounts for these models in EU Regions, and how can they be raised?
> 23. What notice period applies to model deprecations on Bedrock?
>
> **Technical aspects and model choice**
> 24. Are any features unavailable for these models in EU Regions or with the EU profile, or do any of them break EU/EEA-only processing (tool use, structured output, streaming, batch, prompt caching, web search or other tools)?
> 25. Maximum context and output length of these models on Bedrock in EU Regions.
> 26. Which models (exact model IDs) available on Bedrock with EU/EEA-only processing would you recommend for our use case, one cost-efficient and one more capable candidate, considering German-language dialogue, structured tool calls and multi-step planning?
>
> **Security**
> 27. Which certifications cover Amazon Bedrock in EU Regions (e.g. ISO 27001, SOC 2, BSI C5), and how is data encrypted at rest and in transit?
> 28. Within what timeframe do you notify customers of a personal data breach?
>
> **Evaluation**
> 29. Can we run an evaluation with synthetic test data only in an EU Region or with the EU geographic profile **under the standard AWS terms**, before entering into any separate enterprise agreement or additional data protection terms? Are any additional data protection terms required for such an evaluation?
> 30. Can a hard spending limit be set (not only a budget alert) that stops further Bedrock requests?
>
> **Aborted requests and retries**
> 31. Are model requests **billed** if they are aborted or time out (e.g. dropped connection, cancelled by us, HTTP 429 or 5xx)? If so, are only the tokens generated up to the abort billed, or the full response, and is the usage of such requests reported in the response or in the usage dashboard?
> 32. Is there **idempotency** for normal model requests on Amazon Bedrock in EU Regions (e.g. an idempotency key in the request), so that retrying the same request after a timeout is neither processed nor billed twice? If so, how long is the key valid, and is this stated in your documentation or contract? If not, what approach do you recommend for safe retries?
>
> **Cost control and model versions**
> 33. Is there a **reliable way to count input tokens before the actual model request** for these models on Amazon Bedrock in EU Regions or with the EU geographic profile, for example a documented Bedrock API or an official tokenizer of the model provider? What limitations exist, and how far can such a count differ from the billed input tokens, for example because of system prompts, tool definitions, images or tokens added by Bedrock or the model?
> 34. Can a **maximum number of output tokens** be set for every request for these models on Amazon Bedrock in EU Regions or with the EU geographic profile? Does this setting limit **all billable output tokens**, and are only the tokens actually generated billed? If a model generates internal reasoning or extended-thinking tokens, are these billed in addition, and do they count within or outside this limit? Can tool calls or streaming cause additional billable tokens? Are there any technical exceptions in which the configured limit can be exceeded?
> 35. Do the **model IDs and the EU inference profile ID** refer to **fixed model versions**, or can the model behind an ID change over time? How and with what notice are such changes announced? Can we keep a specific model version for a defined period, and for how long?
>
> Thank you very much. A written answer, or links to the relevant documents and clauses, would be ideal.
>
> Kind regards,
> [Vor- und Nachname]
> BringMove · [Anschrift laut Impressum] · bringmove.de · bringmove@gmail.com

---

## 6. Auswertung der Antworten (zum Ausfüllen)

| Nr. | Frage (kurz) | Mistral | OpenAI | AWS Bedrock (Claude) |
|---|---|---|---|---|
| 0 | Zugang für kleines Einzelunternehmen vor dem Start, Voraussetzungen, Pay-as-you-go | | | |
| 1–2 | Rechen- und Speicherort der Kundeninhalte, Ausnahmen | | | |
| 3 | Ort der Systemdaten | | | |
| 4 | Vertragliche EU-Zusage | | | |
| 5–6 | AVV, tatsächliche Übermittlungsmechanismen, Unterlagen für TIA | | | |
| 7 | Besondere Kategorien unbeabsichtigt im Freitext | | | |
| 8–9 | Unterauftragnehmer, Widerspruch (bei AWS: Rolle von Anthropic) | | | |
| 10–12 | Speicherdauer, Null-Speicherung, Löschung | | | |
| 13–14 | Training, menschliche Prüfung | | | |
| 15–16 | Zugriff auf Kundeninhalte und Systemdaten, Behördenanfragen, Zeitpunkt der Benachrichtigung | | | |
| 17–20 | Preise je Modell-ID und Verarbeitungsart mit allen Aufschlägen (AWS: Einzelregion / EU-Profil / Global nur Vergleich), Mindestumsatz, Batch und Cache, Rechnung | | | |
| 21–23 | SLA, Nutzungsgrenzen, Abkündigung | | | |
| 24–25 | Funktionen und Grenzen im EU-Zugang | | | |
| 26 | Empfohlene Modelle (exakte API-IDs) | | | |
| 27–28 | Zertifikate, Verschlüsselung, Meldefrist | | | |
| 29 | Test mit erfundenen Daten | | | |
| 30 | Hartes Ausgabenlimit | | | |
| 31 | Abrechnung abgebrochener oder abgelaufener Aufrufe | | | |
| 32 | Idempotenz bei normalen Modellaufrufen | | | |
| 33 | Token-Zählung vor dem Aufruf, Abweichung zur Abrechnung | | | |
| 34 | Maximale Ausgabelänge: alle abrechenbaren Tokens begrenzt, Reasoning-Tokens, Werkzeuge und Streaming, Ausnahmen | | | |
| 35 | Feste Modellversionen oder Aliase, Ankündigung, Festhalten einer Version | | | |

**Wie es danach weitergeht (Vorschlag):**
1. Die Antworten werden in die Tabelle eingetragen. Ich kann das übernehmen, wenn du mir die Antworten gibst.
2. Ein Anbieter **ohne** verbindliche EU-/EWR-Zusage oder **ohne** klaren AVV wird vor dem Praxistest mit dir besprochen.
3. Danach schlage ich je Anbieter zwei Modelle nach `KI_TESTKATALOG.md` Abschnitt 2.1 vor. Ausgewählt wird erst nach deiner Freigabe.
4. Der Praxistest folgt nach `KI_TESTKATALOG.md`, mit verbindlichem Budget (Abschnitt 7) und nur nach deiner Freigabe.

**AWS wird in dieser Anfragerunde betrachtet. Google Cloud bleibt eine noch nicht abschließend geprüfte Alternative.** Ein Anbieter ist nicht ausgewählt. Die offenen Fragen zu Google Cloud (Claude, von Google betrieben) stehen auf der Vergleichsseite und lassen sich bei Bedarf mit demselben Fragenkatalog stellen.
