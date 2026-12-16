# TourPlan

Turnierverwaltung für Hallen- und Beachvolleyball als WebApp. Mit TourPlan legst du Turniere an, nimmst Anmeldungen entgegen und planst Phasen, Spielplan, Felder und Schiedsrichter. Die Ergebnisse geben Turnierleitung, Schiris oder Teams ein. Zuschauer verfolgen alles live auf einer öffentlichen Turnierseite oder am Beamer.

## Funktionen

**Turniere und Teams**
- Halle oder Beach, eigene Spielregeln: „x Sätze bis n Punkte“ oder Zeitspiele
- Wertung pro Turnier einstellbar: Punkte für Sieg, Remis und Niederlage sowie die Reihenfolge der Tie-Breaker
- Teams trägt die Turnierleitung ein, oder sie melden sich selbst über ein öffentliches Formular an. Das Formular hat einen Öffnungszeitpunkt, eine Obergrenze mit Warteliste und Abmeldungen.
- Setzliste und Auslosung, Teams lassen sich von Hand verschieben

**Turniermodus**
- Phasen sind frei kombinierbar: Jeder gegen jeden (Hin- und Rückrunde), Gruppen, K.-o.-Baum, einzelne Spiele wie Kreuzspiele
- Übergänge zwischen Phasen frei konfigurierbar, z. B. „2. Gruppe A → Viertelfinale 3“
- Vorlagen: Jeder gegen jeden, K.-o., Gruppen + Kreuzspiele + K.-o., Platzierungsgruppen, Dreiergruppen mit Kreuzspielen
- Unterschiedlich große Gruppen werden über den Quotienten pro Spiel verglichen
- Alle Plätze werden ausgespielt; das lässt sich pro K.-o.-Baum abschalten

**Spielplan**
- Automatische Planung über mehrere Felder und Zeitfenster
- Spielfreie Teams pfeifen, möglichst nicht direkt vor ihrem eigenen Spiel
- Prüfung des Plans auf Konflikte

**Ergebnisse**
- Drei Eingabemodi: nur Turnierleitung, zusätzlich Schiris oder Teams per Code (je Feld oder je Team), oder Live-Zählen Punkt für Punkt am Feld
- Tabellen, Turnierbaum und Endstand werden automatisch berechnet; der Endstand lässt sich von Hand korrigieren

**Öffentliche Ansichten** (unter `/t/<turnier>`)
- Übersicht, Spielplan, Tabellen, Turnierbaum, Endstand, Anmeldung
- Aktualisieren sich live, ohne neu zu laden
- Beamer-/TV-Modus mit wechselnden Ansichten

**Druck**
- Spielplan, Feldpläne mit QR-Codes, Spielberichtsbögen, Endstand, Urkunden

**Konten**
- Mehrere Organisatoren mit eigenem Login
- Pro Turnier gibt es eine Leitung (Ersteller) und beliebig viele Co-Leitungen
- Admins laden neue Konten per Einladungslink ein und erstellen Links zum Zurücksetzen des Passworts

Noch nicht umgesetzt: Schweizer System und Doppel-K.-o.

## Technik

- Next.js 16 (App Router, TypeScript, Tailwind CSS 4)
- PostgreSQL 17 mit Prisma 6
- Vitest für Tests
- Docker Compose für den Betrieb

## Lokale Entwicklung

Du brauchst Node.js (20.17 oder neuer, empfohlen 22) und Docker.

1. Die Datenbank starten (läuft auf Port 5432):

   ```bash
   docker compose -f docker-compose.dev.yml up -d
   ```

2. In `web/.env` die Verbindung zur Datenbank eintragen:

   ```
   DATABASE_URL=postgresql://tourplan:tourplan@localhost:5432/tourplan
   ```

3. Abhängigkeiten installieren und das Datenbankschema anwenden:

   ```bash
   cd web && npm install && npx prisma migrate dev
   ```

4. Den Dev-Server starten. Er läuft dann unter http://localhost:3000:

   ```bash
   npm run dev
   ```

