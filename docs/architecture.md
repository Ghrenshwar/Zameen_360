# Zameen360 • architecture and implementation plan

Written before implementation. This is the target design. See progress.md for delivered scope and release gates.

## System

A TypeScript modular monolith serves one responsive React / Vite application and a same-origin Express API. The welcome route branches into two workspaces sharing an account and session. Keep measurement, search parsing, geometry, booking rules and schemas independent of the UI. Native clients use the same models and server operations. Start with an Expo WebView client for feature parity, then move touch-heavy tools to native screens and use a secure device token exchange. Never put credentials in URLs or web storage.

Use parameterized PostgreSQL with reviewed SQL migrations and a pool. Use PGlite for single-process local development and isolated tests, with the same SQL. SQL directly expresses row locks, partial unique indexes and optional PostGIS operations. An ORM is optional. Use server transactions for inventory and append-only snapshots for restoration. Persist project activity in the transaction. Stream changes with authenticated server-sent events and reconnect by refetching authoritative state. Scale out with PostgreSQL notification or a Redis relay, shared rate limiting and hold workers. Place the API behind TLS. Split media, OCR and optimization into queued jobs as volume grows.

## Data model

- users → sessions, challenges, profile data, scoped verification records. Separate phone, identity, document, location and use review. Administrators are assigned out of band. Restrict verification to a purpose-bound, expiring access grant. Tombstone accounts referenced in history.
- users → properties → dimensions, seller statements, price, location, boundary vertices, ordered media, documents and review state. Immutable media keys with owner checks. Public projection omits protected contacts, exact coordinates when approximate, and private evidence. Store INR in paise and normalized square feet. Use structured columns for common filters, JSONB for variable dimensions and geo metadata, GiST in the PostGIS tier. Separate advertised values from booked snapshots.
- favorites, events, saved searches and follows link buyers to listings and alerts. Posts hold requirements and local questions with threaded responses, helpful votes, contact grants and abuse reports. Deliver notifications through a durable outbox. Moderation decisions carry actor, reason and timestamp.
- projects → owner, boundary in local feet, geo reference, scale, survey and planning inputs. Each project owns a group via members and expiring invitations. Unique project / actor and project / colour. Role matrix plus explicit grants. Only owner controls membership. Verify membership on reads, mutations, exports and event streams.
- projects → versioned collections of typed objects with stable UUIDs and separate display numbers. An identity ledger prevents ID reassignment. Store exact boundary, units and geometry in each revision. Validate simple polygons, containment, positive area, road access, setback and pairwise overlap. Detect revision conflicts under row lock. Block changes to allocated assets until an authorized impact review.
- bookings reference project, inventory identity and member. A partial unique index enforces a single live allocation. Requests carry per-actor idempotency keys. Lock project before writes. Expiry is server time, reconciled on writes and by periodic worker. Keep historical price, area, partner identity, reference and status transitions in the register and audit records. No legal ownership or revenue follows from a status.
- Media pipeline target is private S3-compatible quarantine → type and size checks → scanner → sanitized derivatives → access-controlled links. Digitization inputs require calibration and human review. Use Mapbox for satellite tiles when configured. AI suggestions are untrusted geometry. CAD and 3D derive from the validated 2D model.

## Design system

Warm ivory #F7F5EF canvas, forest #174C3C calls to action, sage #DDE8DD panels, gold #C49A56 details, charcoal #292F2B text. Manrope headings, Inter body, Noto Sans Devanagari. Adapt to system, light and dark themes. Use a custom land mark, illustrated product cards, quiet topographic lines, rounded corners, 8 px spacing rhythm, visible focus, plain feedback and localized units. On phones stack cards and panels, allow touch navigation and keep actions within reach. Always pair partner colour with unique initials and status text. Use an explicit starting-screen preference.

## Sequence and gates

1. Identity, schema, access boundaries and shared design tokens. Check sessions and isolation.
2. Listings, upload and public projections. Test privacy.
3. Area, pricing and land-use declarations. Test units and invalid shapes.
4. SQL discovery, language parsing and maps. Check filtering and coordinate precision.
5. Contact consent, saved items, buyer requirements and community. Test permissions.
6. Project creation, workspace and boundary. Check independent accounts.
7. Map tools, calibration and reviewed digitization. Check scale and reference points.
8. Pack plots, shops, roads and parks. Test containment.
9. Optimize and compare candidate layouts. Reject infeasible inputs.
10. Vector editor, manipulation and validation. Test invalid changes.
11. Persistent numbering and labels. Check reuse and revision conflicts.
12. Membership, permissions and colours. Test roles and invite redemption.
13. Atomic allocations, expiry, activity and streaming. Race multiple clients.
14. Register, analytics, map exports and reports. Check financial scope.
15. History, publishing, restoration and optional 3D. Check booked geometry.
16. Native packaging, localization, network recovery and device QA.
17. Operational hardening, administration, restore drills, CI, staged rollout and rollback.

For each increment record files, tests, integration evidence and limitations. Keep production closed until provider configuration, security review, migration and backup drills, accessibility, load tests, mobile device tests and release signing are complete.
