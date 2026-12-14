CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 email text UNIQUE, phone text UNIQUE, pass text NOT NULL,
 phone_verified boolean NOT NULL DEFAULT false, identity_verified boolean NOT NULL DEFAULT false,
 admin boolean NOT NULL DEFAULT false, profile jsonb NOT NULL DEFAULT '{}',
 deleted boolean NOT NULL DEFAULT false, created timestamptz DEFAULT now()
);
CREATE TABLE sessions (
 token text PRIMARY KEY, actor uuid NOT NULL REFERENCES users, device text NOT NULL, expires timestamptz NOT NULL, created timestamptz DEFAULT now()
);
CREATE INDEX session_actor ON sessions(actor);
CREATE TABLE challenges (
 target text PRIMARY KEY, proof text NOT NULL, expires timestamptz NOT NULL, tries int NOT NULL DEFAULT 0
);
CREATE TABLE properties (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seller uuid NOT NULL REFERENCES users,
 title text NOT NULL, category text NOT NULL, city text NOT NULL, area numeric NOT NULL CHECK(area>0),
 price bigint NOT NULL CHECK(price>0), details jsonb NOT NULL, contact jsonb NOT NULL,
 latitude float8, longitude float8, doc_verified boolean DEFAULT false, location_verified boolean DEFAULT false,
 visible boolean NOT NULL DEFAULT true, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX listing_filter ON properties(category, lower(city), price, area) WHERE visible;
CREATE INDEX listing_date ON properties(created DESC);
CREATE INDEX listing_seller ON properties(seller);
CREATE TABLE media (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users,
 property uuid REFERENCES properties, mime text NOT NULL, data bytea NOT NULL, private boolean NOT NULL
);
CREATE INDEX media_property ON media(property);
CREATE TABLE favorites (actor uuid REFERENCES users, property uuid REFERENCES properties, PRIMARY KEY(actor,property));
CREATE TABLE events (id bigserial PRIMARY KEY, actor uuid REFERENCES users, property uuid REFERENCES properties, kind text NOT NULL, created timestamptz DEFAULT now());
CREATE INDEX event_property ON events(property);
CREATE TABLE searches (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES users, filters jsonb NOT NULL, created timestamptz DEFAULT now());
CREATE TABLE posts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES users, kind text NOT NULL,
 city text NOT NULL, body text NOT NULL, details jsonb NOT NULL, parent uuid REFERENCES posts, created timestamptz DEFAULT now()
);
CREATE TABLE votes (actor uuid REFERENCES users, post uuid REFERENCES posts, PRIMARY KEY(actor,post));
CREATE TABLE grants (actor uuid REFERENCES users, post uuid REFERENCES posts, approved boolean DEFAULT false, PRIMARY KEY(actor,post));
CREATE TABLE reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid REFERENCES users, item uuid NOT NULL, reason text NOT NULL, closed boolean DEFAULT false, created timestamptz DEFAULT now());
CREATE TABLE notices (id bigserial PRIMARY KEY, actor uuid REFERENCES users, body text NOT NULL, created timestamptz DEFAULT now());
CREATE TABLE projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users, name text NOT NULL, city text NOT NULL,
 details jsonb NOT NULL, boundary jsonb NOT NULL, layout jsonb NOT NULL, revision int NOT NULL DEFAULT 1, locked boolean NOT NULL DEFAULT false,
 approval boolean NOT NULL DEFAULT false, created timestamptz DEFAULT now()
);
CREATE TABLE members (
 project uuid REFERENCES projects, actor uuid REFERENCES users, role text NOT NULL CHECK(role IN ('Owner','Administrator','Partner','Viewer')),
 colour text NOT NULL, initials text NOT NULL, active boolean NOT NULL DEFAULT true,
 PRIMARY KEY(project,actor), UNIQUE(project,colour), UNIQUE(project,initials)
);
CREATE INDEX member_projects ON members(actor);
CREATE TABLE invitations (
 token text PRIMARY KEY, project uuid NOT NULL REFERENCES projects, role text NOT NULL, expires timestamptz NOT NULL
);
CREATE TABLE revisions (
 project uuid REFERENCES projects, revision int NOT NULL, actor uuid NOT NULL REFERENCES users,
 layout jsonb NOT NULL, note text NOT NULL, published boolean NOT NULL DEFAULT false, created timestamptz DEFAULT now(), PRIMARY KEY(project,revision)
);
CREATE TABLE inventory (
 project uuid REFERENCES projects, item uuid NOT NULL, label text NOT NULL, PRIMARY KEY(project,item), UNIQUE(project,label)
);
CREATE TABLE bookings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project uuid NOT NULL, item uuid NOT NULL, actor uuid NOT NULL, label text NOT NULL,
 partner text NOT NULL, colour text NOT NULL, area numeric NOT NULL, price bigint NOT NULL, status text NOT NULL, notes text NOT NULL,
 expires timestamptz, created timestamptz DEFAULT now(),
 FOREIGN KEY(project,item) REFERENCES inventory, FOREIGN KEY(project,actor) REFERENCES members,
 CHECK(status IN ('Hold','Pending','Reserved','Confirmed','Sold','Cancelled','Released','Rejected','Blocked'))
);
CREATE UNIQUE INDEX one_active ON bookings(project,item) WHERE status NOT IN ('Cancelled','Released','Rejected');
CREATE INDEX expire_holds ON bookings(expires) WHERE status='Hold';
CREATE TABLE activity (
 id bigserial PRIMARY KEY, project uuid NOT NULL REFERENCES projects, actor uuid NOT NULL REFERENCES users,
 booking uuid REFERENCES bookings, message text NOT NULL, snapshot jsonb, created timestamptz DEFAULT now()
);
CREATE INDEX activity_feed ON activity(project,id DESC);
CREATE TABLE requests (actor uuid REFERENCES users, nonce uuid, payload text NOT NULL, result jsonb NOT NULL, PRIMARY KEY(actor,nonce));
CREATE TABLE audit (id bigserial PRIMARY KEY, actor uuid REFERENCES users, action text NOT NULL, item uuid, created timestamptz DEFAULT now());