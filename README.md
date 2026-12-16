# TourPlan

Turniersystem für Hallen- und Beachvolleyball als WebApp.

## Anforderungen (Stand 15.12.2026)

**Spielmodus**
- Halle und Beach, meist inoffizielle Regeln: „x Sätze bis n Punkte" oder Zeitspiele ohne Endpunktzahl
- Wertung (Punkte für Sieg/Remis/Niederlage, Reihenfolge der Tie-Breaker) pro Turnier einstellbar

**Turniermodi**
- Jeder gegen jeden, Gruppen + K.-o., reines K.-o. (einfach/doppelt), Schweizer System
- Mehrstufig kombinierbar, z. B. Gruppe → Gruppe → K.-o.
- Übergänge zwischen Phasen frei konfigurierbar („1. Gruppe A → Gruppe E, Platz 1"), dazu Vorlagen
- Meist werden alle Plätze ausgespielt (abschaltbar)
- Ziel: alle Teams haben eine ähnlich hohe Gesamtspielzeit
- Gruppengrößen: System schlägt vor, Organisator passt an
- Vergleich über unterschiedlich große Gruppen: Quotient pro Spiel
- Setzliste + Zulosung, manuelles Verschieben möglich

**Zeitplan**
- Automatische Planung über x Felder und Zeitfenster
- Schiri-Einteilung durch spielfreie Teams; möglichst nicht direkt vor einem eigenen Spiel

**Teams & Anmeldung**
- Organisator trägt Teams ein
- Optional öffentliches Anmeldeformular: Öffnungszeitpunkt, automatisches Schließen bzw. Warteliste ab n Anmeldungen, Abmeldungen löschbar

**Ergebnisse & Anzeige**
- Ergebniseingabe einstellbar: nur Leitung / Leitung + Schiris/Teams per Code / Live-Zählung pro Feld
- Öffentliche Turnierseite, Druckansicht/PDF, Beamer-/TV-Modus

**Betrieb**
- Mehrere Organisatoren mit eigenem Login
- Oberfläche Deutsch, Texte zentral für spätere Übersetzung
- Docker auf eigenem Server

## Technik

Next.js 16 (TypeScript, App Router, Tailwind) · PostgreSQL 17 · Prisma · docker-compose

## Entwicklung

```bash
docker compose -f docker-compose.dev.yml up -d   # Datenbank starten
cd web && npm install && npx prisma migrate dev  # Schema anwenden
npm run dev                                      # http://localhost:3000
```

## Produktion

```bash
cp .env.example .env   # Passwort setzen!
docker compose up -d --build
```

Der Dienst `migrate` wendet beim Start automatisch die Datenbank-Migrationen an.
