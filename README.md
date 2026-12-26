# TourPlan

Turnierverwaltung für Hallen- und Beachvolleyball als WebApp. Mit TourPlan legst du Turniere an, nimmst Anmeldungen entgegen und planst Phasen, Spielplan, Felder und Schiedsrichter. Die Ergebnisse geben Turnierleitung, Schiris oder Teams ein. Zuschauer verfolgen alles live auf einer öffentlichen Turnierseite oder am Beamer.

## Funktionen

**Turniere und Teams**
- Halle oder Beach, eigene Spielregeln: „x Sätze bis n Punkte“ oder Zeitspiele
- Wertung pro Turnier einstellbar: Punkte für Sieg, Remis und Niederlage sowie die Reihenfolge der Tie-Breaker
- Teams trägt die Turnierleitung ein, oder sie melden sich selbst über ein öffentliches Formular an. Das Formular hat einen Öffnungszeitpunkt, eine Obergrenze mit Warteliste und Abmeldungen.
- Setzliste und Auslosung, Teams lassen sich von Hand verschieben

**Turniermodus**
- Phasen sind frei kombinierbar: Jeder gegen jeden (Hin- und Rückrunde), Gruppen, Schweizer System, K.-o.-Baum, einzelne Spiele wie Kreuzspiele
- Übergänge zwischen Phasen frei konfigurierbar, z. B. „2. Gruppe A → Viertelfinale 3“
- Schweizer System: Rundenzahl frei wählbar, in jeder Runde spielen Tabellennachbarn gegeneinander. Begegnungen wiederholen sich nur, wenn es rechnerisch nicht anders geht. Bei ungerader Teamzahl ist reihum ein Team spielfrei, das zählt als Sieg. Wird ein früheres Ergebnis korrigiert, bleiben feststehende Paarungen stehen; die Leitung kann eine noch nicht begonnene Runde neu paaren.
- Vorlagen: Jeder gegen jeden, Schweizer System, K.-o., Gruppen + Kreuzspiele + K.-o., Platzierungsgruppen, Dreiergruppen mit Kreuzspielen
- Unterschiedlich große Gruppen werden über den Quotienten pro Spiel verglichen
- Alle Plätze werden ausgespielt; das lässt sich pro K.-o.-Baum abschalten

**Einzelanmeldung**
- Statt ganzer Teams melden sich Spieler:innen einzeln an, mit Warteliste, Freigabe und Startgeld pro Person (Überweisung)
- TourPlan lost daraus Teams mit einstellbarer Größe aus und verteilt Geschlechter und (freiwillig vergebene, nur intern sichtbare) Niveaus möglichst gleichmäßig
- Vorschlag ansehen, neu würfeln, übernehmen und einzelne Personen von Hand verschieben

**Spielplan**
- Automatische Planung über mehrere Felder und Zeitfenster
- Spielfreie Teams pfeifen, möglichst nicht direkt vor ihrem eigenen Spiel
- Prüfung des Plans auf Konflikte

**Ergebnisse**
- Eintragen in einer Tabelle mit Feldern als Spalten und Uhrzeiten als Zeilen (ab 7 Feldern zweizeilig), filterbar nach offenen und abgeschlossenen Spielen
- Auf Wunsch bestätigen beide Teams per Code eingetragene Endstände mit ihrem PIN (3 bis 8 Ziffern, Standard 4); PINs als Zettel oder per Mail
- Drei Eingabemodi: nur Turnierleitung, zusätzlich Schiris oder Teams per Code (je Feld oder je Team), oder Live-Zählen Punkt für Punkt am Feld
- Tabellen, Turnierbaum und Endstand werden automatisch berechnet; der Endstand lässt sich von Hand korrigieren

**Öffentliche Ansichten** (unter `/t/<turnier>`)
- Übersicht, Spielplan, Tabellen, Turnierbaum, Endstand, Anmeldung
- Aktualisieren sich live, ohne neu zu laden
- Beamer-/TV-Modus mit wechselnden Ansichten

**Druck**
- Infoblatt je Team (zwei pro A4-Seite) mit Spielen, Schiri-Einsätzen, QR-Codes und PIN; Spielplan, Feldpläne mit QR-Codes, Spielberichtsbögen, Endstand, Urkunden

