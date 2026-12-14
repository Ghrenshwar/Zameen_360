# Environments and release procedure

## Development

The local server binds to loopback by default. PGlite and the pg pool use one migration and the same SQL. Use a clean database to test a new release. Stop the local server before copying an embedded data directory. Keep a protected backup and test recovery into a separate PGLITE_PATH. The automated checkpoint test starts a fresh in-memory instance and verifies a recovered record.

## Staging and production

Assign different databases, provider credentials, allowed origins and public Mapbox tokens per environment. Use protected CI environments. The included Compose stack is a baseline requiring an operator. It was not launched in the Windows workspace.

1. Set POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB for the database service. Set DATABASE_URL with a separate application role on the Compose hostname db and APP_ORIGIN to the exact public HTTPS origin without trailing slash. Provision this role with database CONNECT and schema USAGE and CREATE for the initial migration. Do not run the app under the cluster administrator. If splitting migrations out, give the runtime role only the object and sequence privileges it needs, and update the startup migration policy.
2. Start db alone, provision the application role, take a pre-release dump and validate the migration in staging. The schema uses standard SQL and JSONB. The included PostGIS image supports later spatial extensions. Current distance search uses SQL trigonometry with public coordinates.
3. Build and start web and backup behind a TLS reverse proxy. The app binds the published port on loopback. Set TRUST_PROXY_HOPS only for the exact controlled proxy chain, strip forwarded client headers at the edge and disable buffering on event streams. Route the frontend and API through the same origin. Restrict uploads and throttle traffic at the edge. Put a shared limiter in place before adding replicas. Local SSE invalidations are immediate. Other processes observe the activity sequence on the five-second heartbeat.
4. Check /api/health, login, document privacy, project invitation, release of a hold, simultaneous reservation and reconnect before allowing traffic. The server logs sanitized route templates, response codes and elapsed time in production. Connect these and database metrics to an alert destination. Track availability, error rate, tail latency, stale holds, disk, backups, saturation, old migrations and authentication anomalies. No hosted monitoring account is configured.
5. Restrict admin assignments to designated operators. The admin flag is false at registration and can only be provisioned through trusted database administration. Record approvals in an external change log. Admin review does not grant document access or project membership.

## Backup and rollback

The optional Compose backup service creates daily PostgreSQL custom-format archives on a named volume and checks their contents list. Configure encrypted off-host copies, lifecycle limits, access controls, monitoring and point-in-time recovery before real use. A named volume alone does not protect against host loss. Retain the previous signed image and migration manifest.

Restore into an isolated empty database using a compatible pg_restore client with --exit-on-error and --no-owner. Verify migration versions, row counts, ownership, inventory uniqueness, active reservations, a known file checksum and a sample project history before changing endpoints. Disable outbound delivery during a drill. Revoke stale sessions and outstanding invitation tokens before customer access following recovery. Document the restore point and elapsed recovery time. The CI job includes a synthetic pg_dump and pg_restore round trip. It has not been executed on a CI host in this workspace.

For rollback first stop new writes, retain the failed state for diagnosis and use the last compatible image. For incompatible schema changes, restore to an isolated database and reconcile writes made since the dump. Never overwrite the live database as part of a drill.

## Mobile

The Expo app under mobile/ hosts the HTTPS web app in a WebView. Set EXPO_PUBLIC_APP_ORIGIN in the build environment to the deployed origin. The host routes phone, WhatsApp and mail links externally, supports safe areas and Android back navigation and offers a connection retry. The shared website owns the session. There is no independent native credential store.

Check the provisional application identifiers in mobile/app.json against the publisher accounts. Configure signing certificates and EAS project association outside source control. mobile/eas.json includes preview and production profiles. Build Android App Bundle and iOS archives on managed signing hosts. Test on physical iOS and Android phones and tablets before any submission. Test location permissions, file picking, keyboard behavior, speech support, map pinch, connection loss during booking, reconnect, background/foreground, link handling, file downloads, session expiration and offline feedback. External navigation, printing, WebView speech and downloads need device-specific validation.

## Remaining service dependencies

shared/providers.ts defines target interfaces for reviewed digitization, quarantined evidence storage, independent verification, native device sessions and custom grants. They are integration contracts. The running code uses deterministic scan processing, database-backed media, fixed project roles and revocable cookie sessions. Any proposed model must submit calibrated candidates for human correction. Keep raw evidence outside the model workflow unless separate permission has been granted.