# Zameen360

An Indian property marketplace and private colony planning workspace. The application has a persistent PostgreSQL data model, a same-origin Express API, a React client and an Expo WebView client. This is a development build. The release gates below still apply.

## Run on this computer

Use Node.js 24. Install from the lockfile with `npm ci` on a new checkout. For development run `npm run dev`. For the compiled site run `npm run build` and `npm start`. Open [the local app](http://127.0.0.1:5173). Use one server at a time with the embedded database. Stop a foreground server with Ctrl+C.

1. Sign up using an email and a password of at least ten characters. Both workspaces share that session. Mobile registration and password reset require delivery services.
2. Open the marketplace and choose **List property**. Select manual Gaj or one of the measured shapes. Enter a total or per-unit price. Contact visibility starts hidden. The first listing makes the empty marketplace searchable.
3. Return through the logo or use the workspace switch. In **Colony Planner**, create a project. The suggested 360 × 360 ft boundary fits the initial example settings. Enter your own survey data for a real project.
4. Choose **Generate layout**, review options and save one. Select a plot to review it. To move an unallocated object, select it first and drag again. Use Shift-click for multiple selection. Use the side panel to edit dimensions. Bookings require a saved revision.
5. In **Partners**, create a single-use invitation. For a local trial, open the link in another browser profile on the same machine, register a separate account and accept. Localhost URLs cannot be opened from a remote phone. Use a configured HTTPS deployment for remote collaboration.
6. In the second profile, reserve an available unit. Its initials, colour and state should appear in the first profile. Owners can confirm, release or mark it sold. **Inventory** downloads the multi-sheet Excel register. The print command uses the browser’s PDF destination.

## Configuration

Copy .env.example to .env only when changing defaults. The development database is PGlite. On Windows its default path is %LOCALAPPDATA%/Zameen360/db outside the synced repository. Elsewhere it is .local/db. Override with PGLITE_PATH. This store is for a single local process. Use a dedicated PostgreSQL database via DATABASE_URL for hosted environments. The server applies server/001.sql under a migration lock. No demo accounts, listings or projects are inserted.

Set VITE_MAPBOX_TOKEN to a restricted public token before building for Mapbox satellite tiles and place lookup. Standard street maps need an internet connection. SMTP_URL, MAIL_FROM, SMS_URL and SMS_SECRET enable delivery. No fallback OTP is generated for display. See [service contracts](docs/api.md). Treat project, user and media storage as private. Do not commit or sync database files, .env values or signing keys.

## Checks

| Command | Scope |
| --- | --- |
| npm run build | Strict TypeScript and Vite bundle |
| npm test | Domain, server, access control, booking race, file, workbook and recovery tests |
| npm run test:ui | Playwright with the built site and isolated, in-memory API on port 5197 |
| npm --prefix mobile ci | Install the separate Expo app |
| npm --prefix mobile run check | Type-check the Android and iOS host |

Use installed Chrome on Windows. On Linux install Chromium via `npx playwright install --with-deps chromium`. TEST_POSTGRES can point at a disposable database with schema creation privileges to run server tests on standalone PostgreSQL. Each API suite creates and drops its own random test schema. Never use production credentials for tests.

## Delivery notes

- [System architecture and roadmap](docs/architecture.md)
- [Implementation evidence, known gaps and production gates](docs/progress.md)
- [Marketplace workflow](docs/marketplace.md)
- [API and provider contracts](docs/api.md)
- [Deployment, recovery and rollback](docs/operations.md)
- [Artwork prompts](docs/artwork.md)

All generated plans and satellite measurements are preliminary. Verify site data, planning constraints and authorization with qualified reviewers. An internal booking does not establish title, permission, payment or a completed property transfer.