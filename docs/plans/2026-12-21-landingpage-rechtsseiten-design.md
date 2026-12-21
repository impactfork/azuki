# Landingpage, Impressum und Datenschutz

Stand: 21.12.2026

## Ziel

AzuKi bekommt drei eigene Seiten in der bestehenden React-App:

- `/` zeigt eine Landingpage, die die App erklärt (bisher Weiterleitung auf `/start`).
- `/impressum` und `/datenschutz` ersetzen die Verweise auf `plan-a.jetzt`.

Anbieter und datenschutzrechtlich Verantwortlicher ist die JOBLINGE gAG Berlin. fairtrainer und impactfork
erscheinen als Dienstleister.

## Entscheidungen

- **Seiten in der App statt statischem HTML oder Markdown:** eine Art, Texte zu pflegen
  (`frontend/src/content/`), Schrift und Bausteine werden mitgenutzt. An CloudFront, Lambda und Vercel ändert
  sich nichts, weil unbekannte Pfade dort schon die App ausliefern.
- **Landingpage auf `/`:** Zielgruppe Jugendliche, Du-Ansprache. Am Handy einspaltig, ab `md` breiter und
  mehrspaltig (maximal 1080 px). Links auf `/start` und geteilte Ergebnis-Links bleiben unverändert.
- **Kein Sonderfall für Wiederkehrende:** `/` zeigt immer die Landingpage.
- **Rechtsseiten im schmalen App-Layout** mit Zurück-Pfeil, aufgebaut wie die Info-Seite.
- **CityLAB-Logo lokal:** Der Browser ruft keine fremde Adresse mehr für Logos auf.

## Aufbau

- `App.tsx`: breite Hülle für `/`, neue Routen, unbekannte Pfade leiten weiter auf `/start`.
- `components/landing-page/LandingPage.tsx`: Einstieg mit Button zu `/start`, drei Schritte, „Deine Daten“,
  Hinweis für Lehrkräfte und Beratende, Logos, Footer.
- `components/legal-pages/`: gemeinsames Seitengerüst, `ImprintPage`, `PrivacyPage`.
- `content/legal.ts`: Texte beider Rechtsseiten als Abschnitte (Überschrift, Absätze).
- `Footer.tsx`: interne Links; Datenschutzhinweis im Kontaktformular zeigt auf `/datenschutz`.
- Info-Seite: Satz zum Betreiber, lokales CityLAB-Logo.

## Inhalt der Datenschutzerklärung

Je ein Abschnitt für das, was die App tut: Aufruf der Seite (Hosting bei AWS in Frankfurt), Fragebogen und
KI-Auswertung (Amazon Bedrock, EU), Standortsuche (Nominatim), Stellensuche und Bilder der Bundesagentur für
Arbeit, Kontaktformular (HubSpot), Speicherung im Browser, Schutz vor Missbrauch (IP-Adresse), geteilte Links,
Rechte der Betroffenen.

Die Texte sind ein Entwurf aus dem Code und müssen vor dem Livegang vom Datenschutzbeauftragten oder von
JOBLINGE abgenommen werden.

## Prüfung

- Unit-Tests: Routen-Konstanten, Vollständigkeit der Rechtstexte.
- Typprüfung, Lint, Prettier.
- Sichtprüfung aller drei Seiten in Handy- und Desktop-Breite.