**Konten**
- Mehrere Organisatoren mit eigenem Login
- Pro Turnier gibt es eine Leitung (Ersteller) und beliebig viele Co-Leitungen
- Admins sehen und bearbeiten alle Turniere; löschen und Co-Leitungen verwalten kann nur der Ersteller
- Admins laden neue Konten per Einladungslink ein und erstellen Links zum Zurücksetzen des Passworts

Noch nicht umgesetzt: Doppel-K.-o.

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
| `SMTP_HOST`, `SMTP_PORT` | SMTP-Server für den Mailversand, z. B. `smtp-relay.brevo.com` und `587`. Alternativ richtet ein Admin den Mailversand in der App unter „Verwaltung“ ein; diese Angaben haben Vorrang. Ohne beides verschickt TourPlan keine Mails und zeigt Links zum Weitergeben an. |
| `SMTP_USER`, `SMTP_PASS` | SMTP-Zugangsdaten (bei Brevo: Login und SMTP-Schlüssel unter „SMTP & API“). |
| `MAIL_FROM` | Absender, z. B. `TourPlan <turniere@example.de>`. Die Domain muss beim Mailanbieter bestätigt sein (SPF/DKIM). |
| `SUMUP_API_KEY`, `SUMUP_MERCHANT_CODE` | API-Schlüssel und Händlercode des SumUp-Kontos für die Online-Zahlung. Braucht `PUBLIC_URL` mit HTTPS. |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | Zugangsdaten der REST-App aus dem PayPal-Geschäftskonto für die Online-Zahlung. Braucht `PUBLIC_URL` mit HTTPS. |
| `PAYPAL_ENV` | `sandbox` zum Testen mit PayPal-Testkonten, sonst `live`. |

### Startgeld online bezahlen

Unter „Anmeldung → Startgeld & Bezahlung“ lässt sich je Turnier die Online-Zahlung einschalten. Der Platz ist dann 30 Minuten reserviert und erst mit der Zahlung fest. Angeboten werden alle Anbieter, die in der `.env` stehen (SumUp, PayPal oder beide); ohne Anbieter gibt es nur die Überweisung. Alle Zahlungen gehen auf die Konten dieser Installation. Erstattet wird von Hand beim Anbieter, in TourPlan wird das nur vermerkt.

SumUp meldet Zahlungen von selbst. Bei PayPal ist das freiwillig: Dafür in der REST-App einen Webhook auf `https://<adresse>/api/payments/paypal` mit den Ereignissen `CHECKOUT.ORDER.APPROVED` und `PAYMENT.CAPTURE.*` anlegen. Ohne Webhook bemerkt TourPlan eine Zahlung beim Zurückkehren auf die Seite, sonst nach wenigen Minuten.

Zum Entwickeln ohne Anbieterkonto `PAYMENT_SIMULATION=1` in `web/.env` setzen. In Produktion ist die Simulation immer aus.

Die Zeitzone ist auf Europe/Berlin voreingestellt (`NEXT_PUBLIC_TIMEZONE`, wird beim Bauen festgelegt).

### Update

```bash
git pull && docker compose up -d --build
```

Mit automatischem Deployment (siehe unten) entfällt das. Neue Migrationen werden dabei automatisch angewendet.

### Automatisches Deployment mit GitHub Actions

Zwei Workflows liegen in `.github/workflows`:
- **CI** (`ci.yml`) prüft jeden Pull Request und jeden Push auf andere Branches: Lint, Typen, Tests und Build.
- **Deploy** (`deploy.yml`) läuft bei jedem Push auf `main`:
  1. Er macht dieselben Prüfungen. Schlägt eine fehl, wird nichts ausgerollt.
  2. Er baut die Docker-Images und lädt sie in die GitHub Container Registry (`ghcr.io/<owner>/tourplan` und `…/tourplan-migrate`).
  3. Er meldet sich per SSH auf dem Server an, holt die Images und startet neu. Migrationen laufen dabei automatisch.

Der Server baut dann nichts mehr selbst. Solange die Variable `DEPLOY_HOST` nicht gesetzt ist, baut der Workflow nur die Images und überspringt das Ausrollen.

**Einmalig auf dem Server:**

