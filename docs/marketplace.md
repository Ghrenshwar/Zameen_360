# Marketplace delivery notes

2. server/market.ts and src/Listing.tsx store real listings, photos, MP4 and private evidence. API tests reject invalid files and anonymous publication. Quarantine scanning, resumable transfers and large object storage are pending.
3. shared/land.ts and tests/land.test.ts cover Gaj, configurable regional factors, polygon validity and price in paise. The wizard separates land use and intended use. Triangle and trapezoid require perpendicular height. Official verification needs a separate review process.
4. server/search.ts, shared/search.ts, src/Geo.tsx and src/Market.tsx implement SQL filters, map pins and browser speech when supported. API tests check approximate coordinates, radius and budget. Satellite and geocoding need a public, origin-restricted Mapbox token. Parsing is heuristic. Large-scale spatial indexing and language evaluation are pending.
5. server/social.ts, src/Community.tsx and tests/api.test.ts cover requests, consent, favorites, saved filters, matching notices and reports. Tests check grant isolation and alert creation. Delivery is in-app. External messaging, proactive fraud scoring and independent identity review remain open.