5. Beim ersten Aufruf leitet die App auf `/setup` weiter. Dort legst du das erste Konto an, es wird automatisch Admin. Weitere Konten lädst du danach unter `/admin` per Einladungslink ein.

### Nützliche Befehle (im Ordner `web`)

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Dev-Server mit Hot Reload |
| `npm test` | Tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run build` | Produktions-Build |
| `npx prisma migrate dev --name <name>` | Neue Migration nach einer Änderung an `prisma/schema.prisma` |
| `npx prisma studio` | Datenbank im Browser ansehen |

## Betrieb auf einem Server

1. Die Vorlage kopieren und mindestens ein sicheres Datenbank-Passwort setzen:

   ```bash
   cp .env.example .env
   ```

2. Alles bauen und starten:

   ```bash
   docker compose up -d --build
   ```

Docker Compose startet drei Dienste:
- **db:** PostgreSQL mit dauerhaftem Volume `db-data`
- **migrate:** wendet beim Start die Datenbank-Migrationen an und beendet sich dann
- **app:** die WebApp

Die App lauscht auf `APP_PORT` (Standard 3000). Davor gehört ein Reverse Proxy mit HTTPS, z. B. Caddy oder nginx. Ohne HTTPS funktioniert der Login nicht, weil die Sitzungs-Cookies in Produktion nur über HTTPS gesendet werden.

### Einstellungen in `.env`

| Variable | Bedeutung |
| --- | --- |
| `POSTGRES_PASSWORD` | Datenbank-Passwort (Pflicht) |
| `POSTGRES_USER`, `POSTGRES_DB` | Benutzer und Name der Datenbank (Standard `tourplan`) |
| `APP_PORT` | Port der App auf dem Server (Standard 3000) |
| `PUBLIC_URL` | Öffentliche Adresse, z. B. `https://turniere.example.de`, für QR-Codes, Links in Ausdrucken und in E-Mails. Ohne Angabe wird sie aus der Anfrage abgeleitet. |
| `INSECURE_COOKIES` | `1` erlaubt den Login ohne HTTPS. Nur zum Testen im lokalen Netz verwenden. |
| `SMTP_HOST`, `SMTP_PORT` | SMTP-Server für den Mailversand, z. B. `smtp-relay.brevo.com` und `587`. Ohne `SMTP_HOST` verschickt TourPlan keine Mails und zeigt Links zum Weitergeben an. |
| `SMTP_USER`, `SMTP_PASS` | SMTP-Zugangsdaten (bei Brevo: Login und SMTP-Schlüssel unter „SMTP & API“). |
| `MAIL_FROM` | Absender, z. B. `TourPlan <turniere@example.de>`. Die Domain muss beim Mailanbieter bestätigt sein (SPF/DKIM). |

Die Zeitzone ist auf Europe/Berlin voreingestellt (`NEXT_PUBLIC_TIMEZONE`, wird beim Bauen festgelegt).

### Update

```bash
git pull && docker compose up -d --build
```

Neue Migrationen werden dabei automatisch angewendet.

### Sicherung

```bash
docker compose exec db pg_dump -U tourplan tourplan > backup.sql
```

## Projektstruktur

```
docker-compose.yml        Produktion (db, migrate, app)
docker-compose.dev.yml    nur die Datenbank für die Entwicklung
web/
  prisma/                 Datenbankschema und Migrationen
  src/app/                Seiten und Server Actions
    (auth)/               Login, Ersteinrichtung, Einladungslinks
    admin/                Kontoverwaltung
    dashboard/            Turnierverwaltung für Organisatoren
    t/[slug]/             öffentliche Turnierseiten und Beamer
    e/[code]/             Ergebniseingabe und Live-Zählen per Code
    print/                Druckansichten
  src/lib/domain/         Turnierlogik ohne Datenbank: Phasen, Spielplan, Ergebnisse, Tabellen (mit Tests)
  src/lib/                Datenbankzugriff, Anmeldung, Hilfsfunktionen
  src/components/         gemeinsame Oberflächen-Bausteine
  src/i18n/de.ts          alle Texte der Oberfläche
```