1. Einen Benutzer für das Deployment anlegen, der Docker nutzen darf, das Repository dort auschecken und die `.env` wie oben unter „Betrieb auf einem Server“ beschrieben anlegen.
   ```bash
   sudo adduser --disabled-password deploy && sudo usermod -aG docker deploy
   sudo -iu deploy git clone git@github.com:<owner>/TourPlan.git
   ```
   Für ein privates Repository braucht der Server einen [Deploy-Key](https://docs.github.com/de/authentication/connecting-to-github-with-ssh/managing-deploy-keys) mit Lesezugriff.
2. Ein eigenes SSH-Schlüsselpaar für GitHub Actions erzeugen. Der öffentliche Teil gehört dem Deploy-Benutzer, der private kommt gleich als Secret zu GitHub.
   ```bash
   ssh-keygen -t ed25519 -N "" -C github-actions -f tourplan-deploy
   sudo -iu deploy sh -c 'mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys' < tourplan-deploy.pub
   ```
3. In der `.env` des Servers diese beiden Zeilen ergänzen, damit auch ein manueller Neustart die fertigen Images nutzt:
   ```
   APP_IMAGE=ghcr.io/<owner>/tourplan:latest
   MIGRATE_IMAGE=ghcr.io/<owner>/tourplan-migrate:latest
   ```

**Einmalig auf GitHub** unter *Settings → Secrets and variables → Actions*:

| Art | Name | Inhalt |
| --- | --- | --- |
| Variable | `DEPLOY_HOST` | Adresse des Servers. Erst wenn sie gesetzt ist, wird ausgerollt. |
| Variable | `DEPLOY_USER` | z. B. `deploy` |
| Variable | `DEPLOY_PATH` | Ordner des Repositorys auf dem Server (Standard `~/TourPlan`) |
| Variable | `DEPLOY_PORT` | SSH-Port, nur wenn nicht 22 |
| Secret | `DEPLOY_SSH_KEY` | Inhalt der privaten Schlüsseldatei `tourplan-deploy` |
| Secret | `DEPLOY_HOST_FINGERPRINT` | SHA256-Fingerabdruck des Server-Schlüssels. Auf dem Server ausgeben mit `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`, nur den Teil `SHA256:…` eintragen. Damit spricht GitHub sicher mit dem richtigen Server. |

Unter *Settings → Environments* entsteht beim ersten Lauf die Umgebung `production`. Dort lässt sich bei Bedarf festlegen, dass jemand jedes Deployment erst freigeben muss („Required reviewers“).

Ein Deployment lässt sich jederzeit auch von Hand starten: *Actions → Deploy → Run workflow*. Für eine Rückkehr zu einer früheren Version trägst du in der `.env` statt `latest` den Commit-Hash der gewünschten Version ein, z. B. `ghcr.io/<owner>/tourplan:565b19d…` mit dem vollen Hash, und führst `docker compose up -d` aus.

### Sicherung

```bash
docker compose exec db pg_dump -U tourplan tourplan > backup.sql
```

## Als App auf dem Handy

TourPlan lässt sich ohne App-Store auf den Startbildschirm legen: auf Android über „Als App installieren“ im Menü, auf dem iPhone im Browser über „Teilen“ → „Zum Home-Bildschirm“. Wer das auf einer Turnierseite macht, bekommt eine App, die wie das Turnier heißt und direkt dort startet. Ohne Empfang erscheint eine Hinweisseite; Spielstände werden nicht zwischengespeichert, damit niemand veraltete Ergebnisse sieht. Voraussetzung ist HTTPS.

## Projektstruktur

```
docker-compose.yml        Produktion (db, migrate, app)
docker-compose.dev.yml    nur die Datenbank für die Entwicklung
web/
  prisma/                 Datenbankschema und Migrationen
  src/app/                Seiten und Server Actions
    (auth)/               Login, Ersteinrichtung, Einladungslinks
    admin/                Konten, Mailversand, Bankverbindung und appweiter Standardtext fürs Anmeldeformular
    dashboard/            Turnierverwaltung für Organisatoren
    t/[slug]/             öffentliche Turnierseiten und Beamer
    e/[code]/             Ergebniseingabe und Live-Zählen per Code
    print/                Druckansichten
  src/lib/domain/         Turnierlogik ohne Datenbank: Phasen, Spielplan, Ergebnisse, Tabellen (mit Tests)
  src/lib/                Datenbankzugriff, Anmeldung, Hilfsfunktionen
  src/components/         gemeinsame Oberflächen-Bausteine
  src/i18n/de.ts          alle Texte der Oberfläche
```
